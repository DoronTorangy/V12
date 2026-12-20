/**
 * The Black Dragon, on the rules' side: a boss the computer plays with a brain of its own (`./brain.ts`), whose play
 * the example's card switches and tunes while it fights (`./tuning.ts`).
 *
 * The dragon shoots fire from afar that spreads behind who it hits (`./abilities.ts`: Ember Breath), calls up
 * botchlings, burns the ground (Hell on Earth: units, buildings, trees and grass), carries one enemy off to its death
 * (Execution) and wraps itself in its wings to throw back whoever crowds it (Wing Shield). Its arena is laid out here:
 * a round field in a ring of trees, the party and its camp in the south, the dragon in the north
 */
import { defineCommand, type Entity, exactMath, type Game, regrow, stopFire, type Vec2, type World } from '@v12-engine/engine'
import { ENEMY, PLAYER, UNIT } from '../../common/units'
import { type ExampleDef, exampleField } from '../../define'
import { GRASS, STYLE } from '../../nature/grass'
import { type At, plant } from '../../nature/land'
import { RTS } from '../../rts/data'
import { dragonAbilities, dragonBuffs } from './abilities'
import { dragonBrain } from './brain'
import { dragonEffects } from './effects'
import { defaultTuning, type DragonTuning, dragonTuning, tuneDragon, tuningOf } from './tuning'
import { DRAGON_UNIT, dragonUnits } from './units'

const { hypot } = exactMath

/** The arena: 64 cells a side */
const SIZE = 64
/** Where each side begins: the party's camp in the south (the bottom of the screen), the dragon's lair in the north */
export const CAMP: Vec2 = { x: SIZE / 2, z: 14 }
export const LAIR: Vec2 = { x: SIZE / 2, z: SIZE - 16 }
/** The way each side faces at the start: the other's (0 is along +z, north) */
const NORTH = 0
const SOUTH = Math.PI

/** The party, in rows from the front to the back: what stands in each, and how far before the camp's middle (behind it when less than 0) */
const PARTY: { type: string; count: number; ahead: number }[] = [
	{ type: UNIT.footman, count: 6, ahead: 3 },
	{ type: UNIT.knight, count: 2, ahead: 1 },
	{ type: UNIT.archer, count: 5, ahead: -1 },
	{ type: UNIT.mage, count: 3, ahead: -3 }
]

/** The camp's buildings, for the dragon's fire to bring down: by their place from the camp's middle, its back to the south */
const CAMP_BUILDINGS: { type: string; dx: number; dz: number }[] = [
	{ type: RTS.barracks, dx: -9, dz: -6 },
	{ type: RTS.farm, dx: 8, dz: -6 },
	{ type: RTS.farm, dx: 12, dz: -6 },
	{ type: RTS.tower, dx: -6, dz: 2 },
	{ type: RTS.tower, dx: 6, dz: 2 }
]

/** The arena's grass: circles of meadow, and a dry field between the sides for the fire to run through */
const GRASS_PATCHES: { style: number; x: number; z: number; radius: number }[] = [
	{ style: STYLE.meadow, x: SIZE / 2 - 12, z: SIZE / 2 - 2, radius: 7 },
	{ style: STYLE.meadow, x: SIZE / 2 + 13, z: SIZE / 2 + 3, radius: 6 },
	{ style: STYLE.meadow, x: CAMP.x, z: CAMP.z + 6, radius: 5 },
	{ style: STYLE.dryGrass, x: SIZE / 2 + 1, z: SIZE / 2 - 1, radius: 5.5 }
]

/** Whether a tree stands at a cell: the arena's rim all round, and two copses beside the way between the sides */
function wooded(x: number, z: number): boolean {
	if (hypot(x - SIZE / 2, z - SIZE / 2) > SIZE / 2 - 5) return (x * 7 + z * 13) % 3 !== 0
	const copse = (at: Vec2, radius: number) => hypot(x - at.x, z - at.z) < radius
	return (copse({ x: 14, z: 34 }, 4.5) || copse({ x: 50, z: 28 }, 4.5)) && (x + z) % 2 === 0
}

/** Where the arena's trees stand */
function trees(): At[] {
	const places: At[] = []
	for (let z = 1; z < SIZE - 1; z++) for (let x = 1; x < SIZE - 1; x++) if (wooded(x, z)) places.push({ x, z })
	return places
}

