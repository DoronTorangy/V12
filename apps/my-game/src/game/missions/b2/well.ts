import {
	cinematic,
	cinematicChoice,
	cinematicEnded,
	defineComponent,
	defineListener,
	defineObjective,
	defineSequence,
	defineTimer,
	enteredArea,
	entityDied,
	playCinematic,
	stance,
	talk,
	wait,
	waitUntil,
	type World
} from '@v12-engine/engine'
import { ALLY, CINE, CORVANE, ENEMY, MSG, OBJ, PLAYER, SPEAKER, UNIT } from '../../../ids'
import type { WardenData } from '../../carry'
import { atDifficulty } from '../../difficulty'
import { rate, starsFor } from '../../rating'
import { disguised } from '../../systems/agents'
import { alarmRaised, giveCone } from '../../systems/alarm'
import { accuse, addLead, clue, leadEntered, leadSettled, setTrail, trailShown, wrongAccused } from '../../systems/leads'
import { holdFire } from '../../systems/orders'

/*
 * II.2 The Well at Harrow's Cross (`campaign.md` Part 4, Book II; `book-two.md` §10): Year 4. The well the Compact dug
 * at the Cross is salted overnight; both sides say the other. An investigation of three leads, each a place Edrin or
 * Anneth walks into: the Cassandrel trader's wagons (the camp across the river, its guards and dogs, its carters some of
 * whom are agents), the Redhand rider seen at the well, the Kinsman who was owed money. Anneth reading the tide at the
 * well shows the salt's trail on the water toward the camp; the barrels inspected find it: the Queen's. Then the choice of
 * what Tarin is told. The rider can be accused wrongly at the kraal before that; Brannoc comes for him at twelve minutes.
 * The trader may be seen off by the north road. Nobody fights unless the player makes them: the Reach holds its fire
 */

/** The names the mission reads on its map (`campaign.md`, II.2's _Engine notes_) */
export const WELL_NAMES = [
	'cross',
	'market',
	'well',
	'traderCamp',
	'quill',
	'wagons',
	'barrels',
	'wagon1',
	'barrel1',
	'rider',
	'riderLead',
	'farms',
	'farmer',
	'kraal',
	'tor',
	'northRoad',
	'redhandRoad',
	'tarin',
	'edrin',
	'anneth',
	'tomas'
] as const

export const findWho = defineObjective({ id: OBJ['warden.b2.well.who'], text: MSG['b2.well.obj.who'] })
export const leadWagons = defineObjective({ id: OBJ['warden.b2.well.wagons'], text: MSG['b2.well.obj.wagons'], required: false })
export const leadRider = defineObjective({ id: OBJ['warden.b2.well.rider'], text: MSG['b2.well.obj.rider'], required: false })
export const leadKinsman = defineObjective({ id: OBJ['warden.b2.well.kinsman'], text: MSG['b2.well.obj.kinsman'], required: false })
export const tellTarin = defineObjective({ id: OBJ['warden.b2.well.tell'], text: MSG['b2.well.obj.tell'] })
export const seeQuillOff = defineObjective({ id: OBJ['warden.b2.well.quill'], text: MSG['b2.well.obj.quill'], required: false })

/** The numbers of the mission */
export const WELL = {
	/** Agents among the carters, guards, dogs (three on Ledger) */
	agents: 6,
	dogs: 2,
	ledgerDogs: 3,
	/** When Brannoc comes for his rider */
	brannocAt: 720,
	/** How near a Warden walks with the trader to see him off; how long he takes before the outro goes on without */
	escort: 8,
	quillGoes: 90
}

type Phase = 'leads' | 'truth' | 'quill' | 'outro' | 'over'

export interface WellState {
	active: boolean
	phase: Phase
	truth?: boolean
	accuseAsked: boolean
	riderMet: boolean
	quillSeen: boolean
	quillLeft: number
	alarmed: boolean
	brannoc?: number
	said: string[]
}

export const wellState = defineComponent<WellState>({ id: 'warden.b2.well', default: () => ({ active: false, phase: 'leads', accuseAsked: false, riderMet: false, quillSeen: false, quillLeft: 0, alarmed: false, said: [] }) })

const stateOf = (world: World) => world.state(wellState)
const change = (world: World, to: Partial<WellState>) => world.setState(wellState, { ...stateOf(world), ...to })
const open = (world: World, id: string) => world.objectives.has(PLAYER, id) && world.objectives.get(PLAYER, id).status === 'open'
const say = (world: World, speaker: string, text: string, seconds = 4) => world.dialog.say(PLAYER, { speaker, text, seconds })
const distance = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)

