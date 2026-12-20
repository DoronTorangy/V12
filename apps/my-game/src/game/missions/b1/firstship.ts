import {
	board,
	cinematic,
	defineComponent,
	defineHook,
	defineListener,
	defineObjective,
	defineSequence,
	defineTimer,
	talk,
	wait,
	waitUntil,
	type World
} from '@v12-engine/engine'
import { CINE, ENEMY, MSG, OBJ, PLAYER, SPEAKER, UNIT } from '../../../ids'
import type { WardenData } from '../../carry'
import { rate } from '../../rating'
import { atDifficulty } from '../../difficulty'
import {
	afloat,
	boat as boatsLoadKey,
	boatHoled,
	boatLanded,
	boats,
	drowned as drownedEvent,
	hole,
	loadBoat,
	loadOf,
	potLost,
	setBoats,
	takenUp
} from '../../systems/boats'
import { addTideRegion, setTide, tideChanged } from '../../systems/tide'

/*
 * I.1 The First Ship (`campaign.md` Part 4; `book-one.md` §10): the boats go in from the Patience over the Spire's
 * shoals to the flats, in a night storm, with the Hearth-pot in Edrin's boat. Twenty boats of twenty people each; the
 * storm pushes what does not row toward the shoals; the sea goes out across the mission, the shoals turning from water to
 * rock in order (the Ebb's first lesson); a boat on rock is holed, its people in the water for a boat beside them or
 * Edrin's swim. A boat that lands on the dunes is stood round by the riders, who do not shoot. Sixteen boats on the flats,
 * with the pot, win
 */

/** The names the mission reads on its map (`campaign.md`, I.1's _Engine notes_) */
export const FIRSTSHIP_NAMES = [
	'patience',
	'edrinBoat',
	'annethBoat',
	'tomasBoat',
	...Array.from({ length: 17 }, (_, i) => `boat${String(i + 1).padStart(2, '0')}`),
	'shoalA',
	'shoalB',
	'shoalC',
	'shoalD',
	'shoalE',
	'shoalF',
	'channel',
	'flats',
	'dunes',
	'rider',
	...Array.from({ length: 8 }, (_, i) => `torch${String(i + 1).padStart(2, '0')}`),
	'edrin',
	'anneth',
	'tomas',
	'halvan',
	'sera'
] as const

const SHOALS = ['shoalA', 'shoalB', 'shoalC', 'shoalD', 'shoalE', 'shoalF'] as const

export const bringTheBoats = defineObjective({ id: OBJ['warden.b1.firstship.boats'], text: MSG['b1.firstship.obj.boats'] })
export const landThePot = defineObjective({ id: OBJ['warden.b1.firstship.pot'], text: MSG['b1.firstship.obj.pot'] })
export const nobodyInTheWater = defineObjective({ id: OBJ['warden.b1.firstship.water'], text: MSG['b1.firstship.obj.water'], required: false })

/** The numbers of the mission */
export const FIRSTSHIP = {
	boats: 20,
	people: 20,
	/** Boats that must land */
	needed: 16,
	/** Every so many seconds the next shoal comes out of the sea: six across eighteen minutes */
	ebb: 180,
	drift: 0.3,
	torches: 8
}

/** What the mission keeps: the boats landed and where, what has been said, whether it is over */
export interface FirstshipState {
	landedBoats: number
	onTheDunes: number
	potLanded: boolean
	shoalsOut: number
	said: string[]
	over: boolean
	riders: number[]
}

export const firstshipState = defineComponent<FirstshipState>({ id: 'warden.b1.firstship', default: () => ({ landedBoats: 0, onTheDunes: 0, potLanded: false, shoalsOut: 0, said: [], over: false, riders: [] }) })

const stateOf = (world: World) => world.state(firstshipState)
const change = (world: World, to: Partial<FirstshipState>) => world.setState(firstshipState, { ...stateOf(world), ...to })
const say = (world: World, speaker: string, text: string, seconds = 5) => world.dialog.say(PLAYER, { speaker, text, seconds })

