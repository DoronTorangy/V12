---
'@v12-engine/engine': patch
'@v12-engine/client': patch
---

What a hero carries is moved between its slots: the `moveItem` command of the heroes pack (`{ entity, item, slot }`), the function `moveItem(world, entity, item, slot)`, and `client.controller.moveItem(hero, item, slot)` for a HUD. What is in the slot goes where the item came from
