import {
	cinematic,
	cinematicEnded,
	defineComponent,
	defineHook,
	defineListener,
	defineObjective,
	defineSequence,
	defineTimer,
	enteredArea,
	entityDied,
	type Entity,
	playCinematic,
	wait,
	waitUntil,
	type World
} from '@v12-engine/engine'
import { ALLY, CINE, ENEMY, MSG, OBJ, PLAYER, SPEAKER, UNIT } from '../../../ids'
import { spireAgentsBrain } from '../../ai/b2'
import type { WardenData } from '../../carry'
import { atDifficulty } from '../../difficulty'
import { rate, starsFor } from '../../rating'
import { converge, partiesMet, setDeepHall, setIron } from '../../systems/iron'

/*
 * II.5 The Spire (`campaign.md` Part 4, Book II; `book-two.md` §10): Year 6. Edrin, Sera, Anneth and ten Wardens in by
 * the west causeway; Tarin, Ysolt and ten of Harrow's by the east, on their own way through the halls until the two
 * parties meet, then one under the player's hand. Cassandrel's agents ahead in the alcoves with a map: the one who has
 * it runs for the lagoon when he is hunted, and it passes to another as they fall; the last one down drops it. The iron
 * in the middle hall: nothing is cast near it, and the first time Edrin comes to it, everyone feels it. The throne-hall
 * is sealed from the iron by an iron door; the library's book opens the glyph door from the west hall (I.4), else the
 * long way from the east hall through the flooded deep hall, which Sera's Pump drains. With the map taken and Edrin in
 * the throne-hall, Tarin calls the Moot there; out onto the causeway at evening
 */

/** The names the mission reads on its map (`campaign.md`, II.5's _Engine notes_) */
export const SPIRE_NAMES = [
	'causewayW',
	'causewayE',
	'spire',
	'healersTower',
	'westHall',
	'eastHall',
	'ironHall',
	'deepHall',
	'throneHall',
	'pumpSite',
	'ironDoor',
	'glyphDoor',
	'iron',
	'agentsExit',
	'alcove1',
	'eastHallMiddle',
	'westHallMiddle',
	'tarin',
	'ysolt',
	'edrin',
	'sera',
	'anneth'
] as const

export const takeTheMap = defineObjective({ id: OBJ['warden.b2.spire.map'], text: MSG['b2.spire.obj.map'] })
export const reachTheHall = defineObjective({ id: OBJ['warden.b2.spire.hall'], text: MSG['b2.spire.obj.hall'] })
export const edrinLives = defineObjective({ id: OBJ['warden.b2.spire.edrin'], text: MSG['b2.spire.obj.edrin'] })
export const ysoltToTheIron = defineObjective({ id: OBJ['warden.b2.spire.ysolt'], text: MSG['b2.spire.obj.ysolt'], required: false })

/** The numbers of the mission */
export const SPIRE = {
	agents: 6,
	ledgerAgents: 9,
	/** How near a hunter comes before the map runs, and how near the way out it is gone */
	hunted: 9,
	gone: 3,
	/** How near the iron Ysolt reads it */
	reads: 4,
	/** The deep hall fills again on Ledger, after so long */
	refills: 180,
	/** Harrow's party walks a hall every so often */
	walks: 40
}

type Phase = 'halls' | 'throne' | 'outro' | 'over'

export interface SpireState {
	active: boolean
	phase: Phase
	agents: number[]
	carrier?: number
	running: boolean
	map?: 'taken' | 'lost'
	inHall: boolean
	ysoltIron: boolean
	library: boolean
	said: string[]
}

export const spireState = defineComponent<SpireState>({ id: 'warden.b2.spire', default: () => ({ active: false, phase: 'halls', agents: [], running: false, inHall: false, ysoltIron: false, library: false, said: [] }) })

const stateOf = (world: World) => world.state(spireState)
const change = (world: World, to: Partial<SpireState>) => world.setState(spireState, { ...stateOf(world), ...to })
const open = (world: World, id: string) => world.objectives.has(PLAYER, id) && world.objectives.get(PLAYER, id).status === 'open'
const say = (world: World, speaker: string, text: string, seconds = 4) => world.dialog.say(PLAYER, { speaker, text, seconds })
const distance = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)

function once(world: World, what: string): boolean {
	const { said } = stateOf(world)
	if (said.includes(what)) return false
	change(world, { said: [...said, what] })
	return true
}

const agentsStanding = (world: World): Entity[] =>
	stateOf(world).agents.flatMap((id) => {
		const each = world.get(id)
		return each?.alive && each.owner === ENEMY ? [each] : []
	})

// ---- the doors

