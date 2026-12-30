---
'@v12-engine/client': minor
---

A unit's model can be drawn in its file's own colours: `ModelDef.fileColours: true` multiplies each picture by the colour its material has in the glTF, as scenery does, so a tree that can be felled looks like the same model beside it that is scenery. And a game that draws its own water is helped: `LiteSkyView.groundChanged` tells its sky of changed ground, `bakeShoreField` works out the shore and the current
