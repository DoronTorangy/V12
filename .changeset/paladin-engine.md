---
'@v12-engine/engine': minor
---

A move can keep its unit facing another the whole way (`OrderParams.faces`, `MovementState.faces`): it walks backwards or sideways, turned to that unit, and turns the way it walks again once that one is gone or hidden. The order command takes it
