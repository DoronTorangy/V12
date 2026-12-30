# Vision and stealth

Reveal a spot or a unit, make a unit invisible or camouflaged, and find what hides.

## Quick start

```ts
import type { AbilityDef } from '@v12-engine/engine'

const farSight: AbilityDef = {
	id: 'farSight',
	name: 'Far Sight',
	target: 'point',
	range: 99,
	manaCost: 50,
	effects: [{ type: 'reveal', radius: 8, duration: 8 }]
}
```

The caster's team sees an 8-cell circle anywhere on the map for 8 seconds. Every player sees it happen.

## Common tasks

### Go invisible

```ts
import type { BuffDef } from '@v12-engine/engine'

const windWalk: BuffDef = {
	id: 'windWalk',
	name: 'Wind Walk',
	duration: 20,
	invisible: true,
	breaksOn: ['attack', 'cast'],
	percent: { moveSpeed: 0.3 }
}
```

A unit type can be invisible too: `invisible: { after: 1 }` (a ward, a trap).

### Choose how the unseen fade

A unit gone unseen (invisible or camouflaged) fades: its own side sees it through from then on, its edges shining, an enemy sees it go to nothing. As it comes back it fades in. Its shadow, what it holds, its bar and its lights go along, and turned back halfway it goes on from where it is.

```ts no-check
import type { GameView } from '@v12-engine/client'

const units: GameView['units'] = {
	looks: {
		moth: { unseen: { opacity: 0.65, rim: { color: [0.72, 1, 0.74] }, fx: 'moth-dust' } }
	},
	unseen: { out: 0.8 }
}
```

`units.unseen` is for every unit, a look's own `unseen` over it field by field (`UnseenLook`):

| Field       | Default        | What it does                                                                                      |
| ----------- | -------------- | ------------------------------------------------------------------------------------------------- |
| `opacity`   | 0.58           | How much of it its own side sees                                                                  |
| `out`, `in` | 0.6, 0.35      | Seconds it takes to fade out, and to come back                                                    |
| `rim`       | pale blue, 0.8 | How its edges shine for its own side (`color`, `strength`); `false` for none                      |
| `fx`        | none           | An effect on it as it goes and as it comes back, or `{ out, in }`: made for a body 1.8 cells tall |

A screen of your own is told by the session's event `unseen` (`{ id, on }`) before the enemy leaves its snapshot.

### Stop sight at trees and walls

By default a unit sees everything in its sight radius except higher ground. With `sightStops`, it sees along the open ground, so a path through a wood lights up as a path:

```ts
import { createGame } from '@v12-engine/engine'

const game = createGame({ id: 'wood', name: 'Wood', settings: { fog: { sightStops: 'trees' } } })
```

| `sightStops` | What a unit can't see past                                                                                 |
| ------------ | ---------------------------------------------------------------------------------------------------------- |
| `'trees'`    | Trees (`UnitTypeDef.fellable`)                                                                             |
| `'blocked'`  | Trees, scenery that blocks walking (`MapDoodad.blocks: 'walk'`) and cells painted unwalkable               |
| `{ layer }`  | Trees and the cells of one of your cell layers (`defineCellLayer`), so that you decide what is tall enough |

- The first trees at the edge are seen; what's behind them is not.
- Only trees that stand close together count: three or more, up to `sightGap` cells apart (3). A tree on its own hides nothing.
- Units within 3 cells are always seen.
- Flyers and units a level higher see over it. So do `reveal` and `World.reveal`.
- A felled or burnt tree opens the view at the next fog update.
- On the same level, if you see a unit it can see you, as far as its own sight reaches.
- Attacks, target search and computer players use the same fog, so nobody shoots through a wood.

Try it in the example [A path through a wood](https://v12-docs.vercel.app/examples).

### Find invisible enemies

`detect` finds invisible enemies around the spot for `duration` seconds.

```ts
import type { EffectDef } from '@v12-engine/engine'

const dust: EffectDef = { type: 'detect', radius: 9, duration: 12 }
```

### Mark a unit so your team sees it everywhere

The rest needs `visionPack()` in `Rules.packs`. A buff with `revealed` shows its carrier to the team of whoever put it on, through fog, bushes and invisibility.

```ts
import { type AbilityDef, type BuffDef, visionPack } from '@v12-engine/engine'

const hunted: BuffDef = { id: 'hunted', name: 'Quarry Mark', harmful: true, duration: 8, revealed: true }
// reveals every enemy within 25 for 4 seconds, wherever they go
const thrill: AbilityDef = { id: 'thrill', name: 'Thrill of the Hunt', target: 'none', effects: [{ type: 'revealUnit', radius: 25, duration: 4 }] }
const rules = { /* … */ packs: [visionPack()] }
```

### Camouflage: seen only up close

Enemies see a camouflaged unit only with a unit of theirs within `camouflage` cells, or for 2 seconds after it hits them.

```ts
import type { BuffDef } from '@v12-engine/engine'

const ghostwater: BuffDef = { id: 'ghostwater', name: 'Ghostwater Dive', duration: 5, camouflage: 4 }
```

### Hide in tall grass

A style of grass with `conceals` hides who stands in it from teams with nobody in the same patch: see [Hide units in tall grass](/how-do-i/hide-units-in-tall-grass).

### True sight

`trueSight` on a unit type or buff finds invisible and camouflaged enemies within that range, for as long as they stay near.

```ts
import type { BuffDef } from '@v12-engine/engine'

const oracleLens: BuffDef = { id: 'oracleLens', name: 'Oracle Lens', duration: 10, trueSight: 9 }
```

## Reference

| Field or effect             | Pack   | What it does                                                                            |
| --------------------------- | ------ | --------------------------------------------------------------------------------------- |
| `reveal` effect             |        | The team sees a spot: `radius`, `duration`                                              |
| `detect` effect             |        | Finds invisible enemies around the spot: `radius`, `duration` (how long they stay seen) |
| buff `invisible`            |        | Unseen by enemies unless detected; `true` or a function                                 |
| unit `invisible: { after }` |        | Unseen after so many seconds                                                            |
| buff `revealed`             | vision | Seen by the team of who put it on, wherever it stands                                   |
| `revealUnit` effect         | vision | The team sees each unit reached for `duration` (4) seconds, wherever it goes            |
| buff `camouflage`           | vision | Seen only from within this many cells; a number or function                             |
| `trueSight`                 | vision | Unit type or buff: finds invisible and camouflaged enemies within this range            |

### Notes

- What is revealed or found is the `detection` component (saved). Everything that asks what a team sees goes by it: `world.isVisibleTo`, what units pick, what commands a player may give, computer players and snapshots.
- The fog is lit where a revealed unit stands, so the player sees it and the ground under it, nothing more.
- A camouflaged unit's own side sees it faded, as with invisibility (`unseen`).
- In code: `revealUnit(world, entity, team, seconds)`, `camouflageOf`.
- `checkRules` warns of `revealed`, `camouflage` and `trueSight` in a game without the pack.
