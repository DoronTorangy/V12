---
'@v12-engine/engine': patch
---

`World.reshapeGround` with a patch that only paints (other tiles; heights, cliffs, water, blocked cells and layers of cells as they were) no longer cuts the ways again: they weigh the cells whose tile is walked at another speed, and nothing where none is. Ground that changes its look while the game goes on, such as land turning to its holder's, costs a fraction of what it did
