---
'@v12-engine/engine': patch
'@v12-engine/client': patch
---

A hero can strike and walk as in an arena game, where a game's rules say so: `combat.straightIn` goes straight at whom it attacks rather than take a place round them, `combat.swingCommit` is how long before its blow a swing is no longer called off (the order given then is carried out in the tick of the blow), `combat.swingSlack` how far a target may step back meanwhile, and `movement.toNearest` takes an order off the map or into rock for the nearest place to it. An order given with the pointer past the land's edge goes to the edge (`GameClient.groundToward`). A unit on `attackPath` goes on after a fight from where it is beside the path, never back to the bend it was going to. The swing of a unit its player predicts is not cut on the screen by its being evened out by a little. A wave keeps its rows and the pace of its slowest down a path where `movement.marches` says so, and does not stop at each of its bends. A unit `movement.nimble` names goes round others at its full speed and through nobody (`Navigation.setNimble`)