/** Says something once in the mission: true the first time */
function once(world: World, what: string): boolean {
	const { said } = stateOf(world)
	if (said.includes(what)) return false
	change(world, { said: [...said, what] })
	return true
}

/** The boats that can still land: afloat with people or the pot */
const stillToLand = (world: World) => afloat(world).filter((each) => loadOf(each).people > 0 || loadOf(each).pot).length

// ---- the sequences

/** The intro, then Anneth's first word, and the drift's hint */
const begin = defineSequence({ id: 'warden.b1.firstship.begin', steps: [
	wait(0),
	cinematic(CINE['b1.firstship.intro'], { to: PLAYER, hold: true, wait: 'ended' }),
	wait(0.5),
	...talk(PLAYER, [{ speaker: SPEAKER['warden.anneth'], text: MSG['b1.firstship.start.1'], seconds: 4 }]),
	(world) => world.hint(PLAYER, MSG['b1.firstship.hint.drift'], { seconds: 12 }),
	wait(25),
	...talk(PLAYER, [{ speaker: SPEAKER['warden.halvan'], text: MSG['b1.firstship.pot.1'], seconds: 6 }]),
	wait(60),
	...talk(PLAYER, [
		{ speaker: SPEAKER['warden.tomas'], text: MSG['b1.firstship.riders.1'], seconds: 4 },
		{ speaker: SPEAKER['warden.edrin'], text: MSG['b1.firstship.riders.2'], seconds: 5 }
	])
] })

/** The end: enough boats in, the pot ashore; Edrin counts; the outro; won */
const theEnd = defineSequence({ id: 'warden.b1.firstship.end', steps: [
	waitUntil((world) => {
		const state = stateOf(world)
		// the pot ashore, enough boats in, and none still out with people in it
		return state.potLanded && state.landedBoats >= FIRSTSHIP.needed && stillToLand(world) === 0
	}),
	(world) => change(world, { over: true }),
	...talk(PLAYER, [
		{ speaker: SPEAKER['warden.edrin'], text: MSG['b1.firstship.last.1'], seconds: 5 },
		{ speaker: SPEAKER['warden.tomas'], text: MSG['b1.firstship.last.2'], seconds: 3 },
		{ speaker: SPEAKER['warden.edrin'], text: MSG['b1.firstship.last.3'], seconds: 3 }
	]),
	cinematic(CINE['b1.firstship.outro'], { to: PLAYER, hold: true, wait: 'ended' }),
	(world) => {
		const { objectives } = world
		const water = world.state(boats)
		if (objectives.get(PLAYER, nobodyInTheWater.id).status === 'open') {
			if (!water.water.length && !water.drowned) objectives.complete(PLAYER, nobodyInTheWater.id)
			else objectives.fail(PLAYER, nobodyInTheWater.id)
		}
		// three stars with all twenty boats in and nobody lost
		const { landedBoats } = stateOf(world)
		rate(world, landedBoats >= FIRSTSHIP.boats && !water.drowned ? 3 : landedBoats >= FIRSTSHIP.boats - 2 ? 2 : 1)
		objectives.complete(PLAYER, landThePot.id)
		objectives.complete(PLAYER, bringTheBoats.id)
	}
] })

// ---- the listeners

/** A boat in: counted; on the dunes, the riders come down and stand round it; the first on the flats is Sera's */
const boatIn = defineListener({
	id: 'warden.b1.firstship.boatIn',
	event: boatLanded,
	run(world, { boat, region }) {
		if (!world.objectives.has(PLAYER, bringTheBoats.id)) return
		const state = stateOf(world)
		const entity = world.get(boat)
		const potLanded = state.potLanded || (!!entity && loadOf(entity).pot)
		if (entity && loadOf(entity).pot) entity.set(boatsLoadKey, { ...loadOf(entity), pot: false })
		change(world, { landedBoats: state.landedBoats + 1, potLanded, ...(region === 'dunes' && { onTheDunes: state.onTheDunes + 1 }) })
		world.objectives.progress(PLAYER, bringTheBoats.id, Math.min(stateOf(world).landedBoats, FIRSTSHIP.needed))
		if (region === 'flats' && once(world, 'flats')) say(world, SPEAKER['warden.sera'], MSG['b1.firstship.flats.1'], 4)
		if (region === 'dunes' && entity) surround(world, entity.pos)
	}
})

