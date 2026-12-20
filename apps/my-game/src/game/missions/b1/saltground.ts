import {
	cinematic,
	cinematicChoice,
	constructionFinished,
	createItem,
	defineComponent,
	defineListener,
	defineObjective,
	defineSequence,
	defineTimer,
	entitySpawned,
	giveItem,
	MAP_NEUTRAL,
	talk,
	underConstruction,
	wait,
	waitUntil,
	type World
} from '@v12-engine/engine'
import { CINE, CORVANE, MSG, OBJ, PLAYER, RES, SPEAKER, TILE, UNIT } from '../../../ids'
import type { WardenData } from '../../carry'
import { rate, starsFor } from '../../rating'
import { atDifficulty } from '../../difficulty'
import { hearthsOf, keepHearth } from '../../systems/hearth'
import { fieldMade, fieldsStanding, paint } from '../../systems/terraform'
import { addTideRegion, ruinedByTide, scheduleTide, setRetreat, tide as tideStateKey, tideChanged } from '../../systems/tide'

/*
 * I.2 Salt Ground (`campaign.md` Part 4; `book-one.md` §10): the first base, with the tide as the teacher. The people
 * landed in I.1 come up onto the hummock; Halvan sets the Hearth down from the pot; the sea comes over the flats every
 * five minutes for a minute and a half and ruins what stands on the mud until a dyke holds it out; a Pump drains what
 * the dyke encloses to field; fields grow Grain. At the fifteenth minute Corvane's clerk comes down the Headland Road with
 * the writ's tax: paid, the season is harder; refused, a legion patrol tramples two fields at the next tide. Forty
 * fields and a Granary of 400 win, as the herds come onto the salt meadow past the dyke: I.3's hook
 */

/** The names the mission reads on its map (`campaign.md`, I.2's _Engine notes_, and the tide's bands) */
export const SALTGROUND_NAMES = [
	'hummock',
	'hearth',
	'reedBank',
	'shoalRubble',
	'river',
	'pumpSite',
	'headlandRoad',
	'clerk',
	'patrol',
	'saltMeadow',
	'cattle',
	'dykeLine',
	'flatsA',
	'flatsB',
	'flatsC',
	'fields',
	'people',
	'edrin',
	'anneth',
	'sera',
	'halvan'
] as const

// ---- what is asked

export const lightTheHearth = defineObjective({ id: OBJ['warden.b1.hearth'], text: MSG['b1.saltground.obj.hearth'] })
export const fortyFields = defineObjective({ id: OBJ['warden.b1.fields'], text: MSG['b1.saltground.obj.fields'] })
export const feedEveryone = defineObjective({ id: OBJ['warden.b1.feed'], text: MSG['b1.saltground.obj.feed'] })
export const theClerk = defineObjective({ id: OBJ['warden.b1.tax'], text: MSG['b1.saltground.obj.tax'], required: false })

/** The numbers of the mission, by difficulty where the design names them */
export const SALTGROUND = {
	/** The people of the first ship, when nothing was carried in */
	landed: 400,
	kinsmen: 40,
	kinswomen: 30,
	/** The homes that make the first houses in the Hearth's warmth */
	homes: 3,
	fields: 40,
	granary: 400,
	tide: { period: 300, flood: 90 },
	/** When the clerk comes down the road */
	clerkAt: 15 * 60,
	tax: 100,
	/** The fields the legion tramples, refused */
	trampled: 2
}

/** What the mission keeps: what it has said, what was chosen, how the clerk and the patrol stand */
export interface SaltgroundState {
	granary: number
	tax: number
	taxPaid?: boolean
	clerk?: number
	trample: boolean
	patrol: number[]
	trampled: number
	ruined: number
	said: string[]
	done: boolean
}

export const saltgroundState = defineComponent<SaltgroundState>({ id: 'warden.b1.saltground', default: () => ({ granary: SALTGROUND.granary, tax: SALTGROUND.tax, trample: false, patrol: [], trampled: 0, ruined: 0, said: [], done: false }) })

