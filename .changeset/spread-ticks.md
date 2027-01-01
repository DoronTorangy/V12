---
'@v12-engine/engine': minor
'@v12-engine/client': minor
---

Less work for the processor in every frame, and a tick's work no longer all in one: `LocalSession.spreadTicks`, which the client turns on for a game played in the page, runs a tick in one frame and tells of it in the next, with the picture a steady frame behind, above 90 frames a second; the game itself is the same tick for tick. Units are written for a pick only when one is made (`PickIndex.owe`), the canvas is no longer measured every frame, and trails, particles, swinging hair, the fog of war and what is seen through make far less garbage
