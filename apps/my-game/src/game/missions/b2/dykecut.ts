import {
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
	type Entity,
	playCinematic,
	talk,
	wait,
	waitUntil,
	type World
} from '@v12-engine/engine'
import { missionBrain } from '@v12-engine/engine/ai'
import { ALLY, CINE, ENEMY, MSG, OBJ, PLAYER, SPEAKER, TILE, UNIT } from '../../../ids'
import { cuttersBrain } from '../../ai/b2'
import { raids } from '../../ai/raids'
import type { WardenData } from '../../carry'
import { atDifficulty } from '../../difficulty'
import { rate, starsFor } from '../../rating'
import { fieldsLost, openBreaches, setEnclosure } from '../../systems/breach'
import { keepHearth } from '../../systems/hearth'
import { tileAt } from '../../systems/terraform'
import { floodCalled, setFloodCall } from '../../systems/tide'

/*
 * II.4 The Dyke Cut (`campaign.md` Part 4, Book II; `book-two.md` §10): a night in Year 5. Redhand riders with picks
 * cut the great dyke east of the sluices (the intro) and, at six minutes, west by the old sluice; the sea comes through
 * each cut into the fields a field at a time (`breach.ts`) until a Dredger builds the piece again or Sera raises it. Caddoc's
 * forty stand on the dyke's top, his first fight. No more than forty fields may go under. Every while the riders draw
 * back onto the shoal's rock to rest their horses: Anneth's Flood-Call over the surf drowns those in it and strands those
 * on the shoal, so the player times it. At ten minutes Tarin's riders come from the kraal and drive Redhand off the east
 * end (the Compact's "a blow to one"); at dawn Brannoc rides off, and when the dyke is whole the outro is the stranded on
 * the shoal and Caddoc wanting to finish them
 */

/** The names the mission reads on its map (`campaign.md`, II.4's _Engine notes_) */
export const DYKECUT_NAMES = [
	'dyke',
	'fields',
	'surf',
	'shoal',
	'shoalTop',
	'sluices',
	'kraal',
	'riders',
	'brannoc',
	'tarinRiders',
	'away',
	'cut1',
	'cut2',
	'caddoc',
	'edrin',
	'anneth',
	'sera',
	'tomas'
] as const

export const holdTheCuts = defineObjective({ id: OBJ['warden.b2.dykecut.hold'], text: MSG['b2.dykecut.obj.hold'] })
export const fortyFields = defineObjective({ id: OBJ['warden.b2.dykecut.fields'], text: MSG['b2.dykecut.obj.fields'] })
export const driveThemOff = defineObjective({ id: OBJ['warden.b2.dykecut.drive'], text: MSG['b2.dykecut.obj.drive'] })

/** The numbers of the mission */
export const DYKECUT = {
	/** Riders with picks a cut, twelve on Ledger */
	riders: 8,
	ledgerRiders: 12,
	/** When the second cut is made; when Anneth speaks; when Tarin's riders come; dawn, when Brannoc rides off */
	cut2At: 360,
	annethAt: 180,
	tarinAt: 600,
	dawnAt: 840,
	/** How often the riders rest on the shoal, and for how long */
	rest: 70,
	resting: 20,
	/** The fields the sea may have; the riders the Reach may kill before it is slaughter */
	flooded: 40,
	slaughter: 12,
	/** A field every four seconds through a cut */
	every: 4,
	tarinRiders: 12,
	/** The fields behind the dyke, all told */
	of: 200
}

type Phase = 'night' | 'dawn' | 'outro' | 'over'

export interface DykecutState {
	active: boolean
	phase: Phase
	riders: number[]
	brannoc?: number
	tarin?: number
	cut2: boolean
	resting: boolean
	killed: number
	stranded: number
	drowned: number
	worst: number
	said: string[]
}

export const dykecutState = defineComponent<DykecutState>({ id: 'warden.b2.dykecut', default: () => ({ active: false, phase: 'night', riders: [], cut2: false, resting: false, killed: 0, stranded: 0, drowned: 0, worst: 0, said: [] }) })

