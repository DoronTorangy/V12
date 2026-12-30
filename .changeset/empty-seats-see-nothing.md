---
'@v12-engine/engine': patch
---

A sequence that waits for a cinematic to end (`cinematic(id, { wait: 'ended' })`) no longer waits for a seat the map leaves to nobody (`controller: 'nobody'`): such a mission stopped at its first film for ever.
