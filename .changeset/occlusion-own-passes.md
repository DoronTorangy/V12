---
'@v12-engine/client': minor
---

Ambient occlusion drawn by the client's own passes (`Occlusion`, `picture.occlusionPass`) in place of Babylon's `SSAO2RenderingPipeline`: Babylon's occlusion at a quarter of the screen's pixels (`high`) or a sixteenth (`low`), its two bilateral blurs there over as many of the screen's pixels as before, and one combine at the screen's pixels that brings the occlusion up by depth and reads the scene's colour where it is (no copy of it). On the Oathbound about 1.3 ms of GPU where Babylon's cost 3.3, with the same darkening. `low` no longer draws the whole scene's colour at half resolution. `picture.occlusionPass` is now an `Occlusion` (its `totalStrength`, `radius`, `maxZ`, `minZAspect`, `base` as before)
