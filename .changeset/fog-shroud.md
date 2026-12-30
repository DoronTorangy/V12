---
'@v12-engine/client': minor
---

The fog of war black, as the classics have it. `GameView.world.fog.shroud` (`FogShroud`: `true`, or how much it drains) gives nothing away of ground never seen: what stands on it (scenery, trees, mines) is not drawn, nor glows, until its ground is uncovered; ground seen once is drained of colour, and what is in sight is in full light up to its edge. Outside it the light falls off over a few cells, farther here and less far there (`ragged`, 0 for an even edge), and over ground never seen lies a very dark murk, slowly on the move (`murk`, how bright; 0 for plain black). The minimap is drawn alike. `softness` makes its edges softer, `open` and `close` say how long it takes to lift and to come back, and `liftedInFilms` shows the land whole while a film plays and as it was known after. Left out, the fog is drawn as before
