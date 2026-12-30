---
'@v12-engine/client': patch
---

A button of the game's own that waits for a click on the map (`GameButton.target`) does its `onTarget` again: the card, put together anew while it waited, forgot the button, and the click did nothing.
