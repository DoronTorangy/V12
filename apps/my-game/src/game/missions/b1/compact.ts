import {
	applyBuff,
	cinematic,
	cinematicChoice,
	cinematicEnded,
	damaged,
	defineComponent,
	defineListener,
	defineObjective,
	defineSequence,
	defineTimer,
	enteredArea,
	entityDied,
	type Entity,
	playCinematic,
	stance,
	talk,
	wait,
	waitUntil,
	type World
} from '@v12-engine/engine'
import { ALLY, CINE, CORVANE, ENEMY, MSG, OBJ, PLAYER, SPEAKER, UNIT } from '../../../ids'
import type { WardenData } from '../../carry'
import { rate, starsFor } from '../../rating'
import { atDifficulty } from '../../difficulty'
import { missionBrain } from '@v12-engine/engine/ai'
import { raids, raiderTargets } from '../../ai/raids'
import { finished, isCaptive, isDown, setDowning, wentDown } from '../../systems/downed'
import { ledgerOf } from '../../systems/ledger'
import { formSquare } from '../../units/corvane'

/*
 * I.8 The Water Compact (`campaign.md` Part 4; `book-one.md` §10): the parley, the ambush, and Tarin's word. The party
 * crosses the gravel to the island; the Compact is spoken; Sera cuts it into the stone a line a minute (a build that
 * stops while she is struck). At the second line Brannoc's sixty break from the upstream reeds at the island and at
 * Tarin, and Tomas's thirty come out of the downstream reeds, as Edrin pretended not to see. Riders who go down can be
 * held rather than finished: each held is spared. When half of them are down, Garrick gets through to Edrin with a
 * spear, and Tarin kills him; Brannoc, who came to make Harrow do that, sounds the retreat. The third line; Kesh's bill
 * for witnessing; the outro. Edrin and Tarin must live
 */

/** The names the mission reads on its map (`campaign.md`, I.8's _Engine notes_) */
export const COMPACT_NAMES = [
	'reachBank',
	'eastBank',
	'gravel',
	'island',
	'pavilion',
	'stone',
	'reedsUp',
	'reedsDown',
	'tomasReeds',
	'keshAwning',
	'kesh',
	'legion',
	'tarin',
	'garrick',
	'brannoc',
	'riders',
	'retreat',
	'edrin',
	'anneth',
	'tomas',
	'sera',
	'halvan'
] as const

export const reachTheIsland = defineObjective({ id: OBJ['warden.b1.compact.island'], text: MSG['b1.compact.obj.island'] })
export const holdTheIsland = defineObjective({ id: OBJ['warden.b1.compact.hold'], text: MSG['b1.compact.obj.hold'] })
export const noBlow = defineObjective({ id: OBJ['warden.b1.compact.strike'], text: MSG['b1.compact.obj.strike'] })
export const keshsFee = defineObjective({ id: OBJ['warden.b1.compact.fee'], text: MSG['b1.compact.obj.fee'], required: false })

/** The numbers of the mission */
export const COMPACT = {
	/** Seconds a line of the Compact takes Sera, and how near the stone she must stand */
	line: 60,
	reach: 3.5,
	/** Seconds after a blow before she cuts again */
	flinch: 2,
	riders: 60,
	ledgerRiders: 80,
	/** Tomas's men out of the reeds */
	tomasMen: 30,
	/** The part of the riders down before Garrick runs */
	garrickAt: 0.5
}

type Phase = 'crossing' | 'chisel' | 'ambush' | 'garrick' | 'retreat' | 'fee' | 'outro' | 'over'

/** What the mission keeps */
export interface CompactState {
	phase: Phase
	/** How far the cutting is: 0 to 3, a line each */
	cut: number
	/** When Sera was last struck */
	hurtAt: number
	riders: number[]
	brannoc?: number
	garrick?: number
	tarin?: number
	edrin?: number
	fee?: 'paid' | 'refused'
	killedDown: number
	said: string[]
	lowestEdrin: number
	/** How many riders Brannoc brings: sixty, eighty on Ledger */
	count: number
}

export const compactState = defineComponent<CompactState>({ id: 'warden.b1.compact', default: () => ({ phase: 'crossing', cut: 0, hurtAt: -10, riders: [], killedDown: 0, said: [], lowestEdrin: 1, count: COMPACT.riders }) })

const stateOf = (world: World) => world.state(compactState)
const change = (world: World, to: Partial<CompactState>) => world.setState(compactState, { ...stateOf(world), ...to })
const open = (world: World, id: string) => world.objectives.has(PLAYER, id) && world.objectives.get(PLAYER, id).status === 'open'
const say = (world: World, speaker: string, text: string, seconds = 4) => world.dialog.say(PLAYER, { speaker, text, seconds })

