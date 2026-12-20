---
'@v12-engine/client': patch
---

A double-click on a unit selects those of its type around it in a game that leaves the setting of how near out (`hud.settings.hide: ['selectRange']`): it threw (`There is no setting "selectRange"`) and selected nothing more. Without the setting it goes by the client's 18 cells, the setting's default
