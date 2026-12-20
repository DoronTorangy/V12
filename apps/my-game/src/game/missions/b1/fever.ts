import {
	applyBuff,
	areaShapeOf,
	cellsIn,
	cinematic,
	cinematicEnded,
	constructionFinished,
	createItem,
	damaged,
	defineComponent,
	defineListener,
	defineObjective,
	defineSequence,
	defineTimer,
	dropOnGround,
	enteredArea,
	inShape,
	playCinematic,
	MAP_CREEPS,
	slotsOf,
	spawnCamp,
	talk,
	wait,
	waitUntil,
	type World
} from '@v12-engine/engine'
import { CINE, MSG, OBJ, PLAYER, SPEAKER, UNIT } from '../../../ids'
import type { WardenData } from '../../carry'
import { rate, starsFor } from '../../rating'
import { atDifficulty } from '../../difficulty'
import { writeNames } from '../../systems/ledger'
import { floodCells } from '../../systems/tide'

/*
 * I.4 Fever Tide (`campaign.md` Part 4; `book-one.md` §10): the first dungeon, on a clock. The year's lowest tide leaves
 * the healers' tower open for an hour, which is twenty minutes of play (the clock at three times): Edrin, Sera and six
 * Kinsmen go in for six jars of salt-willow. The stairs are flooded (Sera's Pump drains one for twenty seconds), a floor
 * has fallen through (a pole bridge crosses it), drowned things live in the water. As the hour goes the galleries fill:
 * knee-deep, then chest-deep (the going slow), and at the hour's end anyone still inside is lost. Anneth, outside on the
 * shoal, calls the time. The jars are carried by Kinsmen, one each; the library's book costs minutes
 */

/** The names the mission reads on its map (`campaign.md`, I.4's _Engine notes_) */
export const FEVER_NAMES = [
	'shoal',
	'tower',
	'entry',
	'gallery1',
	'gallery2',
	'gallery3',
	'stairA',
	'stairB',
	'stairC',
	'hallOfJars',
	...Array.from({ length: 6 }, (_, i) => `jar${i + 1}`),
	'healersPage',
	'healersTable',
	'library',
	'book',
	'exit',
	'hole',
	'anneth',
	'edrin',
	'sera',
	'boats'
] as const

export const sixJars = defineObjective({ id: OBJ['warden.b1.fever.jars'], text: MSG['b1.fever.obj.jars'] })
export const outBeforeTheTide = defineObjective({ id: OBJ['warden.b1.fever.out'], text: MSG['b1.fever.obj.out'] })
export const halvanLives = defineObjective({ id: OBJ['warden.b1.fever.halvan'], text: MSG['b1.fever.obj.halvan'] })
export const theLibrary = defineObjective({ id: OBJ['warden.b1.fever.library'], text: MSG['b1.fever.obj.library'], required: false })

/** The numbers of the mission */
export const FEVER = {
	/** Real seconds of the hour of tide: twenty minutes (fifteen on Ledger) */
	hour: 20 * 60,
	ledgerHour: 15 * 60,
	jars: 6,
	/** What the clock floods at each quarter of the hour: knee-deep (1) the galleries, then chest-deep (2) */
	quarters: [
		{ at: 0.25, knee: ['gallery3'], chest: [] as string[] },
		{ at: 0.5, knee: ['gallery1', 'gallery2'], chest: ['gallery3'] },
		{ at: 0.75, knee: [], chest: ['gallery1', 'gallery2'] }
	],
	/** Anneth's calls: the hour's part gone */
	calls: [
		{ at: 0.25, key: 'b1.fever.clock45.1' },
		{ at: 0.75, key: 'b1.fever.clock15.1' },
		{ at: 11 / 12, key: 'b1.fever.clock5.1' }
	]
}

/** What the mission keeps */
export interface FeverState {
	hour: number
	started: number
	timer?: number
	quarter: number
	call: number
	chest: string[]
	said: string[]
	jarsOut: number
	bookOut: boolean
	over: boolean
	lost: number
}

export const feverState = defineComponent<FeverState>({ id: 'warden.b1.fever', default: () => ({ hour: FEVER.hour, started: 0, quarter: 0, call: 0, chest: [], said: [], jarsOut: 0, bookOut: false, over: false, lost: 0 }) })

