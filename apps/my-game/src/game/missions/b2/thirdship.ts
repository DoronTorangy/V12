import {
	applyBuff,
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
import { ALLY, CINE, ENEMY, MSG, OBJ, PLAYER, SPEAKER, UNIT } from '../../../ids'
import { blockadeBrain } from '../../ai/b2'
import type { WardenData } from '../../carry'
import { atDifficulty } from '../../difficulty'
import { rate, starsFor } from '../../rating'
import { keepHearth } from '../../systems/hearth'
import { boarded, channelFog, crewSpared, fogLaid, runAground } from '../../systems/naval'
import { aboard, returnLanded } from '../../systems/return'

/*
 * II.3 The Third Ship (`campaign.md` Part 4, Book II; `book-two.md` §10): Year 5. The Resolve comes up the channel
 * through the shoals with two hundred of the Culling's last and Caddoc Fen, under her own master until she is within
 * hail of the quay's tower, then the player's to steer. Three of the Queen's galleys keep their loops on the deep water
 * and board what they catch (forty off the Resolve a time, a rowboat's all): fewer than a hundred aboard and the Return
 * has failed. They draw too much to follow into the shallows; Anneth's Sea-Fog hides every boat on the channel for a
 * minute. Captain Vey hails the Resolve, is answered with the Compact, and heaves to: she will not board. At eight
 * minutes the Ivory runs onto the rock: the Reach's boats may take her crew off, spared, or leave them to the tide. The
 * Resolve at the quay lands her people; Caddoc comes down the plank first
 */

/** The names the mission reads on its map (`campaign.md`, II.3's _Engine notes_) */
export const THIRDSHIP_NAMES = [
	'quay',
	'quayLanding',
	'tower',
	'resolve',
	'channel',
	'shoals',
	'fogBanks',
	'galley1',
	'galley2',
	'galley3',
	'galley1Loop',
	'galley2Loop',
	'galley3Loop',
	'vey',
	'veyLoop',
	'ivory',
	'ivoryRock',
	'halvan',
	'anneth',
	'edrin',
	'sera',
	'tomas'
] as const

export const bringTheResolve = defineObjective({ id: OBJ['warden.b2.thirdship.resolve'], text: MSG['b2.thirdship.obj.resolve'] })
export const keepAHundred = defineObjective({ id: OBJ['warden.b2.thirdship.aboard'], text: MSG['b2.thirdship.obj.aboard'] })
export const theIvory = defineObjective({ id: OBJ['warden.b2.thirdship.ivory'], text: MSG['b2.thirdship.obj.ivory'], required: false })

/** The numbers of the mission */
export const THIRDSHIP = {
	aboard: 200,
	least: 100,
	/** How near the tower the Resolve is within hail; how near Vey comes to hail */
	hail: 30,
	veyHails: 22,
	/** When the Ivory runs aground */
	ivoryAt: 480,
	/** The Resolve's master steers the channel a point at a time, this near before the next */
	steer: 5
}

type Phase = 'channel' | 'hail' | 'landed' | 'over'

export interface ThirdshipState {
	active: boolean
	phase: Phase
	resolve?: number
	at: number
	boardings: number
	landed: number
	veyMet: boolean
	ivoryCrew: boolean
	said: string[]
}

export const thirdshipState = defineComponent<ThirdshipState>({ id: 'warden.b2.thirdship', default: () => ({ active: false, phase: 'channel', at: 0, boardings: 0, landed: 0, veyMet: false, ivoryCrew: false, said: [] }) })

const stateOf = (world: World) => world.state(thirdshipState)
const change = (world: World, to: Partial<ThirdshipState>) => world.setState(thirdshipState, { ...stateOf(world), ...to })
const open = (world: World, id: string) => world.objectives.has(PLAYER, id) && world.objectives.get(PLAYER, id).status === 'open'
const say = (world: World, speaker: string, text: string, seconds = 4) => world.dialog.say(PLAYER, { speaker, text, seconds })
const distance = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)

function once(world: World, what: string): boolean {
	const { said } = stateOf(world)
	if (said.includes(what)) return false
	change(world, { said: [...said, what] })
	return true
}

const resolveOf = (world: World): Entity | undefined => {
	const ship = world.get(stateOf(world).resolve ?? -1)
	return ship?.alive ? ship : undefined
}

// ---- the Resolve