const stateOf = (world: World) => world.state(dykecutState)
const change = (world: World, to: Partial<DykecutState>) => world.setState(dykecutState, { ...stateOf(world), ...to })
const open = (world: World, id: string) => world.objectives.has(PLAYER, id) && world.objectives.get(PLAYER, id).status === 'open'

function once(world: World, what: string): boolean {
	const { said } = stateOf(world)
	if (said.includes(what)) return false
	change(world, { said: [...said, what] })
	return true
}

/** The cells of field behind the dyke, and so how many of them a field is: the two hundred share the ground */
function fieldCells(world: World): number[] {
	const shape = areaShapeOf({ region: 'fields' }, world.map.regions)
	return shape ? cellsIn(world.terrain, shape).filter((cell) => tileAt(world, cell) === TILE.field) : []
}

/** The fields under water now: the part of the field ground the sea has, in fields of the two hundred */
export function fieldsFlooded(world: World): number {
	const cells = fieldCells(world)
	if (!cells.length) return 0
	const wet = cells.filter((cell) => world.terrain.water[cell] !== 0).length
	return Math.round((wet / cells.length) * DYKECUT.of)
}

/** The cut places, as the riders are told them */
const cutsTold = (world: World, names: readonly string[]) =>
	names.flatMap((name) => {
		const piece = world.named(name)
		const at = piece ? piece.pos : undefined
		return at ? [{ x: at.x, z: at.z }] : []
	})

/** Riders with picks into the surf, and at a cut */
function ridersAt(world: World, count: number): Entity[] {
	const at = world.map.point('riders')
	const riders = Array.from({ length: count }, (_, i) =>
		world.spawn(UNIT.pickRider, ENEMY, { x: at.x - (i % 4) * 2, z: at.z + Math.floor(i / 4) * 2 })
	)
	change(world, { riders: [...stateOf(world).riders, ...riders.map((each) => each.id)] })
	return riders
}

/** Tarin's riders, the Compact's blow to one: Harrow's computer rides them at the east cut */
export const harrowRides = missionBrain({ id: 'warden.b2.dykecut.harrow', modules: [raids('warden.b2.dykecut.raids')] })

// ---- the sequences

const begin = defineSequence({ id: 'warden.b2.dykecut.begin', steps: [
	wait(0),
	cinematic(CINE['b2.dykecut.intro'], { to: PLAYER, hold: true, wait: 'ended' }),
	(world) => {
		// the first cut made in the intro: so it is, however the intro was seen
		const cut1 = world.named('cut1')
		if (cut1?.alive) world.kill(cut1, undefined, false, 'cut')
		world.computers.tell(ENEMY, 'cuts', { cuts: cutsTold(world, ['cut1']) })
	},
	...talk(PLAYER, [
		{ speaker: SPEAKER['warden.caddoc'], text: MSG['b2.dykecut.intro.1'], seconds: 4 },
		{ speaker: SPEAKER['warden.tomas'], text: MSG['b2.dykecut.intro.2'], seconds: 4 },
		{ speaker: SPEAKER['warden.edrin'], text: MSG['b2.dykecut.intro.3'], seconds: 4 }
	]),
	(world) => {
		world.hint(PLAYER, MSG['b2.dykecut.hint.mend'], { seconds: 12 })
		world.hint(PLAYER, MSG['b2.dykecut.hint.flood'], { seconds: 12 })
	}
] })

