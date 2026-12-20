---
'@v12-engine/client': patch
---

The ambient occlusion reads the scene's normals in bytes, in the world's space (Babylon's world normal target), not in half floats: the main pass writes 4 bytes a pixel less for every pixel it draws, overdrawn grass too. On the Oathbound about 0.24 ms of GPU less, the same darkening
