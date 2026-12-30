---
'@v12-engine/client': patch
---

A game's loading screen no longer waits for a cinematic that its scene began while loading (`cinematicScene`, a menu's backdrop) to take the camera: only what the rules open with is waited for. A backdrop whose cinematic never cuts was handed over eight seconds late