/** Anneth's choice, the second cut, Tarin's riders, the dawn */
const theNight = defineSequence({ id: 'warden.b2.dykecut.night', steps: [
	waitUntil((world) => world.time >= DYKECUT.annethAt),
	...talk(PLAYER, [
		{ speaker: SPEAKER['warden.anneth'], text: MSG['b2.dykecut.anneth.1'], seconds: 6 },
		{ speaker: SPEAKER['warden.edrin'], text: MSG['b2.dykecut.anneth.2'], seconds: 2 }
	]),
	(world) => world.hint(PLAYER, MSG['b2.dykecut.hint.floodCall'], { seconds: 14 }),
	waitUntil((world) => world.time >= DYKECUT.cut2At),
	(world) => {
		change(world, { cut2: true })
		ridersAt(world, stateOf(world).riders.length > 0 ? DYKECUT.riders : DYKECUT.riders * 2)
		world.computers.tell(ENEMY, 'cuts', { cuts: cutsTold(world, ['cut2', 'cut1']) })
	},
	...talk(PLAYER, [{ speaker: SPEAKER['warden.tomas'], text: MSG['b2.dykecut.cut2.1'], seconds: 4 }]),
	waitUntil((world) => world.time >= DYKECUT.tarinAt),
	(world) => {
		const at = world.map.point('tarinRiders')
		const tarin = world.spawn(UNIT.tarin, ALLY, at)
		const riders = Array.from({ length: DYKECUT.tarinRiders }, (_, i) =>
			world.spawn(UNIT.oathRider, ALLY, { x: at.x - (i % 4) * 2, z: at.z - Math.floor(i / 4) * 2 })
		)
		change(world, { tarin: tarin.id })
		const cut = world.map.point('shoalTop')
		world.computers.tell(ALLY, 'raid', { name: 'east', units: [tarin.id, ...riders.map((each) => each.id)], to: { x: cut.x - 8, z: cut.z + 6 } })
	},
	...talk(PLAYER, [
		{ speaker: SPEAKER['warden.tarin'], text: MSG['b2.dykecut.tarin.1'], seconds: 3 },
		{ speaker: SPEAKER['warden.brannoc'], text: MSG['b2.dykecut.tarin.2'], seconds: 4 }
	]),
	waitUntil((world) => world.time >= DYKECUT.dawnAt),
	(world) => {
		change(world, { phase: 'dawn' })
		// Brannoc and those still in the saddle ride off east; the stranded stay on the rock till the tide lets them
		const away = world.map.point('away')
		world.computers.tell(ENEMY, 'tide', { away: { x: away.x, z: away.z } })
		world.timers.after(25, gone, {})
	},
	waitUntil((world) => !openBreaches(world).length && stateOf(world).said.includes('gone')),
	(world) => {
		change(world, { phase: 'outro' })
		playCinematic(world, CINE['b2.dykecut.outro'], { to: PLAYER, hold: true, params: { stranded: stateOf(world).stranded } })
	},
	waitUntil((world) => stateOf(world).said.includes('outroEnded')),
	(world) => {
		change(world, { phase: 'over' })
		const state = stateOf(world)
		rate(world, starsFor([state.worst <= DYKECUT.flooded / 2, state.stranded > 0, state.killed <= 4]))
		for (const objective of [holdTheCuts, fortyFields, driveThemOff]) if (open(world, objective.id)) world.objectives.complete(PLAYER, objective.id)
	}
] })

/** Those who rode off gone from the field */
export const gone = defineTimer<object>({ id: 'warden.b2.dykecut.gone', run: (world) => {
	for (const id of [...stateOf(world).riders, stateOf(world).brannoc ?? -1]) {
		const each = world.get(id)
		if (each?.alive && !each.buffs.some((buff) => buff.id === 'stranded')) world.kill(each, undefined, false, 'removed')
	}
	once(world, 'gone')
} })

/** The riders rest their horses on the shoal's rock every while, and go back to the picks */
export const rest = defineTimer<object>({ id: 'warden.b2.dykecut.rest', run: (world) => {
	if (stateOf(world).phase !== 'night') return
	change(world, { resting: true })
	const top = world.map.point('shoalTop')
	world.computers.tell(ENEMY, 'tide', { away: { x: top.x, z: top.z } })
	world.timers.after(DYKECUT.resting, rested, {})
} })

export const rested = defineTimer<object>({ id: 'warden.b2.dykecut.rested', run: (world) => {
	change(world, { resting: false })
	if (stateOf(world).phase === 'night')
		world.computers.tell(ENEMY, 'cuts', { cuts: cutsTold(world, stateOf(world).cut2 ? ['cut2', 'cut1'] : ['cut1']) })
} })

/** Every second: the fields under water, the worst of it kept; past forty, the mission lost */
export const watchTheFields = defineTimer<object>({ id: 'warden.b2.dykecut.fields', run: (world) => {
	const state = stateOf(world)
	if (!state.active || state.phase === 'over') return
	const flooded = fieldsFlooded(world)
	if (flooded > state.worst) change(world, { worst: flooded })
	if (open(world, fortyFields.id)) {
		world.objectives.progress(PLAYER, fortyFields.id, Math.min(flooded, DYKECUT.flooded))
		if (flooded > DYKECUT.flooded) world.objectives.fail(PLAYER, fortyFields.id)
	}
} })