function once(world: World, what: string): boolean {
	const { said } = stateOf(world)
	if (said.includes(what)) return false
	change(world, { said: [...said, what] })
	return true
}

// ---- the sequences

const begin = defineSequence({ id: 'warden.b2.well.begin', steps: [
	wait(0),
	cinematic(CINE['b2.well.intro'], { to: PLAYER, hold: true, wait: 'ended' }),
	(world) => {
		world.hint(PLAYER, MSG['b2.well.hint.leads'], { seconds: 12 })
		world.hint(PLAYER, MSG['b2.well.hint.readWater'], { seconds: 12 })
		world.hint(PLAYER, MSG['b2.well.hint.camp'], { seconds: 12 })
	}
] })

/** The barrels found: the Queen's. The choice of what Tarin is told */
const theTruth = defineSequence({ id: 'warden.b2.well.truth', steps: [
	waitUntil((world) => stateOf(world).phase === 'truth'),
	...talk(PLAYER, [
		{ speaker: SPEAKER['warden.anneth'], text: MSG['b2.well.barrels.1'], seconds: 5 },
		{ speaker: SPEAKER['warden.edrin'], text: MSG['b2.well.barrels.2'], seconds: 4 }
	]),
	cinematic(CINE['b2.well.truth'], { to: PLAYER, hold: true, wait: 'ended' }),
	(world) => {
		const truth = stateOf(world).truth ?? true
		change(world, { truth, phase: 'quill', quillLeft: world.time })
		say(world, SPEAKER['warden.edrin'], MSG[truth ? 'b2.well.truth.1' : 'b2.well.lie.1'], 5)
		if (open(world, tellTarin.id)) world.objectives.complete(PLAYER, tellTarin.id)
		// the trader packs and takes the north road
		const quill = world.named('quill')
		if (quill?.alive) quill.order('move', world.map.point('northRoad'))
	},
	waitUntil((world) => {
		const quill = world.named('quill')
		const road = world.map.point('northRoad')
		if (quill?.alive && distance(quill.pos, road) < 4) {
			const seen = [...world.index.ownedBy(PLAYER)].some(
				(each) => each.alive && each.def.kind === 'unit' && distance(each.pos, quill.pos) <= WELL.escort
			)
			if (seen) change(world, { quillSeen: true })
			return true
		}
		return !quill?.alive || world.time - stateOf(world).quillLeft >= WELL.quillGoes
	}),
	(world) => {
		const quill = world.named('quill')
		if (quill?.alive && distance(quill.pos, world.map.point('northRoad')) < 4) world.kill(quill, undefined, false, 'removed')
		if (stateOf(world).quillSeen && open(world, seeQuillOff.id)) world.objectives.complete(PLAYER, seeQuillOff.id)
		change(world, { phase: 'outro' })
		playCinematic(world, CINE['b2.well.outro'], { to: PLAYER, hold: true, params: { truth: stateOf(world).truth ? 'true' : 'false' } })
	},
	waitUntil((world) => stateOf(world).said.includes('outroEnded')),
	(world) => {
		change(world, { phase: 'over' })
		const state = stateOf(world)
		rate(world, starsFor([!state.alarmed, !wrongAccused(world), state.quillSeen]))
		for (const objective of [findWho, leadWagons, leadRider, leadKinsman, tellTarin, seeQuillOff])
			if (open(world, objective.id)) world.objectives.complete(PLAYER, objective.id)
	}
] })

/** Brannoc comes for his rider, and takes him home */
const brannocComes = defineSequence({ id: 'warden.b2.well.brannoc', steps: [
	waitUntil((world) => world.time >= WELL.brannocAt),
	(world) => {
		const brannoc = world.spawn(UNIT.brannoc, ENEMY, world.map.point('redhandRoad'))
		change(world, { brannoc: brannoc.id })
		const rider = world.named('rider')
		if (rider?.alive) brannoc.order('move', rider.pos)
	},
	waitUntil((world) => {
		const brannoc = world.get(stateOf(world).brannoc ?? -1)
		const rider = world.named('rider')
		return !brannoc?.alive || !rider?.alive || distance(brannoc.pos, rider.pos) < 5
	}),
	...talk(PLAYER, [{ speaker: SPEAKER['warden.brannoc'], text: MSG['b2.well.brannoc.1'], seconds: 5 }]),
	(world) => {
		const going = [world.get(stateOf(world).brannoc ?? -1), world.named('rider')].flatMap((each) => (each?.alive ? [each.id] : []))
		if (going.length) world.issue({ type: 'order', player: ENEMY, entities: going, order: { type: 'move', point: world.map.point('redhandRoad') } })
		world.timers.after(40, homeToRedhand, {})
	}
] })

