import {
	cinematic,
	cinematicEnded,
	defineComponent,
	defineHook,
	defineListener,
	defineObjective,
	defineSequence,
	defineTimer,
	entityDied,
	type Entity,
	playCinematic,
	wait,
	waitUntil,
	type World
} from '@v12-engine/engine'
import { missionBrain } from '@v12-engine/engine/ai'
import { ALLY, CINE, ENEMY, MSG, OBJ, PLAYER, RES, SPEAKER, UNIT } from '../../../ids'
import { harvestBrain } from '../../ai/b2'
import { raids } from '../../ai/raids'
import type { WardenData } from '../../carry'
import { atDifficulty } from '../../difficulty'
import { rate, starsFor } from '../../rating'
import { outsideTheLight, peopleInLight, setAbductors, takenOf } from '../../systems/abduct'
import { ignite } from '../../systems/fire'
import { inHearthLight, keepHearth } from '../../systems/hearth'
import { ledgerOf, writeNames } from '../../systems/ledger'
import { inPhaseFor, toPhase } from '../../systems/phases'
import { startReturn, returnLanded, sendShip } from '../../systems/return'
import { startTithe, tithePaid } from '../../systems/tithe'

/*
 * II.7 Harvest (`campaign.md` Part 4, Book II; `book-two.md` §10): Year 8, in two halves (`phases.ts`). The harvest: two
 * thousand Grain before the rain, the Return's ships every six minutes, the tithe cart once, Wren and Mael come to the
 * Hearth at ten minutes, Edrin leaves for Ascar at twenty. The bell at twenty-five (or when the Grain is in after
 * twenty): dawn, and three hundred riders out of the moor's edge over six minutes (four hundred on Ledger), burning what
 * stands outside the Hearth's light, carrying off the people caught outside it, never riding into it. The hall must
 * hold; who is in the light is the count. Caddoc holds the quay until the ship has the children; the teacher walks the
 * school's eleven to the light. Tomas holds the Granary with thirty: at eight minutes of it the roof comes down on him.
 * Tarin's riders at ten; Brannoc off at twelve; the second dawn, the title card
 */

/** The names the mission reads on its map (`campaign.md`, II.7's _Engine notes_) */
export const HARVEST_NAMES = [
	'hall',
	'hearth',
	'bellTower',
	'granary',
	'school',
	'hospital',
	'mill',
	'quay',
	'quayLanding',
	'ship',
	'fields',
	'moorEdge',
	'riders1',
	'riders6',
	'riderAway',
	'brannoc',
	'tarinRiders',
	'tomas',
	'caddoc',
	'anneth',
	'edrin',
	'lira',
	'wren',
	'mael'
] as const

export const theHarvest = defineObjective({ id: OBJ['warden.b2.harvest.grain'], text: MSG['b2.harvest.obj.grain'], required: false })
export const theTitheCart = defineObjective({ id: OBJ['warden.b2.harvest.tithe'], text: MSG['b2.harvest.obj.tithe'], required: false })
export const holdTheHall = defineObjective({ id: OBJ['warden.b2.harvest.hall'], text: MSG['b2.harvest.obj.hall'] })
export const holdTheQuay = defineObjective({ id: OBJ['warden.b2.harvest.quay'], text: MSG['b2.harvest.obj.quay'], required: false })
export const theSchoolRun = defineObjective({ id: OBJ['warden.b2.harvest.school'], text: MSG['b2.harvest.obj.school'], required: false })

/** The numbers of the mission */
export const HARVEST = {
	grain: 2000,
	/** Phase 1: its length, Wren's visit, Edrin's leaving, the bell once the Grain is in */
	phase1: 1500,
	wrenAt: 600,
	leavesAt: 1200,
	/** The Return every six minutes, with these aboard */
	returnEvery: 360,
	returnPeople: 60,
	/** The riders: three hundred (four hundred on Ledger) over six minutes, in waves */
	riders: 300,
	ledgerRiders: 400,
	over: 360,
	wave: 30,
	/** Phase 2: Tomas's Granary, Tarin's riders, Brannoc gone, the ship with the children */
	tomasAt: 480,
	tarinAt: 600,
	brannocGoes: 720,
	shipSails: 300,
	tarinRiders: 40,
	granaryMen: 30,
	schoolchildren: 11,
	/** A fire set every so often outside the light, near a rider */
	torch: 15,
	/** The Ledger's ninety */
	named: 90
}