/** The riders come down off the dunes and stand round a boat that landed under their torches: they do not shoot */
function surround(world: World, at: { x: number; z: number }): void {
	const riders = stateOf(world)
		.riders.map((id) => world.get(id))
		.filter((each) => each?.alive)
	riders.slice(0, 6).forEach((rider, i) => {
		const turn = (i / 6) * Math.PI * 2
		const point = { x: at.x + Math.cos(turn) * 5, z: at.z + 3 + Math.abs(Math.sin(turn)) * 4 }
		world.issue({ type: 'order', player: ENEMY, entities: [rider!.id], order: { type: 'move', point } })
	})
}

/** A boat holed: Tomas's cry the first time, and its hint; the pot's boat holed with none beside it fails the mission */
const boatDown = defineListener({
	id: 'warden.b1.firstship.boatDown',
	event: boatHoled,
	run(world) {
		if (!world.objectives.has(PLAYER, bringTheBoats.id)) return
		if (once(world, 'holed')) {
			say(world, SPEAKER['warden.tomas'], MSG['b1.firstship.holed.1'], 4)
			world.hint(PLAYER, MSG['b1.firstship.hint.holed'], { seconds: 12 })
		}
		const left = stateOf(world).landedBoats + stillToLand(world)
		if (left < FIRSTSHIP.needed && world.objectives.get(PLAYER, bringTheBoats.id).status === 'open') world.objectives.fail(PLAYER, bringTheBoats.id)
	}
})

/** The pot in the sea: the mission lost (Retry from the bar) */
const potInTheSea = defineListener({
	id: 'warden.b1.firstship.potInTheSea',
	event: potLost,
	run(world) {
		if (world.objectives.has(PLAYER, landThePot.id) && world.objectives.get(PLAYER, landThePot.id).status === 'open')
			world.objectives.fail(PLAYER, landThePot.id, MSG['b1.firstship.potLost'])
	}
})

/** Someone taken up by Edrin's boat: his line the first time */
const edrinSwam = defineListener({
	id: 'warden.b1.firstship.edrinSwam',
	event: takenUp,
	run(world, { boat }) {
		const edrinsBoat = world.named('edrinBoat')
		if (edrinsBoat?.id === boat && once(world, 'swim')) say(world, SPEAKER['warden.edrin'], MSG['b1.firstship.swim.1'], 3)
	}
})

/** Someone drowned: the optional is lost */
const someoneDrowned = defineListener({
	id: 'warden.b1.firstship.someoneDrowned',
	event: drownedEvent,
	run(world) {
		if (world.objectives.has(PLAYER, nobodyInTheWater.id) && world.objectives.get(PLAYER, nobodyInTheWater.id).status === 'open')
			world.objectives.fail(PLAYER, nobodyInTheWater.id)
	}
})

/** A shoal out of the sea: Anneth's word the first time */
const shoalOut = defineListener({
	id: 'warden.b1.firstship.shoalOut',
	event: tideChanged,
	run(world, { region, high }) {
		if (high || !region.startsWith('shoal') || !world.objectives.has(PLAYER, bringTheBoats.id)) return
		if (once(world, 'shoal')) say(world, SPEAKER['warden.anneth'], MSG['b1.firstship.shoal.1'], 6)
	}
})

