---
'@v12-engine/engine': minor
---

Sight that stops at trees and walls. `FogSettings.sightStops` (`'trees'`, `'blocked'`, or `{ layer }` for the cells of a layer of the game's own) keeps units on the ground from seeing past a wood, so a path through it is lit as a path: the first trees are seen, what is behind them is not, and a tree on its own hides nothing (`sightGap`). Flyers, viewers a level higher and revealed spots see over it, and a tree that falls opens the view. Attacks, searches for a target and computer players go by it. What units on the move will see is worked out over the ticks between two updates of the fog (the system `lookAhead`, only in a game with the rule). Left out, sight is as before