function once(world: World, what: string): boolean {
	const { said } = stateOf(world)
	if (said.includes(what)) return false
	change(world, { said: [...said, what] })
	return true
}

/** The riders of Redhand's who came, and how many of them are down, held or dead */
function ridersOut(world: World): { all: number; out: number; standing: Entity[] } {
	const ids = stateOf(world).riders
	const standing: Entity[] = []
	let out = 0
	for (const id of ids) {
		const rider = world.get(id)
		if (!rider?.alive || isDown(rider) || isCaptive(rider)) out++
		else standing.push(rider)
	}
	return { all: ids.length, out, standing }
}

// ---- the cutting

/** Sera at the stone: a line a minute, while she stands by it and is not struck */
export const chisel = defineTimer<object>({ id: 'warden.b1.compact.chisel', run: (world) => {
	const state = stateOf(world)
	if (state.cut >= 3 || !['chisel', 'ambush', 'garrick', 'retreat'].includes(state.phase)) return
	const sera = world.named('sera')
	const stone = world.named('stone')
	if (!sera?.alive || !stone) return
	if (Math.hypot(sera.pos.x - stone.pos.x, sera.pos.z - stone.pos.z) > COMPACT.reach + stone.def.radius) return
	if (world.time - state.hurtAt < COMPACT.flinch) return
	// the third line waits for Tarin's word over Garrick
	const cap = state.phase === 'retreat' || state.said.includes('tarinAfter') ? 3 : 2 - 1e-9
	const cut = Math.min(cap, state.cut + 0.5 / COMPACT.line)
	change(world, { cut })
	world.objectives.progress(PLAYER, holdTheIsland.id, Math.floor(cut), { params: { line: Math.min(3, Math.floor(cut) + 1) } })
	if (Math.floor(cut) >= 1 && once(world, 'secondLine')) {
		say(world, SPEAKER['warden.sera'], MSG['b1.compact.secondLine.1'], 5)
		world.sequences.start(ambush)
	}
} })

/** Sera struck: she stops a moment */
const seraStruck = defineListener({
	id: 'warden.b1.compact.seraStruck',
	event: damaged,
	run(world, { target }) {
		if (target.def.id === UNIT.sera && target.owner === PLAYER) change(world, { hurtAt: world.time })
		if (target.def.id === UNIT.edrin && target.owner === PLAYER)
			change(world, { lowestEdrin: Math.min(stateOf(world).lowestEdrin, target.health / target.maxHealth) })
	}
})

// ---- the sequences

/** The intro (the Compact spoken), Anneth's word for the crossing */
const begin = defineSequence({ id: 'warden.b1.compact.begin', steps: [
	wait(0),
	cinematic(CINE['b1.compact.intro'], { to: PLAYER, hold: true, wait: 'ended' }),
	wait(0.5),
	...talk(PLAYER, [{ speaker: SPEAKER['warden.anneth'], text: MSG['b1.compact.cross.1'], seconds: 4 }])
] })

/** Edrin on the island: the chisel; the reeds upstream move; Tomas sees, and Edrin knew of his */
const theChisel = defineSequence({ id: 'warden.b1.compact.chisel', steps: [
	waitUntil((world) => stateOf(world).phase === 'chisel'),
	...talk(PLAYER, [{ speaker: SPEAKER['warden.sera'], text: MSG['b1.compact.chisel.1'], seconds: 5 }]),
	(world) => world.hint(PLAYER, MSG['b1.compact.hint.chisel'], { seconds: 12 }),
	wait(25),
	...talk(PLAYER, [
		{ speaker: SPEAKER['warden.tomas'], text: MSG['b1.compact.reeds.1'], seconds: 3 },
		{ speaker: SPEAKER['warden.edrin'], text: MSG['b1.compact.reeds.2'], seconds: 1.5 },
		{ speaker: SPEAKER['warden.tomas'], text: MSG['b1.compact.reeds.3'], seconds: 2 },
		{ speaker: SPEAKER['warden.edrin'], text: MSG['b1.compact.reeds.4'], seconds: 4 }
	])
] })

/**
 * Clan Redhand's computer at the Compact (T41): it rides the ambush the mission springs (`raids`), half at the island
 * and half at Tarin, the oath broken, so nobody is spared; and off when Brannoc sounds the retreat
 */
export const redhand = missionBrain({
	id: 'warden.b1.compact.redhand',
	modules: [raids()],
	settings: { micro: { targets: raiderTargets({}), unitsFlee: false } }
})