const stateOf = (world: World) => world.state(saltgroundState)
const change = (world: World, to: Partial<SaltgroundState>) => world.setState(saltgroundState, { ...stateOf(world), ...to })

/** Says a line once in the mission: true the first time */
function once(world: World, what: string): boolean {
	const { said } = stateOf(world)
	if (said.includes(what)) return false
	change(world, { said: [...said, what] })
	return true
}

/** A line of the cast's, said to the player now */
const say = (world: World, speaker: string, text: string, seconds = 5) => world.dialog.say(PLAYER, { speaker, text, seconds })

const living = (world: World, type: string) =>
	[...world.units.values()].filter((each) => each.alive && each.def.id === type && each.owner === PLAYER)

// ---- what is checked as it goes

/** The first houses in the Hearth's warmth: the Hearth lit and three homes up */
function checkHomes(world: World): void {
	const { objectives } = world
	if (!objectives.has(PLAYER, lightTheHearth.id) || objectives.get(PLAYER, lightTheHearth.id).status !== 'open') return
	const homes = [...world.units.values()].filter(
		(each) => each.alive && each.owner === PLAYER && (each.def.id === UNIT.tent || each.def.id === UNIT.house) && !underConstruction(each)
	).length
	objectives.progress(PLAYER, lightTheHearth.id, Math.min(homes, SALTGROUND.homes))
	if (hearthsOf(world, PLAYER).length && homes >= SALTGROUND.homes) objectives.complete(PLAYER, lightTheHearth.id)
}

/** The Granary's store: the player's Grain, where a Granary stands */
const stored = (world: World) => (living(world, UNIT.granary).length ? (world.player(PLAYER).resources[RES.grain] ?? 0) : 0)

// ---- the sequences

/** The intro, the first word, and the Hearth's hint */
const begin = defineSequence({ id: 'warden.b1.saltground.begin', steps: [
	wait(0),
	cinematic(CINE['b1.saltground.intro'], { to: PLAYER, hold: true, wait: 'ended' }),
	wait(0.5),
	...talk(PLAYER, [{ speaker: SPEAKER['warden.halvan'], text: MSG['b1.saltground.hearth.1'], seconds: 6 }]),
	(world) => world.hint(PLAYER, MSG['b1.saltground.hint.hearth'], { seconds: 12 }),
	waitUntil((world) => hearthsOf(world, PLAYER).length > 0),
	wait(4),
	(world) => world.hint(PLAYER, MSG['b1.saltground.hint.tide'], { seconds: 12 })
] })

/** Anneth calls the first tide a minute before it comes; after it, the dyke's hint */
const firstFlood = defineSequence({ id: 'warden.b1.saltground.firstFlood', steps: [
	waitUntil((world) => {
		const { schedule } = world.state(tideStateKey)
		return !!schedule && schedule.next - world.time <= 60 && !schedule.high
	}),
	...talk(PLAYER, [{ speaker: SPEAKER['warden.anneth'], text: MSG['b1.saltground.firstFlood.1'], seconds: 6 }]),
	waitUntil((world) => !!world.state(tideStateKey).schedule?.high),
	wait(20),
	(world) => world.hint(PLAYER, MSG['b1.saltground.hint.dyke'], { seconds: 14 })
] })

/** The clerk down the Headland Road at the fifteenth minute, to the Hearth, and the writ's tax */
const clerkComes = defineSequence({ id: 'warden.b1.saltground.clerk', steps: [
	waitUntil((world) => world.time >= SALTGROUND.clerkAt),
	(world) => {
		const road = world.map.path('headlandRoad')
		const from = world.map.point('clerk')
		const clerk = world.spawn(UNIT.clerk, CORVANE, from)
		change(world, { clerk: clerk.id })
		const [hearth] = hearthsOf(world, PLAYER)
		const to = hearth ? { x: hearth.pos.x - 3, z: hearth.pos.z + 3 } : world.map.point('hearth')
		const points = [...(road?.points ?? []), to]
		points.forEach((point, i) => clerk.order('move', point, { queue: i > 0 }))
		world.hint(PLAYER, MSG['b1.saltground.hint.clerk'], { seconds: 12 })
	},
	waitUntil((world) => {
		const clerk = world.get(stateOf(world).clerk ?? -1)
		if (!clerk?.alive) return true
		const [hearth] = hearthsOf(world, PLAYER)
		const to = hearth?.pos ?? world.map.point('hearth')
		return Math.hypot(clerk.pos.x - to.x, clerk.pos.z - to.z) <= 6
	}),
	cinematic(CINE['b1.saltground.clerk'], { to: PLAYER, hold: true, wait: 'ended' }),
	(world) => {
		// a screen that ended it with no answer (skipped): the writ is refused, as a man who walks off refuses it
		if (stateOf(world).taxPaid === undefined) chooseTax(world, false)
	},
	(world) => {
		const clerk = world.get(stateOf(world).clerk ?? -1)
		if (!clerk?.alive) return
		const from = world.map.point('clerk')
		clerk.order('move', from)
	}
] })

