import {
	type AbilityDef,
	board,
	cinematic,
	cinematicEnded,
	createItem,
	damaged,
	defineComponent,
	defineEffect,
	defineListener,
	defineObjective,
	defineSequence,
	defineTimer,
	dropOnGround,
	type EffectType,
	type Entity,
	entityDied,
	MAP_NEUTRAL,
	playCinematic,
	talk,
	wait,
	waitUntil,
	type World
} from '@v12-engine/engine'
import { CINE, ENEMY, MSG, OBJ, PLAYER, SPEAKER, UNIT } from '../../../ids'
import { inPlay } from '../../bounds'
import type { WardenData } from '../../carry'
import { rate, starsFor } from '../../rating'
import { atDifficulty } from '../../difficulty'
import { missionBrain } from '@v12-engine/engine/ai'
import { agents } from '../../ai/agents'
import { barked, dogsWake, leavesTracks } from '../../systems/alarm'
import { heldCaptive, surrenders } from '../../systems/downed'
import { isSluiceOpen, setSluice } from '../../systems/dykes'
import { addTideRegion, setTides } from '../../systems/tide'

/*
 * I.6 The Queen's Gift (`campaign.md` Part 4; `book-one.md` §10): the player hunts, with the tide for a clock and an
 * envoy's immunity for a rule. Pell's six servants, Cassandrel's agents, work along the great dyke in the sleet opening
 * the sluices one by one (each a ten-second turn of the wheel), hiding in the reeds, fleeing what sees them, fighting
 * when cornered, giving themselves up when three stand round them. At midnight the tide floods every field whose sluice
 * stands open: a field lost until summer. They are found by their work, by their boot-prints in the frost, by the Wick
 * farm's dogs. Sera shuts a sluice at once; anyone else takes twenty seconds. One taken alive has the Queen's gold in his
 * purse. Then the envoy is walked to his galley, untouched: an envoy is an envoy
 */

/** The names the mission reads on its map (`campaign.md`, I.6's _Engine notes_) */
export const GIFT_NAMES = [
	'hall',
	'hearth',
	'pell',
	'galley',
	'gangplank',
	'dyke',
	...Array.from({ length: 12 }, (_, i) => `sluice${String(i + 1).padStart(2, '0')}`),
	...Array.from({ length: 12 }, (_, i) => `fields${String(i + 1).padStart(2, '0')}`),
	...Array.from({ length: 6 }, (_, i) => `agent${String(i + 1).padStart(2, '0')}`),
	'reeds',
	'wickDogs',
	'hallYard',
	'sea',
	'edrin',
	'sera',
	'anneth',
	'tomas'
] as const

const SLUICES = Array.from({ length: 12 }, (_, i) => `sluice${String(i + 1).padStart(2, '0')}`)
const FIELDS = Array.from({ length: 12 }, (_, i) => `fields${String(i + 1).padStart(2, '0')}`)

export const findTheSaboteurs = defineObjective({ id: OBJ['warden.b1.gift.saboteurs'], text: MSG['b1.gift.obj.saboteurs'] })
export const closeTheSluices = defineObjective({ id: OBJ['warden.b1.gift.sluices'], text: MSG['b1.gift.obj.sluices'] })
export const oneAlive = defineObjective({ id: OBJ['warden.b1.gift.alive'], text: MSG['b1.gift.obj.alive'], required: false })
export const theEnvoy = defineObjective({ id: OBJ['warden.b1.gift.envoy'], text: MSG['b1.gift.obj.envoy'] })

/** The numbers of the mission */
export const GIFT = {
	/** The midnight tide, in seconds: twelve minutes (nine on Ledger) */
	midnight: 12 * 60,
	ledgerMidnight: 9 * 60,
	/** Seconds an agent takes to open a sluice, and anyone but Sera to shut one */
	open: 10,
	shut: 20,
	/** How near a hunter an agent keeps away from a sluice, and flees from */
	wary: 6,
	flees: 8,
	/** The sluices open at the start */
	openAtStart: ['sluice02', 'sluice06', 'sluice10']
}

type AgentWork = { agent: number; sluice?: string; since?: number }

/** What the mission keeps */
export interface GiftState {
	midnight: number
	timer?: number
	work: AgentWork[]
	flooded: string[]
	said: string[]
	proof: boolean
	alive: boolean
	high: boolean
	envoyHarmed: boolean
	envoy?: number
	galley?: number
	sailed: boolean
	/** The sluices still shut, as the computer was last told them */
	told?: string
}