type Phase = 'harvest' | 'riders' | 'outro' | 'over'

export interface HarvestState {
	active: boolean
	phase: Phase
	riders: number[]
	sent: number
	children: number[]
	teacher?: number
	ship?: number
	saved: number
	namedAtBell: number
	inLight: number
	shipGone: boolean
	said: string[]
}

export const harvestState = defineComponent<HarvestState>({ id: 'warden.b2.harvest', default: () => ({
		active: false,
		phase: 'harvest',
		riders: [],
		sent: 0,
		children: [],
		saved: 0,
		namedAtBell: 0,
		inLight: 0,
		shipGone: false,
		said: []
	}) })

const stateOf = (world: World) => world.state(harvestState)
const change = (world: World, to: Partial<HarvestState>) => world.setState(harvestState, { ...stateOf(world), ...to })
const open = (world: World, id: string) => world.objectives.has(PLAYER, id) && world.objectives.get(PLAYER, id).status === 'open'
const say = (world: World, speaker: string, text: string, seconds = 4) => world.dialog.say(PLAYER, { speaker, text, seconds })
const grainOf = (world: World) => world.player(PLAYER).resources[RES.grain] ?? 0
const distance = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)

function once(world: World, what: string): boolean {
	const { said } = stateOf(world)
	if (said.includes(what)) return false
	change(world, { said: [...said, what] })
	return true
}

/** Tarin's two hundred, Harrow's computer riding them at the riders */
export const harrowComes = missionBrain({ id: 'warden.b2.harvest.harrow', modules: [raids('warden.b2.harvest.raids')] })

/** Tomas is not to fall before his door does: the script's */
const tomasHolds = defineHook({
	hook: 'beforeDamage',
	id: 'warden.b2.harvest.tomasHolds',
	run(world, event) {
		if (stateOf(world).active && stateOf(world).phase === 'riders' && event.target.def.id === UNIT.tomas) event.cancelled = true
	}
})

// ---- the harvest

/** Every second of phase 1: the Grain's progress; the bell when its time comes */
export const harvestClock = defineTimer<object>({ id: 'warden.b2.harvest.clock', run: (world) => {
	const state = stateOf(world)
	if (!state.active || state.phase !== 'harvest') return
	const grain = grainOf(world)
	if (open(world, theHarvest.id)) {
		world.objectives.progress(PLAYER, theHarvest.id, Math.min(grain, HARVEST.grain))
		if (grain >= HARVEST.grain) world.objectives.complete(PLAYER, theHarvest.id)
	}
	if (world.time >= HARVEST.phase1 || (world.time >= HARVEST.leavesAt && grain >= HARVEST.grain)) world.sequences.start(theBell)
} })

const begin = defineSequence({ id: 'warden.b2.harvest.begin', steps: [
	wait(0),
	cinematic(CINE['b2.harvest.intro'], { to: PLAYER, hold: true, wait: 'ended' }),
	(world) => {
		toPhase(world, 1, { name: MSG['b2.harvest.phase.1'], give: [theHarvest, theTitheCart] })
		world.hint(PLAYER, MSG['b2.harvest.hint.economy'], { seconds: 12 })
	},
	waitUntil((world) => world.time >= HARVEST.wrenAt),
	(world) => {
		// Wren and Mael come in from the market to buy bread; the two girls at the Hearth
		const hearth = world.named('hearth')
		for (const name of ['wren', 'mael']) {
			const each = world.named(name)
			if (each?.alive && hearth) world.place(each, { x: hearth.pos.x + 3, z: hearth.pos.z - 2 })
		}
	},
	cinematic(CINE['b2.harvest.wren'], { to: PLAYER, hold: true, wait: 'ended' }),
	waitUntil((world) => world.time >= HARVEST.leavesAt),
	cinematic(CINE['b2.harvest.leaving'], { to: PLAYER, hold: true, wait: 'ended' }),
	(world) => {
		// Edrin on the Ascar road for the rest of it
		const edrin = world.named('edrin')
		if (edrin?.alive) world.kill(edrin, undefined, false, 'removed')
	}
] })