export const homeToRedhand = defineTimer<object>({ id: 'warden.b2.well.home', run: (world) => {
	for (const each of [world.get(stateOf(world).brannoc ?? -1), world.named('rider')]) if (each?.alive) world.kill(each, undefined, false, 'removed')
} })

/** The accusation at the kraal, asked once: the rider accused, or not yet */
const theAccusation = defineSequence({ id: 'warden.b2.well.accusation', steps: [
	cinematic(CINE['b2.well.accuse'], { to: PLAYER, hold: true, wait: 'ended' }),
	(world) => {
		if (!wrongAccused(world)) return
		world.sequences.start(accused)
	}
] })

const accused = defineSequence({ id: 'warden.b2.well.accused', steps: [
	...talk(PLAYER, [
		{ speaker: SPEAKER['warden.edrin'], text: MSG['b2.well.accuse.1'], seconds: 4 },
		{ speaker: SPEAKER['warden.rider'], text: MSG['b2.well.accuse.2'], seconds: 4 }
	])
] })

// ---- the listeners

/** A lead taken up: its scene; the rider and the Kinsman are seen to be nothing, the wagons wait for the barrels */
const leadTaken = defineListener({
	id: 'warden.b2.well.lead',
	event: leadEntered,
	run(world, { lead }) {
		if (!stateOf(world).active) return
		if (lead === 'wagons' && once(world, 'quill')) say(world, SPEAKER['warden.quill'], MSG['b2.well.quill.1'], 5)
		if (lead === 'rider' && once(world, 'riderLead')) {
			change(world, { riderMet: true })
			world.sequences.start(riderScene)
		}
		if (lead === 'kinsman' && once(world, 'kinsmanLead')) {
			say(world, SPEAKER['warden.kinsman'], MSG['b2.well.kinsman.1'], 5)
			if (open(world, leadKinsman.id)) world.objectives.complete(PLAYER, leadKinsman.id)
		}
	}
})

const riderScene = defineSequence({ id: 'warden.b2.well.riderScene', steps: [
	...talk(PLAYER, [
		{ speaker: SPEAKER['warden.rider'], text: MSG['b2.well.rider.1'], seconds: 4 },
		{ speaker: SPEAKER['warden.tomas'], text: MSG['b2.well.rider.2'], seconds: 4 }
	]),
	(world) => {
		if (open(world, leadRider.id)) world.objectives.complete(PLAYER, leadRider.id)
		world.hint(PLAYER, MSG['b2.well.hint.accuse'], { seconds: 10 })
	}
] })

/** The trail on the water: Anneth's word */
const trail = defineListener({
	id: 'warden.b2.well.trail',
	event: trailShown,
	run(world) {
		if (stateOf(world).active && once(world, 'water')) say(world, SPEAKER['warden.anneth'], MSG['b2.well.water.1'], 5)
	}
})

/** The barrels inspected: the truth */
const settled = defineListener({
	id: 'warden.b2.well.settled',
	event: leadSettled,
	run(world, { lead }) {
		const state = stateOf(world)
		if (!state.active || lead !== 'wagons' || state.phase !== 'leads') return
		change(world, { phase: 'truth' })
		for (const objective of [leadWagons, findWho]) if (open(world, objective.id)) world.objectives.complete(PLAYER, objective.id)
	}
})

/** Edrin at the kraal with the rider's lead taken up and the truth not found: the accusation asked */
const atTheKraal = defineListener({
	id: 'warden.b2.well.kraal',
	event: enteredArea,
	run(world, { area, entity }) {
		const state = stateOf(world)
		if (!state.active || area !== 'kraal' || entity.def.id !== UNIT.edrin || entity.owner !== PLAYER) return
		if (state.phase !== 'leads' || !state.riderMet || state.accuseAsked) return
		change(world, { accuseAsked: true })
		world.sequences.start(theAccusation)
	}
})

/** The two choices: the accusation, and what Tarin is told */
const chosen = defineListener({
	id: 'warden.b2.well.chosen',
	event: cinematicChoice,
	run(world, { cinematic: id, question, choice }) {
		if (!stateOf(world).active) return
		if (id === CINE['b2.well.accuse'] && question === 'accuse' && choice === 'yes') accuse(world, 'rider', true)
		if (id === CINE['b2.well.truth'] && question === 'tell' && stateOf(world).truth === undefined) change(world, { truth: choice !== 'false' })
	}
})