export const giftState = defineComponent<GiftState>({ id: 'warden.b1.gift', default: () => ({
		midnight: GIFT.midnight,
		work: [],
		flooded: [],
		said: [],
		proof: false,
		alive: false,
		high: false,
		envoyHarmed: false,
		sailed: false
	}) })

const stateOf = (world: World) => world.state(giftState)
const change = (world: World, to: Partial<GiftState>) => world.setState(giftState, { ...stateOf(world), ...to })
const open = (world: World, id: string) => world.objectives.has(PLAYER, id) && world.objectives.get(PLAYER, id).status === 'open'
const say = (world: World, speaker: string, text: string, seconds = 4) => world.dialog.say(PLAYER, { speaker, text, seconds })

function once(world: World, what: string): boolean {
	const { said } = stateOf(world)
	if (said.includes(what)) return false
	change(world, { said: [...said, what] })
	return true
}

const distance = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)

/** The agents still at work: alive, not held */
const agentsAtWork = (world: World): Entity[] =>
	stateOf(world)
		.work.map((each) => world.get(each.agent))
		.filter((each): each is Entity => !!each?.alive && !each.buffs.some((buff) => buff.id === 'captive'))

/** The hunters: the player's units that walk */
const hunters = (world: World) => [...world.index.ownedBy(PLAYER)].filter((each) => each.alive && each.def.kind === 'unit' && !each.hidden)

/** The sluices that stand open */
const openSluices = (world: World) =>
	SLUICES.filter((name) => {
		const sluice = world.named(name)
		return !!sluice && isSluiceOpen(sluice)
	})

// ---- the agents' work

/**
 * The agents' computer (T41): each to the nearest sluice still shut that no hunter he sees is near, away from one who
 * comes near, at one who corners him; to the galley at midnight
 */
export const pell = missionBrain({
	id: 'warden.b1.gift.pell',
	modules: [agents({ agent: UNIT.agent, flees: GIFT.flees, wary: GIFT.wary, cornered: 2, dyke: 21.5 })]
})

/**
 * The wheel, every second: an agent at a sluice still shut, with no hunter near him, turns it; ten seconds of it and it
 * stands open. Where the agents go is the computer's (`pell`): it is told the sluices still shut as they change
 */
export const agentsWork = defineTimer<object>({ id: 'warden.b1.gift.agents', run: (world) => {
	const state = stateOf(world)
	if (state.high) return
	const nearHunters = hunters(world)
	const shut = SLUICES.map((name) => ({ name, sluice: world.named(name) })).filter(({ sluice }) => !!sluice && !isSluiceOpen(sluice))
	const told = shut.map(({ name }) => name).join(' ')
	if (told !== state.told) {
		change(world, { told })
		world.computers.tell(ENEMY, 'sluices', { shut: shut.map(({ name, sluice }) => ({ name, x: sluice!.pos.x, z: sluice!.pos.z })) })
	}
	const work = stateOf(world).work.map((job) => {
		const agent = world.get(job.agent)
		if (!agent?.alive || agent.buffs.some((buff) => buff.id === 'captive')) return { agent: job.agent }
		if (nearHunters.some((each) => distance(each.pos, agent.pos) < GIFT.flees)) return { agent: job.agent }
		const at = shut.find(({ sluice }) => distance(sluice!.pos, agent.pos) < 2.5)
		if (!at) return { agent: job.agent }
		const since = job.sluice === at.name ? (job.since ?? world.time) : world.time
		if (world.time - since >= GIFT.open) {
			setSluice(world, at.sluice!, true)
			return { agent: job.agent }
		}
		return { agent: job.agent, sluice: at.name, since }
	})
	change(world, { work })
	// the boot-prints, the first time Edrin is near some
	const edrin = world.named('edrin')
	if (edrin && agentsAtWork(world).some((agent) => distance(agent.pos, edrin.pos) < 12) && once(world, 'prints'))
		say(world, SPEAKER['warden.edrin'], MSG['b1.gift.prints.1'], 4)
	if (open(world, findTheSaboteurs.id) && !agentsAtWork(world).length) world.objectives.complete(PLAYER, findTheSaboteurs.id)
	if (open(world, closeTheSluices.id) && !agentsAtWork(world).length && !openSluices(world).length)
		world.objectives.complete(PLAYER, closeTheSluices.id)
} })

