import {
	cinematic,
	cinematicChoice,
	cinematicEnded,
	defineComponent,
	defineHook,
	defineListener,
	defineObjective,
	defineSequence,
	defineTimer,
	playCinematic,
	stance,
	talk,
	wait,
	waitUntil,
	type World
} from '@v12-engine/engine'
import { ALLY, CINE, CORVANE, MSG, OBJ, PLAYER, SPEAKER, UNIT, type WardenMessage } from '../../../ids'
import { legionBrain } from '../../ai/b2'
import type { WardenData } from '../../carry'
import { atDifficulty } from '../../difficulty'
import { rate, starsFor } from '../../rating'
import { formSquare } from '../../units/corvane'
import { bodyName, layBody, namesWalk, nameWrittenDown } from '../../systems/naming'
import { addWounded, setWillow, triageOf, woundLost, wound } from '../../systems/triage'

/*
 * II.8 After (`campaign.md` Part 4, Book II; `book-two.md` §10): the day after the Red Harvest. No fighting and no
 * building: the player's units are refused both. Edrin rides in from the Ascar road; then the triage hour (sixty wounded
 * with hidden clocks, three healers, willow for thirty: `triage.ts`) and the naming walk (ninety dead in the black fields,
 * known by those who knew them and written by Edrin, the Hearth's light wider for each: `naming.ts`), Tomas at the
 * Granary's door among them. At ten minutes the legion comes down the road in squares, Orr reads his writ, and is moved
 * two paces back; at twenty Tarin's riders bring twenty of the taken, and Mael brings bread. The hour over, or every
 * wounded treated or gone: night, Caddoc's proposal (yes, or not yet), the ninety names scrolling on the page
 */

/** The names the mission reads on its map (`campaign.md`, II.8's _Engine notes_) */
export const AFTER_NAMES = [
	'ascarRoad',
	'ridge',
	'circle',
	'hall',
	'hearth',
	'hallFloor',
	'burnt',
	'tomasBody',
	'legion',
	'legionPoint',
	'tarinRiders',
	'quay',
	'anneth',
	'caddoc',
	'wick',
	'teacher'
] as const

export const theTriage = defineObjective({ id: OBJ['warden.b2.after.triage'], text: MSG['b2.after.obj.triage'] })
export const theNames = defineObjective({ id: OBJ['warden.b2.after.names'], text: MSG['b2.after.obj.names'], required: false })
export const theLegion = defineObjective({ id: OBJ['warden.b2.after.legion'], text: MSG['b2.after.obj.legion'], required: false })
export const hearCaddoc = defineObjective({ id: OBJ['warden.b2.after.caddoc'], text: MSG['b2.after.obj.caddoc'], required: false })

/** The numbers of the mission */
export const AFTER = {
	wounded: 60,
	dead: 90,
	willow: 30,
	ledgerWillow: 20,
	/** The wounded's clocks, in seconds: from the gravest to the lightest (shorter on Ledger) */
	clocks: [180, 1200],
	ledgerClocks: [150, 900],
	/** The hour; Wick, the teacher, the legion, Tarin's riders */
	hour: 1800,
	wickAt: 180,
	teacherAt: 300,
	legionAt: 600,
	tarinAt: 1200,
	taken: 20,
	legionaries: 18
}

type Phase = 'hour' | 'outro' | 'over'

export interface AfterState {
	active: boolean
	phase: Phase
	watch?: 'yes' | 'notYet'
	edrin?: number
	said: string[]
}

export const afterState = defineComponent<AfterState>({ id: 'warden.b2.after', default: () => ({ active: false, phase: 'hour', said: [] }) })

const stateOf = (world: World) => world.state(afterState)
const change = (world: World, to: Partial<AfterState>) => world.setState(afterState, { ...stateOf(world), ...to })
const open = (world: World, id: string) => world.objectives.has(PLAYER, id) && world.objectives.get(PLAYER, id).status === 'open'
const say = (world: World, speaker: string, text: string, seconds = 4) => world.dialog.say(PLAYER, { speaker, text, seconds })

