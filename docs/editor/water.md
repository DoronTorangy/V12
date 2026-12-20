# Water and waterfalls tools

Paint rivers and lakes, flood a basin, and add waterfalls. How water draws, its waves and every field are on [Water, waves and waterfalls](/world/water).

## Paint water

1. Press **V** for the water brushes (press again to cycle: water, shallows, dry land, Flood).
2. Drag on the map to paint water or shallows; **dry land** takes water away.
3. Set the brush's size and strength on the bar beside the tool strip.

Water is drawn as deep as it is over the ground, so the shore follows the bank, not the cell edges.

## Flood a basin

1. Pick **Flood** in the water family.
2. Set the height, or press **I** to take the height under the pointer (cliffs included).
3. Click inside the basin: the land lower than that height fills with water as far as it reaches. It is deep where it is a unit or more below.

## Carve a river along a path

1. Draw a path with the path tool (**L**) where the river runs.
2. In the Inspector, tick **Carves its bed**.
3. Set its width, depth, banks and **water** (from a depth of 1 it is deep; below, a shallow ford).

The bed follows the path as you drag its points. See [Carve a road along a path](/editor/terrain#carve-a-road-along-a-path).

## Change the water's colour and waves

1. Open **Look** (right rail) › **Water**.
2. Set the shallow and deep colours, how much shows through, and the flow speed.
3. Under **Waves**, set **Strength**, **Wave length**, **Speed**, **Reach** and **Foam**, or switch waves off.

Each change shows on the map at once and is one undo step.

## Add a waterfall

Waterfalls appear by themselves where water spills over a cliff or down a ramp. To place your own:

1. Open **Look** › **Water** and press **Put waterfalls down**.
2. Click an edge to put one down. **[** and **]** turn the way it falls.
3. Click one to pick it, drag to move it. Its list under the button sets its width, turn and how far it falls.

## Tune waterfalls

1. Open **Look** › **Water** › **Waterfalls**.
2. Switch them on or off, and untick **Found from the ground** to keep only the ones you placed.
3. Set **Width**, **Least drop**, **Speed**, **Mist**, the **Water** and **Foam** colours, and a looping **Sound** with its **Volume**.

## In code

```ts no-check
// a waterfall put down by hand
editor.setTool({ kind: 'waterfall' })
editor.doc.look.add('waterfalls', { x: 80.5, z: 136, facing: 0, width: 1.5 })

// the map's water look
editor.doc.look.setEnvironment({ water: { shallow: [0.28, 0.55, 0.62], waves: { strength: 0.6 } } })
```

## Reference

| What                         | Where it is kept                     | Fields                                         |
| ---------------------------- | ------------------------------------ | ---------------------------------------------- |
| The water's look             | `MapEnvironment.water` (`WaterLook`) | [What it looks like](/world/water#waterlook-mapenvironment-water) |
| Waves                        | `water.waves` (`WaterWaves`)         | [Waves](/world/water#how-waves-behave)                          |
| Waterfalls found and tuned   | `water.falls` (`WaterFalls`)         | [Waterfalls](/world/water#add-or-tune-waterfalls)                |
| Waterfalls put down by hand  | `MapEnvironment.waterfalls` (`MapWaterfall`) | [Waterfalls](/world/water#add-or-tune-waterfalls)        |
| A river bed                  | `MapPath.profile` (`PathProfile`)    | [Terrain](/editor/terrain#kept-with-the-map)   |

Placed waterfalls move with the map when it is resized and are mirrored with its symmetry. The map's checks flag one off the map, with no width, or with an id used twice.
