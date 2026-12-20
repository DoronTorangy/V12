# Abilities cookbook

Twenty-five abilities of the kinds classic RTS and MOBA games are known for, built end to end. Each block is a whole file: the docs test type-checks it, and `packages/engine/tests/cookbook.test.ts` loads every block into one game and casts it.

| Ability                                   | Style | How                          | Stands on                                   |
| ----------------------------------------- | ----- | ---------------------------- | ------------------------------------------- |
| [Hurled Hammer](#hurled-hammer)           | RTS   | data, a duration in code     | a homing missile, a stun, `EffectValue`     |
| [Hailstorm](#hailstorm)                   | RTS   | data                         | a channel of waves                          |
| [Bash](#bash)                             | RTS   | data                         | `onHit` with `chance`                       |
| [Chain Lightning](#chain-lightning)       | RTS   | data                         | a missile's `bounce`                        |
| [Grave Bolt](#grave-bolt)                 | RTS   | data                         | an `if` on tags                             |
| [Moonrain](#moonrain)                     | RTS   | data                         | a channel around the caster                 |
| [Metamorphosis](#metamorphosis)           | RTS   | data                         | a `morph`                                   |
| [Resurrection](#resurrection)             | RTS   | data                         | `revive`                                    |
| [Water Elemental](#water-elemental)       | RTS   | data                         | a `summon`                                  |
| [Bulwark Aura](#bulwark-aura)             | RTS   | data                         | an `aura`                                   |
| [Glimmer Orb](#glimmer-orb)               | MOBA  | data                         | `returns`, `hitsOnReturn`                   |
| [Threefold Dash](#threefold-dash)         | MOBA  | data                         | `recast`, `seek`, `when`                    |
| [Gale Screen](#gale-screen)               | MOBA  | data                         | a `line` of things that `blocksMissiles`    |
| [Tracking Wave](#tracking-wave)           | MOBA  | data                         | a recast to the marked, `revealed`          |
| [Ironhook](#ironhook)                     | MOBA  | data                         | a hook that marks, a recast that leaps      |
| [Shadow doubles](#shadow-doubles)         | MOBA  | data                         | proxies, a recast that swaps                |
| [The clockwork orb](#the-clockwork-orb)   | MOBA  | data and a listener          | proxies, `sendProxy`                        |
| [Blasting Cask](#blasting-cask)           | MOBA  | data                         | `uses`, `burst` and its `chain`             |
| [The fourth shot](#the-fourth-shot)       | MOBA  | data                         | a pool of ammo, `onHit` `every`             |
| [Drowning Cross](#drowning-cross)         | MOBA  | data and a condition in code | a `cross`, an execute, `refresh`            |
| [The heat gauge](#the-heat-gauge)         | MOBA  | data                         | a pool with thresholds, a zone that follows |
| [Spellsnatch](#spellsnatch)               | MOBA  | data                         | `stealAbility`                              |
| [Longdraw Arrow](#longdraw-arrow)         | MOBA  | data                         | a `hold`                                    |
| [Rebirth](#rebirth)                       | MOBA  | data                         | `onFatal` and a `morph`                     |
| [Quarry Mark](#quarry-mark)               | MOBA  | data, the hunts a system     | `revealed`, `onCarrierDeath`                |

Put the packs a recipe exports in `Rules.packs`, its hooks in `Rules.hooks`, its listeners in `Rules.listeners`. How each looks is the client's: see [Ability visuals](/fx/ability-visuals).

## RTS-style

### Hurled Hammer

A hammer at an enemy: 100/225/350 damage and a 5-second stun, 3 on a hero. The stun's time differs by target, so it is a function asked per unit.

```ts
import type { AbilityDef, BuffDef } from '@v12-engine/engine'

export const hurledHammerStun: BuffDef = { id: 'hurledHammerStun', name: 'Hurled Hammer', harmful: true, duration: 5, stun: true }

export const hurledHammer: AbilityDef = {
	id: 'hurledHammer',
	name: 'Hurled Hammer',
	target: 'unit',
	targets: { enemies: true },
	range: 6,
	manaCost: 75,
	cooldown: 9,
	effects: [
		{
			type: 'missile',
			homing: true,
			speed: 10,
			effects: [
				{ type: 'damage', amount: [100, 225, 350] },
				{ type: 'buff', buff: 'hurledHammerStun', duration: (_context, target) => (target?.def.hero ? 3 : 5) }
			]
		}
	]
}
```

### Hailstorm

Waves of ice on a spot while the caster channels.

```ts
import type { AbilityDef } from '@v12-engine/engine'

export const hailstorm: AbilityDef = {
	id: 'hailstorm',
	name: 'Hailstorm',
	target: 'point',
	range: 8,
	manaCost: 75,
	cooldown: 6,
	aim: { shape: 'circle', radius: 2 },
	effects: [],
	channel: { duration: 6, every: 1, effects: [{ type: 'damage', amount: [30, 40, 50], radius: 2 }] }
}
```

### Bash

A chance on every attack that lands to stun and hurt.

```ts
import type { AbilityDef, BuffDef } from '@v12-engine/engine'

export const bashed: BuffDef = { id: 'bashed', name: 'Bashed', harmful: true, duration: 2, stun: true }

export const bash: AbilityDef = {
	id: 'bash',
	name: 'Bash',
	target: 'passive',
	effects: [
		{
			type: 'onHit',
			chance: [0.2, 0.3, 0.4],
			effects: [
				{ type: 'buff', buff: 'bashed' },
				{ type: 'damage', amount: 25 }
			]
		}
	]
}
```

### Chain Lightning

A bolt that jumps to the nearest enemy it hasn't hit, three more times, 15% weaker each time.

```ts
import type { AbilityDef } from '@v12-engine/engine'

export const chainLightning: AbilityDef = {
	id: 'chainLightning',
	name: 'Chain Lightning',
	target: 'unit',
	targets: { enemies: true },
	range: 7,
	manaCost: 120,
	cooldown: 9,
	effects: [
		{ type: 'missile', homing: true, speed: 30, bounce: { count: 3, range: 5, falloff: 0.15 }, effects: [{ type: 'damage', amount: [85, 125, 180] }] }
	]
}
```

### Grave Bolt

Hurts a living enemy, heals an undead ally. The undead are a unit type's `tags`.

```ts
import type { AbilityDef, UnitTypeDef } from '@v12-engine/engine'

export const ghoul: UnitTypeDef = {
	id: 'ghoul',
	name: 'Ghoul',
	kind: 'unit',
	radius: 0.5,
	tags: ['undead'],
	stats: { health: 340, attackDamage: 13, attackSpeed: 1, attackRange: 0.6, moveSpeed: 4 },
	sight: 8
}

export const graveBolt: AbilityDef = {
	id: 'graveBolt',
	name: 'Grave Bolt',
	target: 'unit',
	targets: { allies: true, enemies: true, self: false },
	range: 8,
	manaCost: 75,
	cooldown: 6,
	effects: [
		{
			type: 'missile',
			homing: true,
			speed: 12,
			effects: [
				{
					type: 'if',
					target: { tags: ['undead'], is: 'ally' },
					effects: [{ type: 'heal', amount: [200, 400, 600] }],
					otherwise: [{ type: 'if', target: { notTags: ['undead'], is: 'enemy' }, effects: [{ type: 'damage', amount: [100, 200, 300] }] }]
				}
			]
		}
	]
}
```

### Moonrain

Stars fall on every enemy around the caster while it channels.

```ts
import type { AbilityDef } from '@v12-engine/engine'

export const moonrain: AbilityDef = {
	id: 'moonrain',
	name: 'Moonrain',
	target: 'none',
	ultimate: true,
	manaCost: 200,
	cooldown: 180,
	effects: [],
	channel: { duration: 30, every: 1.5, effects: [{ type: 'damage', amount: [50, 75, 100], radius: 10 }] }
}
```

### Metamorphosis

The hero becomes a ranged demon for a minute, keeping its level, items, buffs and health share.

```ts
import type { AbilityDef, UnitTypeDef } from '@v12-engine/engine'

export const demonForm: UnitTypeDef = {
	id: 'demonForm',
	name: 'Fiendblade (demon)',
	kind: 'unit',
	radius: 0.6,
	stats: { health: 1500, attackDamage: 40, attackSpeed: 1, attackRange: 4, moveSpeed: 3.2 },
	sight: 10,
	attacks: [{ damagePoint: 0.3, acquisitionRange: 6, projectileSpeed: 12 }]
}

export const metamorphosis: AbilityDef = {
	id: 'metamorphosis',
	name: 'Metamorphosis',
	target: 'none',
	ultimate: true,
	manaCost: 150,
	cooldown: 180,
	effects: [{ type: 'morph', into: 'demonForm', duration: 60 }]
}
```

### Resurrection

Brings up to six of your side's dead nearby back to life, whole.

```ts
import type { AbilityDef } from '@v12-engine/engine'

export const resurrection: AbilityDef = {
	id: 'resurrection',
	name: 'Resurrection',
	target: 'none',
	ultimate: true,
	manaCost: 200,
	cooldown: 240,
	effects: [{ type: 'revive', count: 6, radius: 9 }]
}
```

### Water Elemental

A summon for a minute that follows its master and attacks whoever attacks it.

```ts
import type { AbilityDef, UnitTypeDef } from '@v12-engine/engine'

export const waterElemental: UnitTypeDef = {
	id: 'waterElemental',
	name: 'Water Elemental',
	kind: 'unit',
	radius: 0.5,
	stats: { health: 525, attackDamage: 20, attackSpeed: 1, attackRange: 3, moveSpeed: 3 },
	sight: 8,
	attacks: [{ damagePoint: 0.3, acquisitionRange: 6, projectileSpeed: 10 }]
}

export const summonWaterElemental: AbilityDef = {
	id: 'summonWaterElemental',
	name: 'Summon Water Elemental',
	target: 'none',
	manaCost: 125,
	cooldown: 20,
	effects: [{ type: 'summon', unit: 'waterElemental', count: 1, lifetime: 60, follow: true }]
}
```

### Bulwark Aura

Armor for every ally near the hero, kept up as they come and go.

```ts
import type { AbilityDef, BuffDef } from '@v12-engine/engine'

export const bulwark: BuffDef = { id: 'bulwark', name: 'Bulwark Aura', stats: { armor: [1.5, 3, 4.5] } }

export const bulwarkAura: AbilityDef = {
	id: 'bulwarkAura',
	name: 'Bulwark Aura',
	target: 'passive',
	effects: [{ type: 'aura', buff: 'bulwark', radius: 9 }]
}
```

## MOBA-style

### Glimmer Orb

The orb flies out and back, hitting each enemy both ways. (For a way back that is true damage: a `beforeDamage` hook reading the missile's `returning` would do that.)

```ts
import type { AbilityDef } from '@v12-engine/engine'

export const glimmerOrb: AbilityDef = {
	id: 'glimmerOrb',
	name: 'Glimmer Orb',
	target: 'direction',
	range: 9,
	manaCost: 60,
	cooldown: 7,
	effects: [
		{ type: 'missile', speed: 15, distance: 9, radius: 0.6, returns: true, hitsOnReturn: true, effects: [{ type: 'damage', amount: [40, 65, 90] }] }
	]
}
```

### Threefold Dash

Three dashes within ten seconds, the cooldown after the last. Where each lands, three bolts find the nearest enemies.

```ts
import { type AbilityDef } from '@v12-engine/engine'

export const threefoldDash: AbilityDef = {
	id: 'threefoldDash',
	name: 'Threefold Dash',
	target: 'point',
	range: 5,
	ultimate: true,
	manaCost: 100,
	cooldown: [130, 105, 80],
	recast: { window: 10, count: 2 },
	effects: [
		{ type: 'dash', distance: 5, speed: 30 },
		{
			type: 'missile',
			when: 'landed',
			count: 3,
			spread: 2 * Math.PI,
			speed: 16,
			distance: 7,
			seek: 6,
			effects: [{ type: 'damage', amount: [60, 90, 120] }]
		}
	]
}
```

### Gale Screen

Five pieces of a unit type that `blocksMissiles`, laid across the way for four seconds (ground objects pack).

```ts
import { type AbilityDef, groundObjectsPack, type UnitTypeDef } from '@v12-engine/engine'

export const galeScreenPiece: UnitTypeDef = {
	id: 'galeScreenPiece',
	name: 'Gale Screen',
	kind: 'unit',
	radius: 0.6,
	stats: { health: 1 },
	sight: 2,
	invulnerable: true,
	lifetime: 4,
	blocksMissiles: 'enemies'
}

export const galeScreen: AbilityDef = {
	id: 'galeScreen',
	name: 'Gale Screen',
	target: 'point',
	range: 3,
	cooldown: 25,
	effects: [{ type: 'spawn', unit: 'galeScreenPiece', line: { count: 5, length: 4, across: true } }]
}

export const packs = [groundObjectsPack()]
```

### Tracking Wave

The wave marks and reveals who it hits. Cast again within three seconds and the caster rushes to them, hitting harder the more health they've lost (moves and vision packs).

```ts
import { type AbilityDef, type BuffDef, movesPack, visionPack } from '@v12-engine/engine'

export const trackingWaveMark: BuffDef = { id: 'trackingWaveMark', name: 'Tracking Wave', harmful: true, duration: 3, revealed: true }

export const trackingWave: AbilityDef = {
	id: 'trackingWave',
	name: 'Tracking Wave',
	target: 'direction',
	range: 12,
	manaCost: 50,
	cooldown: 8,
	recast: {
		window: 3,
		mark: 'trackingWaveMark',
		effects: [
			{ type: 'dash', to: 'target', speed: 30, effects: [{ type: 'damage', amount: [55, 80, 105], byMissingHealth: 0.08, damageType: 'physical' }] }
		]
	},
	effects: [
		{
			type: 'missile',
			speed: 40,
			distance: 12,
			radius: 0.6,
			pierce: false,
			effects: [
				{ type: 'damage', amount: [55, 80, 105], damageType: 'physical' },
				{ type: 'buff', buff: 'trackingWaveMark' }
			]
		}
	]
}

export const packs = [movesPack(), visionPack()]
```

### Ironhook

The hook holds the first enemy it meets. Cast again while it holds and the caster leaps to it.

```ts
import { type AbilityDef, type BuffDef, movesPack } from '@v12-engine/engine'

export const ironhookHeld: BuffDef = { id: 'ironhookHeld', name: 'Ironhook', harmful: true, duration: 1.5, stun: true }

export const ironhook: AbilityDef = {
	id: 'ironhook',
	name: 'Ironhook',
	target: 'direction',
	range: 11,
	manaCost: 70,
	cooldown: 18,
	recast: { window: 1.5, mark: 'ironhookHeld', effects: [{ type: 'dash', to: 'target', speed: 25 }] },
	effects: [
		{
			type: 'missile',
			speed: 19,
			distance: 11,
			radius: 0.5,
			pierce: false,
			effects: [
				{ type: 'damage', amount: [100, 140, 180] },
				{ type: 'buff', buff: 'ironhookHeld' }
			]
		}
	]
}

export const packs = [movesPack()]
```

### Shadow doubles

Cast Shadow puts a shadow down; cast again, the caster swaps places with it. Razor Star flies from the caster and from each shadow, in the caster's name.

```ts
import { type AbilityDef, movesPack, type UnitTypeDef } from '@v12-engine/engine'

export const shadowDouble: UnitTypeDef = {
	id: 'shadowDouble',
	name: 'Cast Shadow',
	kind: 'unit',
	radius: 0.4,
	stats: { health: 1, moveSpeed: 4 },
	sight: 4,
	invulnerable: true
}

export const castShadow: AbilityDef = {
	id: 'castShadow',
	name: 'Cast Shadow',
	target: 'point',
	range: 6.5,
	cooldown: 20,
	recast: { window: 5, target: 'none', effects: [{ type: 'swap', origin: { proxy: 'shadowDouble', pick: 'newest', target: true } }] },
	effects: [{ type: 'spawn', unit: 'shadowDouble', duration: 5 }]
}

export const razorStar: AbilityDef = {
	id: 'razorStar',
	name: 'Razor Star',
	target: 'point',
	range: 9,
	cooldown: 6,
	effects: [
		{
			type: 'missile',
			speed: 17,
			distance: 9,
			radius: 0.4,
			pierce: true,
			origin: { proxy: 'shadowDouble', pick: 'all', caster: true },
			effects: [{ type: 'damage', amount: [80, 115, 150], damageType: 'physical' }]
		}
	]
}

export const packs = [movesPack()]
```

### The clockwork orb

Orb: Fling throws the orb, hurting on the way, and it stays there. Orb: Pulse hurts around it. A listener gives the caster its orb as it spawns. (Calling the orb back when its owner walks off is a small system of your game's.)

```ts
import { type AbilityDef, defineListener, entitySpawned, type UnitTypeDef } from '@v12-engine/engine'

export const clockworkOrb: UnitTypeDef = {
	id: 'clockworkOrb',
	name: 'The Orb',
	kind: 'unit',
	radius: 0.3,
	stats: { health: 1, moveSpeed: 6 },
	sight: 4,
	invulnerable: true
}

export const orbFling: AbilityDef = {
	id: 'orbFling',
	name: 'Orb: Fling',
	target: 'point',
	range: 8,
	cooldown: 6,
	effects: [
		{
			type: 'missile',
			speed: 12,
			toPoint: true,
			radius: 0.5,
			pierce: true,
			origin: { proxy: 'clockworkOrb', caster: 'otherwise' },
			effects: [{ type: 'damage', amount: [60, 90, 120] }]
		},
		{ type: 'sendProxy', speed: 12, origin: { proxy: 'clockworkOrb' } }
	]
}

export const orbPulse: AbilityDef = {
	id: 'orbPulse',
	name: 'Orb: Pulse',
	target: 'none',
	cooldown: 7,
	effects: [{ type: 'damage', amount: [60, 105, 150], radius: 2.25, origin: { proxy: 'clockworkOrb', caster: 'otherwise', at: 'proxy' } }]
}

export const listeners = [
	defineListener({
		event: entitySpawned,
		id: 'cookbook.clockworkOrb',
		run(world, entity) {
			if (entity.def.abilities?.includes('orbFling')) world.spawn('clockworkOrb', entity.owner, { x: entity.pos.x + 1, z: entity.pos.z })
		}
	})
]
```

### Blasting Cask

The casks go down after three hits whatever they deal (`uses`). Where one dies it blows up, setting off nearby casks in turn (`burst`, ground objects pack).

```ts
import { type AbilityDef, groundObjectsPack, type UnitTypeDef } from '@v12-engine/engine'

export const blastingCaskBarrel: UnitTypeDef = {
	id: 'blastingCaskBarrel',
	name: 'Blasting Cask',
	kind: 'unit',
	radius: 0.4,
	stats: { health: 3 },
	sight: 2,
	uses: 3,
	burst: { ability: 'blastingCaskBlast', chain: 4 }
}

export const blastingCask: AbilityDef = {
	id: 'blastingCask',
	name: 'Blasting Cask',
	target: 'point',
	range: 10,
	cooldown: 18,
	effects: [{ type: 'spawn', unit: 'blastingCaskBarrel' }]
}

export const blastingCaskBlast: AbilityDef = {
	id: 'blastingCaskBlast',
	name: 'Blasting Cask',
	target: 'none',
	effects: [{ type: 'damage', amount: 200, radius: 3, damageType: 'physical' }]
}

export const packs = [groundObjectsPack()]
```

### The fourth shot

Four shots, one per attack; the fourth hits harder the more health the target has lost. Empty, it reloads for 2.5 seconds (resources pack).

```ts
import { type AbilityDef, resourcesPack, type UnitTypeDef } from '@v12-engine/engine'

export const fourCount: AbilityDef = {
	id: 'fourCount',
	name: 'Four Count',
	target: 'passive',
	effects: [{ type: 'onHit', every: 4, effects: [{ type: 'damage', amount: 40, byMissingHealth: 0.15, damageType: 'physical' }] }]
}

export const gunslinger: UnitTypeDef = {
	id: 'gunslinger',
	name: 'Gunslinger',
	kind: 'unit',
	radius: 0.5,
	stats: { health: 2000, attackDamage: 60, attackSpeed: 2, attackRange: 5.5, moveSpeed: 3.3 },
	sight: 12,
	attacks: [{ damagePoint: 0.2, acquisitionRange: 0, projectileSpeed: 30 }],
	abilities: ['fourCount'],
	pools: { ammo: { name: 'Ammo', max: 4, reload: 2.5 } },
	attackCost: { ammo: 1 }
}

export const packs = [resourcesPack()]
```

### Drowning Cross

An X where the caster aims: anyone left under a health threshold is executed and the ultimate resets; the rest take damage. The threshold is a number of health growing by level, so the condition is a function.

```ts
import type { AbilityDef } from '@v12-engine/engine'

const threshold = [250, 400, 550]

export const drowningCross: AbilityDef = {
	id: 'drowningCross',
	name: 'Drowning Cross',
	target: 'point',
	range: 7.5,
	ultimate: true,
	manaCost: 100,
	cooldown: [120, 100, 80],
	effects: [
		{
			type: 'if',
			shape: 'cross',
			length: 8,
			width: 0.6,
			target: (context, unit) => unit.health <= threshold[Math.min(context.level, threshold.length) - 1],
			effects: [
				{ type: 'damage', amount: 9999, damageType: 'true' },
				{ type: 'refresh', on: 'caster' }
			],
			otherwise: [{ type: 'damage', amount: [100, 150, 200], damageType: 'physical' }]
		}
	]
}
```

### The heat gauge

Abilities heat the hero up. At 50 its red line kicks in; at 100 it overheats, silenced, and its heat empties as it ends. Scorchspray burns a cone in front of it as it walks (resources pack).

```ts
import { type AbilityDef, type BuffDef, resourcesPack, type UnitTypeDef } from '@v12-engine/engine'

export const redLine: BuffDef = { id: 'redLine', name: 'Red Line' }
export const overheated: BuffDef = { id: 'overheated', name: 'Overheated', duration: 3, silence: true }

export const scorchspray: AbilityDef = {
	id: 'scorchspray',
	name: 'Scorchspray',
	target: 'none',
	cooldown: 6,
	gain: { heat: 10 },
	effects: [
		{ type: 'zone', duration: 3, follow: 'caster', effects: [{ type: 'damage', amount: [20, 35, 50], shape: 'cone', length: 5, angle: Math.PI / 2 }] }
	]
}

export const boilerwright: UnitTypeDef = {
	id: 'boilerwright',
	name: 'Boilerwright',
	kind: 'unit',
	radius: 0.5,
	stats: { health: 2000, attackDamage: 60, attackSpeed: 1, attackRange: 0.8, moveSpeed: 3.4 },
	sight: 12,
	attacks: [{ damagePoint: 0.3, acquisitionRange: 0 }],
	abilities: ['scorchspray'],
	pools: {
		heat: {
			name: 'Heat',
			color: '#ff6a00',
			max: 100,
			start: 0,
			decay: 10,
			idle: 4,
			thresholds: [
				{ at: 50, buff: 'redLine', kept: true },
				{ at: 100, buff: 'overheated', empties: true }
			]
		}
	}
}

export const packs = [resourcesPack()]
```

### Spellsnatch

The caster takes its target's ultimate and casts it once as its own (ability changes pack).

```ts
import { abilityChangesPack, type AbilityDef } from '@v12-engine/engine'

export const spellsnatch: AbilityDef = {
	id: 'spellsnatch',
	name: 'Spellsnatch',
	target: 'unit',
	targets: { enemies: true },
	range: 9.5,
	ultimate: true,
	cooldown: [100, 80, 60],
	effects: [{ type: 'stealAbility' }]
}

export const packs = [abilityChangesPack()]
```

### Longdraw Arrow

The archer draws while walking, slowed. Let go, the arrow flies farther and hits harder the longer it was held, up to 1.25 seconds (holds pack).

```ts
import { type AbilityDef, type BuffDef, holdsPack } from '@v12-engine/engine'

export const drawing: BuffDef = { id: 'drawing', name: 'Drawing', percent: { moveSpeed: -0.2 } }

export const longdrawArrow: AbilityDef = {
	id: 'longdrawArrow',
	name: 'Longdraw Arrow',
	target: 'direction',
	manaCost: 70,
	cooldown: 16,
	hold: { max: 1.25, upTo: 4, range: { from: 9, to: 16 }, scale: 1.5, buff: 'drawing' },
	effects: [
		{
			type: 'missile',
			speed: 40,
			distance: 16,
			toPoint: true,
			pierce: true,
			falloff: 0.15,
			effects: [{ type: 'damage', amount: [60, 110, 160], damageType: 'physical' }]
		}
	]
}

export const packs = [holdsPack()]
```

### Rebirth

A killing blow turns the hero into an egg. If it lives six seconds the hero is back; if it breaks the hero dies. Once every four minutes.

```ts
import type { AbilityDef, UnitTypeDef } from '@v12-engine/engine'

export const emberEgg: UnitTypeDef = {
	id: 'emberEgg',
	name: 'Ember Egg',
	kind: 'unit',
	radius: 0.5,
	stats: { health: 400, armor: 10 },
	sight: 6
}

export const rebirth: AbilityDef = {
	id: 'rebirth',
	name: 'Rebirth',
	target: 'passive',
	cooldown: 240,
	effects: [{ type: 'onFatal', cooldown: 240, effects: [{ type: 'morph', into: 'emberEgg', duration: 6 }] }]
}
```

### Quarry Mark

The marked target is seen by the hunter's team wherever it goes; dying with the mark gives them a stack for good (`onCarrierDeath`, vision pack). Only counting their own takedowns needs an `entityDied` listener, and choosing hunt targets is a system of your game's.

```ts
import { type AbilityDef, type BuffDef, visionPack } from '@v12-engine/engine'

export const quarryMarks: BuffDef = { id: 'quarryMarks', name: 'Marks', maxStacks: 99, stats: { attackRange: 0.25 }, perStack: true }

export const quarryHunted: BuffDef = {
	id: 'quarryHunted',
	name: 'Quarry Mark',
	harmful: true,
	duration: 30,
	revealed: true,
	onCarrierDeath: [{ type: 'buff', buff: 'quarryMarks', stack: true, on: 'caster' }]
}

export const quarryMark: AbilityDef = {
	id: 'quarryMark',
	name: 'Quarry Mark',
	target: 'unit',
	targets: { enemies: true },
	range: 12,
	cooldown: 45,
	effects: [{ type: 'buff', buff: 'quarryHunted' }]
}

export const packs = [visionPack()]
```

## What is still a system

A few abilities are one hero's own idea and are best written as a small system of your game's (`defineComponent`, a system in `Rules.systems`, `runEffects`, the hooks): weak points that show around a target, hunts chosen for a hero, grey health that heals back, speed beside walls, a hop after each attack, a ball that returns to its owner. None needs the engine changed. See [Write your own effect](/abilities/your-own-effect).
