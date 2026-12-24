/**
 * The program that Anvil puts in the folder of a run on another machine. It
 * needs only Python 3 and keeps the training alive without a connection.
 */
export const agentScript = String.raw`
import base64, fcntl, json, os, platform, re, signal, stat, subprocess, sys, tarfile, time

ROOT = os.path.dirname(os.path.abspath(__file__))
MAX_DEPTH = 3
MAX_FOLDERS = 2000
MAX_FILES = 10000

def path(*parts):
    return os.path.join(ROOT, *parts)

def write_json(name, data):
    with open(path(name + ".tmp"), "w") as file:
        json.dump(data, file)
    os.replace(path(name + ".tmp"), path(name))

def read_json(name):
    try:
        with open(path(name)) as file:
            return json.load(file)
    except (OSError, ValueError):
        return None

def supervised():
    try:
        with open(path("lock"), "a") as file:
            fcntl.flock(file, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        return True
    return False

def kill_group(pid, number):
    try:
        os.killpg(pid, number)
    except OSError:
        pass

def unpack(name):
    os.makedirs(path(name), exist_ok=True)
    with tarfile.open(fileobj=sys.stdin.buffer, mode="r|") as archive:
        if hasattr(tarfile, "data_filter"):
            archive.extractall(path(name), filter="tar")
        else:
            archive.extractall(path(name))

def start():
    config = json.load(sys.stdin)
    lock = open(path("lock"), "a")
    try:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        os.close(os.open(path("started"), os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600))
    except OSError:
        return
    write_json("config.json", config)
    os.makedirs(path("out"), exist_ok=True)
    os.makedirs(path("code"), exist_ok=True)
    with open(path("supervisor.log"), "ab") as log:
        subprocess.Popen(
            [sys.executable, path("agent.py"), "supervise", str(lock.fileno())],
            stdin=subprocess.DEVNULL, stdout=log, stderr=log,
            start_new_session=True, pass_fds=(lock.fileno(),))

def supervise():
    config = read_json("config.json")
    grace = config["graceSeconds"]
    log = open(path("output.log"), "ab", buffering=0)
    env = dict(os.environ)
    env.update(config["env"])
    began = time.monotonic()
    interrupted = []
    for number in (signal.SIGTERM, signal.SIGINT, signal.SIGHUP):
        signal.signal(number, lambda *_: interrupted.append(True))

    # A rented machine turns itself off, so setup and training share its time.
    def limit():
        total = config.get("totalSeconds")
        if total is None:
            return config["maxSeconds"]
        return max(0.0, min(config["maxSeconds"], total - (time.monotonic() - began)))

    def say(message):
        log.write((message + "\n").encode())

    def run(command, limit):
        if os.path.exists(path("stop")):
            return 143, None
        try:
            child = subprocess.Popen(command, cwd=path("code"), env=env, stdin=subprocess.DEVNULL,
                                     stdout=log, stderr=log, start_new_session=True)
        except OSError as error:
            say(str(error))
            return 127, None
        with open(path("pid"), "w") as file:
            file.write(str(child.pid))
        started = time.monotonic()
        killed_at = reason = None
        while child.poll() is None:
            now = time.monotonic()
            if killed_at is None:
                late = limit is not None and now - started >= limit
                # A deleted run has no folder, so nothing else can stop it.
                if late or interrupted or os.path.exists(path("stop")) or not os.path.isdir(ROOT):
                    reason = "time_limit" if late else None
                    killed_at = now
                    kill_group(child.pid, signal.SIGTERM)
            elif now - killed_at >= grace:
                kill_group(child.pid, signal.SIGKILL)
            time.sleep(0.05)
        kill_group(child.pid, signal.SIGKILL)
        code = child.returncode
        if code < 0:
            if killed_at is None:
                say("The training process was stopped by signal %d." % -code +
                    (" The machine may be out of memory." if -code == signal.SIGKILL else ""))
            code = 128 - code
        return code, reason

    code, reason = 0, None
    for command in config.get("setup", []):
        code, reason = run(command, limit())
        if code != 0:
            break
    if code == 0:
        describe(config["command"][0], env)
        write_json("clock.json", {"startedAt": time.time()})
        code, reason = run(config["command"], limit())
    write_json("exit.json", {"code": code, "reason": reason, "elapsed": elapsed()})

def describe(command, env):
    name = os.path.basename(command)
    if not name.startswith("python"):
        return
    script = ("import importlib.metadata as m, json, platform;"
              "print(json.dumps({'python': platform.python_version(), 'platform': platform.platform(),"
              "'packages': {d.metadata['Name']: d.version for d in m.distributions() if d.metadata['Name']}}))")
    try:
        output = subprocess.check_output([command, "-c", script], cwd=path("code"), env=env,
                                         stderr=subprocess.DEVNULL, timeout=30)
        write_json("environment.json", json.loads(output))
    except Exception:
        pass

def elapsed():
    clock = read_json("clock.json")
    return max(0.0, time.time() - clock["startedAt"]) if clock else 0.0

def stop():
    with open(path("stop"), "w"):
        pass
    if supervised() or not os.path.exists(path("started")) or os.path.exists(path("exit.json")):
        return
    try:
        with open(path("pid")) as file:
            kill_group(int(file.read()), signal.SIGKILL)
    except (OSError, ValueError):
        pass
    write_json("exit.json", {"code": 137, "reason": None, "elapsed": elapsed()})

def open_file(name):
    descriptor = os.open(path(name), os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    if not stat.S_ISREG(os.fstat(descriptor).st_mode):
        os.close(descriptor)
        raise OSError("Not a file")
    return os.fdopen(descriptor, "rb")

def poll():
    request = json.load(sys.stdin)
    # The state comes before the files, so an ended run has all of its output.
    result = {"files": {}, "exit": None}
    if not os.path.exists(path("started")):
        state = "missing"
    elif os.path.exists(path("exit.json")):
        state = "exited"
    elif supervised():
        state = "running" if os.path.exists(path("clock.json")) else "setup"
    else:
        state = "exited" if os.path.exists(path("exit.json")) else "dead"
    result["state"] = state
    if state == "exited":
        result["exit"] = read_json("exit.json")
    result["elapsed"] = elapsed()
    result["environment"] = read_json("environment.json") if request.get("environment") else None
    for name, offset in request["offsets"].items():
        try:
            with open_file(name) as file:
                size = os.fstat(file.fileno()).st_size
                reset = size < offset
                if reset:
                    offset = 0
                file.seek(offset)
                data = file.read(min(request["max"], size - offset))
        except OSError:
            continue
        result["files"][name] = {"data": base64.b64encode(data).decode(), "size": size, "reset": reset}
    try:
        with open_file("out/metrics.json") as file:
            data = file.read(65537)
        result["metrics"] = base64.b64encode(data).decode() if len(data) <= 65536 else None
    except OSError:
        result["metrics"] = None
    marks = []
    for name in ("out", "out/metrics.jsonl", "out/metrics.json", "out/checkpoints"):
        try:
            info = os.stat(path(name))
            marks.append("%d:%d" % (info.st_mtime_ns, info.st_size))
        except OSError:
            marks.append("")
    result["activity"] = "|".join(marks)
    json.dump(result, sys.stdout)

# A checkpoint inside another one has its own entry, so no copy holds it.
STEP_NAME = re.compile(r"(?:(?:^|[-_])(?:checkpoint|ckpt|step|global_step|iter|iteration|epoch)[-_]?|^)\d+(?:\.\w+)?$", re.I)

def regular_files(root, skip_checkpoints=False):
    for folder, folders, files in os.walk(root):
        folders[:] = [name for name in folders if not os.path.islink(os.path.join(folder, name))
                      and not (skip_checkpoints and is_step_checkpoint(os.path.join(folder, name), name))]
        for name in files:
            file = os.path.join(folder, name)
            info = os.lstat(file)
            if stat.S_ISREG(info.st_mode):
                yield file, info

def found_checkpoints(root, since):
    queue = [(root, 0)]
    index = 0
    while index < len(queue) and index < MAX_FOLDERS:
        folder, depth = queue[index]
        index += 1
        try:
            entries = list(os.scandir(folder))
        except OSError:
            continue
        for entry in entries:
            name = entry.name
            skipped = name.startswith((".", "tmp-checkpoint-")) or name in ("node_modules", "venv", "__pycache__", "site-packages")
            top_checkpoints = root == path("out") and depth == 0 and name == "checkpoints"
            if depth < MAX_DEPTH and not skipped and not top_checkpoints and entry.is_dir(follow_symlinks=False):
                queue.append((entry.path, depth + 1))
        files = [entry for entry in entries if entry.is_file(follow_symlinks=False)]
        names = {entry.name for entry in files}
        weights = [entry for entry in files if entry.name.endswith(".safetensors")]
        if depth == 0 or not weights or not (names & {"config.json", "adapter_config.json"}):
            continue
        if max(entry.stat().st_mtime for entry in weights) < since:
            continue
        yield from regular_files(folder, skip_checkpoints=True)

def is_step_checkpoint(folder, name):
    if not STEP_NAME.search(name):
        return False
    try:
        names = [entry.name for entry in os.scandir(folder) if entry.is_file(follow_symlinks=False)]
    except OSError:
        return False
    return any(item.endswith(".safetensors") for item in names) and bool({"config.json", "adapter_config.json"} & set(names))

def results():
    clock = read_json("clock.json")
    listed = []
    for file, info in regular_files(path("out", "checkpoints")):
        listed.append({"path": "checkpoints/" + os.path.relpath(file, path("out", "checkpoints")), "size": info.st_size})
    if clock:
        for source in ("code", "out"):
            for file, info in found_checkpoints(path(source), clock["startedAt"] - 1):
                listed.append({"path": "work/%s/%s" % (source, os.path.relpath(file, path(source))), "size": info.st_size})
    json.dump(listed[:MAX_FILES + 1], sys.stdout)

def send():
    for item in json.load(sys.stdin):
        name = item["path"]
        if name.startswith("checkpoints/"):
            file = path("out", name)
        else:
            file = path(*name.split("/")[1:])
        left = item["size"]
        descriptor = os.open(file, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
        with os.fdopen(descriptor, "rb") as source:
            while left > 0:
                chunk = source.read(min(left, 1 << 20))
                if not chunk:
                    raise SystemExit("A file changed while Anvil copied it.")
                sys.stdout.buffer.write(chunk)
                left -= len(chunk)

if __name__ == "__main__":
    command = sys.argv[1]
    if command == "unpack":
        unpack(sys.argv[2])
    else:
        {"start": start, "supervise": supervise, "stop": stop, "poll": poll,
         "results": results, "send": send}[command]()
`;
