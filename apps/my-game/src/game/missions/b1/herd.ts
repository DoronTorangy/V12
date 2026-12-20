import {
	cinematic,
	cinematicChoice,
	cinematicEnded,
	createItem,
	damaged,
	defineComponent,
	defineEffect,
	defineEvent,
	defineHook,
	defineListener,
	defineObjective,
	defineSequence,
	defineTimer,
	enteredArea,
	type AbilityDef,
	type EffectType,
	type Entity,
	giveItem,
	type ItemDef,
	MAP_NEUTRAL,
	playCinematic,
	talk,
	wait,
	waitUntil,
	type World
} from '@v12-engine/engine'
import { missionBrain } from '@v12-engine/engine/ai'
import { drift, homeGuard } from '../../ai/harrow'
import { CINE, MSG, OBJ, PLAYER, SPEAKER, UNIT } from '../../../ids'
import type { WardenData } from '../../carry'
import { rate, starsFor } from '../../rating'
import { setBeacon } from '../../systems/herd'
import { treated } from '../../units/heroes'

/*
 * I.3 The Herd on the Fields (`campaign.md` Part 4; `book-one.md` §10): the game's first mission with no fighting and
 * the first with a decision that lasts. Three hundred cattle across the barley; Edrin goes to Clan Harrow's kraal with
 * Anneth and bread. A man who comes to the gate alone and unarmed is a guest; one who comes armed is a raid (guest-right:
 * a unit of the player's with a weapon in the kraal, or a blow at the kraal's people, and the herders ride off, the
 * beacon is lit, the night is a raid). The talk with Tarin, then the kraal walked: Ysolt, the herder's crushed hand
 * (Field Dressing on a neutral, the first Varrek Edrin treats), Brannoc riding in at noon, Pell's bird. At evening, back
 * to the Reach, and the fields decided: fenced, shared, or traded. The campaign reads all three
 */

/** The names the mission reads on its map (`campaign.md`, I.3's _Engine notes_, and the sub-scenes' regions) */
export const HERD_NAMES = [
	'fields',
	'dykeLine',
	'ford',
	'kraal',
	'gate',
	'guestFire',
	'tarin',
	'mael',
	'ysolt',
	'pell',
	'herder',
	'brannoc',
	'beacon',
	'marketSite',
	'fenceLine',
	'atGate',
	'atYsolt',
	'atHerder',
	'atPell',
	'bird',
	'reach',
	'edrin',
	'anneth',
	'tomas'
] as const

export const reachTheKraal = defineObjective({ id: OBJ['warden.b1.herd.kraal'], text: MSG['b1.herd.obj.kraal'] })
export const learnWhatHarrowWants = defineObjective({ id: OBJ['warden.b1.herd.learn'], text: MSG['b1.herd.obj.learn'] })
export const decideTheFields = defineObjective({ id: OBJ['warden.b1.herd.decide'], text: MSG['b1.herd.obj.decide'] })
export const wrensBird = defineObjective({ id: OBJ['warden.b1.herd.bird'], text: MSG['b1.herd.obj.bird'], required: false })

/** What the fields were decided as: the three a player may choose, and the raid */
export type Herds = WardenData['herds']

/** The numbers of the mission */
export const HERD = {
	/** When Brannoc rides in: noon of the walk */
	brannocAt: 6 * 60,
	/** Brannoc's riders */
	riders: 6,
	/** How long Edrin takes to splint the bird */
	splint: 20
}

/** What the mission keeps: who has been met, what was chosen, whether it ended in a raid */
export interface HerdState {
	met: string[]
	herds?: Herds
	handTreated: boolean
	bird: boolean
	raided: boolean
	brannoc?: number
	raisedHoe: boolean
	/** Played on Ledger: Redhand's riders at the ford */
	ledger: boolean
}

export const herdState = defineComponent<HerdState>({ id: 'warden.b1.herd', default: () => ({ met: [], handTreated: false, bird: false, raided: false, raisedHoe: false, ledger: false }) })

const stateOf = (world: World) => world.state(herdState)
const change = (world: World, to: Partial<HerdState>) => world.setState(herdState, { ...stateOf(world), ...to })
const said = (world: World, what: string) => stateOf(world).met.includes(what)
const meet = (world: World, what: string) => change(world, { met: [...stateOf(world).met, what] })
const open = (world: World, id: string) => world.objectives.has(PLAYER, id) && world.objectives.get(PLAYER, id).status === 'open'

