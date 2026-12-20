/**
 * The Oathbound, on the rules' side: a party of five against Sir Aldric, a paladin of sword and shield, in a misty glade
 * below a walled city (`./map.ts`). Every one of them is a character of Mixamo's, with its own clips (`./looks.ts`).
 *
 * He blocks what comes at his front, gives ground shield up when crowded, rushes the backline, leaps onto crowds,
 * spins, roars, burns the ground round him, and once, struck down, falls, his spirit rises and he rises again as the
 * sky clears (Guardian Protector, `./abilities.ts`, `./feats.ts`). The party plays itself (`./brain.ts`) until the
 * player takes it over; the swordsman among it fights in two stances, each a form of his (`morph`)
 */
import { bool, defineCommand, type Game, regrow, stopFire, type World } from '@v12-engine/engine'
import { ENEMY, PLAYER } from '../../common/units'
import type { ExampleDef } from '../../define'
import { GRASS } from '../../nature/grass'
import { plant } from '../../nature/land'
import { paladinBuffs, paladinFightAbilities } from './abilities'
import { paladinBrain, partyBrain } from './brain'
import { paladinFeats } from './feats'
import { ARENA, burningWood, PALADIN_START, PARTY_START, paladinMap } from './map'
import { DUSK } from './sky'
import { defaultTuning, paladinOf, type PaladinTuning, paladinTuning, tunePaladin } from './tuning'
import { PALADIN_UNIT, PARTY, paladinUnits } from './units'

/** North, the way the party faces the Paladin; south, the way he faces them */
const NORTH = 0
const SOUTH = Math.PI

/** The party in a line across before the Paladin, a step apart */
function partyUp(world: World): void {
	PARTY.forEach((type, i) =>
		world.spawn(type.id, { at: { x: PARTY_START.x + (i - (PARTY.length - 1) / 2) * 2.2, z: PARTY_START.z }, owner: PLAYER, facing: NORTH })
	)
}

/** The fight laid out: the burning wood round the glade, the party, the Paladin tuned as given, both brains seated */
function arena(world: World, tuning: PaladinTuning = defaultTuning()): void {
	plant(world, burningWood(paladinMap()))
	partyUp(world)
	world.spawn(PALADIN_UNIT.showcasePaladin, { at: PALADIN_START, owner: ENEMY, facing: SOUTH }).set(paladinTuning, tuning)
	if (!world.computers.get(ENEMY)) world.computers.seat(ENEMY, { brain: paladinBrain, enemyBases: [PARTY_START] })
	// the party waits on the charge (or on the player's orders)
	if (!world.computers.get(PLAYER)) world.computers.seat(PLAYER, { brain: partyBrain, enemyBases: [PALADIN_START] })
	world.computers.pause(PLAYER)
}

/** The party sent at the Paladin, fighting their way: their brain plays them from here, where it is to */
export const paladinCharge = defineCommand('showcase.paladinCharge', { played: bool }, (world, _player, { played }) => {
	if (played) world.computers.resume(PLAYER)
	const party = [...world.units.values()].filter((unit) => unit.alive && unit.owner === PLAYER)
	if (party.length)
		world.issue({ type: 'order', player: PLAYER, entities: party.map((unit) => unit.id), order: { type: 'attackMove', point: ARENA } })
})

/** Whether the party plays itself, or waits on the player's orders */
export const partyPlays = defineCommand('showcase.partyPlays', { on: bool }, (world, _player, { on }) => {
	if (on) world.computers.resume(PLAYER)
	else world.computers.pause(PLAYER)
})

/** The fight again from the start: the fires out, the grass back, the sky at dusk, the Paladin tuned as he was */
export const paladinReset = defineCommand('showcase.paladinReset', {}, (world) => {
	const tuning = paladinOf(world)?.get(paladinTuning) ?? defaultTuning()
	for (const unit of [...world.units.values()]) if (unit.alive) world.kill(unit, undefined, false, 'removed')
	stopFire(world, GRASS)
	regrow(world, GRASS, { kind: 'rect', x: 0, z: 0, width: world.terrain.width, depth: world.terrain.depth })
	world.setEnvironment(DUSK, { over: 1 })
	arena(world, tuning)
})

/** What the fight adds to the game: its units, abilities and buffs, what it does in code, its tuning, brains and commands */
export function paladinRules(game: Game<any>): void {
	for (const unit of paladinUnits) game.unit(unit)
	for (const buff of paladinBuffs) game.buff(buff)
	for (const ability of paladinFightAbilities) game.ability(ability)
	paladinFeats(game)
	game.component(paladinTuning)
	game.brain(paladinBrain)
	game.brain(partyBrain)
	for (const command of [tunePaladin, paladinCharge, partyPlays, paladinReset]) game.command(command)
}

/** The example's entry in the list */
export const paladinExample: ExampleDef = {
	id: 'showcase-paladin',
	category: 'showcase',
	title: 'The Oathbound: a paladin who falls and rises',
	summary:
		'Five against a paladin of sword and shield in a misty glade below a walled city: he blocks, charges, leaps, spins and burns the ground, and once struck down his spirit rises and he rises again as the sky clears. The party plays itself, or lead it; the swordsman fights in a defensive or an aggressive stance.',
	tags: ['boss', 'paladin', 'mixamo', 'animation', 'block', 'stance', 'resurrect', 'ghost', 'ai', 'brain', 'fire', 'city', 'scene'],
	map: () => paladinMap(),
	start: (world) => arena(world),
	reveal: true,
	source: [
		'examples/showcase/paladin/index.ts',
		'examples/showcase/paladin/abilities.ts',
		'examples/showcase/paladin/feats.ts',
		'examples/showcase/paladin/brain.ts',
		'examples/showcase/paladin/tuning.ts',
		'examples/showcase/paladin/units.ts',
		'examples/showcase/paladin/map.ts',
		'examples/showcase/paladin/sky.ts',
		'examples/showcase/paladin/looks.ts'
	]
}