const stateOf = (world: World) => world.state(feverState)
const change = (world: World, to: Partial<FeverState>) => world.setState(feverState, { ...stateOf(world), ...to })
const open = (world: World, id: string) => world.objectives.has(PLAYER, id) && world.objectives.get(PLAYER, id).status === 'open'
const say = (world: World, speaker: string, text: string, seconds = 4) => world.dialog.say(PLAYER, { speaker, text, seconds })

function once(world: World, what: string): boolean {
	const { said } = stateOf(world)
	if (said.includes(what)) return false
	change(world, { said: [...said, what] })
	return true
}

/** The cells of a region of the map */
const cellsOf = (world: World, name: string) => {
	const shape = areaShapeOf({ region: name }, world.map.regions)
	return shape ? cellsIn(world.terrain, shape) : []
}

/** Whether a point is in a region of the map */
const within = (world: World, name: string, at: { x: number; z: number }) => {
	const shape = areaShapeOf({ region: name }, world.map.regions)
	return !!shape && inShape(shape, at)
}

/** The part of the hour gone */
export const hourGone = (world: World) => Math.min(1, (world.time - stateOf(world).started) / stateOf(world).hour)

// ---- the clock

/** The tide's clock, every second: the quarters flood the galleries, Anneth calls the time, the chest-deep slow those in it */
export const tideClock = defineTimer<object>({ id: 'warden.b1.fever.clock', run: (world) => {
	const state = stateOf(world)
	if (state.over) return
	const gone = hourGone(world)
	const quarter = FEVER.quarters[state.quarter]
	if (quarter && gone >= quarter.at) {
		for (const name of quarter.knee) floodCells(world, cellsOf(world, name), 1)
		for (const name of quarter.chest) floodCells(world, cellsOf(world, name), 1)
		change(world, { quarter: state.quarter + 1, chest: [...state.chest, ...quarter.chest] })
	}
	const call = FEVER.calls[stateOf(world).call]
	if (call && gone >= call.at) {
		say(world, SPEAKER['warden.anneth'], MSG[call.key as keyof typeof MSG], 5)
		change(world, { call: stateOf(world).call + 1 })
	}
	// chest-deep: wading, slow
	for (const name of stateOf(world).chest)
		for (const each of world.index.ownedBy(PLAYER))
			if (each.alive && each.def.kind === 'unit' && within(world, name, each.pos)) applyBuff(world, each, 'wading', 1.2)
	countOut(world)
	if (gone >= 1) theHourIsOut(world)
} })

/** The jars and the book carried out to the shoal, and the win when six are */
function countOut(world: World): void {
	let jars = 0
	let book = false
	for (const each of world.index.ownedBy(PLAYER)) {
		if (!each.alive || !within(world, 'exit', each.pos)) continue
		for (const slot of slotsOf(each) ?? []) {
			if (slot?.item === 'jar') jars++
			if (slot?.item === 'book') book = true
		}
	}
	const state = stateOf(world)
	if (jars !== state.jarsOut || book !== state.bookOut) {
		change(world, { jarsOut: Math.max(jars, state.jarsOut), bookOut: book || state.bookOut })
		world.objectives.progress(PLAYER, sixJars.id, Math.min(FEVER.jars, Math.max(jars, state.jarsOut)))
	}
	if (stateOf(world).bookOut && open(world, theLibrary.id)) world.objectives.complete(PLAYER, theLibrary.id)
}

/** The hour out: whoever of the player's is still inside the tower is lost; with the jars out, that is the end */
function theHourIsOut(world: World): void {
	if (stateOf(world).over) return
	change(world, { over: true })
	let lost = 0
	for (const each of [...world.index.ownedBy(PLAYER)]) {
		if (!each.alive || each.def.kind !== 'unit' || !within(world, 'tower', each.pos)) continue
		lost++
		world.kill(each, undefined, false, 'drowned')
	}
	change(world, { lost })
	for (const name of ['gallery1', 'gallery2', 'gallery3', 'stairA', 'stairB', 'stairC', 'hallOfJars', 'library'])
		floodCells(world, cellsOf(world, name), 2)
	if (stateOf(world).jarsOut < FEVER.jars && open(world, outBeforeTheTide.id))
		world.objectives.fail(PLAYER, outBeforeTheTide.id, MSG['b1.fever.drowned'])
}

