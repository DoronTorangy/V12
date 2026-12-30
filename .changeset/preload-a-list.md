---
'@v12-engine/client': minor
---

`GameView.files.preload` takes a list of unit types too: those and no more are loaded, before the game or behind it. A cinematic's scene that brings its own cast says `[]`; on its map with no units, every unit type of the game used to be loaded first
