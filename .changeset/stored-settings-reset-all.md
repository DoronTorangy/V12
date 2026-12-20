---
'@v12-engine/client': patch
---

The settings with no game running (`StoredSettings`, a start menu's Settings) keep every setting set at once: "Reset all" put back only the last of them where they are kept (each set read what was kept, set its own and wrote it all back, and every one read before any wrote), and two set one right after the other kept only the second. They are written one after the other now