/** The tax paid or refused: the Granary must hold the tenth too, or the legion tramples the fields at the next tide */
function chooseTax(world: World, pay: boolean): void {
	if (stateOf(world).taxPaid !== undefined) return
	const { tax } = stateOf(world)
	change(world, { taxPaid: pay, ...(pay ? { granary: stateOf(world).granary + tax } : { trample: true }) })
	world.objectives.complete(PLAYER, theClerk.id)
	if (!pay) say(world, SPEAKER['warden.clerk'], MSG['b1.saltground.taxRefused.1'], 3)
}

/** The answer in the clerk's cinematic */
const taxChosen = defineListener({
	id: 'warden.b1.saltground.taxChosen',
	event: cinematicChoice,
	run(world, { cinematic: id, question, choice }) {
		if (id !== CINE['b1.saltground.clerk'] || question !== 'tax') return
		chooseTax(world, choice === 'pay')
	}
})

/** The end: forty fields and the Granary full; the herds come onto the meadow; the outro; won */
const theEnd = defineSequence({ id: 'warden.b1.saltground.end', steps: [
	waitUntil((world) => fieldsStanding(world).length >= SALTGROUND.fields && stored(world) >= stateOf(world).granary),
	(world) => {
		change(world, { done: true })
		const meadow = world.map.point('cattle')
		for (let i = 0; i < 24; i++) world.spawn(UNIT.cow, MAP_NEUTRAL, { x: meadow.x + (i % 6) * 2 - 5, z: meadow.z + Math.floor(i / 6) * 2.5 - 4 })
		for (let i = 0; i < 3; i++) world.spawn(UNIT.herder, MAP_NEUTRAL, { x: meadow.x - 7 + i * 7, z: meadow.z + 7 })
		world.objectives.complete(PLAYER, fortyFields.id)
		world.objectives.progress(PLAYER, fortyFields.id, SALTGROUND.fields)
	},
	...talk(PLAYER, [
		{ speaker: SPEAKER['warden.anneth'], text: MSG['b1.saltground.cattle.1'], seconds: 6 },
		{ speaker: SPEAKER['warden.edrin'], text: MSG['b1.saltground.cattle.2'], seconds: 4 }
	]),
	cinematic(CINE['b1.saltground.outro'], { to: PLAYER, hold: true, wait: 'ended' }),
	(world) => {
		const { objectives } = world
		if (objectives.get(PLAYER, lightTheHearth.id).status === 'open') objectives.complete(PLAYER, lightTheHearth.id)
		if (objectives.get(PLAYER, theClerk.id).status === 'open') objectives.complete(PLAYER, theClerk.id)
		if (objectives.has(PLAYER, 'warden.hearth') && objectives.get(PLAYER, 'warden.hearth').status === 'open')
			objectives.complete(PLAYER, 'warden.hearth')
		// three stars with nothing ruined and the Granary full by the eighth tide
		rate(world, starsFor([stateOf(world).ruined === 0, world.time <= 8 * SALTGROUND.tide.period]))
		objectives.complete(PLAYER, feedEveryone.id)
	}
] })

// ---- the listeners