// ---- the sequences

const begin = defineSequence({ id: 'warden.b1.fever.begin', steps: [
	wait(0),
	cinematic(CINE['b1.fever.intro'], { to: PLAYER, hold: true, wait: 'ended' }),
	(world) => {
		// the hour begins now: the clock on the screen
		change(world, { started: world.time })
		const timer = world.timers.after(stateOf(world).hour, hourOut, {})
		world.timers.show(PLAYER, timer, { label: MSG['b1.fever.clock'] })
		change(world, { timer })
		world.hint(PLAYER, MSG['b1.fever.hint.jars'], { seconds: 12 })
	}
] })
/** The clock's end, as the screen counts it down (the clock itself is `tideClock`) */
export const hourOut = defineTimer<object>({ id: 'warden.b1.fever.hourOut', run: (world) => theHourIsOut(world) })

/** Six jars out before the tide: Anneth's word, the outro (Halvan drinks), the six names written; won */
const theEnd = defineSequence({ id: 'warden.b1.fever.end', steps: [
	waitUntil((world) => stateOf(world).jarsOut >= FEVER.jars && !stateOf(world).over),
	(world) => {
		change(world, { over: true })
		const timer = stateOf(world).timer
		if (timer !== undefined) {
			world.timers.cancel(timer)
			world.timers.hide(PLAYER, timer)
		}
	},
	...talk(PLAYER, [{ speaker: SPEAKER['warden.anneth'], text: MSG['b1.fever.out.1'], seconds: 3 }]),
	(world) => playCinematic(world, CINE['b1.fever.outro'], { to: PLAYER, hold: true, params: { book: stateOf(world).bookOut ? 'book' : 'none' } }),
	waitUntil((world) => stateOf(world).said.includes('outroEnded')),
	(world) => {
		// the six healers of the table, a thousand years dead: Edrin writes them
		writeNames(world, 6, 'the healers of the tower')
		// three stars with the book, all six Kinsmen out, and ten minutes of the hour to spare
		const kinsmen = [...world.index.ownedBy(PLAYER)].filter((each) => each.alive && each.def.id === UNIT.kinsman).length
		rate(world, starsFor([stateOf(world).bookOut, kinsmen >= 6, hourGone(world) <= 5 / 6]))
		if (open(world, theLibrary.id)) world.objectives.fail(PLAYER, theLibrary.id)
		for (const objective of [sixJars, outBeforeTheTide, halvanLives]) if (open(world, objective.id)) world.objectives.complete(PLAYER, objective.id)
	}
] })

// ---- the listeners

/** Who walks where: Sera at the door; Edrin at the healers' table (the page); the library; the stairs */
const walked = defineListener({
	id: 'warden.b1.fever.walked',
	event: enteredArea,
	run(world, { area, entity }) {
		if (entity.owner !== PLAYER || !world.objectives.has(PLAYER, sixJars.id)) return
		if (area === 'entry' && entity.def.id === UNIT.sera && once(world, 'enter')) say(world, SPEAKER['warden.sera'], MSG['b1.fever.enter.1'], 6)
		if (area === 'stairA' && once(world, 'stair')) {
			say(world, SPEAKER['warden.sera'], MSG['b1.fever.stair.1'], 3)
			world.hint(PLAYER, MSG['b1.fever.hint.pump'], { seconds: 10 })
		}
		if (area === 'library' && once(world, 'library')) world.sequences.start(libraryWords)
		if (area === 'hallOfJars' && entity.def.id === UNIT.edrin && once(world, 'jars')) world.sequences.start(thePage)
		if (area === 'gallery2' && once(world, 'hole')) world.hint(PLAYER, MSG['b1.fever.hint.bridge'], { seconds: 10 })
	}
})

