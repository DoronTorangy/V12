---
'@v12-engine/client': minor
'@v12-engine/render': minor
---

Land that dies: `GameView.world.wither` (`WitherLook`) shows a layer of the game's cells as dead ground. The ground turns to a tile of the game's in veins that run ahead and glow, leaves turn and fall (with dead models for the trees that need one), grass and bushes shrivel, water goes dark, a low mist lies there, and the whole picture loses some of its colour as the camera goes over it. A renderer's own kinds read it with `witherAt` The minimap turns black with it, its front a line of embers (`WitherLook.map`). `drain.of` drains some of the scenery its own way, by its surface or its model's path: wood rots dark, iron rusts