/** A field up: counted; the first is Sera's, with the field's hint */
const fieldUp = defineListener({
	id: 'warden.b1.saltground.fieldUp',
	event: fieldMade,
	run(world) {
		if (!world.objectives.has(PLAYER, fortyFields.id) || stateOf(world).done) return
		world.objectives.progress(PLAYER, fortyFields.id, Math.min(fieldsStanding(world).length, SALTGROUND.fields))
		if (!once(world, 'firstField')) return
		say(world, SPEAKER['warden.sera'], MSG['b1.saltground.firstField.1'], 6)
		world.hint(PLAYER, MSG['b1.saltground.hint.field'], { seconds: 12 })
	}
})

/** Something of the player's ruined by the sea: counted; the first is Sera's */
const seaRuined = defineListener({
	id: 'warden.b1.saltground.seaRuined',
	event: ruinedByTide,
	run(world, { owner }) {
		if (owner !== PLAYER || !world.objectives.has(PLAYER, fortyFields.id)) return
		change(world, { ruined: stateOf(world).ruined + 1 })
		if (once(world, 'ruined')) say(world, SPEAKER['warden.sera'], MSG['b1.saltground.ruined.1'], 4)
	}
})

/** A building finished: the homes counted; the first dyke brings the Pump's hint */
const built = defineListener({
	id: 'warden.b1.saltground.built',
	event: constructionFinished,
	run(world, entity) {
		if (entity.owner !== PLAYER || !world.objectives.has(PLAYER, lightTheHearth.id)) return
		if (entity.def.id === UNIT.dyke && once(world, 'pumpHint')) world.hint(PLAYER, MSG['b1.saltground.hint.pump'], { seconds: 12 })
		checkHomes(world)
	}
})

/** The Hearth lit: the homes checked */
const hearthLit = defineListener({
	id: 'warden.b1.saltground.hearthLit',
	event: entitySpawned,
	run(world, entity) {
		if (entity.def.id === UNIT.hearth && entity.owner === PLAYER) checkHomes(world)
	}
})

/** The tide in, with the writ refused: the legion's patrol rides down through the fields */
const patrolRides = defineListener({
	id: 'warden.b1.saltground.patrolRides',
	event: tideChanged,
	run(world, { high }) {
		const state = stateOf(world)
		if (!high || !state.trample || state.patrol.length) return
		const path = world.map.path('patrol')
		if (!path) return
		const [from] = path.points
		const patrol = [0, 1, 2, 3].map((i) => world.spawn(UNIT.legionary, CORVANE, { x: from.x + (i % 2) * 1.5, z: from.z + Math.floor(i / 2) * 1.5 }))
		change(world, { trample: false, patrol: patrol.map((each) => each.id) })
		path.points.forEach((point, i) =>
			world.issue({ type: 'order', player: CORVANE, entities: patrol.map((each) => each.id), order: { type: 'move', point }, queue: i > 0 })
		)
		world.timers.every(1, trampling, { data: {} })
	}
})

/** The patrol on the fields: a field under a legionary's feet trampled back to wet earth, two at the most; gone at the road's end */
export const trampling = defineTimer<object>({ id: 'warden.b1.saltground.trampling', run: (world, _data, timer) => {
	const state = stateOf(world)
	const patrol = state.patrol.map((id) => world.get(id)).filter((each) => each?.alive)
	const path = world.map.path('patrol')
	const end = path?.points[path.points.length - 1]
	if (!patrol.length || !end) {
		world.timers.cancel(timer.id)
		return
	}
	for (const legionary of patrol) {
		if (stateOf(world).trampled >= SALTGROUND.trampled) break
		const field = fieldsStanding(world).find((each) => Math.hypot(each.pos.x - legionary!.pos.x, each.pos.z - legionary!.pos.z) <= 2.5)
		if (!field) continue
		const { width } = world.terrain
		const x0 = Math.round(field.pos.x - 1)
		const z0 = Math.round(field.pos.z - 1)
		paint(world, [z0 * width + x0, z0 * width + x0 + 1, (z0 + 1) * width + x0, (z0 + 1) * width + x0 + 1], () => TILE.wetEarth)
		world.kill(field, undefined, false, 'trampled')
		change(world, { trampled: stateOf(world).trampled + 1 })
		if (once(world, 'noted')) say(world, SPEAKER['warden.sera'], MSG['b1.saltground.taxRefused.2'], 3)
	}
	if (patrol.every((each) => Math.hypot(each!.pos.x - end.x, each!.pos.z - end.z) < 4)) {
		for (const each of patrol) world.kill(each!, undefined, false, 'removed')
		change(world, { patrol: [] })
		world.timers.cancel(timer.id)
	}
} })