/** The second line: Brannoc's sixty out of the upstream reeds; Tomas's thirty out of the downstream ones; Kesh notes the hour */
const ambush = defineSequence({ id: 'warden.b1.compact.ambush', steps: [
	(world) => {
		change(world, { phase: 'ambush' })
		const at = world.map.point('riders')
		const count = stateOf(world).riders.length ? 0 : stateOf(world).count
		const tarin = world.get(stateOf(world).tarin ?? -1)
		const island = world.map.regions.find((region) => region.name === 'island')?.shape as { x: number; z: number } | undefined
		const riders: Entity[] = []
		for (let i = 0; i < count; i++) {
			const type = i % 3 === 2 ? UNIT.horseArcher : UNIT.oathRider
			riders.push(world.spawn(type, ENEMY, { x: at.x - 12 + (i % 12) * 2, z: at.z + Math.floor(i / 12) * 2 }))
		}
		const brannoc = world.spawn(UNIT.brannoc, ENEMY, world.map.point('brannoc'))
		change(world, { riders: riders.map((each) => each.id), brannoc: brannoc.id })
		// half at the island, half at Tarin: an oath-breaker's war, which the computer rides (`redhand`)
		const target = island ?? at
		const half = (odd: boolean) => riders.filter((_, i) => (i % 2 === 1) === odd).map((each) => each.id)
		if (tarin?.alive) {
			world.computers.tell(ENEMY, 'raid', { name: 'island', units: half(false), to: { x: target.x, z: target.z } })
			world.computers.tell(ENEMY, 'raid', { name: 'tarin', units: half(true), to: { x: tarin.pos.x, z: tarin.pos.z }, hunt: 'tarin' })
		} else world.computers.tell(ENEMY, 'raid', { name: 'island', units: riders.map((each) => each.id), to: { x: target.x, z: target.z } })
		// Tomas's thirty, out of the downstream reeds
		const reeds = world.map.regions.find((region) => region.name === 'tomasReeds')?.shape as { x: number; z: number } | undefined
		if (reeds)
			for (let i = 0; i < COMPACT.tomasMen; i++)
				world.spawn(UNIT.warden, PLAYER, { x: reeds.x - 5 + (i % 10), z: reeds.z - 2 + Math.floor(i / 10) * 2 })
		world.hint(PLAYER, MSG['b1.compact.hint.hold'], { seconds: 14 })
	},
	...talk(PLAYER, [
		{ speaker: SPEAKER['warden.brannoc'], text: MSG['b1.compact.ambush.1'], seconds: 4 },
		{ speaker: SPEAKER['warden.kesh'], text: MSG['b1.compact.kesh1.1'], seconds: 2 }
	]),
	waitUntil((world) => {
		const { all, out } = ridersOut(world)
		return all > 0 && out >= all * 0.25
	}),
	...talk(PLAYER, [{ speaker: SPEAKER['warden.kesh'], text: MSG['b1.compact.kesh2.1'], seconds: 3 }]),
	waitUntil((world) => {
		const { all, out } = ridersOut(world)
		return all > 0 && out >= all * COMPACT.garrickAt
	}),
	(world) => world.sequences.start(garricksRun)
] })

