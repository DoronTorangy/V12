---
'@v12-engine/client': patch
---

Scenery copies are one mesh a model by default (`SceneryBatchLook.copyChunk` 16 → 0), their copies culled one by one in the view and in each part of the shadows as they have been since copy culling: the same triangles drawn, in a draw a model where chunks of 16 cells were a draw a chunk. The examples' Oathbound zoomed out: 217 meshes of copies to 12, draws 557 to 228, scene CPU 7.6-7.9 to 3.7-3.8 ms. A game that wants the chunks back sets `copyChunk`. A pick of the scenery by ray (the editor's, the debug tools') walks a model's every copy: 0.7 ms among 12,000 trees, against 0.15 by chunks; the game's own picks of units pass the scenery by