function once(world: World, what: string): boolean {
	const { said } = stateOf(world)
	if (said.includes(what)) return false
	change(world, { said: [...said, what] })
	return true
}

/** The wounded still to treat */
const stillToTreat = (world: World) => [...world.index.with(wound)].filter((each) => each.alive && each.get(wound)).length

/** No fighting and no building today: the player's units are refused both */
const noFighting = defineHook({
	hook: 'beforeOrder',
	id: 'warden.b2.after.noFighting',
	run(world, event) {
		if (!stateOf(world).active || event.entity.owner !== PLAYER) return
		if (event.order.type === 'attack' || event.order.type === 'build') event.rejected = true
	}
})

// ---- the sequences

const begin = defineSequence({ id: 'warden.b2.after.begin', steps: [
	wait(0),
	cinematic(CINE['b2.after.intro'], { to: PLAYER, hold: true, wait: 'ended' }),
	(world) => {
		// Edrin rides in, with his bag
		const anneth = world.named('anneth')
		const edrin = world.spawn(UNIT.edrin, PLAYER, anneth ? { x: anneth.pos.x - 2, z: anneth.pos.z } : world.map.point('ridge'), {
			level: 13
		} as never)
		change(world, { edrin: edrin.id })
		world.hint(PLAYER, MSG['b2.after.hint.triage'], { seconds: 12 })
		world.hint(PLAYER, MSG['b2.after.hint.willow'], { seconds: 12 })
		world.hint(PLAYER, MSG['b2.after.hint.names'], { seconds: 12 })
	},
	...talk(PLAYER, [{ speaker: SPEAKER['warden.anneth'], text: MSG['b2.after.intro.1'], seconds: 5 }])
] })

/** The hour's people: Wick, the teacher, the legion, Tarin's riders and Mael's bread */
const theHour = defineSequence({ id: 'warden.b2.after.hour', steps: [
	waitUntil((world) => world.time >= AFTER.wickAt),
	...talk(PLAYER, [{ speaker: SPEAKER['warden.wick'], text: MSG['b2.after.wick.1'], seconds: 5 }]),
	waitUntil((world) => world.time >= AFTER.teacherAt),
	...talk(PLAYER, [{ speaker: SPEAKER['warden.teacher'], text: MSG['b2.after.teacher.1'], seconds: 6 }]),
	waitUntil((world) => world.time >= AFTER.legionAt),
	(world) => {
		const at = world.map.point('legionPoint')
		const orr = world.spawn(UNIT.prefect, CORVANE, at)
		const legion = Array.from({ length: AFTER.legionaries }, (_, i) =>
			world.spawn(UNIT.legionary, CORVANE, { x: at.x + (i % 6) - 3, z: at.z - 2 - Math.floor(i / 6) })
		)
		formSquare(world, legion, at, 5)
		for (const each of [orr, ...legion]) each.set(stance, 'noAttack')
	},
	cinematic(CINE['b2.after.legion'], { to: PLAYER, hold: true, wait: 'ended' }),
	(world) => {
		if (open(world, theLegion.id)) world.objectives.complete(PLAYER, theLegion.id)
	},
	waitUntil((world) => world.time >= AFTER.tarinAt),
	(world) => {
		// Tarin's riders at the circle's edge with twenty of the taken; Tarin does not come in. Mael does, with bread
		const at = world.map.point('tarinRiders')
		const tarin = world.spawn(UNIT.tarin, ALLY, at)
		for (let i = 0; i < 6; i++) world.spawn(UNIT.oathRider, ALLY, { x: at.x - 2 - (i % 3) * 2, z: at.z - 3 - Math.floor(i / 3) * 2 })
		const hearth = world.named('hearth')
		for (let i = 0; i < AFTER.taken; i++) {
			const each = world.spawn(UNIT.kinsman, PLAYER, { x: at.x - 6 - (i % 5), z: at.z + 2 - Math.floor(i / 5) })
			if (hearth)
				world.issue({
					type: 'order',
					player: PLAYER,
					entities: [each.id],
					order: { type: 'move', point: { x: hearth.pos.x + 6 + (i % 5), z: hearth.pos.z - 6 } }
				})
		}
		void tarin
		const mael = world.spawn(UNIT.mael, ALLY, { x: at.x - 4, z: at.z - 2 })
		if (hearth) mael.order('move', { x: hearth.pos.x + 3, z: hearth.pos.z - 2 })
	},
	...talk(PLAYER, [
		{ speaker: SPEAKER['warden.tarin'], text: MSG['b2.after.taken.1'], seconds: 5 },
		{ speaker: SPEAKER['warden.mael'], text: MSG['b2.after.mael.1'], seconds: 4 }
	])
] })

