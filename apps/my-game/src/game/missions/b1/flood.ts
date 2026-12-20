import {
	abilityCast,
	areaShapeOf,
	cellsIn,
	cinematic,
	cinematicEnded,
	defineComponent,
	defineListener,
	defineObjective,
	defineSequence,
	defineTimer,
	entityDied,
	inShape,
	playCinematic,
	stance,
	talk,
	wait,
	waitUntil,
	type World
} from '@v12-engine/engine'
import { ALLY, CINE, CORVANE, ENEMY, MSG, OBJ, PLAYER, SPEAKER, UNIT } from '../../../ids'
import type { WardenData } from '../../carry'
import { rate, starsFor } from '../../rating'
import { atDifficulty } from '../../difficulty'
import { underTheHand } from '../../systems/allied'
import { missionBrain } from '@v12-engine/engine/ai'
import { drift, homeGuard } from '../../ai/harrow'
import { cowDrowned, swear } from '../../systems/herd'
import { spare, writeNames } from '../../systems/ledger'
import { addTideRegion, floodCells, setTide, tide } from '../../systems/tide'
import { killAs } from '../../systems/hows'
import { formSquare } from '../../units/corvane'

/*
 * I.7 The Caul in Flood (`campaign.md` Part 4; `book-one.md` §10): the first mission with two peoples under one hand,
 * and the one the Water Compact comes out of. The river rises a band an hour; the Reach's dyke breaches three times from
 * the inside (Dredgers or Sera mend it, or the fields flood, and in the end the Hearth-hall); Clan Harrow's people are the
 * player's to order for the day (their chief's abilities his own), their herd and their children to be got across the
 * one bridge and up to the tor before the water takes it in the fourth hour. In the second hour the clerk closes the
 * bridge by writ with ten legionaries who will not fight and will not move, unless Tomas shoves them or Edrin argues
 * three times. In the third, Redhand's riders come to the high ground on the east bank, dry, to watch. Nobody of either
 * people should drown
 */

/** The names the mission reads on its map (`campaign.md`, I.7's _Engine notes_) */
export const FLOOD_NAMES = [
	'hummock',
	'hearth',
	'hall',
	'reachFields',
	'breach1',
	'breach2',
	'breach3',
	'kraal',
	'tor',
	'beacon',
	'bridge',
	'bridgeDeck',
	'clerk',
	'legion',
	'herd',
	'boats',
	'brannoc',
	'eastBank',
	'floodH1',
	'floodH2',
	'floodH3',
	'floodH4',
	'headlandRoad',
	'tarin',
	'mael',
	'edrin',
	'sera',
	'anneth',
	'tomas'
] as const

const BANDS = ['floodH1', 'floodH2', 'floodH3', 'floodH4']
const BREACHES = ['breach1', 'breach2', 'breach3']

export const saveTheReach = defineObjective({ id: OBJ['warden.b1.flood.reach'], text: MSG['b1.flood.obj.reach'] })
export const saveTheKraal = defineObjective({ id: OBJ['warden.b1.flood.kraal'], text: MSG['b1.flood.obj.kraal'] })
export const holdTheBridge = defineObjective({ id: OBJ['warden.b1.flood.bridge'], text: MSG['b1.flood.obj.bridge'] })
export const nobodyDrowns = defineObjective({ id: OBJ['warden.b1.flood.drowned'], text: MSG['b1.flood.obj.drowned'], required: false })

/** The numbers of the mission */
export const FLOOD = {
	/** An hour of the flood, in seconds of play (six minutes on Ledger) */
	hour: 8 * 60,
	ledgerHour: 6 * 60,
	/** When each breach opens, in hours: half past the first, the second, the third */
	breaches: [0.5, 1.5, 2.5],
	/** Seconds a breach left open before the water is in the Hearth-hall */
	breachHolds: 150,
	/** The clerk's legion, and how long an argument is */
	legion: 10,
	argue: 60,
	/** The herd and the children that must be on the tor */
	cattle: 20,
	children: 6,
	/** Redhand's riders on the east bank, from the third hour to most of the way through it */
	riders: 40
}

