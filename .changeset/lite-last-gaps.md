---
'@v12-engine/client': minor
'@v12-engine/render': minor
---

The lite client closes the old tests' last gaps: a unit cast into two of the sun's cascades at most, the nearest its shadow falls in (`MapShadows.unitsCascades` on lite: `LiteSceneShadows`); the level fade's pattern turned an eighth a frame while the frames are blended; the frame budget's offer naming the heaviest of the card's passes (`litePassTimes`); the wireframe and the overdraw debug views. In `@v12-engine/render`: `BatchOptions.cascadesMost` is now the most cascades a copy is cast into, the nearest of those its shadow falls in (it was the first cascades by index), and `Renderer.casters.unitsCascades` the same for the batches of units' casters; `Renderer.timePasses` and `FrameStats.passTimes` (the card's passes timed, only while asked); `Renderer.debug` 3 (the wireframe) and 4 (the overdraw), `DEBUG_WIREFRAME`, `DEBUG_OVERDRAW`; the frame's `frameTurn()` and `patternTurn`; `rendererSources` in `@v12-engine/render/testing` (the renderer's own WGSL, for a check with no card).
