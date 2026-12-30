---
'@v12-engine/client': minor
---

Every quality preset draws at the screen's own resolution: `renderScale` is 1 on Low (was 0.6) and Medium (was 0.8), as it was on High. Fewer pixels are the player's choice (Render resolution, in the settings) or a game's (`QualityLook.presets`, `QualityLook.pixels`).
