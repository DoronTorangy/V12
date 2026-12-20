import {
	cinematic,
	cinematicEnded,
	defineComponent,
	defineListener,
	defineObjective,
	defineSequence,
	defineTimer,
	enteredArea,
	entityDied,
	type Entity,
	playCinematic,
	talk,
	wait,
	waitUntil,
	type World
} from '@v12-engine/engine'
import { missionBrain } from '@v12-engine/engine/ai'
import { ALLY, CINE, ENEMY, MSG, OBJ, PLAYER, SPEAKER, UNIT } from '../../../ids'
import { drift, homeGuard } from '../../ai/harrow'
import type { WardenData } from '../../carry'
import { atDifficulty } from '../../difficulty'
import { rate, starsFor } from '../../rating'
import { keepHearth } from '../../systems/hearth'
import { writeName } from '../../systems/ledger'
import { exemptFromLine, lineWasCrossed, pastTheLine } from '../../systems/line'
import { holdsFire } from '../../systems/orders'
import { fieldMade } from '../../systems/terraform'
import { startTithe, titheMissed, titheOf, tithePaid } from '../../systems/tithe'
import { addTideRegion, scheduleTide } from '../../systems/tide'
import { setWatch, watchFire, watchFired } from '../../systems/watch'

/*
 * II.1 Fences (`campaign.md` Part 4, Book II; `book-two.md` §10): Year 3, the Reach at two hundred fields and the
 * Compact's line across the meadow. Sixty new fields to dyke and drain inside the line (the mud below the great dyke);
 * the tithe carried to the ford's stone at two seasons; Harrow's herds wandering through the fence's gaps, to be pushed
 * back and the gaps closed; nobody shoots. The new land past the line is Harrow's: Edrin may ask at the kraal to dyke it
 * with them (twenty of their herders for ten minutes; what is made there is joint, and does not cross the line). At
 * minute twenty-five, at night, a Redhand boy drives twenty head through the seventh gap and the Kinsman on watch
 * there shoots him: the scripted death, which the player did not do. Edrin takes the body and the man to the kraal for
 * Tarin's judgment; the outro is the boy's burning at Redhand's camp
 */

/** The names the mission reads on its map (`campaign.md`, II.1's _Engine notes_) */
export const FENCES_NAMES = [
	'hearth',
	'granary',
	'line',
	'flatsIn',
	'newLand',
	'kraal',
	'redhandCamp',
	'redhandTents',
	'meadow',
	'ford',
	'stone',
	'steward',
	'tarin',
	'fenn',
	'fennStart',
	'watchman',
	'kraalGate',
	'fence07',
	'edrin',
	'anneth',
	'tomas',
	'sera'
] as const

export const sixtyFields = defineObjective({ id: OBJ['warden.b2.fences.fields'], text: MSG['b2.fences.obj.fields'] })
export const carryTheTithe = defineObjective({ id: OBJ['warden.b2.fences.tithe'], text: MSG['b2.fences.obj.tithe'] })
export const nobodyShoots = defineObjective({ id: OBJ['warden.b2.fences.noShot'], text: MSG['b2.fences.obj.noShot'] })
export const theJointLand = defineObjective({ id: OBJ['warden.b2.fences.jointLand'], text: MSG['b2.fences.obj.jointLand'], required: false })

/** The numbers of the mission */
export const FENCES = {
	fields: 60,
	/** The tithe: a season every eight minutes, two of them; the share a tenth, a seventh on Ledger */
	season: 480,
	seasons: 2,
	share: 0.1,
	ledgerShare: 1 / 7,
	/** The night of the shot: minute twenty-five */
	shotAt: 1500,
	/** How many head the boy drives, and how many of Harrow's wander through the gaps every three minutes */
	head: 20,
	wander: 180,
	wanderers: 6,
	/** Harrow's herders lent for the joint land, and for how long */
	herders: 20,
	lent: 600,
	/** More cattle on the meadow on Ledger */
	ledgerCattle: 40
}

type Phase = 'fields' | 'shot' | 'body' | 'judgment' | 'outro' | 'over'

