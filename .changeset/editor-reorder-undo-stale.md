---
'@v12-engine/editor': patch
---

A region, a point or a path moved in its list (the Outliner's drag, `moveMarker`), then changed, then both undone, is as it was: the undo of the move put back the things of the list as they were when it was made, among them the one changed after, so the change came back (a region resized, a path widened) though its step was undone. The order is now put back with the things as the map has them