/** What the mission keeps */
export interface FloodState {
	hour: number
	started: number
	band: number
	breaches: { name: string; at: number; open: boolean; since?: number }[]
	said: string[]
	clerk?: number
	legion: number[]
	blocked: boolean
	argued: number
	arguing?: number
	shoved: boolean
	bridgeDown: boolean
	riders: number[]
	drowned: number
	hallFlooded: boolean
	over: boolean
	argue: boolean
	/** The hour the bridge goes: the fourth (the third on Ledger) */
	bridgeAt: number
}

export const floodState = defineComponent<FloodState>({ id: 'warden.b1.flood', default: () => ({
		hour: FLOOD.hour,
		started: 0,
		band: 0,
		breaches: [],
		said: [],
		legion: [],
		blocked: false,
		argued: 0,
		shoved: false,
		bridgeDown: false,
		riders: [],
		drowned: 0,
		hallFlooded: false,
		over: false,
		argue: true,
		bridgeAt: 3
	}) })

const stateOf = (world: World) => world.state(floodState)
const change = (world: World, to: Partial<FloodState>) => world.setState(floodState, { ...stateOf(world), ...to })
const open = (world: World, id: string) => world.objectives.has(PLAYER, id) && world.objectives.get(PLAYER, id).status === 'open'
const say = (world: World, speaker: string, text: string, seconds = 4) => world.dialog.say(PLAYER, { speaker, text, seconds })

function once(world: World, what: string): boolean {
	const { said } = stateOf(world)
	if (said.includes(what)) return false
	change(world, { said: [...said, what] })
	return true
}

/** The hours gone of the flood */
const hours = (world: World) => (world.time - stateOf(world).started) / stateOf(world).hour

/** Whether a point is in a region of the map */
const within = (world: World, name: string, at: { x: number; z: number }) => {
	const shape = areaShapeOf({ region: name }, world.map.regions)
	return !!shape && inShape(shape, at)
}

/** What of a type of Harrow's stands on the tor */
const onTheTor = (world: World, type: string) =>
	[...world.index.ownedBy(ALLY)].filter((each) => each.alive && each.def.id === type && within(world, 'tor', each.pos)).length

/** The dyke's pieces at a breach's point */
const dykeAt = (world: World, name: string) => {
	const at = world.map.point(name)
	return [...world.units.values()].filter(
		(each) => each.alive && each.def.id === UNIT.dyke && Math.abs(each.pos.x - at.x) < 0.6 && Math.abs(each.pos.z - at.z) < 1.6
	)
}

// ---- the river

/** The flood's clock, every second: the bands rise, the breaches open, an open breach floods the fields and in time the hall */
export const floodClock = defineTimer<object>({ id: 'warden.b1.flood.clock', run: (world) => {
	const state = stateOf(world)
	if (state.over) return
	const gone = hours(world)
	// a band an hour: the water takes it, and who stands there is pushed to dry ground
	if (state.band < BANDS.length && gone >= state.band) {
		setTide(world, BANDS[state.band], true)
		change(world, { band: state.band + 1 })
		if (state.band === 2 && once(world, 'riders')) world.sequences.start(redhandWatches)
	}
	// the breaches, as their hour comes
	const breaches = state.breaches.map((breach) => {
		if (!breach.open && breach.since === undefined && gone >= breach.at) {
			for (const piece of dykeAt(world, breach.name)) world.kill(piece, undefined, false, 'breached')
			world.message(PLAYER, MSG['b1.flood.breach'], 'info')
			if (once(world, 'breachHint')) world.hint(PLAYER, MSG['b1.flood.hint.breach'], { seconds: 12 })
			return { ...breach, open: true, since: world.time }
		}
		// mended: a dyke stands at it again
		if (breach.open && dykeAt(world, breach.name).length) return { ...breach, open: false }
		return breach
	})
	change(world, { breaches })
	const openNow = breaches.filter((breach) => breach.open)
	if (openNow.length) setTide(world, 'reachFields', true)
	if (openNow.some((breach) => world.time - (breach.since ?? world.time) >= FLOOD.breachHolds) && !stateOf(world).hallFlooded) {
		change(world, { hallFlooded: true })
		if (open(world, saveTheReach.id)) world.objectives.fail(PLAYER, saveTheReach.id, MSG['b1.flood.hallFlooded'])
	}
	// the bridge goes in the fourth hour
	if (!state.bridgeDown && gone >= state.bridgeAt) bridgeFalls(world)
	arguing(world)
} })

