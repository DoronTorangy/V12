---
'@v12-engine/client': minor
---

An objective that counts says how many of how many to the HUD (`ObjectiveInfo.count`, beside its `progress` from 0 to 1): a game's own quest log can write `3 / 8` where the client's draws a bar. And a game leaves the client's list of objectives out by a part of its own with the same id that is never shown (`{ id: 'objectives', when: () => false }`), as it changes any other part of the HUD
