---
'@v12-engine/client': minor
---

Blood is drawn again, for a game that says its units bleed: `GameView.units.blood`, `UnitLook.blood` (a type's own colour, `false`, or code), `bloodFor`. An idle clip can start at a place of its own for each unit (`clips: { Idle: { scatter: true } }`), so a crowd does not look round all at once. A shot's `launch` effect is turned the way its shooter faces, and a shot's model is read with its unit's, so the first one no longer flies as a ball. A flying unit that dies falls to the ground, where it hung in the air until it sank