/** The bridge: who is on it pushed off, the deck under deep water, the arch gone */
function bridgeFalls(world: World): void {
	change(world, { bridgeDown: true })
	setTide(world, 'bridgeDeck', true)
	const shape = areaShapeOf({ region: 'bridgeDeck' }, world.map.regions)
	if (shape) floodCells(world, cellsIn(world.terrain, shape), 2)
	const arch = world.named('bridge')
	// it comes down crushed in the flood: rubble and dust on the screen (`look/units.ts`)
	if (arch) killAs(world, arch, 'crushed', 'flood')
	say(world, SPEAKER['warden.anneth'], MSG['b1.flood.bridgeFalls.1'], 3)
	if (open(world, holdTheBridge.id)) world.objectives.complete(PLAYER, holdTheBridge.id)
	// the legion, if it stood there still, gone up the road
	for (const id of stateOf(world).legion) {
		const each = world.get(id)
		if (each?.alive) world.kill(each, undefined, false, 'removed')
	}
}

// ---- the bridge closed by writ

/** The second hour: the clerk and ten legionaries close the bridge by writ */
const theWrit = defineSequence({ id: 'warden.b1.flood.writ', steps: [
	waitUntil((world) => hours(world) >= 1),
	(world) => {
		const at = world.map.point('legion')
		const clerk = world.spawn(UNIT.clerk, CORVANE, { x: at.x - 3, z: at.z })
		const legion = Array.from({ length: FLOOD.legion }, (_, i) =>
			world.spawn(UNIT.legionary, CORVANE, { x: at.x - 2 + (i % 5), z: at.z - 1 + Math.floor(i / 5) * 2 })
		)
		for (const each of legion) each.set(stance, 'noAttack')
		formSquare(world, legion, at, 4)
		change(world, { clerk: clerk.id, legion: legion.map((each) => each.id), blocked: true })
		world.hint(PLAYER, MSG['b1.flood.hint.clerk'], { seconds: 12 })
	},
	...talk(PLAYER, [
		{ speaker: SPEAKER['warden.clerk'], text: MSG['b1.flood.bridge.1'], seconds: 4 },
		{ speaker: SPEAKER['warden.tomas'], text: MSG['b1.flood.bridge.2'], seconds: 3 },
		{ speaker: SPEAKER['warden.clerk'], text: MSG['b1.flood.bridge.3'], seconds: 3 }
	])
] })

/** The legion steps off the bridge, shoved or argued off */
function standAside(world: World, shoved: boolean): void {
	if (!stateOf(world).blocked) return
	change(world, { blocked: false, ...(shoved && { shoved: true }) })
	const at = world.map.point('legion')
	const aside = { x: at.x - 18, z: at.z - 8 }
	const ids = [stateOf(world).clerk, ...stateOf(world).legion].filter((id): id is number => id !== undefined && !!world.get(id)?.alive)
	if (ids.length) world.issue({ type: 'order', player: CORVANE, entities: ids, order: { type: 'move', point: aside } })
}

