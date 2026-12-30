---
'@v12-engine/client': minor
---

A cinematic can have its camera's way clear before a shot begins (`Stage.sight`): `between(from, to)` says what a look goes through (scenery by its triangles, buildings, trees, units), `clear(things, grass)` takes it out of the picture at once and whole, with rounds of the high grass, and the end of the cinematic puts it back. The game's see-through finds what hides a unit only as it comes to stand there, and in a film that fade is seen. A prop's bones can be turned in code over the clip it is held in (`CutProp.bones`: a mouth that speaks, a head that looks round), and a point of its model asked (`CutProp.point`); `LiteBones.wayOf` says which way a joint points

A unit whose bones a game turns (`afterClips`) moves again where its clip is put at a moment of it by code (`prop.show`): the clip was written and then taken off with the turns of the frame before.