/** The bell: dawn, the riders out of the moor, phase 2 */
const theBell = defineSequence({ id: 'warden.b2.harvest.bell', steps: [
	(world) => {
		if (stateOf(world).phase !== 'harvest') return
		change(world, { phase: 'riders', saved: grainOf(world), namedAtBell: ledgerOf(world).named })
		world.clock.setHour(5)
	},
	cinematic(CINE['b2.harvest.bell'], { to: PLAYER, hold: true, wait: 'ended' }),
	(world) => {
		const grainIn = grainOf(world) >= HARVEST.grain
		toPhase(world, 2, {
			name: MSG['b2.harvest.phase.2'],
			end: [
				{ id: theHarvest.id, how: grainIn ? 'done' : 'failed' },
				{ id: theTitheCart.id, how: 'failed' }
			],
			give: [holdTheHall, holdTheQuay, theSchoolRun]
		})
		world.hint(PLAYER, MSG['b2.harvest.hint.light'], { seconds: 14 })
		// Tomas and thirty at the Granary's door
		const granary = world.named('granary')
		const tomas = world.named('tomas')
		if (granary) {
			if (tomas?.alive) world.place(tomas, { x: granary.pos.x + 2, z: granary.pos.z - 3 })
			for (let i = 0; i < HARVEST.granaryMen; i++)
				world.spawn(UNIT.warden, PLAYER, { x: granary.pos.x - 6 + (i % 10) * 1.3, z: granary.pos.z - 5 - Math.floor(i / 10) * 1.3 })
		}
		say(world, SPEAKER['warden.tomas'], MSG['b2.harvest.tomas.1'], 3)
		// the school's eleven with their teacher
		const school = world.named('school')
		if (school) {
			const teacher = world.spawn(UNIT.kinswoman, PLAYER, { x: school.pos.x + 3, z: school.pos.z - 3 })
			const children = Array.from({ length: HARVEST.schoolchildren }, (_, i) =>
				world.spawn(UNIT.child, PLAYER, { x: school.pos.x + 1 + (i % 4), z: school.pos.z - 4 - Math.floor(i / 4) })
			)
			change(world, { teacher: teacher.id, children: children.map((each) => each.id) })
			world.dialog.say(PLAYER, { speaker: SPEAKER['warden.teacher'], text: MSG['b2.harvest.teacher.1'], seconds: 5 })
			world.hint(PLAYER, MSG['b2.harvest.hint.school'], { seconds: 10 })
		}
		// the ship at the quay for the children
		const ship = sendShip(world, 0, world.map.point('ship'))
		change(world, { ship: ship.id })
		world.dialog.say(PLAYER, { speaker: SPEAKER['warden.caddoc'], text: MSG['b2.harvest.caddoc.1'], seconds: 6 })
		world.hint(PLAYER, MSG['b2.harvest.hint.quay'], { seconds: 10 })
		say(world, SPEAKER['warden.brannoc'], MSG['b2.harvest.brannoc.1'], 5)
	}
] })

// ---- the riders

/** Every wave: riders out of the moor's edge, until the three hundred are out */
export const riderWave = defineTimer<object>({ id: 'warden.b2.harvest.wave', run: (world) => {
	const state = stateOf(world)
	if (!state.active || state.phase !== 'riders' || inPhaseFor(world) >= HARVEST.brannocGoes) return
	const count = Math.min(waveSize(world), Math.max(0, totalOf(world) - state.sent))
	if (count <= 0) return
	const riders: Entity[] = []
	for (let i = 0; i < count; i++) {
		const at = world.map.point(`riders${(i % 6) + 1}`)
		const type = i % 5 === 0 ? UNIT.oathRider : i % 3 === 0 ? UNIT.spearman : UNIT.horseArcher
		riders.push(world.spawn(type, ENEMY, { x: at.x - (i % 3), z: at.z + Math.floor(i / 6) - 2 }))
	}
	change(world, { sent: state.sent + count, riders: [...state.riders, ...riders.map((each) => each.id)] })
} })

/** How many riders in all, by the difficulty the mission was given */
const totalOf = (world: World) => (world.state(harvestDifficulty) === 'ledger' ? HARVEST.ledgerRiders : HARVEST.riders)
const waveSize = (world: World) => Math.ceil(totalOf(world) / (HARVEST.over / HARVEST.wave))

/** The difficulty, kept for the waves */
export const harvestDifficulty = defineComponent<string>({ id: 'warden.b2.harvest.difficulty', default: () => 'warden' })