// ---- the listeners

/** A rider killed by the Reach's: counted; too many is slaughter */
const riderKilled = defineListener({
	id: 'warden.b2.dykecut.killed',
	event: entityDied,
	run(world, { entity, killer, reason }) {
		const state = stateOf(world)
		if (!state.active || reason === 'removed' || !state.riders.includes(entity.id)) return
		if (killer?.owner !== PLAYER) return
		const killed = state.killed + 1
		change(world, { killed })
		if (killed > DYKECUT.slaughter && open(world, driveThemOff.id)) world.objectives.fail(PLAYER, driveThemOff.id)
	}
})

/** Flood-Call over the surf and the shoal: the drowned and the stranded counted */
const called = defineListener({
	id: 'warden.b2.dykecut.called',
	event: floodCalled,
	run(world, { drowned, stranded }) {
		const state = stateOf(world)
		if (!state.active) return
		change(world, { drowned: state.drowned + drowned, stranded: state.stranded + stranded })
		// the first time: the sea in early over the surf, as the camera sees it, while the world runs on
		if (once(world, 'floodCall')) playCinematic(world, CINE['b2.dykecut.floodCall'], { to: PLAYER })
	}
})

/** Edrin down: the mission lost */
const edrinFell = defineListener({
	id: 'warden.b2.dykecut.edrin',
	event: entityDied,
	run(world, { entity, reason }) {
		if (!stateOf(world).active || reason === 'removed' || entity.def.id !== UNIT.edrin || entity.owner !== PLAYER) return
		if (open(world, holdTheCuts.id)) world.objectives.fail(PLAYER, holdTheCuts.id, MSG['b2.edrinFell'])
	}
})

const outroOver = defineListener({
	id: 'warden.b2.dykecut.outroOver',
	event: cinematicEnded,
	run(world, { cinematic: id }) {
		if (stateOf(world).active && id === CINE['b2.dykecut.outro']) once(world, 'outroEnded')
	}
})

export const dykecutSequences = [begin, theNight]
export const dykecutListeners = [riderKilled, called, edrinFell, outroOver]
export const dykecutTimers = [gone, rest, rested, watchTheFields]
export const dykecutComponents = [dykecutState]
export const dykecutBrains = [harrowRides]

/** What The Dyke Cut carries on: the fields the salt took (the stranded are the Ledger's spared already) */
export function dykecutCarry(world: World): Pick<WardenData, 'fieldsLost'> {
	return { fieldsLost: fieldsLost(world) }
}

/** Gives the mission: once, as the world is made (`fresh`); a game loaded from a save has it all already */
export function dykecut(world: World, fresh: boolean, difficulty?: string, _data: Partial<WardenData> = {}): void {
	if (!fresh) return
	change(world, { active: true })
	const { objectives } = world
	objectives.add(PLAYER, holdTheCuts)
	objectives.add(PLAYER, fortyFields, { progress: { value: 0, max: DYKECUT.flooded } })
	objectives.add(PLAYER, driveThemOff)
	keepHearth(world, PLAYER)
	// a field's worth of ground every four seconds through a cut
	setEnclosure(world, 'fields', { every: DYKECUT.every, field: Math.max(4, Math.round(fieldCells(world).length / DYKECUT.of)) })
	setFloodCall(world, { drown: 'surf', strand: 'shoal', seconds: 40 })
	world.computers.seat(ENEMY, { brain: cuttersBrain })
	world.computers.seat(ALLY, { brain: harrowRides })

	const count = atDifficulty(difficulty, { warden: DYKECUT.riders, ledger: DYKECUT.ledgerRiders })
	ridersAt(world, count)
	const brannoc = world.spawn(UNIT.brannoc, ENEMY, world.map.point('brannoc'))
	change(world, { brannoc: brannoc.id })
	world.timers.every(1, watchTheFields, { data: {} })
	world.timers.every(DYKECUT.rest, rest, { data: {} })
	for (const sequence of [begin, theNight]) world.sequences.start(sequence)
}