const libraryWords = defineSequence({ id: 'warden.b1.fever.library', steps: [
	...talk(PLAYER, [
		{ speaker: SPEAKER['warden.sera'], text: MSG['b1.fever.library.1'], seconds: 2 },
		{ speaker: SPEAKER['warden.edrin'], text: MSG['b1.fever.library.2'], seconds: 3 }
	])
] })

/** The page the healers wrote as the water rose, read at their table */
const thePage = defineSequence({ id: 'warden.b1.fever.page', steps: [
	...talk(PLAYER, [
		{ speaker: SPEAKER['warden.ledger'], text: MSG['b1.fever.healersPage'], seconds: 7 },
		{ speaker: SPEAKER['warden.edrin'], text: MSG['b1.fever.jars.1'], seconds: 7 }
	])
] })

/** Something in the water bites: a Kinsman's cry, the first time */
const bitten = defineListener({
	id: 'warden.b1.fever.bitten',
	event: damaged,
	run(world, { target, source }) {
		if (target.owner !== PLAYER || (source?.def.id !== UNIT.eel && source?.def.id !== UNIT.crab)) return
		if (once(world, 'eels')) say(world, SPEAKER['warden.kinsman'], MSG['b1.fever.eels.1'], 3)
	}
})

/** A pole bridge up by the fallen floor: the gap is crossed (its cells walkable), and the poles are the floor */
const bridged = defineListener({
	id: 'warden.b1.fever.bridged',
	event: constructionFinished,
	run(world, entity) {
		if (entity.def.id !== UNIT.poleBridge || entity.owner !== PLAYER) return
		const hole = areaShapeOf({ region: 'hole' }, world.map.regions) as { x: number; z: number; width: number; depth: number } | undefined
		if (!hole || Math.abs(entity.pos.x - hole.x) > hole.width / 2 + 2 || Math.abs(entity.pos.z - hole.z) > hole.depth / 2 + 2) return
		floodCells(world, cellsOf(world, 'hole'), 0)
		world.kill(entity, undefined, false, 'removed')
	}
})

const outroOver = defineListener({
	id: 'warden.b1.fever.outroOver',
	event: cinematicEnded,
	run(world, { cinematic: id }) {
		if (id === CINE['b1.fever.outro']) once(world, 'outroEnded')
	}
})

export const feverSequences = [begin, theEnd, libraryWords, thePage]
export const feverListeners = [walked, bitten, bridged, outroOver]
export const feverTimers = [tideClock, hourOut]
export const feverComponents = [feverState]
export const feverBuffs = [
	{ id: 'wading', name: 'Chest-deep', description: 'Wading: slow', harmful: true, duration: 1.2, percent: { moveSpeed: -0.45 } }
]

/** What Fever Tide carries on: whether the book of the library was carried out */
export function feverCarry(world: World): Pick<WardenData, 'library'> {
	return { library: stateOf(world).bookOut }
}

/** Gives the mission: once, as the world is made (`fresh`); a game loaded from a save has it all already */
export function fever(world: World, fresh: boolean, difficulty?: string, _data: Partial<WardenData> = {}): void {
	if (!fresh) return
	const { objectives } = world
	objectives.add(PLAYER, sixJars, { progress: { value: 0, max: FEVER.jars } })
	objectives.add(PLAYER, outBeforeTheTide)
	objectives.add(PLAYER, halvanLives)
	objectives.add(PLAYER, theLibrary)
	change(world, { hour: atDifficulty(difficulty, { warden: FEVER.hour, ledger: FEVER.ledgerHour }) })

	// the jars on the healers' table, the book in the library
	for (let i = 0; i < FEVER.jars; i++) dropOnGround(world, createItem(world, 'jar'), world.map.point(`jar${i + 1}`))
	dropOnGround(world, createItem(world, 'book'), world.map.point('book'))

	// on Ledger the eels are many: more in each flooded stair
	if (difficulty === 'ledger')
		for (const stair of ['stairA', 'stairB', 'stairC']) {
			const shape = areaShapeOf({ region: stair }, world.map.regions) as { x: number; z: number } | undefined
			if (shape) spawnCamp(world, MAP_CREEPS, shape, [UNIT.eel, UNIT.eel])
		}
	world.timers.every(1, tideClock, { data: {} })
	world.sequences.start(begin)
	world.sequences.start(theEnd)
}
