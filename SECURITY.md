# Security Policy

Thank you for helping keep Anvil's users safe by reporting vulnerabilities responsibly.

## Reporting a vulnerability

Please do not report security vulnerabilities through public GitHub issues or social media.

Use GitHub's private vulnerability reporting: the ["Report a vulnerability"](https://github.com/sjanney/Furlong/security/advisories/new) button under the Security tab of this repository.

Please include as much of the following as you can:

- A description of the issue and its impact
- Steps to reproduce, or a proof of concept
- Affected component (desktop app, CLI, host service, training runs) and the commit you tested
- Any suggested remediation

Anvil is maintained by volunteers. We will answer as soon as we can, keep you informed while we work on a fix, and credit you if you would like. Please give us a reasonable window to fix the issue before you disclose it, and avoid accessing other people's data.

## What to know about training runs

A run executes a command on your machine with your user's permissions. This is by design, and there is no sandbox:

- Only run specs, scripts and models that you trust. Model repositories and pickle checkpoints can contain code.
- An agent can start runs without an approval step. Ask it to propose the run if you want to review it first.
- Run specs are saved in the run history. Do not put tokens or passwords in them.

## Scope

In scope: the Anvil desktop app, CLI, local API, and host service in this repository.

Out of scope:

- Paradev's hosted services, such as paradev.com and its API. Report those [to Paradev](https://github.com/paradevai/paradev/security/policy). If a bug is in code that Anvil shares with Paradev, please tell both projects.
- Findings that require a compromised device or physical access
- Third-party services and models (report those to the vendor)

## Supported versions

Only the latest commit on `main` receives security fixes.
