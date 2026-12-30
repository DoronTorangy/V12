---
'@v12-engine/client': patch
---

A look's effects on a building play again: `UnitLook.damaged` (smoke and fire as its health falls, gone as it is mended), a construction stage's effect and sound, `construction.working` at each blow of a builder and `construction.done`. The renderer of our own did not read them. `damaged` as a function is asked four times a second, so it may go by more than health

An effect a look keeps on a building (`UnitLook.damaged`, `ConstructionLook`) that the effects' budget ended plays again once there is room, so chimneys smoke after a great fight as before it. A model that breaks into pieces keeps its owner's colour on them.
