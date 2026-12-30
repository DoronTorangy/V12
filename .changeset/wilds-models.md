---
'@v12-engine/assets': minor
'@v12-engine/client': minor
'@v12-engine/create': minor
---

`wilds`: 64 nature models of V12's own (pines, oaks and bare trees in green, autumn and snow, tall airy firs, logs, stumps, bushes, plants), made in Blender by the scripts in `packages/assets/art`. Leaves and bark have pictures, near white, times their material's colour, so a look recolours leaves, bark or snow by name (`material: { leaves: { color } }`). The starters use them in place of the trees and bushes of the `forest` and `trees` packs, which stay in the package. The renderer now draws the colour a model's file multiplies its picture by (`baseColorFactor`) on scenery