export const saltgroundSequences = [begin, firstFlood, clerkComes, theEnd]
export const saltgroundListeners = [taxChosen, fieldUp, seaRuined, built, hearthLit, patrolRides]
export const saltgroundTimers = [trampling]
export const saltgroundComponents = [saltgroundState]

// ---- the start

/** The people come up onto the hummock: Kinsmen, Kinswomen, and the rest as crowds of twenty */
function landThePeople(world: World, landed: number): void {
	const at = world.map.point('people')
	const kinsmen = Math.min(SALTGROUND.kinsmen, landed)
	const kinswomen = Math.min(SALTGROUND.kinswomen, landed - kinsmen)
	const crowds = Math.max(0, Math.round((landed - kinsmen - kinswomen) / 20))
	const ring = (i: number, radius: number, of: number) => ({
		x: at.x + Math.cos((i / of) * Math.PI * 2) * radius,
		z: at.z + Math.sin((i / of) * Math.PI * 2) * radius
	})
	for (let i = 0; i < kinsmen; i++) world.spawn(UNIT.kinsman, PLAYER, ring(i, 5 + (i % 3), kinsmen))
	for (let i = 0; i < kinswomen; i++) world.spawn(UNIT.kinswoman, PLAYER, ring(i + 0.5, 6.5 + (i % 2), kinswomen))
	for (let i = 0; i < crowds; i++) world.spawn(UNIT.civilian, PLAYER, ring(i, 2.5, Math.max(crowds, 1)))
}

/** Gives the mission: once, as the world is made (`fresh`); a game loaded from a save has it all already */
export function saltground(world: World, fresh: boolean, difficulty?: string, data: Partial<WardenData> = {}): void {
	if (!fresh) return
	const tax = atDifficulty(difficulty, { warden: SALTGROUND.tax, ledger: SALTGROUND.tax * 2 })
	world.setState(saltgroundState, { ...stateOf(world), tax })
	const { objectives } = world
	objectives.add(PLAYER, lightTheHearth, { progress: { value: 0, max: SALTGROUND.homes } })
	objectives.add(PLAYER, fortyFields, { progress: { value: 0, max: SALTGROUND.fields } })
	objectives.add(PLAYER, feedEveryone)
	objectives.add(PLAYER, theClerk)
	keepHearth(world, PLAYER)

	// Corvane's clerk and its patrol are no enemy to fight: the Protectorate governs by writ
	world.sides.setRelation(PLAYER, CORVANE, 'neutral')
	landThePeople(world, data.landed ?? SALTGROUND.landed)
	const halvan = world.named('halvan')
	if (halvan) giveItem(world, halvan, createItem(world, 'hearthPot'))

	// the tide over the flats, the Ebb's order from the highest band down
	for (const band of ['flatsA', 'flatsB', 'flatsC']) addTideRegion(world, band, 'flats')
	const period = atDifficulty(difficulty, { warden: SALTGROUND.tide.period, ledger: 240 })
	scheduleTide(world, { period, flood: SALTGROUND.tide.flood, regions: ['flatsA', 'flatsB', 'flatsC'], seaLevel: 1.05 })
	setRetreat(world, ['flatsA', 'flatsB', 'flatsC'])

	for (const sequence of [begin, firstFlood, clerkComes, theEnd]) world.sequences.start(sequence)
}

/** What Salt Ground carries on: whether the clerk was paid, and the fields made */
export function saltgroundCarry(world: World): Pick<WardenData, 'taxPaid' | 'fields'> {
	return { taxPaid: !!stateOf(world).taxPaid, fields: fieldsStanding(world).length }
}
