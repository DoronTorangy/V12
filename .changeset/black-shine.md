---
'@v12-engine/client': patch
---

A look that says a material shines black (`ModelDef.material`, `emissive: [0, 0, 0]`) puts it out: its file's picture of where it shines is no longer drawn. A lamp's glass can be dark, and lit by another look