// ---- shutting a sluice

declare module '@v12-engine/engine' {
	interface EffectTypes {
		'warden.shutSluice': object
	}
}

export const giftAbilities: AbilityDef[] = [
	{
		id: 'shutSluice',
		name: 'Shut the sluice',
		description: 'The wheel turned back and the gate shut: twenty seconds of it',
		hotkey: 'C',
		target: 'unit',
		targets: { allies: true, enemies: true, kinds: ['building'] },
		range: 2.5,
		channel: { duration: GIFT.shut, finished: [{ type: 'warden.shutSluice' }] },
		effects: []
	},
	{
		id: 'shutSluiceAtOnce',
		name: 'Shut the sluice',
		description: 'Sera knows the wheel: the gate shut at once',
		hotkey: 'C',
		target: 'unit',
		targets: { allies: true, enemies: true, kinds: ['building'] },
		range: 3,
		castTime: 0.4,
		effects: [{ type: 'warden.shutSluice' }]
	}
]

export const giftEffects: EffectType[] = [
	defineEffect({ type: 'warden.shutSluice', run: ({ world, target, caster }) => {
		if (!target || target.def.id !== UNIT.sluice || !isSluiceOpen(target)) return
		setSluice(world, target, false)
		if (caster.def.id === UNIT.sera && once(world, 'sluice')) world.sequences.start(sluiceWords)
	} })
]

const sluiceWords = defineSequence({ id: 'warden.b1.gift.sluiceWords', steps: [
	...talk(PLAYER, [
		{ speaker: SPEAKER['warden.sera'], text: MSG['b1.gift.sluice.1'], seconds: 3 },
		{ speaker: SPEAKER['warden.anneth'], text: MSG['b1.gift.sluice.2'], seconds: 4 }
	])
] })

// ---- the sequences

const begin = defineSequence({ id: 'warden.b1.gift.begin', steps: [
	wait(0),
	cinematic(CINE['b1.gift.intro'], { to: PLAYER, hold: true, wait: 'ended' }),
	(world) => {
		const timer = world.timers.after(Math.max(1, stateOf(world).midnight - world.time), midnightTide, {})
		world.timers.show(PLAYER, timer, { label: MSG['b1.gift.clock'] })
		change(world, { timer })
	},
	...talk(PLAYER, [{ speaker: SPEAKER['warden.sera'], text: MSG['b1.gift.start.1'], seconds: 5 }]),
	(world) => world.hint(PLAYER, MSG['b1.gift.hint.hunt'], { seconds: 14 }),
	wait(30),
	(world) => world.hint(PLAYER, MSG['b1.gift.hint.sluice'], { seconds: 10 })
] })

/** Midnight: the tide comes; every field with its sluice open floods */
export const midnightTide = defineTimer<object>({ id: 'warden.b1.gift.midnight', run: (world) => {
	if (stateOf(world).high) return
	change(world, { high: true })
	const flooding = FIELDS.filter((_, i) => {
		const sluice = world.named(SLUICES[i])
		return !!sluice && isSluiceOpen(sluice)
	})
	setTides(world, FIELDS, true)
	change(world, { flooded: flooding })
	say(world, SPEAKER['warden.anneth'], MSG['b1.gift.tide.1'], 4)
	// the hunt is over: the agents still free go to the galley, as the envoy will
	const gangplank = world.map.point('gangplank')
	const free = agentsAtWork(world)
	if (free.length) world.computers.tell(ENEMY, 'galley', { to: { x: gangplank.x, z: gangplank.z } })
	for (const objective of [findTheSaboteurs, closeTheSluices]) if (open(world, objective.id)) world.objectives.complete(PLAYER, objective.id)
} })

