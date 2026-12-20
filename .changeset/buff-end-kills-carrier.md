---
'@v12-engine/engine': patch
---

A buff whose end kills its carrier (`BuffDef.onEnd` with a fatal damage: a time bomb, an execution's hold) no longer throws where the carrier had other buffs: the tick read on into the buffs the death had taken off (`Cannot read properties of undefined (reading 'elapsed')`). An end that takes other buffs off (a cleanse) is gone on from where the list now ends
