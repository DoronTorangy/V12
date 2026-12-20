# Security

## Reporting a vulnerability

Please report security problems privately, through GitHub's **Report a vulnerability** button on the repository's **Security** tab (private vulnerability reporting), not in a public issue.

Say what is affected (a package and its version, the game server, the editor's dev-server plugin, the desktop shell), how to reproduce it, and what an attacker could do with it. You should hear back within a week. Once a fix is published, the advisory is made public with credit to you unless you would rather not be named.

## What is supported

The latest published version of the `@v12-engine` packages gets fixes. Older versions do not.

## Worth knowing

- The map editor's plugin (`@v12-engine/editor/vite`) writes files in your project from the dev server. It is meant for your own machine: do not expose a dev server to a network you do not trust.
- The game server (`npm run server`) checks each command a client sends and turns away what an honest client never would (`commandRejected`). Report anything that lets a client do more than its player could, or bring the server down.