/** Edrin at the clerk: a minute a time, and on the third the cattle are not in the writ */
function arguing(world: World): void {
	const state = stateOf(world)
	if (!state.blocked || !state.argue) return
	const clerk = world.get(state.clerk ?? -1)
	const edrin = world.named('edrin')
	if (!clerk?.alive || !edrin?.alive) return
	const near = Math.hypot(clerk.pos.x - edrin.pos.x, clerk.pos.z - edrin.pos.z) <= 4
	if (!near) {
		if (state.arguing !== undefined) change(world, { arguing: undefined })
		return
	}
	const since = state.arguing ?? world.time
	if (state.arguing === undefined) change(world, { arguing: since })
	if (world.time - since < FLOOD.argue) return
	const argued = state.argued + 1
	change(world, { argued, arguing: world.time })
	if (argued >= 3) {
		world.sequences.start(argueWords)
		standAside(world, false)
	}
}
const argueWords = defineSequence({ id: 'warden.b1.flood.argue', steps: [
	...talk(PLAYER, [
		{ speaker: SPEAKER['warden.edrin'], text: MSG['b1.flood.argue.1'], seconds: 4 },
		{ speaker: SPEAKER['warden.clerk'], text: MSG['b1.flood.argue.2'], seconds: 1.5 },
		{ speaker: SPEAKER['warden.edrin'], text: MSG['b1.flood.argue.3'], seconds: 4 }
	])
] })

/** Tomas's Boarding Charge at the legion: shoved into the shallows, no harm done */
const shoved = defineListener({
	id: 'warden.b1.flood.shoved',
	event: abilityCast,
	run(world, { caster, ability }) {
		if (ability.id !== 'boardingCharge' || caster.owner !== PLAYER || !stateOf(world).blocked) return
		const near = stateOf(world).legion.some((id) => {
			const each = world.get(id)
			return each?.alive && Math.hypot(each.pos.x - caster.pos.x, each.pos.z - caster.pos.z) < 12
		})
		if (near) standAside(world, true)
	}
})

/** The third hour: Redhand's forty on the east bank's high ground, dry, watching; gone before it ends */
const redhandWatches = defineSequence({ id: 'warden.b1.flood.redhand', steps: [
	(world) => {
		const at = world.map.point('brannoc')
		const riders = Array.from({ length: FLOOD.riders }, (_, i) =>
			world.spawn(i === 0 ? UNIT.brannoc : UNIT.oathRider, ENEMY, { x: at.x - 8 + (i % 8) * 2, z: at.z - 8 + Math.floor(i / 8) * 3 })
		)
		for (const each of riders) each.set(stance, 'noAttack')
		change(world, { riders: riders.map((each) => each.id) })
	},
	...talk(PLAYER, [
		{ speaker: SPEAKER['warden.tarin'], text: MSG['b1.flood.brannoc.1'], seconds: 3 },
		{ speaker: SPEAKER['warden.mael'], text: MSG['b1.flood.brannoc.2'], seconds: 2 },
		{ speaker: SPEAKER['warden.tarin'], text: MSG['b1.flood.brannoc.3'], seconds: 2 }
	]),
	waitUntil((world) => hours(world) >= 2.75),
	(world) => {
		for (const id of stateOf(world).riders) {
			const each = world.get(id)
			if (each?.alive) world.kill(each, undefined, false, 'removed')
		}
	}
] })

// ---- the start, and the end

const begin = defineSequence({ id: 'warden.b1.flood.begin', steps: [
	wait(0),
	cinematic(CINE['b1.flood.intro'], { to: PLAYER, hold: true, wait: 'ended' }),
	(world) => change(world, { started: world.time }),
	...talk(PLAYER, [{ speaker: SPEAKER['warden.sera'], text: MSG['b1.flood.start.1'], seconds: 5 }]),
	(world) => world.hint(PLAYER, MSG['b1.flood.allied.hint'], { seconds: 12 }),
	wait(20),
	(world) => world.hint(PLAYER, MSG['b1.flood.hint.herd'], { seconds: 12 })
] })