/** The hunt over (all stopped, or midnight): the envoy walked to his galley, untouched; the outro; won */
const theEscort = defineSequence({ id: 'warden.b1.gift.escort', steps: [
	waitUntil((world) => stateOf(world).high || (!agentsAtWork(world).length && !openSluices(world).length)),
	(world) => {
		const timer = stateOf(world).timer
		if (timer !== undefined && !stateOf(world).high) {
			world.timers.cancel(timer)
			world.timers.hide(PLAYER, timer)
		}
		const envoy = world.named('pell')
		if (envoy?.alive)
			world.issue({ type: 'order', player: MAP_NEUTRAL, entities: [envoy.id], order: { type: 'move', point: world.map.point('gangplank') } })
	},
	...talk(PLAYER, [
		{ speaker: SPEAKER['warden.tomas'], text: MSG['b1.gift.tomasEnvoy.1'], seconds: 2 },
		{ speaker: SPEAKER['warden.edrin'], text: MSG['b1.gift.tomasEnvoy.2'], seconds: 4 }
	]),
	waitUntil((world) => {
		const envoy = world.get(stateOf(world).envoy ?? -1)
		return !envoy?.alive || envoy.hidden || distance(envoy.pos, world.map.point('gangplank')) < 3
	}),
	...talk(PLAYER, [
		{ speaker: SPEAKER['warden.envoy'], text: MSG['b1.gift.envoy.1'], seconds: 4 },
		{ speaker: SPEAKER['warden.edrin'], text: MSG['b1.gift.envoy.2'], seconds: 5 }
	]),
	(world) => {
		const envoy = world.get(stateOf(world).envoy ?? -1)
		const galley = world.get(stateOf(world).galley ?? -1)
		if (envoy?.alive && galley?.alive) board(world, envoy, galley)
		if (galley?.alive)
			world.issue({ type: 'order', player: MAP_NEUTRAL, entities: [galley.id], order: { type: 'move', point: inPlay(world, { x: 2, z: 2 }) } })
		if (open(world, theEnvoy.id) && !stateOf(world).envoyHarmed) world.objectives.complete(PLAYER, theEnvoy.id)
		playCinematic(world, CINE['b1.gift.outro'], {
			to: PLAYER,
			hold: true,
			params: { alive: stateOf(world).alive ? 'alive' : 'none', flooded: stateOf(world).flooded.length }
		})
	},
	waitUntil((world) => stateOf(world).said.includes('outroEnded')),
	(world) => {
		// three stars with no field flooded, an agent alive, the envoy untouched
		const state = stateOf(world)
		rate(world, starsFor([state.flooded.length === 0, state.alive, !state.envoyHarmed]))
		for (const objective of [findTheSaboteurs, closeTheSluices, theEnvoy])
			if (open(world, objective.id)) world.objectives.complete(PLAYER, objective.id)
		if (open(world, oneAlive.id)) world.objectives.fail(PLAYER, oneAlive.id)
	}
] })

// ---- the listeners

/** An agent struck the first time: caught, and what he says, and Tomas */
const agentStruck = defineListener({
	id: 'warden.b1.gift.agentStruck',
	event: damaged,
	run(world, { target, source }) {
		if (target.def.id === UNIT.envoy && source?.owner === PLAYER) {
			change(world, { envoyHarmed: true })
			if (open(world, theEnvoy.id)) world.objectives.fail(PLAYER, theEnvoy.id, MSG['b1.gift.envoyHarmed'])
			return
		}
		if (target.def.id !== UNIT.agent || source?.owner !== PLAYER) return
		if (once(world, 'caught')) world.sequences.start(caughtWords)
	}
})
const caughtWords = defineSequence({ id: 'warden.b1.gift.caught', steps: [
	...talk(PLAYER, [
		{ speaker: SPEAKER['warden.agent'], text: MSG['b1.gift.caught.1'], seconds: 3 },
		{ speaker: SPEAKER['warden.tomas'], text: MSG['b1.gift.caught.2'], seconds: 5 }
	]),
	(world) => world.hint(PLAYER, MSG['b1.gift.hint.surround'], { seconds: 10 })
] })

/** An agent who gives himself up: alive, the optional done, and his purse with the Queen's gold */
const agentHeld = defineListener({
	id: 'warden.b1.gift.agentHeld',
	event: heldCaptive,
	run(world, { entity }) {
		const agent = world.get(entity)
		if (agent?.def.id !== UNIT.agent) return
		change(world, { alive: true })
		if (open(world, oneAlive.id)) world.objectives.complete(PLAYER, oneAlive.id)
		if (once(world, 'surrender')) {
			world.sequences.start(purseWords)
			dropOnGround(world, createItem(world, 'purse'), agent.pos)
			change(world, { proof: true })
		}
	}
})
const purseWords = defineSequence({ id: 'warden.b1.gift.purse', steps: [
	...talk(PLAYER, [
		{ speaker: SPEAKER['warden.agent'], text: MSG['b1.gift.surrender.1'], seconds: 2 },
		{ speaker: SPEAKER['warden.edrin'], text: MSG['b1.gift.purse.1'], seconds: 4 }
	])
] })

