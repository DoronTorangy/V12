---
'@v12-engine/client': patch
---

A cinematic's cut stands still from its first frame. The camera caught up with the height of the ground over a third of a second, which keeps a moving shot smooth over bumps, but after a cut the picture slid up or down from the ground of the shot before. `RtsCamera.setPose(pose, cut)` (and `Stage.camera.setPose`) takes the height at once: said by `cut.camera`, `cut.shot` and `cut.rail` where they cut, and told by the jump where nobody says