/** The sea goes out: the next shoal comes out of it, rock where it was water */
export const ebb = defineTimer<object>({ id: 'warden.b1.firstship.ebb', run: (world, _data, timer) => {
	const { shoalsOut } = stateOf(world)
	const next = SHOALS[shoalsOut]
	if (!next) {
		world.timers.cancel(timer.id)
		return
	}
	setTide(world, next, false)
	change(world, { shoalsOut: shoalsOut + 1 })
} })

/** The riders do not shoot, in this mission: the tension is the player's */
const ridersHold = defineHook({
	hook: 'canAttack',
	id: 'warden.b1.firstship.ridersHold',
	run(world, event) {
		if (!event.cancelled && event.attacker.owner === ENEMY && world.state(firstshipState).riders.includes(event.attacker.id)) event.cancelled = true
	}
})

export const firstshipSequences = [begin, theEnd]
export const firstshipListeners = [boatIn, boatDown, potInTheSea, edrinSwam, someoneDrowned, shoalOut]
export const firstshipTimers = [ebb]
export const firstshipComponents = [firstshipState]
export const firstshipHooks = [ridersHold]

/** What The First Ship carries on: the people landed, and those the sea took */
export function firstshipCarry(world: World): Pick<WardenData, 'landed' | 'drowned'> {
	const state = world.state(boats)
	return { landed: state.landed, drowned: state.drowned }
}

/** Gives the mission: once, as the world is made (`fresh`); a game loaded from a save has it all already */
export function firstship(world: World, fresh: boolean, difficulty?: string, _data: Partial<WardenData> = {}): void {
	if (!fresh) return
	const { objectives } = world
	objectives.add(PLAYER, bringTheBoats, { progress: { value: 0, max: FIRSTSHIP.needed } })
	objectives.add(PLAYER, landThePot)
	objectives.add(PLAYER, nobodyInTheWater)

	// the shoals as the map has them: under water, coming out one by one as the sea goes
	for (const shoal of SHOALS) addTideRegion(world, shoal, 'shoal')
	world.timers.every(atDifficulty(difficulty, { warden: FIRSTSHIP.ebb, ledger: 150 }), ebb, { data: {} })

	// the boats: twenty people each, the pot in Edrin's; the heroes and the elders down into theirs
	setBoats(world, {
		drift: atDifficulty(difficulty, { warden: FIRSTSHIP.drift, kinsman: 0.2, ledger: 0.5 }),
		landings: ['flats', 'dunes'],
		holdOn: atDifficulty(difficulty, { warden: 90, ledger: 60 })
	})
	const named = (name: string) => world.named(name)
	for (const name of ['edrinBoat', 'annethBoat', 'tomasBoat', ...Array.from({ length: 17 }, (_, i) => `boat${String(i + 1).padStart(2, '0')}`)]) {
		const each = named(name)
		if (each) loadBoat(each, FIRSTSHIP.people, name === 'edrinBoat')
	}
	const seats: [string, string][] = [
		['edrin', 'edrinBoat'],
		['halvan', 'edrinBoat'],
		['anneth', 'annethBoat'],
		['tomas', 'tomasBoat'],
		['sera', 'tomasBoat']
	]
	for (const [who, into] of seats) {
		const passenger = named(who)
		const boat = named(into)
		if (passenger && boat) board(world, passenger, boat)
	}
	// on Ledger, two boats start holed
	if (difficulty === 'ledger')
		for (const name of ['boat16', 'boat17']) {
			const each = named(name)
			if (each) hole(world, each)
		}

	// the riders' torches along the dunes, and the big man in the russet cloak among them
	const riders = Array.from({ length: FIRSTSHIP.torches }, (_, i) =>
		world.spawn(UNIT.horseArcher, ENEMY, world.map.point(`torch${String(i + 1).padStart(2, '0')}`))
	)
	riders.push(world.spawn(UNIT.horseArcher, ENEMY, world.map.point('rider')))
	change(world, { riders: riders.map((each) => each.id) })

	world.sequences.start(begin)
	world.sequences.start(theEnd)
}
