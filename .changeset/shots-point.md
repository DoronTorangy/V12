---
'@v12-engine/client': minor
---

Shots point where they fly, from the frame they leave to the one they strike in: up on the way up and down on the way down, towards the body they are shot at, from the shooter's launch point, a flyer above as well. The effect a shot carries is tipped with it, and the one it leaves with (`AttackLook.launch`) goes the way it goes. `ShotDef.spin` (`ShotSpin`) turns one over as it flies: `tumble`, `whirl`, `roll`, in turns a second. `ShotDef.arc` now holds for shots after a unit as well as for those at a spot: a look that names one there flies higher than it did.

Effects are pointed as they fly: `FxPlay.pitch`, `rotation` and `pitch` in `FxHandle.move`, `FxModel.tumble`; `FxModel.turn` is from the way the effect is turned. How much of its way an ability's missile has come (`MissileSight.progress`) goes on between ticks as its place does: one that rises and falls by it no longer hops