export interface FencesState {
	/** Whether this mission is the one being played: its listeners hear every world's events */
	active: boolean
	phase: Phase
	/** The new fields made inside the line, and on the joint land */
	made: number
	joint: boolean
	/** Whether a Warden fired at a herder before the night's shot */
	fired: boolean
	shotAt: number
	fenn?: number
	watchman?: number
	cart?: number
	lent: number[]
	said: string[]
}

export const fencesState = defineComponent<FencesState>({ id: 'warden.b2.fences', default: () => ({ active: false, phase: 'fields', made: 0, joint: false, fired: false, shotAt: FENCES.shotAt, lent: [], said: [] }) })

const stateOf = (world: World) => world.state(fencesState)
const change = (world: World, to: Partial<FencesState>) => world.setState(fencesState, { ...stateOf(world), ...to })
const open = (world: World, id: string) => world.objectives.has(PLAYER, id) && world.objectives.get(PLAYER, id).status === 'open'
const say = (world: World, speaker: string, text: string, seconds = 4) => world.dialog.say(PLAYER, { speaker, text, seconds })
const distance = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)

function once(world: World, what: string): boolean {
	const { said } = stateOf(world)
	if (said.includes(what)) return false
	change(world, { said: [...said, what] })
	return true
}

/** A region's middle */
function middleOf(world: World, name: string): { x: number; z: number } | undefined {
	const shape = world.map.regions.find((region) => region.name === name)?.shape as { x: number; z: number } | undefined
	return shape && { x: shape.x, z: shape.z }
}

// ---- the herds

/** Harrow's computer: the herds drift over the meadow, the kraal's men keep the kraal */
export const harrowGrazing = missionBrain({
	id: 'warden.b2.fences.harrow',
	modules: [drift({ region: 'meadow', types: [UNIT.cow, UNIT.herder], every: 6 }), homeGuard({ region: 'kraal', types: [UNIT.spearman] })]
})

/** Every three minutes some of the herd through the nearest gap into the barley: not an attack; pushed back, or fenced */
export const wander = defineTimer<object>({ id: 'warden.b2.fences.wander', run: (world) => {
	if (stateOf(world).phase !== 'fields') return
	const gaps = world.map.regions.filter((region) => /^fence\d\d$/.test(region.name)).map((region) => region.shape as { x: number; z: number })
	const cows = [...world.index.ownedBy(ALLY)].filter((each) => each.alive && each.def.id === UNIT.cow)
	if (!gaps.length || !cows.length) return
	const turn = Math.floor(world.time / FENCES.wander)
	const gap = gaps[turn % gaps.length]
	const going = cows.sort((a, b) => distance(a.pos, gap) - distance(b.pos, gap) || a.id - b.id).slice(0, FENCES.wanderers)
	world.issue({ type: 'order', player: ALLY, entities: going.map((each) => each.id), order: { type: 'move', point: { x: gap.x - 10, z: gap.z } } })
	if (once(world, 'cattle')) world.sequences.start(cattleInTheBarley)
} })

const cattleInTheBarley = defineSequence({ id: 'warden.b2.fences.cattle', steps: [
	wait(20),
	...talk(PLAYER, [
		{ speaker: SPEAKER['warden.tomas'], text: MSG['b2.fences.cattle.1'], seconds: 4 },
		{ speaker: SPEAKER['warden.kinsman'], text: MSG['b2.fences.cattle.2'], seconds: 4 },
		{ speaker: SPEAKER['warden.edrin'], text: MSG['b2.fences.cattle.3'], seconds: 3 }
	]),
	(world) => {
		world.hint(PLAYER, MSG['b2.fences.hint.push'], { seconds: 10 })
		world.hint(PLAYER, MSG['b2.fences.hint.fence'], { seconds: 10 })
	}
] })

// ---- the sequences

/** The intro (the line, the tithe's ford), the hints */
const begin = defineSequence({ id: 'warden.b2.fences.begin', steps: [
	wait(0),
	cinematic(CINE['b2.fences.intro'], { to: PLAYER, hold: true, wait: 'ended' }),
	(world) => {
		world.hint(PLAYER, MSG['b2.fences.hint.line'], { seconds: 12 })
		world.hint(PLAYER, MSG['b2.fences.hint.joint'], { seconds: 12 })
	}
] })

