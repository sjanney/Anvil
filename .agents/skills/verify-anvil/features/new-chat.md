# New chat page

## Sub-features
Templates with a preview in the composer, recent runs, the sign-in strip, the pickers under the
composer, and the motion into a chat and back.

## How to get to it
**New chat** in the sidebar. The same screen opens from **New workspace** beside a project, with
the project selected.

## Driving it
`new-chat` previews and picks a template, moves with the arrow keys, passes the sign-in strip with
**I use an API key**, sends a prompt, and goes back. The agent is signed out, so the chat ends with
"Sign in to continue".

## Gotchas
- **I use an API key** is remembered. The strip does not come back until `stop` and `start`.
- The motion takes about half a second. A screenshot can miss it: look at `send` and `return`.