/** Every second: her master steers her up the channel until she is within hail; then she is the player's */
export const steer = defineTimer<object>({ id: 'warden.b2.thirdship.steer', run: (world) => {
	const state = stateOf(world)
	const ship = resolveOf(world)
	if (!state.active || !ship) return
	if (state.phase === 'channel') {
		const tower = world.named('tower')
		if (tower && distance(ship.pos, tower.pos) <= THIRDSHIP.hail) {
			change(world, { phase: 'hail' })
			world.setOwner(ship, PLAYER)
			say(world, SPEAKER['warden.anneth'], MSG['b2.thirdship.hail.1'], 4)
			return
		}
		const points = world.map.path('channel').points
		let at = state.at
		if (at < points.length - 1 && distance(ship.pos, points[at]) < THIRDSHIP.steer) at++
		if (at !== state.at) change(world, { at })
		ship.order('move', points[at])
	}
	// Vey near the Resolve: her hail, once
	const vey = world.named('vey')
	if (vey?.alive && !state.veyMet && distance(vey.pos, ship.pos) <= THIRDSHIP.veyHails && once(world, 'veyHails')) world.sequences.start(veyHails)
} })

/** The Ivory on the rock */
export const ivoryAground = defineTimer<object>({ id: 'warden.b2.thirdship.ivory', run: (world) => {
	const ivory = world.named('ivory')
	if (!ivory?.alive) return
	// on the rock's edge, her keel on it
	const rock = world.map.point('ivoryRock')
	world.place(ivory, { x: rock.x, z: rock.z - 5 })
	runAground(world, ivory)
	world.sequences.start(onTheRock)
} })

// ---- the sequences

const begin = defineSequence({ id: 'warden.b2.thirdship.begin', steps: [
	wait(0),
	cinematic(CINE['b2.thirdship.intro'], { to: PLAYER, hold: true, wait: 'ended' }),
	(world) => {
		world.hint(PLAYER, MSG['b2.thirdship.hint.galleys'], { seconds: 12 })
		world.hint(PLAYER, MSG['b2.thirdship.hint.shoals'], { seconds: 12 })
		world.hint(PLAYER, MSG['b2.thirdship.hint.fog'], { seconds: 12 })
	},
	wait(30),
	...talk(PLAYER, [{ speaker: SPEAKER['warden.caddoc'], text: MSG['b2.thirdship.caddoc.1'], seconds: 4 }])
] })

const veyHails = defineSequence({ id: 'warden.b2.thirdship.veyHails', steps: [
	cinematic(CINE['b2.thirdship.vey'], { to: PLAYER, hold: true, wait: 'ended' }),
	(world) => {
		change(world, { veyMet: true })
		const vey = world.named('vey')
		if (vey?.alive) applyBuff(world, vey, 'heaveTo', 60)
	}
] })

const onTheRock = defineSequence({ id: 'warden.b2.thirdship.rock', steps: [
	...talk(PLAYER, [
		{ speaker: SPEAKER['warden.tomas'], text: MSG['b2.thirdship.ivory.1'], seconds: 4 },
		{ speaker: SPEAKER['warden.edrin'], text: MSG['b2.thirdship.ivory.2'], seconds: 4 }
	])
] })

/** The Resolve at the quay: her people ashore, Caddoc first; the outro; won */
const landedSequence = defineSequence({ id: 'warden.b2.thirdship.landed', steps: [
	waitUntil((world) => stateOf(world).phase === 'landed'),
	(world) => {
		const at = world.map.point('quayLanding')
		world.spawn(UNIT.caddoc, PLAYER, { x: at.x + 1, z: at.z }, { level: 4 } as never)
		if (open(world, theIvory.id) && !stateOf(world).ivoryCrew) say(world, SPEAKER['warden.caddoc'], MSG['b2.thirdship.ivoryLeft.1'], 4)
	},
	wait(1),
	(world) => playCinematic(world, CINE['b2.thirdship.outro'], { to: PLAYER, hold: true, params: { landed: stateOf(world).landed } }),
	waitUntil((world) => stateOf(world).said.includes('outroEnded')),
	(world) => {
		change(world, { phase: 'over' })
		const state = stateOf(world)
		rate(world, starsFor([state.landed >= 180, state.veyMet, state.ivoryCrew]))
		for (const objective of [bringTheResolve, keepAHundred, theIvory]) if (open(world, objective.id)) world.objectives.complete(PLAYER, objective.id)
	}
] })

// ---- the listeners

/** A boarding: of the Resolve, forty fewer; under a hundred aboard, failed */
const wasBoarded = defineListener({
	id: 'warden.b2.thirdship.boarded',
	event: boarded,
	run(world, { boat }) {
		const state = stateOf(world)
		if (!state.active) return
		if (once(world, 'boardedLine')) say(world, SPEAKER['warden.tomas'], MSG['b2.thirdship.boarded.1'], 4)
		if (boat !== state.resolve) return
		change(world, { boardings: state.boardings + 1 })
		const ship = resolveOf(world)
		if ((ship?.get(aboard) ?? 0) < THIRDSHIP.least && open(world, keepAHundred.id)) world.objectives.fail(PLAYER, keepAHundred.id)
	}
})

