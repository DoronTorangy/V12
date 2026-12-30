---
'@v12-engine/render': patch
---

A renderer started again after a stop (`stop`, `start`: a client put to sleep and woken) draws at the canvas's size from its first frames, where it was given another size meanwhile.