/** Night at the fence; the boy with twenty head at the seventh gap; the Kinsman on watch there; the shot */
const theShot = defineSequence({ id: 'warden.b2.fences.shot', steps: [
	waitUntil((world) => world.time >= stateOf(world).shotAt - 60),
	(world) => {
		say(world, SPEAKER['warden.tomas'], MSG['b2.fences.night.1'], 5)
		world.hint(PLAYER, MSG['b2.fences.hint.holdFire'], { seconds: 10 })
		// Tomas's man on watch at the seventh gap: the mission's, whatever the player has set
		const watchman = world.spawn(UNIT.warden, PLAYER, world.map.point('watchman'))
		setWatch(watchman)
		change(world, { watchman: watchman.id })
	},
	waitUntil((world) => world.time >= stateOf(world).shotAt),
	(world) => {
		change(world, { phase: 'shot' })
		const fenn = world.named('fenn')
		const start = world.map.point('fennStart')
		const gap = middleOf(world, 'fence07')
		if (!fenn?.alive || !gap) return
		world.place(fenn, start)
		const head: Entity[] = []
		for (let i = 0; i < FENCES.head; i++)
			head.push(world.spawn(UNIT.cow, ENEMY, { x: start.x + 2 + (i % 5) * 1.6, z: start.z - 3 + Math.floor(i / 5) * 1.6 }))
		const through = { x: gap.x - 6, z: gap.z }
		world.issue({ type: 'order', player: ENEMY, entities: [fenn.id, ...head.map((each) => each.id)], order: { type: 'move', point: through } })
		change(world, { fenn: fenn.id })
	},
	waitUntil((world) => {
		const fenn = world.get(stateOf(world).fenn ?? -1)
		const gap = middleOf(world, 'fence07')
		return !fenn?.alive || !gap || distance(fenn.pos, gap) < 4
	}),
	cinematic(CINE['b2.fences.shot'], { to: PLAYER, hold: true, wait: 'ended' }),
	(world) => {
		const fenn = world.get(stateOf(world).fenn ?? -1)
		const watchman = world.get(stateOf(world).watchman ?? -1)
		if (fenn?.alive && watchman?.alive) watchFire(world, watchman, fenn, true)
		if (fenn?.alive) {
			writeName(world, fenn)
			world.kill(fenn, watchman?.alive ? watchman : undefined, true, 'shot')
		}
		// the order did not reach him: the player who held fire is told so
		if (holdsFire(world, PLAYER)) say(world, SPEAKER['warden.tomas'], MSG['b2.fences.fired.1'], 5)
		change(world, { phase: 'body' })
		const cart = world.spawn(UNIT.cart, PLAYER, { x: (watchman?.pos.x ?? 90) - 2, z: (watchman?.pos.z ?? 88) - 2 })
		change(world, { cart: cart.id })
	},
	...talk(PLAYER, [{ speaker: SPEAKER['warden.edrin'], text: MSG['b2.fences.body.1'], seconds: 5 }]),
	(world) => world.hint(PLAYER, MSG['b2.fences.hint.kraal'], { seconds: 10 })
] })

/** Edrin at the kraal with the body: Tarin's judgment, the fine, Tomas's horses; the outro at Redhand's camp */
const judgment = defineSequence({ id: 'warden.b2.fences.judgment', steps: [
	waitUntil((world) => stateOf(world).phase === 'judgment'),
	cinematic(CINE['b2.fences.kraal'], { to: PLAYER, hold: true, wait: 'ended' }),
	waitUntil((world) => fieldsDone(world) && titheOf(world).paid >= FENCES.seasons),
	(world) => {
		change(world, { phase: 'outro' })
		playCinematic(world, CINE['b2.fences.outro'], { to: PLAYER, hold: true, params: { crossed: lineWasCrossed(world), joint: stateOf(world).joint } })
	},
	waitUntil((world) => stateOf(world).said.includes('outroEnded')),
	(world) => {
		change(world, { phase: 'over' })
		const state = stateOf(world)
		rate(world, starsFor([!lineWasCrossed(world), state.joint, !state.fired]))
		for (const objective of [sixtyFields, carryTheTithe, nobodyShoots]) if (open(world, objective.id)) world.objectives.complete(PLAYER, objective.id)
		if (open(world, theJointLand.id)) world.objectives.complete(PLAYER, theJointLand.id)
	}
] })