/** Garrick gets through to Edrin with a spear; Tarin is between; the held cinematic; Brannoc sounds the retreat */
const garricksRun = defineSequence({ id: 'warden.b1.compact.garrick', steps: [
	(world) => {
		change(world, { phase: 'garrick' })
		const at = world.map.point('garrick')
		const garrick = world.spawn(UNIT.garrick, ENEMY, at)
		// on Ledger two of his oath-brothers come through with him
		if (stateOf(world).count > COMPACT.riders) {
			const edrin = world.get(stateOf(world).edrin ?? -1)
			const two = [1, -1].map((side) => world.spawn(UNIT.oathRider, ENEMY, { x: at.x + side * 2, z: at.z }))
			if (edrin)
				world.computers.tell(ENEMY, 'raid', {
					name: 'oath-brothers',
					units: two.map((each) => each.id),
					to: { x: edrin.pos.x, z: edrin.pos.z },
					hunt: 'edrin'
				})
		}
		applyBuff(world, garrick, 'noHarm', 60)
		change(world, { garrick: garrick.id })
		const edrin = world.get(stateOf(world).edrin ?? -1)
		if (edrin) garrick.order('move', edrin.pos)
	},
	waitUntil((world) => {
		const garrick = world.get(stateOf(world).garrick ?? -1)
		const edrin = world.get(stateOf(world).edrin ?? -1)
		if (!garrick?.alive || !edrin?.alive) return true
		if (world.tick % 30 === 0) garrick.order('move', edrin.pos)
		return Math.hypot(garrick.pos.x - edrin.pos.x, garrick.pos.z - edrin.pos.z) <= 2.5
	}),
	cinematic(CINE['b1.compact.garrick'], { to: PLAYER, hold: true, wait: 'ended' }),
	(world) => {
		const garrick = world.get(stateOf(world).garrick ?? -1)
		const tarin = world.get(stateOf(world).tarin ?? -1)
		if (garrick?.alive) world.kill(garrick, tarin?.alive ? tarin : undefined, false, 'tarin')
		once(world, 'tarinAfter')
	},
	...talk(PLAYER, [
		{ speaker: SPEAKER['warden.tarin'], text: MSG['b1.compact.tarinAfter.1'], seconds: 4 },
		{ speaker: SPEAKER['warden.tarin'], text: MSG['b1.compact.tarinAfter.2'], seconds: 2 },
		{ speaker: SPEAKER['warden.brannoc'], text: MSG['b1.compact.retreat.1'], seconds: 5 }
	]),
	(world) => {
		change(world, { phase: 'retreat' })
		const away = world.map.point('retreat')
		const { standing } = ridersOut(world)
		const brannoc = world.get(stateOf(world).brannoc ?? -1)
		const going = [...standing, ...(brannoc?.alive ? [brannoc] : [])]
		if (going.length) world.computers.tell(ENEMY, 'retreat', { to: { x: away.x, z: away.z }, units: going.map((each) => each.id) })
		world.timers.after(25, gone, {})
	}
] })

/** The riders who rode off gone from the field */
export const gone = defineTimer<object>({ id: 'warden.b1.compact.gone', run: (world) => {
	const { standing } = ridersOut(world)
	const brannoc = world.get(stateOf(world).brannoc ?? -1)
	for (const each of [...standing, ...(brannoc?.alive ? [brannoc] : [])]) world.kill(each, undefined, false, 'removed')
} })

/** The stone cut: Kesh's bill, the choice, Tarin pays his half either way; the outro; won */
const theFee = defineSequence({ id: 'warden.b1.compact.fee', steps: [
	waitUntil((world) => stateOf(world).cut >= 3),
	(world) => change(world, { phase: 'fee' }),
	cinematic(CINE['b1.compact.fee'], { to: PLAYER, hold: true, wait: 'ended' }),
	wait(0.2),
	(world) => {
		const fee = stateOf(world).fee ?? 'paid'
		change(world, { fee, phase: 'outro' })
		if (open(world, keshsFee.id)) world.objectives.complete(PLAYER, keshsFee.id)
		if (fee === 'refused') world.sequences.start(feeRefused)
		else say(world, SPEAKER['warden.tarin'], MSG['b1.compact.feeTarin'], 4)
	},
	wait(10),
	(world) => {
		const state = stateOf(world)
		playCinematic(world, CINE['b1.compact.outro'], {
			to: PLAYER,
			hold: true,
			params: { held: ledgerOf(world).spared, killed: state.killedDown, fee: state.fee ?? 'paid' }
		})
	},
	waitUntil((world) => stateOf(world).said.includes('outroEnded')),
	(world) => {
		change(world, { phase: 'over' })
		// three stars with every downed Redhand held and not killed, the fourth line cut, Edrin never below half
		const state = stateOf(world)
		rate(world, starsFor([state.killedDown === 0, state.cut >= 3, state.lowestEdrin >= 0.5]))
		for (const objective of [reachTheIsland, holdTheIsland, noBlow]) if (open(world, objective.id)) world.objectives.complete(PLAYER, objective.id)
	}
] })

const feeRefused = defineSequence({ id: 'warden.b1.compact.feeRefused', steps: [
	...talk(PLAYER, [
		{ speaker: SPEAKER['warden.kesh'], text: MSG['b1.compact.feeRefused.1'], seconds: 1.5 },
		{ speaker: SPEAKER['warden.edrin'], text: MSG['b1.compact.feeRefused.2'], seconds: 3 },
		{ speaker: SPEAKER['warden.kesh'], text: MSG['b1.compact.feeRefused.3'], seconds: 3 },
		{ speaker: SPEAKER['warden.tarin'], text: MSG['b1.compact.feeTarin'], seconds: 4 }
	])
] })

// ---- the listeners

/** Edrin on the island: the Compact's place reached, and the chisel begins */
const crossed = defineListener({
	id: 'warden.b1.compact.crossed',
	event: enteredArea,
	run(world, { area, entity }) {
		if (area !== 'island' || entity.def.id !== UNIT.edrin || entity.owner !== PLAYER || stateOf(world).phase !== 'crossing') return
		change(world, { phase: 'chisel' })
		if (open(world, reachTheIsland.id)) world.objectives.complete(PLAYER, reachTheIsland.id)
	}
})

