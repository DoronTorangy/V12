---
'@v12-engine/render': patch
'@v12-engine/client': patch
'@v12-engine/engine': patch
---

No frame of a game on the renderer waits for what could be made before it: every pipeline a batch, a layer (the velocity, the outline, the glow) or a stream may draw with is made off the frame as its material, model or stream is made (`Renderer.prepare` makes the layers' too; a stream's is made as it is; the units' plain, see-through and blended variants, the parts' marks, the scenery's fading one, every look of the kit, the effects' streams with the effects), the sky's next clouds are made in the ground's worker as the sky starts to change, a paint first laid into the ground works out its cells alone, a model read lets the page's thread go between its long steps and hashes its pictures off it, a glTF's numbers are copied whole, and a save's bytes are written as base64 by the browser's own (`Uint8Array.toBase64`). The overdraw's debug view counts from black