/** The hour over, or the wounded all treated or gone: night, Caddoc's proposal, the ninety names */
const theNight = defineSequence({ id: 'warden.b2.after.night', steps: [
	waitUntil((world) => stateOf(world).said.includes('begun') && (world.time >= AFTER.hour || stillToTreat(world) === 0)),
	(world) => {
		change(world, { phase: 'outro' })
		world.clock.setHour(21)
		if (open(world, theTriage.id)) world.objectives.complete(PLAYER, theTriage.id)
	},
	cinematic(CINE['b2.after.outro'], { to: PLAYER, hold: true, wait: 'ended' }),
	(world) => {
		const watch = stateOf(world).watch ?? 'notYet'
		change(world, { watch })
		if (open(world, hearCaddoc.id)) world.objectives.complete(PLAYER, hearCaddoc.id)
		playCinematic(world, CINE['b2.after.page'], { to: PLAYER, hold: true, params: { watch } })
	},
	waitUntil((world) => stateOf(world).said.includes('pageEnded')),
	(world) => {
		change(world, { phase: 'over' })
		const triage = triageOf(world)
		rate(world, starsFor([triage.lost === 0, triage.saved >= 40, namesWalk(world) >= AFTER.dead / 2]))
		for (const objective of [theTriage, theNames, theLegion, hearCaddoc])
			if (open(world, objective.id)) world.objectives.complete(PLAYER, objective.id)
	}
] })

/** Begun: the wounded laid in the hall and the fields, the dead where they fell */
export const layThemOut = defineTimer<object>({ id: 'warden.b2.after.lay', run: (world) => {
	if (!once(world, 'begun')) return
	const hall = world.map.regions.find((each) => each.name === 'hallFloor')!.shape as { x: number; z: number; radius: number }
	const burnt = world.map.regions.find((each) => each.name === 'burnt')!.shape as { x: number; z: number; radius: number }
	const [shortest, longest] = world.state(afterClocks)
	// on dry ground: turned on round the circle until it is
	const dry = (middle: { x: number; z: number }, turn: number, far: number) => {
		for (let i = 0; i < 12; i++) {
			const at = { x: middle.x + Math.cos(turn + i * 0.4) * far, z: middle.z + Math.sin(turn + i * 0.4) * far }
			if (world.terrain.water[Math.floor(at.z) * world.terrain.width + Math.floor(at.x)] === 0) return at
		}
		return { x: middle.x, z: middle.z }
	}
	for (let i = 0; i < AFTER.wounded; i++) {
		const inHall = i < 40
		const turn = i * 2.39996
		const far = inHall ? 1.5 + (i % 6) : burnt.radius - 6 - (i % 5) * 2
		const middle = inHall ? hall : burnt
		const seconds = shortest + ((i * 37) % 60) * ((longest - shortest) / 59)
		addWounded(world, dry(middle, turn, far), seconds)
	}
	for (let i = 0; i < AFTER.dead; i++) {
		const turn = i * 2.39996 + 0.7
		const far = 23 + ((i * 13) % 16)
		layBody(world, dry(burnt, turn, far), MSG[`b2.after.dead.${String(i + 1).padStart(2, '0')}` as WardenMessage])
	}
	world.named('tomasBody')?.set(bodyName, { name: MSG['b2.after.tomas.1'], found: false })
} })