/** Whether a unit of the player's comes armed: what has an attack, but Edrin and Anneth, who come as guests */
const armed = (entity: Entity) =>
	entity.owner === PLAYER &&
	entity.def.kind === 'unit' &&
	entity.def.id !== UNIT.edrin &&
	entity.def.id !== UNIT.anneth &&
	(entity.def.attacks?.length ?? 0) > 0

/** The kraal's own: nobody's to order, of the clan */
const ofTheKraal = (entity: Entity) => entity.owner === MAP_NEUTRAL && entity.def.kind === 'unit'

// ---- the bird

/** The bird mended: said, and the optional done */
export const birdMended = defineEvent<{ by: number }>({ id: 'warden.b1.herd.birdMended', replicate: 'everyone' })

declare module '@v12-engine/engine' {
	interface EffectTypes {
		'warden.splint': object
	}
}

export const herdItems: ItemDef[] = [
	{ id: 'gull', name: 'A gull', description: 'A gull with a broken wing, that Pell brought', cost: {}, charges: 1, ability: 'splint', tags: ['quest'] }
]

export const herdAbilities: AbilityDef[] = [
	{
		id: 'splint',
		name: 'Splint the wing',
		description: 'Edrin sets the gull’s wing: twenty seconds, standing still',
		hotkey: 'B',
		target: 'none',
		channel: { duration: HERD.splint, finished: [{ type: 'warden.splint' }] },
		effects: []
	}
]

export const herdEffects: EffectType[] = [
	defineEffect({ type: 'warden.splint', run: ({ world, caster }) => {
		world.events.emit(birdMended, { by: caster.id })
	} })
]

// ---- the sequences

/** The intro, and the walk's first words */
const begin = defineSequence({ id: 'warden.b1.herd.begin', steps: [
	wait(0),
	cinematic(CINE['b1.herd.intro'], { to: PLAYER, hold: true, wait: 'ended' }),
	wait(0.5),
	(world) => world.hint(PLAYER, MSG['b1.herd.hint.guest'], { seconds: 14 })
] })

/** At the gate: received as a guest; the talk with Tarin; the kraal to walk */
const atTheGate = defineSequence({ id: 'warden.b1.herd.atTheGate', steps: [
	waitUntil((world) => said(world, 'gate')),
	...talk(PLAYER, [
		{ speaker: SPEAKER['warden.tarin'], text: MSG['b1.herd.gate.1'], seconds: 3 },
		{ speaker: SPEAKER['warden.edrin'], text: MSG['b1.herd.gate.2'], seconds: 4 },
		{ speaker: SPEAKER['warden.tarin'], text: MSG['b1.herd.gate.3'], seconds: 3 }
	]),
	(world) => {
		if (open(world, reachTheKraal.id)) world.objectives.complete(PLAYER, reachTheKraal.id)
	},
	cinematic(CINE['b1.herd.talk'], { to: PLAYER, hold: true, wait: 'ended' }),
	(world) => {
		if (open(world, learnWhatHarrowWants.id)) world.objectives.complete(PLAYER, learnWhatHarrowWants.id)
		world.hint(PLAYER, MSG['b1.herd.hint.walk'], { seconds: 12 })
		// on Ledger, Redhand's riders camp at the ford on the way back: they let Edrin through, if Tomas's men let them be
		if (stateOf(world).ledger) {
			const ford = world.map.point('marketSite')
			for (let i = 0; i < 8; i++) world.spawn(UNIT.horseArcher, MAP_NEUTRAL, { x: ford.x - 2 + (i % 4) * 2, z: ford.z - 6 + Math.floor(i / 4) * 12 })
		}
	},
	wait(90),
	(world) => world.hint(PLAYER, MSG['b1.herd.hint.return'], { seconds: 12 })
] })