/** The dogs bark at something in the reeds: a Kinsman's cry, the first time */
const dogsBark = defineListener({
	id: 'warden.b1.gift.dogsBark',
	event: barked,
	run(world) {
		if (world.objectives.has(PLAYER, findTheSaboteurs.id) && once(world, 'dogs')) say(world, SPEAKER['warden.kinsman'], MSG['b1.gift.dogs.1'], 3)
	}
})

/** The envoy dead: the optional's and the story's failure */
const envoyDied = defineListener({
	id: 'warden.b1.gift.envoyDied',
	event: entityDied,
	run(world, { entity }) {
		if (entity.id === stateOf(world).envoy && open(world, theEnvoy.id)) world.objectives.fail(PLAYER, theEnvoy.id, MSG['b1.gift.envoyHarmed'])
	}
})

const outroOver = defineListener({
	id: 'warden.b1.gift.outroOver',
	event: cinematicEnded,
	run(world, { cinematic: id }) {
		if (id === CINE['b1.gift.outro']) once(world, 'outroEnded')
	}
})

export const giftSequences = [begin, theEscort, sluiceWords, caughtWords, purseWords]
export const giftListeners = [agentStruck, agentHeld, dogsBark, envoyDied, outroOver]
export const giftTimers = [agentsWork, midnightTide]
export const giftComponents = [giftState]
export const giftBrains = [pell]
export const giftItems = [{ id: 'purse', name: 'An agent’s purse', description: 'Cassandrel gold, with the Counting-House’s stamp', cost: {}, tags: ['quest'] }]

/** What The Queen's Gift carries on: the Queen's gold found, and an agent taken alive */
export function giftCarry(world: World): Pick<WardenData, 'proof' | 'agentAlive'> {
	return { proof: stateOf(world).proof, agentAlive: stateOf(world).alive }
}

/** Gives the mission: once, as the world is made (`fresh`); a game loaded from a save has it all already */
export function gift(world: World, fresh: boolean, difficulty?: string, _data: Partial<WardenData> = {}): void {
	if (!fresh) return
	const { objectives } = world
	objectives.add(PLAYER, findTheSaboteurs)
	objectives.add(PLAYER, closeTheSluices)
	objectives.add(PLAYER, oneAlive)
	objectives.add(PLAYER, theEnvoy)

	// the sluices are the dyke's: nobody's to open or shut from afar (a hand on the wheel does it)
	for (const name of SLUICES) {
		const sluice = world.named(name)
		if (sluice) world.setOwner(sluice, MAP_NEUTRAL)
	}
	for (const name of GIFT.openAtStart) {
		const sluice = world.named(name)
		if (sluice) setSluice(world, sluice, true)
	}
	for (const name of FIELDS) addTideRegion(world, name, 'flats')

	// the agents: hidden in the reeds and the sleet, prints in the frost, giving themselves up when surrounded
	const agents = Array.from({ length: 6 }, (_, i) => world.named(`agent${String(i + 1).padStart(2, '0')}`)).filter((each): each is Entity => !!each)
	if (difficulty === 'ledger') for (let i = 0; i < 2; i++) agents.push(world.spawn(UNIT.agent, ENEMY, inPlay(world, { x: 40 + i * 40, z: 23 })))
	for (const agent of agents) {
		agent.set(leavesTracks, true)
		agent.set(surrenders, true)
	}
	change(world, {
		work: agents.map((each) => ({ agent: each.id })),
		midnight: atDifficulty(difficulty, { warden: GIFT.midnight, ledger: GIFT.ledgerMidnight }),
		envoy: world.named('pell')?.id,
		galley: world.named('galley')?.id
	})
	// on Ledger the dogs are asleep for the first three minutes
	if (difficulty === 'ledger') world.setState(dogsWake, world.time + 180)
	world.computers.seat(ENEMY, { brain: pell })
	world.timers.every(1, agentsWork, { data: {} })
	world.sequences.start(begin)
	world.sequences.start(theEscort)
}
