---
'@v12-engine/render': minor
---

A game's own pass (`post.addPass`) knows the world under a pixel: `placeAt(uv)` and `placeOf(uv, depth)` give the point of the map, `game.eye` the camera, `fogAt(place)` and `fogOfWar` how bright the fog of war leaves it. `OutlineLook.behind` draws a thing's shape only where something hides it, `WorldState.fogHides` keeps scenery under the ground where the fog of war is darker than it (`fogRisen` in a material's WGSL), `WorldState.fogDrain` takes the colours out of ground seen once, `worldOverFrom` fogs a thing as one by where it stands, `OUTLINE_STYLES` is 12, and a glow no longer shines through the fog of war