/** The iron door does not give, nor the glyph door to anything but the word */
const sealed = defineHook({
	hook: 'beforeDamage',
	id: 'warden.b2.spire.sealed',
	run(world, event) {
		if (!stateOf(world).active) return
		if (event.target === world.named('ironDoor') || event.target === world.named('glyphDoor')) event.cancelled = true
	}
})

// ---- the agents' map

/** Every second: the map with an agent, running when he is hunted; passed on as they fall; dropped by the last; gone at the lagoon */
export const theMap = defineTimer<object>({ id: 'warden.b2.spire.map', run: (world) => {
	const state = stateOf(world)
	if (!state.active || state.map) return
	const standing = agentsStanding(world)
	if (!standing.length) {
		change(world, { map: 'taken' })
		say(world, SPEAKER['warden.sera'], MSG['b2.spire.map.1'], 5)
		if (open(world, takeTheMap.id)) world.objectives.complete(PLAYER, takeTheMap.id)
		return
	}
	let carrier = world.get(state.carrier ?? -1)
	if (!carrier?.alive || carrier.owner !== ENEMY) {
		carrier = standing[0]
		change(world, { carrier: carrier.id, running: false })
	}
	const exit = world.map.point('agentsExit')
	if (distance(carrier.pos, exit) <= SPIRE.gone) {
		change(world, { map: 'lost' })
		world.kill(carrier, undefined, false, 'removed')
		if (open(world, takeTheMap.id)) world.objectives.fail(PLAYER, takeTheMap.id)
		return
	}
	const hunted = [...world.index.ownedBy(PLAYER)].some(
		(each) => each.alive && each.def.kind === 'unit' && distance(each.pos, carrier!.pos) <= SPIRE.hunted
	)
	if (hunted && !stateOf(world).running) {
		change(world, { running: true })
		world.computers.tell(ENEMY, 'map', { unit: carrier.id, exit: { x: exit.x, z: exit.z } })
		if (once(world, 'agentsAhead')) say(world, SPEAKER['warden.tomas'], MSG['b2.spire.agents.1'], 4)
	}
	// Ysolt at the iron, the first time: her reading
	const ysolt = world.named('ysolt')
	const iron = world.map.point('iron')
	if (ysolt?.alive && ysolt.owner === PLAYER && distance(ysolt.pos, iron) <= SPIRE.reads && !stateOf(world).ysoltIron) {
		change(world, { ysoltIron: true })
		say(world, SPEAKER['warden.ysolt'], MSG['b2.spire.ysolt.1'], 6)
		if (open(world, ysoltToTheIron.id)) world.objectives.complete(PLAYER, ysoltToTheIron.id)
	}
} })

// ---- the sequences

const begin = defineSequence({ id: 'warden.b2.spire.begin', steps: [
	wait(0),
	cinematic(CINE['b2.spire.intro'], { to: PLAYER, hold: true, wait: 'ended' }),
	(world) => {
		world.hint(PLAYER, MSG['b2.spire.hint.parties'], { seconds: 12 })
		world.hint(PLAYER, MSG['b2.spire.hint.lanterns'], { seconds: 12 })
	}
] })

/** The iron, the first time Edrin is at it */
const theIron = defineSequence({ id: 'warden.b2.spire.iron', steps: [
	cinematic(CINE['b2.spire.iron'], { to: PLAYER, hold: true, wait: 'ended' }),
	(world) => world.hint(PLAYER, MSG['b2.spire.silence'], { seconds: 8 })
] })

/** The throne-hall with the map taken: Tarin calls the Moot; out on the causeway; won */
const theThrone = defineSequence({ id: 'warden.b2.spire.throne', steps: [
	waitUntil((world) => stateOf(world).inHall && stateOf(world).map === 'taken'),
	(world) => change(world, { phase: 'throne' }),
	cinematic(CINE['b2.spire.throne'], { to: PLAYER, hold: true, wait: 'ended' }),
	(world) => {
		change(world, { phase: 'outro' })
		playCinematic(world, CINE['b2.spire.outro'], { to: PLAYER, hold: true, params: { ysolt: stateOf(world).ysoltIron ? 'yes' : 'no' } })
	},
	waitUntil((world) => stateOf(world).said.includes('outroEnded')),
	(world) => {
		change(world, { phase: 'over' })
		const state = stateOf(world)
		const edrin = world.named('edrin')
		rate(world, starsFor([state.ysoltIron, (edrin?.health ?? 0) >= (edrin?.maxHealth ?? 1) / 2, state.library]))
		for (const objective of [takeTheMap, reachTheHall, edrinLives, ysoltToTheIron])
			if (open(world, objective.id)) world.objectives.complete(PLAYER, objective.id)
	}
] })

// ---- the listeners

