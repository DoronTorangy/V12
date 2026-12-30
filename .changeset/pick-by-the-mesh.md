---
'@v12-engine/client': minor
---

Units are picked by the triangles they are drawn with, in the pose they are in and with what they hold, not by a box round them: a unit behind another is picked where the pointer misses the one in front. Five pixels of slack round a silhouette keep small units easy to click. Clicks, orders, ability targets, the pointer's line and tooltips all go by it (`client.entityAt`)
