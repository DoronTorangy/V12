---
'@v12-engine/engine': patch
---

A buff whose tick takes buffs off (`BuffDef.onTick` with a `removeBuff` or code that does: a purge of a poison, a buff that takes itself off) no longer takes off the wrong buff as it runs out in that same tick: it took off whichever buff stood where it had stood (a mark put on after it), and stayed on itself to end a second time the tick after; one that took itself off ran its end twice. The buff is found again where the tick left it, and one the tick took off is over
