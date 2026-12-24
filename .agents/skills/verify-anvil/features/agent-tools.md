# Agent tools

## Sub-features
Launch, read, repeat and cancel runs, experiments, and agent teams.

## How to get to it
`anvil run mcp` serves the tools to an agent. The commands under `anvil run` and `anvil team` do the
same work.

## Driving it
```bash
bun run verify:anvil tool run_list
bun run verify:anvil tool run_launch '{"spec":{"version":1,"name":"Hello","command":"python3","args":["-c","print(1)"]}}'
bun run verify:anvil tool run_logs '{"id":"<id from the launch>"}'
```
Then open **Runs** in the window: the run must be there too.

## Gotchas
- The byte count matters. An agent pays for every byte of an answer.
- A tool called this way has no chat, so nothing wakes when the run ends.