/** Whether the sixty are made */
const fieldsDone = (world: World) => stateOf(world).made >= FENCES.fields

// ---- the listeners

/** A field made: counted inside the line, and on the joint land when it is joint */
const fieldCounted = defineListener({
	id: 'warden.b2.fences.field',
	event: fieldMade,
	run(world, { x, z, owner }) {
		if (!stateOf(world).active) return
		if (owner !== PLAYER) return
		const state = stateOf(world)
		const joint =
			state.joint &&
			world.areas.has('newLand') &&
			(world.map.regions.find((region) => region.name === 'newLand')?.shape as { x: number; z: number; width: number; depth: number } | undefined)
		const onJoint = !!joint && Math.abs(x - joint.x) <= joint.width / 2 && Math.abs(z - joint.z) <= joint.depth / 2
		if (pastTheLine(world, { x, z }) && !onJoint) return
		const made = state.made + 1
		change(world, { made })
		if (open(world, sixtyFields.id)) world.objectives.progress(PLAYER, sixtyFields.id, Math.min(made, FENCES.fields))
	}
})

/** A cart at the stone: the steward's thanks; a cart lost: the tithe failed */
const paid = defineListener({
	id: 'warden.b2.fences.paid',
	event: tithePaid,
	run(world, { paid: count }) {
		if (!stateOf(world).active) return
		if (open(world, carryTheTithe.id)) world.objectives.progress(PLAYER, carryTheTithe.id, Math.min(count, FENCES.seasons))
		if (count === 1 && once(world, 'steward'))
			world.dialog.say(PLAYER, { speaker: SPEAKER['warden.steward'], text: MSG['b2.fences.tithe.1'], seconds: 5 })
	}
})

const missed = defineListener({
	id: 'warden.b2.fences.missed',
	event: titheMissed,
	run(world) {
		if (!stateOf(world).active) return
		if (open(world, carryTheTithe.id)) world.objectives.fail(PLAYER, carryTheTithe.id)
	}
})

/** A Warden's shot at a herder before the night's: nobody shoots, failed */
const shotFired = defineListener({
	id: 'warden.b2.fences.fired',
	event: watchFired,
	run(world, { scripted }) {
		if (!stateOf(world).active) return
		if (scripted || stateOf(world).phase !== 'fields') return
		change(world, { fired: true })
		say(world, SPEAKER['warden.edrin'], MSG['b2.fences.fired.1'], 5)
		if (open(world, nobodyShoots.id)) world.objectives.fail(PLAYER, nobodyShoots.id)
	}
})

/** Edrin at the kraal: the joint land asked for, before the shot; after it, with the body, the judgment */
const atTheKraal = defineListener({
	id: 'warden.b2.fences.kraal',
	event: enteredArea,
	run(world, { area, entity }) {
		if (!stateOf(world).active) return
		if (area !== 'kraal' || entity.def.id !== UNIT.edrin || entity.owner !== PLAYER) return
		const state = stateOf(world)
		if (state.phase === 'body') {
			change(world, { phase: 'judgment' })
			return
		}
		if (state.phase !== 'fields' || state.joint) return
		change(world, { joint: true })
		exemptFromLine(world, 'newLand')
		world.sequences.start(jointLand)
	}
})

const jointLand = defineSequence({ id: 'warden.b2.fences.joint', steps: [
	...talk(PLAYER, [
		{ speaker: SPEAKER['warden.tarin'], text: MSG['b2.fences.joint.1'], seconds: 5 },
		{ speaker: SPEAKER['warden.edrin'], text: MSG['b2.fences.joint.2'], seconds: 3 },
		{ speaker: SPEAKER['warden.tarin'], text: MSG['b2.fences.joint.3'], seconds: 3 }
	]),
	(world) => {
		const gate = world.map.point('kraalGate')
		const lent = Array.from({ length: FENCES.herders }, (_, i) =>
			world.spawn(UNIT.dredger, PLAYER, { x: gate.x - 2 - (i % 5), z: gate.z - Math.floor(i / 5) })
		)
		change(world, { lent: lent.map((each) => each.id) })
		world.timers.after(FENCES.lent, herdersHome, {})
	}
] })