/** Every so often: a building outside the light near a rider set alight: the fields burn */
export const torches = defineTimer<object>({ id: 'warden.b2.harvest.torches', run: (world) => {
	const state = stateOf(world)
	if (!state.active || state.phase !== 'riders') return
	const riders = state.riders.map((id) => world.get(id)).filter((each): each is Entity => !!each?.alive)
	for (const building of world.index.ownedBy(PLAYER)) {
		if (!building.alive || building.def.kind !== 'building' || !outsideTheLight(world, building.pos)) continue
		if (!riders.some((rider) => distance(rider.pos, building.pos) < 8)) continue
		if (ignite(world, building)) return
	}
} })

/** Every second of phase 2: the people in the light, the school's walk, the ship, Tomas's door, Tarin, Brannoc gone */
export const ridersClock = defineTimer<object>({ id: 'warden.b2.harvest.riders', run: (world) => {
	const state = stateOf(world)
	if (!state.active || state.phase !== 'riders') return
	change(world, { inLight: peopleInLight(world) })
	const t = inPhaseFor(world)
	// the school's eleven: in the light
	const children = state.children.map((id) => world.get(id)).filter((each): each is Entity => !!each?.alive)
	if (open(world, theSchoolRun.id) && children.length && children.every((each) => inHearthLight(world, PLAYER, each.pos)))
		world.objectives.complete(PLAYER, theSchoolRun.id)
	// the quay held until the ship has the children
	if (!state.shipGone && t >= HARVEST.shipSails) {
		change(world, { shipGone: true })
		const quay = world.map.regions.find((each) => each.name === 'quay')?.shape as { x: number; z: number } | undefined
		const held =
			!!quay && [...world.index.ownedBy(PLAYER)].some((each) => each.alive && each.def.id === UNIT.watchman && distance(each.pos, quay) < 14)
		if (open(world, holdTheQuay.id)) {
			if (held) world.objectives.complete(PLAYER, holdTheQuay.id)
			else world.objectives.fail(PLAYER, holdTheQuay.id)
		}
		if (held) say(world, SPEAKER['warden.caddoc'], MSG['b2.harvest.shipGone.1'], 4)
	}
	if (t >= HARVEST.tomasAt && once(world, 'tomasDoor')) world.sequences.start(tomasDoor)
	if (t >= HARVEST.tarinAt && once(world, 'tarin')) {
		const at = world.map.point('tarinRiders')
		const tarin = world.spawn(UNIT.tarin, ALLY, at)
		const riders = Array.from({ length: HARVEST.tarinRiders }, (_, i) =>
			world.spawn(UNIT.oathRider, ALLY, { x: at.x - (i % 8) * 2, z: at.z - Math.floor(i / 8) * 2 })
		)
		const hearth = world.named('hearth')
		world.computers.tell(ALLY, 'raid', {
			name: 'harrow',
			units: [tarin.id, ...riders.map((each) => each.id)],
			to: hearth ? { x: hearth.pos.x + 30, z: hearth.pos.z - 20 } : at
		})
		say(world, SPEAKER['warden.tarin'], MSG['b2.harvest.tarin.1'], 3)
	}
	if (t >= HARVEST.brannocGoes && once(world, 'brannocGoes')) {
		const away = world.map.point('riderAway')
		world.computers.tell(ENEMY, 'harrowCame', { to: { x: away.x, z: away.z } })
		world.timers.after(40, ridden, {})
	}
} })

/** The riders gone off the field; the second dawn */
export const ridden = defineTimer<object>({ id: 'warden.b2.harvest.ridden', run: (world) => {
	for (const id of stateOf(world).riders) {
		const each = world.get(id)
		if (each?.alive) world.kill(each, undefined, false, 'removed')
	}
	world.sequences.start(secondDawn)
} })

/** Tomas's door: the Granary's door holds, the roof does not */
const tomasDoor = defineSequence({ id: 'warden.b2.harvest.tomasDoor', steps: [
	cinematic(CINE['b2.harvest.tomas'], { to: PLAYER, hold: true, wait: 'ended' }),
	(world) => {
		change(world, { phase: 'outro' })
		const granary = world.named('granary')
		if (granary?.alive) world.kill(granary, undefined, false, 'burnt')
		const tomas = world.named('tomas')
		if (tomas?.alive) world.kill(tomas, undefined, false, 'burnt')
		change(world, { phase: 'riders' })
	}
] })

