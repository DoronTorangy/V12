---
'@v12-engine/client': patch
---

An effect a cinematic plays at a spot (`cut.fx(name, { at })`, the fx lane's `where: { x, z }`) shows where the player has no eyes, as the cinematic's props do. It used to be hidden by the fog of war, sound and all, so a film set in land not in sight lost its explosions. `{ overFog: false }` keeps one under the fog
