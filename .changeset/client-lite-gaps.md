---
'@v12-engine/client': minor
---

The lite client closes gaps the old tests found: `client.applyAnimation` lays an animation file at run time (`UnitModels.setAnimation`, `UnitsView.setAnimation`), `client.renderer.kit.onMark` hears a unit's clip marks (`LiteGameClient.onMark`), `client.picture` has `look`, `adjust` and `now`, `LiteViewParts.weather` and `.sky` take a game's own weather and sky in code (`LiteWeatherFactory`, `LiteWeatherView`, `LiteSkyFactory`, `LiteSkyView`). In `@v12-engine/client/lite-views`, `mat4.composeInto` is `mat4.composeAt` (the units' `composeInto` keeps its name), and the units' colour is the maths' `Rgb`: one declaration of each name in the entry
