---
'@v12-engine/engine': minor
'@v12-engine/client': minor
'@v12-engine/render': patch
---

`changeScenery(world, { remove, put, falls })`: the map's scenery changed while the game runs, saved and told to every screen, its cells opened and shut with it. What goes can fall as it goes, in pieces of itself: it crumbles, caves in, topples, slides away or sinks

Quicker where it matters: ground reshaped is cut again for the ways from the ground about it alone, and only the tiles whose ground is not what it was; what hides units is indexed again only where it changed. A thing of the scenery whose lights are put out (`MapDoodad.light.on: false`) has dark windows too

A geometry or a batch let go of no longer has every draw of the picture bound again in that frame (a hitch wherever something broken was cleared away)