/** The herd and the children on the tor, the dyke whole, the bridge gone: Tarin's words, the outro, won */
const theTor = defineSequence({ id: 'warden.b1.flood.tor', steps: [
	waitUntil(
		(world) =>
			stateOf(world).bridgeDown &&
			onTheTor(world, UNIT.cow) >= FLOOD.cattle &&
			onTheTor(world, UNIT.child) >= FLOOD.children &&
			!stateOf(world).breaches.some((breach) => breach.open)
	),
	(world) => change(world, { over: true }),
	...talk(PLAYER, [
		{ speaker: SPEAKER['warden.tarin'], text: MSG['b1.flood.tor.1'], seconds: 4 },
		{ speaker: SPEAKER['warden.edrin'], text: MSG['b1.flood.tor.2'], seconds: 5 }
	]),
	(world) => {
		if (!stateOf(world).drowned && once(world, 'nobody')) say(world, SPEAKER['warden.edrin'], MSG['b1.flood.nobodyDrowned.1'], 4)
		// every Harrow life saved is spared, in the Ledger's count
		for (const each of world.index.ownedBy(ALLY)) if (each.alive && each.def.kind === 'unit' && each.def.id !== UNIT.cow) spare(world, each, 'letGo')
		playCinematic(world, CINE['b1.flood.outro'], { to: PLAYER, hold: true, params: { drowned: stateOf(world).drowned } })
	},
	waitUntil((world) => stateOf(world).said.includes('outroEnded')),
	(world) => {
		// three stars with nobody drowned, the bridge held to the fourth hour, the dyke whole
		const state = stateOf(world)
		rate(world, starsFor([state.drowned === 0, state.bridgeDown, !state.hallFlooded]))
		for (const objective of [saveTheReach, saveTheKraal, holdTheBridge])
			if (open(world, objective.id)) world.objectives.complete(PLAYER, objective.id)
		if (open(world, nobodyDrowns.id)) {
			if (stateOf(world).drowned) world.objectives.fail(PLAYER, nobodyDrowns.id)
			else world.objectives.complete(PLAYER, nobodyDrowns.id)
		}
	}
] })

/** One of either people dead in the flood: drowned, and written (Harrow's too) */
const drownedInTheFlood = defineListener({
	id: 'warden.b1.flood.drowned',
	event: entityDied,
	run(world, { entity }) {
		if (!world.objectives.has(PLAYER, saveTheReach.id) || stateOf(world).over) return
		if (entity.def.kind !== 'unit' || entity.def.id === UNIT.rowboat || (entity.owner !== PLAYER && entity.owner !== ALLY)) return
		if (entity.def.id === UNIT.cow) return
		change(world, { drowned: stateOf(world).drowned + 1 })
		if (entity.owner === ALLY) writeNames(world, 1, `${entity.def.name} of Harrow`)
		if (open(world, nobodyDrowns.id)) world.objectives.fail(PLAYER, nobodyDrowns.id)
	}
})

/** A cow in the water: the herder's cry, the first time */
const herdInWater = defineListener({
	id: 'warden.b1.flood.herdInWater',
	event: cowDrowned,
	run(world) {
		if (once(world, 'herd')) say(world, SPEAKER['warden.herder'], MSG['b1.flood.herd.1'], 4)
	}
})

/** The Hearth-hall gone: the Reach lost */
const hallLost = defineListener({
	id: 'warden.b1.flood.hallLost',
	event: entityDied,
	run(world, { entity }) {
		if (entity.def.id === UNIT.hall && entity.owner === PLAYER && open(world, saveTheReach.id))
			world.objectives.fail(PLAYER, saveTheReach.id, MSG['b1.flood.hallFlooded'])
	}
})

const outroOver = defineListener({
	id: 'warden.b1.flood.outroOver',
	event: cinematicEnded,
	run(world, { cinematic: id }) {
		if (id === CINE['b1.flood.outro']) once(world, 'outroEnded')
	}
})

