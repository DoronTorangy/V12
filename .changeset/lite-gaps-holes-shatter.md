---
'@v12-engine/client': minor
'@v12-engine/render': minor
---

The lite client closes more of the old tests' gaps: `client.firstSeen` (`LiteFirstSeen`: the renderer's pipelines and the units' models made the first time, and the frames over the budget); the see-through's `cutout` style and doodads faded in the way (`SceneryView.seeThrough`, `UnitsView.seeThrough`'s `hole`); the scenery's levels by pixels, region and code, their files loaded ahead, let go of over the budget and made in the page (`SceneryView.sense`, `load`, `madeInPage`, `stats.files`); clips on scenery (`SceneryView.play`, `stop`, `settle`, `props`); an effect's model part (`FxViewHost.model`, `FxModelCopy`); a unit's parts by name for code (`UnitsView.partsOf`, `setPart`); a swing's streak offset along the hand (`pointOn`'s `further`); shatter (`UnitsView.shatter`, `LiteDebris.shards`); the shadows' cascades debug view. In `@v12-engine/render`, the blend mode `untoned` (what the finish leaves out of the tone mapping: the floating words) and the frame's `debugView` (`Renderer.debug` 2: the cascades coloured).