/** The trader's camp roused: a dog has them */
const roused = defineListener({
	id: 'warden.b2.well.roused',
	event: alarmRaised,
	run(world) {
		if (!stateOf(world).active) return
		change(world, { alarmed: true })
		if (once(world, 'dog')) say(world, SPEAKER['warden.tomas'], MSG['b2.well.dog.1'], 3)
	}
})

/** Edrin down: the mission lost */
const edrinFell = defineListener({
	id: 'warden.b2.well.edrin',
	event: entityDied,
	run(world, { entity, reason }) {
		if (!stateOf(world).active || reason === 'removed' || entity.def.id !== UNIT.edrin || entity.owner !== PLAYER) return
		if (open(world, findWho.id)) world.objectives.fail(PLAYER, findWho.id, MSG['b2.edrinFell'])
	}
})

const outroOver = defineListener({
	id: 'warden.b2.well.outroOver',
	event: cinematicEnded,
	run(world, { cinematic: id }) {
		if (stateOf(world).active && id === CINE['b2.well.outro']) once(world, 'outroEnded')
	}
})

export const wellSequences = [begin, theTruth, brannocComes, theAccusation, accused, riderScene]
export const wellListeners = [leadTaken, trail, settled, atTheKraal, chosen, roused, edrinFell, outroOver]
export const wellTimers = [homeToRedhand]
export const wellComponents = [wellState]

/** What The Well carries on: what Tarin was told, the rider accused, the trader seen off */
export function wellCarry(world: World): Pick<WardenData, 'wellTruth' | 'wrongAccused' | 'quill'> {
	const state = stateOf(world)
	return { wellTruth: state.truth ?? false, wrongAccused: wrongAccused(world), quill: state.quillSeen }
}

/** Gives the mission: once, as the world is made (`fresh`); a game loaded from a save has it all already */
export function well(world: World, fresh: boolean, difficulty?: string, data: Partial<WardenData> = {}): void {
	if (!fresh) return
	change(world, { active: true })
	const { objectives } = world
	objectives.add(PLAYER, findWho)
	for (const objective of [leadWagons, leadRider, leadKinsman]) objectives.add(PLAYER, objective)
	objectives.add(PLAYER, tellTarin)
	objectives.add(PLAYER, seeQuillOff)

	// nobody fights unless the player makes them: the Reach's people hold their fire; the trader's men are hostile only to
	// be watched for, his guards strike nobody
	holdFire(world, PLAYER, true)
	world.sides.setRelation(PLAYER, CORVANE, 'enemy')
	for (const other of [ENEMY, ALLY]) world.sides.setRelation(PLAYER, other, 'neutral')
	for (const each of world.index.ownedBy(CORVANE)) {
		if (each.def.id === UNIT.guildGuard) {
			each.set(stance, 'noAttack')
			giveCone(each, 10)
		}
	}
	// the market at the Cross only where the herds were traded (I.3)
	if (data.herds !== 'traded') {
		const market = world.named('market')
		if (market) world.kill(market, undefined, false, 'removed')
	}

	// the camp's carters, some of them the Queen's agents; one more dog on Ledger
	const camp = world.map.point('traderCamp')
	for (let i = 0; i < WELL.agents; i++) disguised(world, { x: camp.x - 6 + (i % 3) * 6, z: camp.z - 2 + Math.floor(i / 3) * 5 }, CORVANE, CORVANE)
	for (let i = WELL.dogs; i < atDifficulty(difficulty, { warden: WELL.dogs, ledger: WELL.ledgerDogs }); i++)
		world.spawn(UNIT.dog, CORVANE, { x: camp.x, z: camp.z + 8 })

	// what there is to find, and where
	for (let i = 1; i <= 4; i++) world.named(`barrel${i}`)?.set(clue, { words: MSG['b2.well.clue.barrels'], lead: 'wagons' })
	for (let i = 1; i <= 3; i++) world.named(`wagon${i}`)?.set(clue, { words: MSG['b2.well.clue.wagon'] })
	world.named('well')?.set(clue, { words: MSG['b2.well.clue.well'] })
	addLead(world, 'wagons', 'wagons')
	addLead(world, 'rider', 'riderLead')
	addLead(world, 'kinsman', 'farms')
	setTrail(world, 'well', 'traderCamp')

	for (const sequence of [begin, theTruth, brannocComes]) world.sequences.start(sequence)
}
