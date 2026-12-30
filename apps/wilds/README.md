# Wilds

A preview of V12's own models, all made in Blender by scripts:

- the nature: the `wilds` group of [`@v12-engine/assets`](../../packages/assets/README.md), by `packages/assets/art/`;
- the folk: 50 units of five races (a worker and nine who fight in three tiers), three heroes each and the arm one of them calls up, what each leaves behind when it has died (`<name>.bones.glb`), and the 65 models of what they hold, shoot, throw and set down, are [`packages/folk`](../../packages/folk), which this and the games share. CC0.

```sh
npm run dev -w wilds     # http://localhost:3400, straight into the map editor
npm run maps -w wilds    # makes the maps again from scripts/maps.ts (over what the editor saved)
```

- **folk**: a camp for each race (Brinehold, Coldforge, Windhollow, Mothveil), their units ready to fight.
- **glade**: a pond with a season in each quarter round it (green, autumn, bare, under snow). File › Open has the other maps.
- **models**: every model once, in rows by kind.
- `/?play` plays the folk's map, `/?play&map=glade` walks through the glade.

While a map is played, the panel at the left has three buttons (`src/panel.ts`, what they do in `src/controls.ts`): **Make everyone my ally** (every race on your side, yours to command), **Place enemy dummy** (then click on the map; it cannot die, right-click it to attack) and **Start mass fight** (the map cleared, two equal armies of 10 to 400 units in all). The dummies and the other army belong to the map's last player, who has nothing else on it.

To recolour a model everywhere, give its materials colours by name where the game says its look: `material: { leaves: { color: [0.9, 0.5, 0.7] }, bark: { color: [0.3, 0.25, 0.3] } }`. For one doodad, set its tint in the editor.