/** A rider down: Tomas's word to hold him, the first time */
const riderDown = defineListener({
	id: 'warden.b1.compact.riderDown',
	event: wentDown,
	run(world, { entity }) {
		if (stateOf(world).riders.includes(entity) && once(world, 'held')) say(world, SPEAKER['warden.tomas'], MSG['b1.compact.held.1'], 3)
	}
})

/** A rider down finished by the player's: counted, and Tomas's bark changes */
const riderFinished = defineListener({
	id: 'warden.b1.compact.riderFinished',
	event: finished,
	run(world, { killer }) {
		if (world.get(killer ?? -1)?.owner !== PLAYER || stateOf(world).phase === 'over') return
		change(world, { killedDown: stateOf(world).killedDown + 1 })
		if (once(world, 'notWhatISaid')) say(world, SPEAKER['warden.tomas'], MSG['b1.compact.held.2'], 3)
	}
})

/** Edrin or Tarin down: the mission lost */
const fell = defineListener({
	id: 'warden.b1.compact.fell',
	event: entityDied,
	run(world, { entity }) {
		const { edrin, tarin } = stateOf(world)
		if (!open(world, holdTheIsland.id)) return
		if (entity.id === edrin) world.objectives.fail(PLAYER, holdTheIsland.id, MSG['b1.compact.edrinFell'])
		if (entity.id === tarin) world.objectives.fail(PLAYER, holdTheIsland.id, MSG['b1.compact.tarinFell'])
	}
})

/** Kesh's fee, paid or refused */
const feeChosen = defineListener({
	id: 'warden.b1.compact.feeChosen',
	event: cinematicChoice,
	run(world, { cinematic: id, question, choice }) {
		if (id === CINE['b1.compact.fee'] && question === 'fee' && !stateOf(world).fee) change(world, { fee: choice === 'refused' ? 'refused' : 'paid' })
	}
})

const outroOver = defineListener({
	id: 'warden.b1.compact.outroOver',
	event: cinematicEnded,
	run(world, { cinematic: id }) {
		if (id === CINE['b1.compact.outro']) once(world, 'outroEnded')
	}
})

export const compactSequences = [begin, theChisel, ambush, garricksRun, theFee, feeRefused]
export const compactListeners = [seraStruck, crossed, riderDown, riderFinished, fell, feeChosen, outroOver]
export const compactTimers = [chisel, gone]
export const compactComponents = [compactState]
export const compactBrains = [redhand]

/** What The Water Compact carries on: Kesh's fee, and Garrick dead by Tarin's hand */
export function compactCarry(world: World): Pick<WardenData, 'compactFee' | 'garrick'> {
	return {
		compactFee: stateOf(world).fee ?? 'paid',
		garrick: !world.get(stateOf(world).garrick ?? -1)?.alive && stateOf(world).garrick !== undefined
	}
}

/** Gives the mission: once, as the world is made (`fresh`); a game loaded from a save has it all already */
export function compact(world: World, fresh: boolean, difficulty?: string, _data: Partial<WardenData> = {}): void {
	if (!fresh) return
	const { objectives } = world
	objectives.add(PLAYER, reachTheIsland)
	objectives.add(PLAYER, holdTheIsland, { progress: { value: 0, max: 3 }, params: { line: 1 } })
	objectives.add(PLAYER, noBlow)
	objectives.add(PLAYER, keshsFee)
	setDowning(world, true)
	world.computers.seat(ENEMY, { brain: redhand })

	const count = atDifficulty(difficulty, { warden: COMPACT.riders, ledger: COMPACT.ledgerRiders })
	change(world, { edrin: world.named('edrin')?.id, tarin: world.named('tarin')?.id, count })

	// Corvane is merely present: nobody's enemy, and nobody fights it
	for (const player of [PLAYER, ENEMY, ALLY]) world.sides.setRelation(player, CORVANE, 'neutral')
	// Kesh's legion in its squares round the awning: it does nothing, and watches
	const legion = [...world.index.ownedBy(CORVANE)].filter((each) => each.def.id === UNIT.legionary)
	const awning = world.named('keshAwning')
	if (awning) formSquare(world, legion, awning.pos, 7)
	for (const each of legion) each.set(stance, 'noAttack')

	world.timers.every(0.5, chisel, { data: {} })
	for (const sequence of [begin, theChisel, theFee]) world.sequences.start(sequence)
}