/** The wounded's clocks for the difficulty, kept */
export const afterClocks = defineComponent<number[]>({ id: 'warden.b2.after.clocks', default: () => AFTER.clocks })

// ---- the listeners

/** A name written: the walk's count; Tomas's, Caddoc's word and Edrin's */
const written = defineListener({
	id: 'warden.b2.after.written',
	event: nameWrittenDown,
	run(world, { name, written: count }) {
		if (!stateOf(world).active) return
		if (open(world, theNames.id)) world.objectives.progress(PLAYER, theNames.id, Math.min(count, AFTER.dead + 1))
		if (name === MSG['b2.after.tomas.1'] && once(world, 'tomas')) world.sequences.start(tomasWritten)
	}
})

const tomasWritten = defineSequence({ id: 'warden.b2.after.tomas', steps: [
	...talk(PLAYER, [
		{ speaker: SPEAKER['warden.caddoc'], text: MSG['b2.after.tomas.2'], seconds: 3 },
		{ speaker: SPEAKER['warden.edrin'], text: MSG['b2.after.tomas.3'], seconds: 3 }
	])
] })

/** A wounded lost: the first time, the word */
const lost = defineListener({
	id: 'warden.b2.after.lost',
	event: woundLost,
	run(world) {
		if (stateOf(world).active && once(world, 'lostOne')) say(world, SPEAKER['warden.anneth'], MSG['b2.after.lost.1'], 4)
	}
})

/** Caddoc's Watch: yes, or not yet */
const chosen = defineListener({
	id: 'warden.b2.after.chosen',
	event: cinematicChoice,
	run(world, { cinematic: id, question, choice }) {
		if (stateOf(world).active && id === CINE['b2.after.outro'] && question === 'watch') change(world, { watch: choice === 'yes' ? 'yes' : 'notYet' })
	}
})

const pageOver = defineListener({
	id: 'warden.b2.after.pageOver',
	event: cinematicEnded,
	run(world, { cinematic: id }) {
		if (stateOf(world).active && id === CINE['b2.after.page']) once(world, 'pageEnded')
	}
})

export const afterSequences = [begin, theHour, theNight, tomasWritten]
export const afterListeners = [written, lost, chosen, pageOver]
export const afterTimers = [layThemOut]
export const afterComponents = [afterState, afterClocks]
export const afterHooks = [noFighting]

/** What After carries on: the triage, the names on the walk, what Edrin said to Caddoc */
export function afterCarry(world: World): Pick<WardenData, 'triage' | 'namesWalk' | 'watchWords'> {
	const { saved, lost: count } = triageOf(world)
	return { triage: { saved, lost: count }, namesWalk: namesWalk(world), watchWords: stateOf(world).watch ?? 'notYet' }
}

/** Gives the mission: once, as the world is made (`fresh`); a game loaded from a save has it all already */
export function after(world: World, fresh: boolean, difficulty?: string, _data: Partial<WardenData> = {}): void {
	if (!fresh) return
	change(world, { active: true })
	const { objectives } = world
	objectives.add(PLAYER, theTriage)
	objectives.add(PLAYER, theNames, { progress: { value: 0, max: AFTER.dead + 1 } })
	objectives.add(PLAYER, theLegion)
	objectives.add(PLAYER, hearCaddoc)
	for (const other of [CORVANE, ALLY]) world.sides.setRelation(PLAYER, other, 'neutral')
	world.computers.seat(CORVANE, { brain: legionBrain })
	setWillow(world, atDifficulty(difficulty, { warden: AFTER.willow, ledger: AFTER.ledgerWillow }))
	world.setState(afterClocks, atDifficulty(difficulty, { warden: AFTER.clocks, ledger: AFTER.ledgerClocks }))
	world.timers.after(0.1, layThemOut, {})
	for (const sequence of [begin, theHour, theNight]) world.sequences.start(sequence)
}