/** Into the halls: Sera at the walls, the glyph door, the iron, the throne-hall */
const halls = defineListener({
	id: 'warden.b2.spire.halls',
	event: enteredArea,
	run(world, { area, entity }) {
		const state = stateOf(world)
		if (!state.active || entity.owner !== PLAYER) return
		if (area === 'westHall' && entity.def.id === UNIT.sera && once(world, 'walls')) {
			say(world, SPEAKER['warden.sera'], MSG['b2.spire.walls.1'], 5)
			if (state.library) {
				say(world, SPEAKER['warden.sera'], MSG['b2.spire.glyph.1'], 5)
				const door = world.named('glyphDoor')
				if (door?.alive) world.kill(door, undefined, false, 'removed')
			} else {
				say(world, SPEAKER['warden.tomas'], MSG['b2.spire.longWay.1'], 5)
				world.hint(PLAYER, MSG['b2.spire.hint.pump'], { seconds: 10 })
			}
		}
		if (area === 'ironHall' && entity.def.id === UNIT.edrin && once(world, 'iron')) world.sequences.start(theIron)
		if (area === 'throneHall' && entity.def.id === UNIT.edrin && !state.inHall) {
			change(world, { inHall: true })
			if (open(world, reachTheHall.id)) world.objectives.progress(PLAYER, reachTheHall.id, 1)
		}
	}
})

/** The two parties met: Tarin's word */
const met = defineListener({
	id: 'warden.b2.spire.met',
	event: partiesMet,
	run(world) {
		if (stateOf(world).active && once(world, 'met')) say(world, SPEAKER['warden.tarin'], MSG['b2.spire.met.1'], 4)
	}
})

/** Edrin down: the mission lost */
const edrinFell = defineListener({
	id: 'warden.b2.spire.edrin',
	event: entityDied,
	run(world, { entity, reason }) {
		if (!stateOf(world).active || reason === 'removed' || entity.def.id !== UNIT.edrin || entity.owner !== PLAYER) return
		if (open(world, edrinLives.id)) world.objectives.fail(PLAYER, edrinLives.id, MSG['b2.edrinFell'])
	}
})

const outroOver = defineListener({
	id: 'warden.b2.spire.outroOver',
	event: cinematicEnded,
	run(world, { cinematic: id }) {
		if (stateOf(world).active && id === CINE['b2.spire.outro']) once(world, 'outroEnded')
	}
})

export const spireSequences = [begin, theIron, theThrone]
export const spireListeners = [halls, met, edrinFell, outroOver]
export const spireTimers = [theMap]
export const spireComponents = [spireState]
export const spireHooks = [sealed]

/** What The Spire carries on: the agents' map, Ysolt at the iron */
export function spireCarry(world: World): Pick<WardenData, 'agentsMap' | 'ysoltIron'> {
	return { agentsMap: stateOf(world).map === 'taken', ysoltIron: stateOf(world).ysoltIron }
}

/** Gives the mission: once, as the world is made (`fresh`); a game loaded from a save has it all already */
export function spire(world: World, fresh: boolean, difficulty?: string, data: Partial<WardenData> = {}): void {
	if (!fresh) return
	change(world, { active: true, library: !!data.library })
	const { objectives } = world
	objectives.add(PLAYER, takeTheMap)
	objectives.add(PLAYER, reachTheHall, { progress: { value: 0, max: 1 } })
	objectives.add(PLAYER, edrinLives)
	objectives.add(PLAYER, ysoltToTheIron)
	world.sides.setRelation(PLAYER, ALLY, 'ally')

	setIron(world, 'iron')
	setDeepHall(world, 'deepHall', 'pumpSite', { seconds: 30, refills: atDifficulty(difficulty, { warden: 0, ledger: SPIRE.refills }) })
	converge(world, ALLY, ['causewayE', 'eastHallMiddle', 'iron'], { every: SPIRE.walks, reach: 10 })

	// the agents in the alcoves, the map with one of them
	const count = atDifficulty(difficulty, { warden: SPIRE.agents, ledger: SPIRE.ledgerAgents })
	const alcoves = Array.from({ length: 6 }, (_, i) => world.map.point(`alcove${i + 1}`))
	const agents = Array.from({ length: count }, (_, i) =>
		world.spawn(UNIT.agent, ENEMY, { x: alcoves[i % 6].x + Math.floor(i / 6), z: alcoves[i % 6].z })
	)
	change(world, { agents: agents.map((each) => each.id), carrier: agents[0]?.id })
	world.computers.seat(ENEMY, { brain: spireAgentsBrain })
	world.computers.tell(ENEMY, 'alcoves', { alcoves: alcoves.map(({ x, z }) => ({ x, z })) })

	world.timers.every(1, theMap, { data: {} })
	for (const sequence of [begin, theThrone]) world.sequences.start(sequence)
}