/** Noon: Brannoc rides in with his riders, says what he wants in front of everyone, and is refused */
const brannocRidesIn = defineSequence({ id: 'warden.b1.herd.brannoc', steps: [
	waitUntil((world) => world.time >= HERD.brannocAt && said(world, 'gate')),
	(world) => {
		const from = world.map.point('brannoc')
		const brannoc = world.spawn(UNIT.brannoc, MAP_NEUTRAL, from)
		const riders = Array.from({ length: HERD.riders }, (_, i) =>
			world.spawn(UNIT.oathRider, MAP_NEUTRAL, { x: from.x - 2 - (i % 3) * 2, z: from.z - 3 + Math.floor(i / 3) * 6 })
		)
		change(world, { brannoc: brannoc.id })
		const to = world.map.point('marketSite')
		const gate = world.named('gate')
		const at = gate ? { x: gate.pos.x + 6, z: gate.pos.z + 2 } : to
		world.issue({ type: 'order', player: MAP_NEUTRAL, entities: [brannoc.id, ...riders.map((each) => each.id)], order: { type: 'move', point: at } })
	},
	waitUntil((world) => {
		const brannoc = world.get(stateOf(world).brannoc ?? -1)
		const gate = world.named('gate')
		return !brannoc?.alive || !gate || Math.hypot(brannoc.pos.x - gate.pos.x, brannoc.pos.z - gate.pos.z) < 12
	}),
	...talk(PLAYER, [
		{ speaker: SPEAKER['warden.brannoc'], text: MSG['b1.herd.brannoc.1'], seconds: 5 },
		{ speaker: SPEAKER['warden.tarin'], text: MSG['b1.herd.brannoc.2'], seconds: 5 },
		{ speaker: SPEAKER['warden.brannoc'], text: MSG['b1.herd.brannoc.3'], seconds: 3 },
		{ speaker: SPEAKER['warden.tarin'], text: MSG['b1.herd.brannoc.4'], seconds: 3 },
		{ speaker: SPEAKER['warden.brannoc'], text: MSG['b1.herd.brannoc.5'], seconds: 4 },
		{ speaker: SPEAKER['warden.tarin'], text: MSG['b1.herd.brannoc.6'], seconds: 5 }
	]),
	(world) => meet(world, 'brannoc')
] })

/** Evening: Edrin back at the Reach with the talk done; Tomas asks; the fields decided; the outro; won */
const theDecision = defineSequence({ id: 'warden.b1.herd.decision', steps: [
	waitUntil((world) => said(world, 'returned')),
	...talk(PLAYER, [
		{ speaker: SPEAKER['warden.tomas'], text: MSG['b1.herd.return.1'], seconds: 2 },
		{ speaker: SPEAKER['warden.edrin'], text: MSG['b1.herd.return.2'], seconds: 7 }
	]),
	cinematic(CINE['b1.herd.decision'], { to: PLAYER, hold: true, wait: 'ended' }),
	// the answer is heard at the end of the tick it came in: a moment for it
	wait(0.2),
	(world) => {
		// ended with no answer: the fields are shared, as nothing is done to them
		if (!stateOf(world).herds) decide(world, 'shared')
	},
	// the outro, its variant by the choice (`params.herds`), over when the player's screen says
	(world) => playCinematic(world, CINE['b1.herd.outro'], { to: PLAYER, hold: true, params: { herds: stateOf(world).herds ?? 'shared' } }),
	waitUntil((world) => said(world, 'outroEnded')),
	(world) => finish(world)
] })

/** The fields decided: kept, and what it does now (a market at the ford, traded) */
function decide(world: World, herds: Herds): void {
	if (stateOf(world).herds) return
	change(world, { herds })
	if (open(world, decideTheFields.id)) world.objectives.complete(PLAYER, decideTheFields.id)
	if (herds === 'traded') world.spawn(UNIT.market, MAP_NEUTRAL, world.map.point('marketSite'))
	if (herds === 'shared') world.dialog.say(PLAYER, { speaker: SPEAKER['warden.halvan'], text: MSG['b1.herd.decision.shared.halvan'], seconds: 4 })
}

/** The mission over, as it ended: the objectives done (the raid's too: the mission is won, with the stain) */
function finish(world: World): void {
	const { objectives } = world
	// three stars with the bird mended, the herder's hand treated, and no Kinsman raising a hoe
	const state = stateOf(world)
	rate(world, state.raided ? 1 : starsFor([state.bird, state.handTreated, !state.raisedHoe]))
	for (const objective of [reachTheKraal, learnWhatHarrowWants, decideTheFields])
		if (open(world, objective.id)) objectives.complete(PLAYER, objective.id)
	if (open(world, wrensBird.id)) objectives.fail(PLAYER, wrensBird.id)
}