export const floodSequences = [begin, theWrit, argueWords, redhandWatches, theTor]
export const floodListeners = [shoved, drownedInTheFlood, herdInWater, hallLost, outroOver]
export const floodTimers = [floodClock]
export const floodComponents = [floodState]

/**
 * Clan Harrow's computer (T42), for the units the player has not taken in hand: the spearmen and the riders keep the
 * kraal and fight what comes at it; the herders and the herd graze where they stand until someone drives them
 */
export const harrow = missionBrain({
	id: 'warden.b1.flood.harrow',
	modules: [
		homeGuard({ region: 'kraal', types: [UNIT.spearman, UNIT.horseArcher, UNIT.tarin], reach: 10 }),
		drift({ region: 'kraal', types: [UNIT.cow], every: 6, step: 2 })
	]
})
export const floodBrains = [harrow]

/** What The Caul in Flood carries on: those of either people the flood took, and whether Tomas shoved the clerk */
export function floodCarry(world: World): Pick<WardenData, 'flood' | 'clerkShoved'> {
	return { flood: { drowned: stateOf(world).drowned }, clerkShoved: stateOf(world).shoved }
}

/** Gives the mission: once, as the world is made (`fresh`); a game loaded from a save has it all already */
export function flood(world: World, fresh: boolean, difficulty?: string, _data: Partial<WardenData> = {}): void {
	if (!fresh) return
	const { objectives } = world
	objectives.add(PLAYER, saveTheReach)
	objectives.add(PLAYER, saveTheKraal)
	objectives.add(PLAYER, holdTheBridge)
	objectives.add(PLAYER, nobodyDrowns)

	// Clan Harrow under the player's hand for the day; Corvane nobody's enemy; Redhand only watches
	underTheHand(world, ALLY, PLAYER)
	world.computers.seat(ALLY, { brain: harrow })
	for (const player of [PLAYER, ALLY, ENEMY]) world.sides.setRelation(player, CORVANE, 'neutral')
	world.sides.setRelation(PLAYER, ENEMY, 'neutral')
	world.sides.setRelation(ALLY, ENEMY, 'neutral')
	const tarin = world.named('tarin')
	if (tarin)
		swear(
			[...world.index.ownedBy(ALLY)].filter((each) => each.def.id === UNIT.spearman || each.def.id === UNIT.horseArcher),
			tarin
		)

	// the river's bands, the Reach's fields behind the dyke (not the hummock: it stands out of any flood), the deck
	for (const band of [...BANDS, 'reachFields', 'bridgeDeck']) addTideRegion(world, band, 'flats')
	const regions = world.state(tide).regions
	const hummock = areaShapeOf({ region: 'hummock' }, world.map.regions)
	const kraal = areaShapeOf({ region: 'kraal' }, world.map.regions)
	const tor = areaShapeOf({ region: 'tor' }, world.map.regions)
	const { width } = world.terrain
	const dry = (cell: number) => {
		const at = { x: (cell % width) + 0.5, z: Math.floor(cell / width) + 0.5 }
		return [hummock, kraal, tor].some((shape) => shape && inShape(shape, at))
	}
	const trimmed = Object.fromEntries(
		Object.entries(regions).map(([name, region]) => [name, { ...region, cells: region.cells.filter((cell) => !dry(cell)) }])
	)
	world.setState(tide, { ...world.state(tide), regions: trimmed, seaLevel: 1.8 })

	const hour = atDifficulty(difficulty, { warden: FLOOD.hour, ledger: FLOOD.ledgerHour })
	change(world, {
		hour,
		breaches: BREACHES.map((name, i) => ({ name, at: FLOOD.breaches[i], open: false })),
		argue: difficulty !== 'ledger',
		bridgeAt: atDifficulty(difficulty, { warden: 3, ledger: 2 })
	})
	world.timers.every(1, floodClock, { data: {} })
	for (const sequence of [begin, theWrit, theTor]) world.sequences.start(sequence)
}