/** The summer's lending over: Harrow's herders home */
export const herdersHome = defineTimer<object>({ id: 'warden.b2.fences.herdersHome', run: (world) => {
	for (const id of stateOf(world).lent) {
		const each = world.get(id)
		if (each?.alive) world.kill(each, undefined, false, 'removed')
	}
	change(world, { lent: [] })
	if (open(world, theJointLand.id)) world.objectives.complete(PLAYER, theJointLand.id)
} })

/** The body's cart lost on the way, or Edrin dead: the mission lost */
const lost = defineListener({
	id: 'warden.b2.fences.lost',
	event: entityDied,
	run(world, { entity, reason }) {
		if (!stateOf(world).active) return
		if (reason === 'removed' || !open(world, sixtyFields.id)) return
		if (entity.def.id === UNIT.edrin && entity.owner === PLAYER) world.objectives.fail(PLAYER, sixtyFields.id, MSG['b2.edrinFell'])
	}
})

const outroOver = defineListener({
	id: 'warden.b2.fences.outroOver',
	event: cinematicEnded,
	run(world, { cinematic: id }) {
		if (!stateOf(world).active) return
		if (id === CINE['b2.fences.outro']) once(world, 'outroEnded')
	}
})

export const fencesSequences = [begin, cattleInTheBarley, theShot, judgment, jointLand]
export const fencesListeners = [fieldCounted, paid, missed, shotFired, atTheKraal, lost, outroOver]
export const fencesTimers = [wander, herdersHome]
export const fencesComponents = [fencesState]
export const fencesBrains = [harrowGrazing]

/** What Fences carries on: the line, the joint land, the boy, the carts */
export function fencesCarry(world: World): Pick<WardenData, 'lineCrossed' | 'jointLand' | 'fenn' | 'tithePaid'> {
	return { lineCrossed: lineWasCrossed(world), jointLand: stateOf(world).joint, fenn: true, tithePaid: titheOf(world).paid }
}

/** Gives the mission: once, as the world is made (`fresh`); a game loaded from a save has it all already */
export function fences(world: World, fresh: boolean, difficulty?: string, _data: Partial<WardenData> = {}): void {
	if (!fresh) return
	change(world, { active: true })
	const { objectives } = world
	objectives.add(PLAYER, sixtyFields, { progress: { value: 0, max: FENCES.fields } })
	objectives.add(PLAYER, carryTheTithe, { progress: { value: 0, max: FENCES.seasons } })
	objectives.add(PLAYER, nobodyShoots)
	objectives.add(PLAYER, theJointLand)
	keepHearth(world, PLAYER)
	// neither clan is at war with the Reach: Harrow's herds and Redhand's boy are nobody's enemy, and nobody's to fight
	for (const other of [ENEMY, ALLY]) world.sides.setRelation(PLAYER, other, 'neutral')
	world.computers.seat(ALLY, { brain: harrowGrazing })
	world.player(PLAYER).resources.grain = 600

	// the mud below the great dyke and the new land past the line: the tide's flats, drained into fields
	for (const name of ['flatsIn', 'newLand']) addTideRegion(world, name, 'flats')
	scheduleTide(world, { period: 150, flood: 40, regions: ['flatsIn', 'newLand'], seaLevel: 1.05 })
	startTithe(world, {
		every: FENCES.season,
		seasons: FENCES.seasons,
		share: atDifficulty(difficulty, { warden: FENCES.share, ledger: FENCES.ledgerShare })
	})
	// more of Harrow's cattle on Ledger
	const extra = atDifficulty(difficulty, { warden: 0, ledger: FENCES.ledgerCattle })
	const meadow = middleOf(world, 'meadow')
	if (meadow)
		for (let i = 0; i < extra; i++) world.spawn(UNIT.cow, ALLY, { x: meadow.x - 20 + (i % 10) * 4, z: meadow.z - 10 + Math.floor(i / 10) * 5 })

	world.timers.every(FENCES.wander, wander, { data: {} })
	for (const sequence of [begin, theShot, judgment]) world.sequences.start(sequence)
}
