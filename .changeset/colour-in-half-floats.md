---
'@v12-engine/client': patch
---

The scene's colour goes through the temporal blend and the ambient occlusion in half floats, as the picture's pipeline after them does: what is brighter than white (torches and fires, up to 4x white at the examples' Oathbound) reaches the bloom and the tone mapping as it is, where it was cut to white in bytes before them. The occlusion's mask and its blurs stay in bytes. About 0.1 ms of the GPU
