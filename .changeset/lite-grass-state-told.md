---
'@v12-engine/client': patch
---

The lite grass told of a few cells' state (growing back, burning, cut) no longer goes over the whole map's state to count what is charred: the count follows the cells told. Telling the screen of 20,000 cells growing back in 60 groups on a 256 x 256 meadow went from about 5.1 ms to 1.7 ms (Babylon's 1.2).
