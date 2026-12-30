---
'@v12-engine/client': minor
---

A map's land can go on past its edge: `MapEnvironment.beyond.color: false` leaves the scenery beyond the bounds as it is, with no fade into a colour, and a game's own sky (`GameView.world.sky`, `LiteSkyFactory`) is given the `terrain`, so that a far land of its own can begin where the map's ends.
