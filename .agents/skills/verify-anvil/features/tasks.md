# Tasks

## Sub-features
A list and a board, a page for each task with its status, priority, labels and comments, and a
workspace that starts from a task.

## How to get to it
**More**, then **Tasks**. Also: `paradev tasks`, and agents through the MCP server.

## Driving it
`tasks` creates a task, sets it to **Done**, reloads the window and deletes the task. The reload
matters: the window shows a change before the local API has saved it.

## Gotchas
- The local database has one connection. A call that waits inside a transaction stops every later
  call, so the first sign of a problem can be on another page.
- Paradev's GitHub issues tab needs a GitHub account, so the flow does not open it.