/** Fog laid over the channel: the word to go */
const fogged = defineListener({
	id: 'warden.b2.thirdship.fog',
	event: fogLaid,
	run(world) {
		if (stateOf(world).active && once(world, 'fogLine')) say(world, SPEAKER['warden.anneth'], MSG['b2.thirdship.fog.1'], 4)
	}
})

/** The Ivory's crew taken off by the Reach's boats: spared */
const ivoryTaken = defineListener({
	id: 'warden.b2.thirdship.ivoryTaken',
	event: crewSpared,
	run(world, { galley }) {
		if (!stateOf(world).active || world.named('ivory')?.id !== galley) return
		change(world, { ivoryCrew: true })
		if (open(world, theIvory.id)) world.objectives.complete(PLAYER, theIvory.id)
	}
})

/** The Resolve at the quay, her people ashore */
const atTheQuay = defineListener({
	id: 'warden.b2.thirdship.atTheQuay',
	event: returnLanded,
	run(world, { ship, people }) {
		const state = stateOf(world)
		if (!state.active || ship !== state.resolve || state.phase === 'landed' || state.phase === 'over') return
		change(world, { phase: 'landed', landed: people })
		if (open(world, bringTheResolve.id)) world.objectives.progress(PLAYER, bringTheResolve.id, 1)
	}
})

/** The Resolve sunk, or Edrin dead: lost */
const lost = defineListener({
	id: 'warden.b2.thirdship.lost',
	event: entityDied,
	run(world, { entity, reason }) {
		const state = stateOf(world)
		if (!state.active || reason === 'removed' || !open(world, bringTheResolve.id)) return
		if (entity.id === state.resolve) world.objectives.fail(PLAYER, bringTheResolve.id)
		if (entity.def.id === UNIT.edrin && entity.owner === PLAYER) world.objectives.fail(PLAYER, bringTheResolve.id, MSG['b2.edrinFell'])
	}
})

const outroOver = defineListener({
	id: 'warden.b2.thirdship.outroOver',
	event: cinematicEnded,
	run(world, { cinematic: id }) {
		if (stateOf(world).active && id === CINE['b2.thirdship.outro']) once(world, 'outroEnded')
	}
})

export const thirdshipSequences = [begin, veyHails, onTheRock, landedSequence]
export const thirdshipListeners = [wasBoarded, fogged, ivoryTaken, atTheQuay, lost, outroOver]
export const thirdshipTimers = [steer, ivoryAground]
export const thirdshipComponents = [thirdshipState]

/** What The Third Ship carries on: the people landed, Vey met, the Ivory's crew */
export function thirdshipCarry(world: World): Pick<WardenData, 'resolve' | 'veyMet' | 'ivoryCrew'> {
	const state = stateOf(world)
	return { resolve: state.landed, veyMet: state.veyMet, ivoryCrew: state.ivoryCrew }
}

/** Gives the mission: once, as the world is made (`fresh`); a game loaded from a save has it all already */
export function thirdship(world: World, fresh: boolean, difficulty?: string, _data: Partial<WardenData> = {}): void {
	if (!fresh) return
	change(world, { active: true })
	const { objectives } = world
	objectives.add(PLAYER, bringTheResolve, { progress: { value: 0, max: 1 } })
	objectives.add(PLAYER, keepAHundred)
	objectives.add(PLAYER, theIvory)
	keepHearth(world, PLAYER)
	channelFog(world)

	// the Resolve at the map's foot, two hundred aboard, her own master's until she is within hail
	const ship = world.spawn(UNIT.ship, ALLY, world.map.point('resolve'))
	ship.set(aboard, THIRDSHIP.aboard)
	change(world, { resolve: ship.id })
	world.sides.shareVision(world.player(ALLY).team, world.player(PLAYER).team, true)

	// the blockade: the Queen's galleys on their loops, Vey's on hers; a fourth on Ledger, on the second's
	world.computers.seat(ENEMY, { brain: blockadeBrain })
	const loops = ['galley1', 'galley2', 'galley3', 'vey'].flatMap((name) => {
		const unit = world.named(name)
		return unit ? [{ unit: unit.id, points: world.map.path(`${name}Loop`).points.map(({ x, z }) => ({ x, z })) }] : []
	})
	if (atDifficulty(difficulty, { warden: false, ledger: true })) {
		const fourth = world.spawn(UNIT.galley, ENEMY, world.map.path('galley2Loop').points[2])
		loops.push({ unit: fourth.id, points: [...world.map.path('galley2Loop').points].reverse().map(({ x, z }) => ({ x, z })) })
	}
	world.computers.tell(ENEMY, 'loops', { loops })

	world.timers.every(1, steer, { data: {} })
	world.timers.after(THIRDSHIP.ivoryAt, ivoryAground, {})
	for (const sequence of [begin, landedSequence]) world.sequences.start(sequence)
}
