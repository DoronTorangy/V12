---
'@v12-engine/client': minor
---

Characters move and react with clips of their own: `locomotion` picks a forward, back, left or right walk and run from the way a unit goes against the way it faces, and takes its idles in turn (`UnitLook.loop`); `HitLook.clip` flinches as a unit is struck, only where it does nothing else (`ClipOptions.unlessBusy`); `client.ghost(id, options)` raises a see-through likeness of a unit that rises and fades; a model's points can turn and size what is held at them (`PointDef.turn`, `scale`)