/** The raid: the herders ride off, the beacon is lit, the night is a raid; the fields are driven */
const theRaid = defineSequence({ id: 'warden.b1.herd.raid', steps: [
	(world) => {
		change(world, { herds: 'driven', raided: true })
		world.message(PLAYER, MSG['b1.herd.raid'], 'info')
		// the herders ride off, the kraal's beacon is lit, and in the night's raid the first Aldaren die
		const beacon = world.named('beacon')
		if (beacon) setBeacon(world, beacon, true)
		const kinsmen = [...world.units.values()].filter((each) => each.alive && each.owner === PLAYER && each.def.id === UNIT.kinsman)
		for (const each of kinsmen.slice(0, 2)) world.kill(each, undefined, false, 'raid')
	},
	cinematic(CINE['b1.herd.raid'], { to: PLAYER, hold: true, wait: 'ended' }),
	(world) => finish(world)
] })

// ---- the listeners

/** Who walks where: the gate (Edrin, as a guest), the sub-scenes, the way back; an armed man in the kraal is a raid */
const walked = defineListener({
	id: 'warden.b1.herd.walked',
	event: enteredArea,
	run(world, { area, entity }) {
		if (!world.objectives.has(PLAYER, reachTheKraal.id) || stateOf(world).raided || stateOf(world).herds) return
		if (area === 'kraal' && armed(entity)) return raid(world)
		if (entity.def.id !== UNIT.edrin || entity.owner !== PLAYER) return
		if (area === 'atGate' && !said(world, 'gate')) meet(world, 'gate')
		if (!said(world, 'gate')) return
		if (area === 'atYsolt' && !said(world, 'ysolt')) {
			meet(world, 'ysolt')
			world.dialog.say(PLAYER, { speaker: SPEAKER['warden.ysolt'], text: MSG['b1.herd.ysolt.1'], seconds: 10 })
		}
		if (area === 'atHerder' && !said(world, 'herder')) {
			meet(world, 'herder')
			world.dialog.say(PLAYER, { speaker: SPEAKER['warden.herder'], text: MSG['b1.herd.hand.1'], seconds: 3 })
		}
		if (area === 'atPell' && !said(world, 'pell')) {
			meet(world, 'pell')
			world.dialog.say(PLAYER, { speaker: SPEAKER['warden.pell'], text: MSG['b1.herd.bird.1'], seconds: 2 })
			giveItem(world, entity, createItem(world, 'gull'))
		}
		if (area === 'reach' && open(world, decideTheFields.id) && !open(world, learnWhatHarrowWants.id) && !said(world, 'returned'))
			meet(world, 'returned')
	}
})

/** A blow at the kraal's people from the player's: a raid */
const blowStruck = defineListener({
	id: 'warden.b1.herd.blowStruck',
	event: damaged,
	run(world, { target, source }) {
		if (!world.objectives.has(PLAYER, reachTheKraal.id) || stateOf(world).raided || stateOf(world).herds) return
		if (source?.owner === PLAYER && ofTheKraal(target)) {
			change(world, { raisedHoe: true })
			raid(world)
		}
	}
})

/** The kraal's people are nobody's, and nobody fights them unless told: a blow the player orders at one lands (and is a raid) */
export const mayStrikeTheKraal = defineHook({
	hook: 'canAttack',
	id: 'warden.b1.herd.mayStrikeTheKraal',
	run(world, event) {
		if (!event.cancelled || !event.ordered || event.attacker.owner !== PLAYER || !ofTheKraal(event.target)) return
		if (world.objectives.has(PLAYER, reachTheKraal.id)) event.cancelled = false
	}
})

/** Begins the raid, once */
function raid(world: World): void {
	if (stateOf(world).raided) return
	change(world, { raided: true })
	world.sequences.start(theRaid)
}

