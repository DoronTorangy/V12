---
'@v12-engine/editor': patch
---

A file dropped on the editor with a name in another script than the Latin one (`дерево.glb`, `木.png`, `удар.mp3`) keeps its ending and a name of its own (`file-1x2y3z.glb`; `1-4k5l6m.glb` of `дерево 1.glb`), where it became `models/glb`: a file of no kind, which the map's models could not load, a sound "not a kind the game reads", and every such file the same one. A letter with an accent is its letter (`café.glb` is `cafe.glb`). Names of plain letters are as they were