const secondDawn = defineSequence({ id: 'warden.b2.harvest.dawn', steps: [
	(world) => {
		change(world, { phase: 'outro', inLight: peopleInLight(world) })
		world.clock.setHour(6)
		// the Ledger's ninety, as many as the Red Harvest's dead come to
		const written = ledgerOf(world).named - stateOf(world).namedAtBell
		writeNames(world, Math.max(0, HARVEST.named - written), 'The Red Harvest')
		playCinematic(world, CINE['b2.harvest.outro'], { to: PLAYER, hold: true })
	},
	waitUntil((world) => stateOf(world).said.includes('outroEnded')),
	(world) => {
		change(world, { phase: 'over' })
		const state = stateOf(world)
		rate(world, starsFor([state.saved >= HARVEST.grain, takenOf(world).taken === 0, world.objectives.get(PLAYER, theSchoolRun.id).status === 'done']))
		for (const objective of [holdTheHall, holdTheQuay, theSchoolRun]) if (open(world, objective.id)) world.objectives.complete(PLAYER, objective.id)
	}
] })

// ---- the listeners

/** A ship of the Return in: more hands */
const shipIn = defineListener({
	id: 'warden.b2.harvest.shipIn',
	event: returnLanded,
	run(world) {
		if (stateOf(world).active && stateOf(world).phase === 'harvest' && once(world, 'ship'))
			say(world, SPEAKER['warden.anneth'], MSG['b2.harvest.ship.1'], 3)
	}
})

/** The tithe cart at the Cross */
const tithe = defineListener({
	id: 'warden.b2.harvest.tithe',
	event: tithePaid,
	run(world) {
		if (stateOf(world).active && open(world, theTitheCart.id)) world.objectives.complete(PLAYER, theTitheCart.id)
	}
})

/** The hall down: the mission lost */
const hallFell = defineListener({
	id: 'warden.b2.harvest.hall',
	event: entityDied,
	run(world, { entity, reason }) {
		if (!stateOf(world).active || reason === 'removed' || entity !== world.named('hall')) return
		if (open(world, holdTheHall.id)) world.objectives.fail(PLAYER, holdTheHall.id)
	}
})

const outroOver = defineListener({
	id: 'warden.b2.harvest.outroOver',
	event: cinematicEnded,
	run(world, { cinematic: id }) {
		if (stateOf(world).active && id === CINE['b2.harvest.outro']) once(world, 'outroEnded')
	}
})

export const harvestSequences = [begin, theBell, tomasDoor, secondDawn]
export const harvestListeners = [shipIn, tithe, hallFell, outroOver]
export const harvestTimers = [harvestClock, riderWave, torches, ridersClock, ridden]
export const harvestComponents = [harvestState, harvestDifficulty]
export const harvestBrains = [harrowComes]
export const harvestHooks = [tomasHolds]

/** What Harvest carries on: the Grain saved, the taken, those in the light, Tomas */
export function harvestCarry(world: World): Pick<WardenData, 'harvest' | 'taken' | 'inLight' | 'tomas'> {
	const state = stateOf(world)
	return { harvest: state.saved, taken: takenOf(world).taken, inLight: state.inLight, tomas: 'dead' }
}

/** Gives the mission: once, as the world is made (`fresh`); a game loaded from a save has it all already */
export function harvest(world: World, fresh: boolean, difficulty?: string, _data: Partial<WardenData> = {}): void {
	if (!fresh) return
	change(world, { active: true })
	world.setState(harvestDifficulty, atDifficulty(difficulty, { warden: 'warden', ledger: 'ledger' }))
	keepHearth(world, PLAYER)
	world.objectives.add(PLAYER, holdTheHall)
	world.sides.setRelation(PLAYER, ALLY, 'ally')
	world.computers.seat(ENEMY, { brain: harvestBrain })
	world.computers.seat(ALLY, { brain: harrowComes })
	setAbductors(world, [UNIT.horseArcher, UNIT.oathRider])
	startReturn(world, { every: HARVEST.returnEvery, ships: 4, people: HARVEST.returnPeople })
	startTithe(world, { every: 600, seasons: 1 })
	world.player(PLAYER).resources[RES.grain] = 400

	world.timers.every(1, harvestClock, { data: {} })
	world.timers.every(1, ridersClock, { data: {} })
	world.timers.every(HARVEST.wave, riderWave, { data: {} })
	world.timers.every(HARVEST.torch, torches, { data: {} })
	world.sequences.start(begin)
}