/** The herder's crushed hand treated: the first Varrek Edrin treats, and Tarin sees */
const handTreated = defineListener({
	id: 'warden.b1.herd.handTreated',
	event: treated,
	run(world, { patient }) {
		const herder = world.named('herder')
		if (!herder || herder.id !== patient || stateOf(world).handTreated) return
		change(world, { handTreated: true })
		world.dialog.say(PLAYER, { speaker: SPEAKER['warden.edrin'], text: MSG['b1.herd.hand.2'], seconds: 3 })
		world.timers.after(3.5, tarinSaw)
	}
})
/** Tarin, who watched: "Hm." */
const tarinSaw = defineTimer({ id: 'warden.b1.herd.tarinSaw', run: (world) =>
	world.dialog.say(PLAYER, { speaker: SPEAKER['warden.tarin'], text: MSG['b1.herd.hand.3'], seconds: 2 }) })

/** The bird mended: Edrin's and Tarin's words, and the optional done */
const birdDone = defineListener({
	id: 'warden.b1.herd.birdDone',
	event: birdMended,
	run(world) {
		if (stateOf(world).bird) return
		change(world, { bird: true })
		if (open(world, wrensBird.id)) world.objectives.complete(PLAYER, wrensBird.id)
		world.sequences.start(birdWords)
	}
})
const birdWords = defineSequence({ id: 'warden.b1.herd.birdWords', steps: [
	...talk(PLAYER, [
		{ speaker: SPEAKER['warden.edrin'], text: MSG['b1.herd.bird.2'], seconds: 3 },
		{ speaker: SPEAKER['warden.tarin'], text: MSG['b1.herd.bird.3'], seconds: 2 },
		{ speaker: SPEAKER['warden.edrin'], text: MSG['b1.herd.bird.4'], seconds: 3 }
	])
] })

/** The answer in the decision's cinematic */
const decided = defineListener({
	id: 'warden.b1.herd.decided',
	event: cinematicChoice,
	run(world, { cinematic: id, question, choice }) {
		if (id !== CINE['b1.herd.decision'] || question !== 'herds') return
		if (choice === 'fenced' || choice === 'shared' || choice === 'traded') decide(world, choice)
	}
})

/** The outro over */
const outroOver = defineListener({
	id: 'warden.b1.herd.outroOver',
	event: cinematicEnded,
	run(world, { cinematic: id }) {
		if (id === CINE['b1.herd.outro'] && !said(world, 'outroEnded')) meet(world, 'outroEnded')
	}
})

export const herdSequences = [begin, atTheGate, brannocRidesIn, theDecision, theRaid, birdWords]
export const herdListeners = [walked, blowStruck, handTreated, birdDone, decided, outroOver]
export const herdTimers = [tarinSaw]
export const herdComponents = [herdState]
export const herdHooks = [mayStrikeTheKraal]

/**
 * Clan Harrow's computer at the kraal (T42): the spearmen keep the kraal; the herders and the cattle drift over the
 * Reach's barley as they graze, not looking
 */
export const harrowAtHome = missionBrain({
	id: 'warden.b1.herd.harrow',
	modules: [homeGuard({ region: 'kraal', types: [UNIT.spearman], reach: 6 }), drift({ region: 'fields', types: [UNIT.herder, UNIT.cow] })]
})
export const herdBrains = [harrowAtHome]
export const herdEvents = [birdMended]

/** What The Herd on the Fields carries on: what the fields were decided as, and whether Pell's bird was mended */
export function herdCarry(world: World): Pick<WardenData, 'herds' | 'pell'> {
	return { herds: stateOf(world).herds ?? 'shared', pell: stateOf(world).bird }
}

/** Gives the mission: once, as the world is made (`fresh`); a game loaded from a save has it all already */
export function herd(world: World, fresh: boolean, difficulty?: string, _data: Partial<WardenData> = {}): void {
	if (!fresh) return
	const { objectives } = world
	objectives.add(PLAYER, reachTheKraal)
	objectives.add(PLAYER, learnWhatHarrowWants)
	objectives.add(PLAYER, decideTheFields)
	objectives.add(PLAYER, wrensBird)
	change(world, { ledger: difficulty === 'ledger' })
	world.computers.seat(MAP_NEUTRAL, { brain: harrowAtHome })
	for (const sequence of [begin, atTheGate, brannocRidesIn, theDecision]) world.sequences.start(sequence)
}
