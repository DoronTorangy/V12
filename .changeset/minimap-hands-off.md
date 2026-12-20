---
'@v12-engine/client': patch
---

The minimap does nothing while the player's hands are off (`client.lockInput`: a cinematic that keeps the HUD or the minimap, `holdInput`, `hud: ['minimap']`, a tutorial's lock): a click on it moved the view and a right-click sent the selected units there, as the map itself does not let them. A drag of it under way when the hands are taken off stops