/** So many of a type in a row across, centred on a point */
function row(world: World, type: string, owner: number, count: number, at: Vec2, apart: number, facing: number): void {
	for (let i = 0; i < count; i++) world.spawn(type, { at: { x: at.x + (i - (count - 1) / 2) * apart, z: at.z }, owner, facing })
}

/**
 * The fight laid out: the grass, the trees, the party before its camp, the dragon with a caterpillar on either side,
 * tuned as given (as it comes when left out) and played by its brain
 */
function arena(world: World, tuning: DragonTuning = defaultTuning()): void {
	for (const { style, ...circle } of GRASS_PATCHES) world.setCells(GRASS, { kind: 'circle', ...circle }, style)
	plant(world, trees())
	for (const { type, dx, dz } of CAMP_BUILDINGS) world.spawn(type, { at: { x: CAMP.x + dx, z: CAMP.z + dz }, owner: PLAYER })
	for (const { type, count, ahead } of PARTY) row(world, type, PLAYER, count, { x: CAMP.x, z: CAMP.z + ahead }, 1.6, NORTH)
	row(world, DRAGON_UNIT.showcaseCaterpillar, ENEMY, 2, { x: LAIR.x, z: LAIR.z - 5 }, 9, SOUTH)
	world.spawn(DRAGON_UNIT.showcaseDragon, { at: LAIR, owner: ENEMY, facing: SOUTH }).set(dragonTuning, tuning)
	if (!world.computers.get(ENEMY)) world.computers.seat(ENEMY, { brain: dragonBrain, enemyBases: [CAMP] })
}

/** The party's units that fight: not its camp's buildings */
const partyOf = (world: World): Entity[] => [...world.units.values()].filter((unit) => unit.alive && unit.owner === PLAYER && !unit.isBuilding)

/** The party sent at the dragon's lair, fighting what is in the way */
export const dragonCharge = defineCommand('showcase.dragonCharge', {}, (world) => {
	const party = partyOf(world)
	if (party.length) world.issue({ type: 'order', player: PLAYER, entities: party.map((unit) => unit.id), order: { type: 'attackMove', point: LAIR } })
})

/** The fight again from the start: the fires out, the grass and the trees back, the dragon tuned as it was */
export const dragonReset = defineCommand('showcase.dragonReset', {}, (world) => {
	const tuning = tuningOf(world)
	for (const unit of [...world.units.values()]) if (unit.alive) world.kill(unit, undefined, false, 'removed')
	stopFire(world, GRASS)
	regrow(world, GRASS, { kind: 'rect', x: 0, z: 0, width: world.terrain.width, depth: world.terrain.depth })
	arena(world, tuning)
})

/** What the dragon's fight adds to the game: its units, its abilities and their effects, its tuning, its brain, its commands */
export function dragonRules(game: Game<any>): void {
	for (const unit of dragonUnits) game.unit(unit)
	for (const buff of dragonBuffs) game.buff(buff)
	for (const ability of dragonAbilities) game.ability(ability)
	for (const effect of dragonEffects) game.effect(effect)
	game.component(dragonTuning)
	game.brain(dragonBrain)
	for (const command of [tuneDragon, dragonCharge, dragonReset]) game.command(command)
}

/** The example's entry in the list */
export const dragonExample: ExampleDef = {
	id: 'showcase-dragon',
	category: 'showcase',
	title: 'The Black Dragon: a boss with a brain of its own',
	summary:
		'A party against a dragon the computer plays: it keeps its distance and shoots fire that spreads, calls a brood, burns the ground, carries one of you off and throws you back with its wings. Switch each part of its play on and off, and tune it, as it fights.',
	tags: ['boss', 'dragon', 'ai', 'computer player', 'brain', 'defineBrain', 'kiting', 'abilities', 'summon', 'fire', 'tuning', 'toggles'],
	map: () => exampleField({ name: 'Black Dragon', size: SIZE, players: 2 }),
	start: (world) => arena(world),
	source: [
		'examples/showcase/dragon/index.ts',
		'examples/showcase/dragon/brain.ts',
		'examples/showcase/dragon/tuning.ts',
		'examples/showcase/dragon/abilities.ts',
		'examples/showcase/dragon/effects.ts',
		'examples/showcase/dragon/units.ts',
		'examples/showcase/dragon/looks.ts',
		'examples/showcase/dragon/poses.ts'
	]
}
