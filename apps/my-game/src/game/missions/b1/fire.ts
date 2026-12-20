import {
	cinematic,
	cinematicChoice,
	cinematicEnded,
	damaged,
	defineComponent,
	defineHook,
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
import { CINE, ENEMY, MSG, OBJ, PLAYER, SPEAKER, UNIT } from '../../../ids'
import type { WardenData } from '../../carry'
import { rate, starsFor } from '../../rating'
import { missionBrain } from '@v12-engine/engine/ai'
import { raids, raiderTargets } from '../../ai/raids'
import { atDifficulty } from '../../difficulty'
import { finished, isCaptive, isDown, knockDown, setDowning, wentDown } from '../../systems/downed'
import { caught, ignite } from '../../systems/fire'
import { keepHearth } from '../../systems/hearth'
import { ledgerOf } from '../../systems/ledger'
import { treated } from '../../units/heroes'

/*
 * I.5 The First Fire (`campaign.md` Part 4; `book-one.md` §10): Brannoc Redhand said tonight. The Wick farm burns on
 * the far dyke; forty riders come at the Hearth-hall in five rushes until dawn, horse at the doors and fire-arrows at the
 * Granary's thatch; between rushes they ride the fields. Tomas holds the hall with farmers armed and doors for shields;
 * Edrin, at the Wick farm, brings the family out through the riders, who will not touch him (he is Harrow's guest: a
 * Varrek oath kept in the middle of a raid). The raiders who fall are down, not dead: Edrin may treat them where they lie
 * (spared). At dawn the riders break; Tomas wants to ride after them with six horses
 */

/** The names the mission reads on its map (`campaign.md`, I.5's _Engine notes_) */
export const FIRE_NAMES = [
	'hall',
	'granary',
	'hearth',
	'wickFarm',
	'wickHouse',
	'byre',
	'wickGranary',
	...Array.from({ length: 6 }, (_, i) => `wick${String(i + 1).padStart(2, '0')}`),
	'dyke',
	'dykeRoad',
	'meadow',
	'brannoc',
	'cade',
	'horses',
	'ridersNorth',
	'ridersEast',
	'ridersSouth',
	'archers',
	'dawn',
	'atHall',
	'fields',
	'chase',
	'tomas',
	'sera',
	'edrin'
] as const

const WICKS = Array.from({ length: 6 }, (_, i) => `wick${String(i + 1).padStart(2, '0')}`)

export const holdTheHall = defineObjective({ id: OBJ['warden.b1.fire.hold'], text: MSG['b1.fire.obj.hold'] })
export const bringTheWicksOut = defineObjective({ id: OBJ['warden.b1.fire.wick'], text: MSG['b1.fire.obj.wick'] })
export const decideAtDawn = defineObjective({ id: OBJ['warden.b1.fire.decide'], text: MSG['b1.fire.obj.decide'] })
export const theWounded = defineObjective({ id: OBJ['warden.b1.fire.wounded'], text: MSG['b1.fire.obj.wounded'], required: false })
export const keepTheGranary = defineObjective({ id: OBJ['warden.b1.fire.granary'], text: MSG['b1.fire.obj.granary'], required: false })

/** The numbers of the mission, by difficulty where the design names them */
export const FIRE = {
	/** When each rush comes, in seconds: 0:30, 4:00, 8:00, 12:00, 16:00 (and 18:00 on Ledger) */
	rushes: [30, 240, 480, 720, 960],
	ledgerRushes: [30, 200, 400, 600, 800, 1000],
	/** A rush: riders at the doors, archers at the Granary */
	charge: 5,
	archers: 3,
	/** How likely a fire-arrow is to catch the thatch, and on Ledger */
	catches: 0.15,
	ledgerCatches: 0.5,
	/** Dawn, in seconds */
	dawn: 20 * 60,
	/** How near Edrin the Wicks follow him */
	follow: 7
}

/** What the mission keeps */
export interface FireState {
	rush: number
	rushes: number[]
	catches: number
	said: string[]
	following: number[]
	out: number[]
	dawn: boolean
	pursued?: boolean
	cade: boolean
	downed: number[]
	treated: number[]
	finishedDowned: number
	/** When dawn comes, in the world's seconds */
	dawnAt: number
	/** The hall and the Granary of the Reach, by id */
	hall?: number
	granary?: number
}

export const fireState = defineComponent<FireState>({ id: 'warden.b1.fire', default: () => ({
		rush: 0,
		rushes: FIRE.rushes,
		catches: FIRE.catches,
		said: [],
		following: [],
		out: [],
		dawn: false,
		cade: false,
		downed: [],
		treated: [],
		finishedDowned: 0,
		dawnAt: FIRE.dawn
	}) })

const stateOf = (world: World) => world.state(fireState)
const change = (world: World, to: Partial<FireState>) => world.setState(fireState, { ...stateOf(world), ...to })
const open = (world: World, id: string) => world.objectives.has(PLAYER, id) && world.objectives.get(PLAYER, id).status === 'open'
const say = (world: World, speaker: string, text: string, seconds = 4) => world.dialog.say(PLAYER, { speaker, text, seconds })

/** Says something once in the mission: true the first time */
function once(world: World, what: string): boolean {
	const { said } = stateOf(world)
	if (said.includes(what)) return false
	change(world, { said: [...said, what] })
	return true
}

/** The riders standing: Redhand's, not down nor held */
const riders = (world: World) =>
	[...world.index.ownedBy(ENEMY)].filter((each) => each.alive && each.def.kind === 'unit' && !isDown(each) && !isCaptive(each))

// ---- the rushes

/**
 * Clan Redhand's computer (T41): it rides the rushes the mission sends (`raids`): the charge at the hall, the archers
 * with their fire-arrows at a building first, the fields between; never at Edrin, Harrow's guest; off at dawn
 */
export const redhand = missionBrain({
	id: 'warden.b1.fire.redhand',
	modules: [raids()],
	settings: { micro: { targets: raiderTargets({ spare: [UNIT.edrin], fire: [UNIT.horseArcher] }), unitsFlee: false } }
})

/** A rush: riders out of the dark at the hall's doors, archers to the field's edge with fire-arrows for the Granary */
export const rush = defineTimer<object>({ id: 'warden.b1.fire.rush', run: (world) => {
	const state = stateOf(world)
	if (state.dawn) return
	const from = ['ridersEast', 'ridersNorth', 'ridersSouth'][state.rush % 3]
	const at = world.map.point(from)
	const hall = world.named('hall')
	const granary = world.named('granary')
	const charge = Array.from({ length: FIRE.charge }, (_, i) =>
		world.spawn(UNIT.oathRider, ENEMY, { x: at.x + (i % 3) * 2, z: at.z + Math.floor(i / 3) * 2.5 })
	)
	const archers = Array.from({ length: FIRE.archers }, (_, i) => world.spawn(UNIT.horseArcher, ENEMY, { x: at.x + 6, z: at.z + i * 2.5 }))
	// the computer rides them (`redhand`): the charge at the hall's doors, the archers at the Granary
	if (hall?.alive)
		world.computers.tell(ENEMY, 'raid', {
			name: `charge ${state.rush + 1}`,
			units: charge.map((each) => each.id),
			to: { x: hall.pos.x, z: hall.pos.z }
		})
	if (granary?.alive)
		world.computers.tell(ENEMY, 'raid', {
			name: `archers ${state.rush + 1}`,
			units: archers.map((each) => each.id),
			to: { x: granary.pos.x, z: granary.pos.z }
		})
	change(world, { rush: state.rush + 1 })
	if (state.rush === 0) world.sequences.start(firstRush)
	// the next, as the night goes
	const next = state.rushes[state.rush + 1]
	if (next !== undefined) world.timers.after(next - world.time, rush, {})
} })

/** A field a rider rides over is trampled: the computer sends them over the fields between the rushes (`raids`) */
export const trample = defineTimer<object>({ id: 'warden.b1.fire.trample', run: (world) => {
	if (stateOf(world).dawn) return
	const fields = [...world.entities.values()].filter((each) => each.alive && each.def.id === UNIT.field)
	for (const rider of riders(world))
		for (const field of fields)
			if (field.alive && Math.hypot(field.pos.x - rider.pos.x, field.pos.z - rider.pos.z) < 2) world.kill(field, rider, false, 'trampled')
} })

/** The first rush: Brannoc's voice out of the dark */
const firstRush = defineSequence({ id: 'warden.b1.fire.firstRush', steps: [
	wait(4),
	...talk(PLAYER, [{ speaker: SPEAKER['warden.brannoc'], text: MSG['b1.fire.rush1.1'], seconds: 3 }])
] })

/** A fire-arrow on the Granary's thatch: it may catch; the first time, Sera's cry for buckets */
const fireArrows = defineListener({
	id: 'warden.b1.fire.fireArrows',
	event: damaged,
	run(world, { target, source }) {
		if (source?.owner !== ENEMY || source.def.id !== UNIT.horseArcher || target.def.kind !== 'building') return
		if (world.rng.next() < stateOf(world).catches) ignite(world, target)
	}
})

/** A building of the Reach caught: Sera's cry the first time it is the Granary */
const granaryCaught = defineListener({
	id: 'warden.b1.fire.granaryCaught',
	event: caught,
	run(world, { building }) {
		const granary = world.named('granary')
		if (!granary || granary.id !== building || !open(world, holdTheHall.id)) return
		if (once(world, 'arrows')) {
			say(world, SPEAKER['warden.sera'], MSG['b1.fire.arrows.1'], 5)
			world.hint(PLAYER, MSG['b1.fire.hint.douse'], { seconds: 12 })
		}
	}
})

/** The oath: Harrow's guest is not touched, even on a Redhand raid */
const harrowsGuest = defineHook({
	hook: 'canAttack',
	id: 'warden.b1.fire.harrowsGuest',
	run(world, event) {
		if (event.cancelled || event.attacker.owner !== ENEMY || event.target.def.id !== UNIT.edrin) return
		if (world.objectives.has(PLAYER, holdTheHall.id)) event.cancelled = true
	}
})

// ---- Edrin at Wick's

/** The Wicks follow Edrin once he is near them, to the hall; the riders pass him by and say so */
export const wicks = defineTimer<object>({ id: 'warden.b1.fire.wicks', run: (world) => {
	const edrin = world.named('edrin')
	if (!edrin?.alive || !open(world, bringTheWicksOut.id)) return
	const state = stateOf(world)
	const following = new Set(state.following)
	const out = new Set(state.out)
	const hall = world.map.regions.find((region) => region.name === 'atHall')?.shape as { x: number; z: number; radius: number } | undefined
	WICKS.forEach((name, i) => {
		const wick = world.named(name)
		if (!wick?.alive || out.has(wick.id)) return
		const gap = Math.hypot(wick.pos.x - edrin.pos.x, wick.pos.z - edrin.pos.z)
		if (!following.has(wick.id) && gap > FIRE.follow) return
		if (!following.has(wick.id)) {
			following.add(wick.id)
			if (following.size === 1) world.sequences.start(atWicks)
		}
		if (hall && Math.hypot(wick.pos.x - hall.x, wick.pos.z - hall.z) <= hall.radius) {
			out.add(wick.id)
			return
		}
		if (gap > 2.5) {
			const turn = (i / WICKS.length) * Math.PI * 2
			world.issue({
				type: 'order',
				player: PLAYER,
				entities: [wick.id],
				order: { type: 'move', point: { x: edrin.pos.x + Math.cos(turn) * 1.6, z: edrin.pos.z + Math.sin(turn) * 1.6 } }
			})
		}
	})
	change(world, { following: [...following], out: [...out] })
	world.objectives.progress(PLAYER, bringTheWicksOut.id, out.size)
	if (out.size === WICKS.filter((name) => world.named(name)?.alive).length && out.size > 0) {
		world.objectives.complete(PLAYER, bringTheWicksOut.id)
		return
	}
	// a rider near him, the first time: the oath, said
	const near = riders(world).some((each) => Math.hypot(each.pos.x - edrin.pos.x, each.pos.z - edrin.pos.z) < 8)
	if (near && once(world, 'ridersPass')) world.sequences.start(ridersPass)
} })

const atWicks = defineSequence({ id: 'warden.b1.fire.atWicks', steps: [
	...talk(PLAYER, [
		{ speaker: SPEAKER['warden.edrin'], text: MSG['b1.fire.wick.1'], seconds: 3 },
		{ speaker: SPEAKER['warden.wick'], text: MSG['b1.fire.wick.2'], seconds: 3 }
	]),
	(world) => world.hint(PLAYER, MSG['b1.fire.hint.oath'], { seconds: 10 })
] })

const ridersPass = defineSequence({ id: 'warden.b1.fire.ridersPass', steps: [
	...talk(PLAYER, [
		{ speaker: SPEAKER['warden.rider'], text: MSG['b1.fire.ridersPass.1'], seconds: 2 },
		{ speaker: SPEAKER['warden.edrin'], text: MSG['b1.fire.ridersPass.2'], seconds: 1.5 },
		{ speaker: SPEAKER['warden.rider'], text: MSG['b1.fire.ridersPass.3'], seconds: 3 },
		{ speaker: SPEAKER['warden.edrin'], text: MSG['b1.fire.ridersPass.4'], seconds: 3 }
	])
] })

// ---- the wounded

/** A rider down: counted; the first, the hint */
const riderDown = defineListener({
	id: 'warden.b1.fire.riderDown',
	event: wentDown,
	run(world, { entity }) {
		if (!open(world, holdTheHall.id)) return
		change(world, { downed: [...stateOf(world).downed, entity] })
		if (once(world, 'woundedHint')) world.hint(PLAYER, MSG['b1.fire.hint.wounded'], { seconds: 12 })
	}
})

/** A rider down treated by Edrin: spared (the Ledger counts it), and his words */
const riderTreated = defineListener({
	id: 'warden.b1.fire.riderTreated',
	event: treated,
	run(world, { patient, hostile }) {
		if (!hostile || !stateOf(world).downed.includes(patient) || stateOf(world).treated.includes(patient)) return
		change(world, { treated: [...stateOf(world).treated, patient] })
		if (once(world, 'wounded')) world.sequences.start(woundedWords)
	}
})
const woundedWords = defineSequence({ id: 'warden.b1.fire.woundedWords', steps: [
	...talk(PLAYER, [
		{ speaker: SPEAKER['warden.edrin'], text: MSG['b1.fire.wounded.1'], seconds: 4 },
		{ speaker: SPEAKER['warden.rider'], text: MSG['b1.fire.wounded.2'], seconds: 2 },
		{ speaker: SPEAKER['warden.edrin'], text: MSG['b1.fire.wounded.3'], seconds: 3 },
		{ speaker: SPEAKER['warden.kinsman'], text: MSG['b1.fire.finish.1'], seconds: 2 },
		{ speaker: SPEAKER['warden.tomas'], text: MSG['b1.fire.finish.2'], seconds: 3 }
	])
] })

/** A rider who was down, finished by the player's: the optional is lost */
const riderFinished = defineListener({
	id: 'warden.b1.fire.riderFinished',
	event: finished,
	run(world, { killer }) {
		if (!open(world, theWounded.id)) return
		if (world.get(killer ?? -1)?.owner !== PLAYER) return
		change(world, { finishedDowned: stateOf(world).finishedDowned + 1 })
		world.objectives.fail(PLAYER, theWounded.id)
	}
})

// ---- what falls

const lost = defineListener({
	id: 'warden.b1.fire.lost',
	event: entityDied,
	run(world, { entity }) {
		if (!world.objectives.has(PLAYER, holdTheHall.id)) return
		// (the dead are named no more: the mission keeps who the hall and the Granary are)
		const { hall, granary } = stateOf(world)
		if (entity.id === hall && open(world, holdTheHall.id)) world.objectives.fail(PLAYER, holdTheHall.id, MSG['b1.fire.hallFell'])
		if (entity.id === granary && open(world, keepTheGranary.id)) world.objectives.fail(PLAYER, keepTheGranary.id, MSG['b1.fire.granaryBurnt'])
	}
})

// ---- the night, and dawn

/** The start: the intro, Tomas's word, the doors and the arming hint; the farm on fire */
const begin = defineSequence({ id: 'warden.b1.fire.begin', steps: [
	wait(0),
	cinematic(CINE['b1.fire.intro'], { to: PLAYER, hold: true, wait: 'ended' }),
	wait(0.5),
	...talk(PLAYER, [{ speaker: SPEAKER['warden.tomas'], text: MSG['b1.fire.start.1'], seconds: 3 }]),
	(world) => world.hint(PLAYER, MSG['b1.fire.rally.hint'], { seconds: 14 })
] })

/** Dawn: the riders break and go; the hall held; Tomas wants the horses; the choice; the chase or none; the outro */
const theDawn = defineSequence({ id: 'warden.b1.fire.dawn', steps: [
	waitUntil((world) => world.time >= stateOf(world).dawnAt),
	(world) => {
		change(world, { dawn: true })
		const away = world.map.point('dawn')
		world.computers.tell(ENEMY, 'retreat', { to: { x: away.x, z: away.z }, units: riders(world).map((each) => each.id) })
		if (open(world, holdTheHall.id)) world.objectives.complete(PLAYER, holdTheHall.id)
		if (open(world, keepTheGranary.id)) world.objectives.complete(PLAYER, keepTheGranary.id)
	},
	...talk(PLAYER, [
		{ speaker: SPEAKER['warden.tomas'], text: MSG['b1.fire.dawn.1'], seconds: 3 },
		{ speaker: SPEAKER['warden.edrin'], text: MSG['b1.fire.dawn.2'], seconds: 1.5 },
		{ speaker: SPEAKER['warden.tomas'], text: MSG['b1.fire.dawn.3'], seconds: 2 }
	]),
	cinematic(CINE['b1.fire.choice'], { to: PLAYER, hold: true, wait: 'ended' }),
	wait(0.2),
	(world) => {
		if (stateOf(world).pursued === undefined) change(world, { pursued: false })
		if (open(world, decideAtDawn.id)) world.objectives.complete(PLAYER, decideAtDawn.id)
		// the chase: two riders caught on the meadow, one a boy of fifteen
		if (stateOf(world).pursued) {
			const at = world.map.point('cade')
			for (const [i, type] of [UNIT.horseArcher, UNIT.horseArcher].entries()) {
				const caughtRider = world.spawn(type, ENEMY, { x: at.x + i * 2, z: at.z })
				knockDown(world, caughtRider, 600)
			}
			change(world, { cade: true })
		}
		for (const rider of riders(world)) world.kill(rider, undefined, false, 'removed')
	},
	(world) => {
		if (open(world, bringTheWicksOut.id)) world.objectives.fail(PLAYER, bringTheWicksOut.id)
		if (open(world, theWounded.id)) {
			const { downed, treated: done } = stateOf(world)
			if (downed.length && done.length >= downed.length) world.objectives.complete(PLAYER, theWounded.id)
			else world.objectives.fail(PLAYER, theWounded.id)
		}
		playCinematic(world, CINE['b1.fire.outro'], {
			to: PLAYER,
			hold: true,
			params: { pursued: stateOf(world).pursued ? 'pursued' : 'letGo', spared: ledgerOf(world).spared }
		})
	},
	waitUntil((world) => stateOf(world).said.includes('outroEnded')),
	(world) => {
		// three stars with the Granary unburnt, all six Wicks out, and every downed rider treated
		const state = stateOf(world)
		rate(
			world,
			starsFor([
				!!world.get(state.granary ?? -1)?.alive,
				state.out.length >= 6,
				state.downed.length === 0 || state.treated.length >= state.downed.length
			])
		)
		for (const objective of [holdTheHall, decideAtDawn]) if (open(world, objective.id)) world.objectives.complete(PLAYER, objective.id)
		if (world.objectives.has(PLAYER, 'warden.hearth') && world.objectives.get(PLAYER, 'warden.hearth').status === 'open')
			world.objectives.complete(PLAYER, 'warden.hearth')
	}
] })

/** The answer at dawn */
const dawnChoice = defineListener({
	id: 'warden.b1.fire.dawnChoice',
	event: cinematicChoice,
	run(world, { cinematic: id, question, choice }) {
		if (id === CINE['b1.fire.choice'] && question === 'pursue' && stateOf(world).pursued === undefined)
			change(world, { pursued: choice === 'pursue' })
	}
})

const outroOver = defineListener({
	id: 'warden.b1.fire.outroOver',
	event: cinematicEnded,
	run(world, { cinematic: id }) {
		if (id === CINE['b1.fire.outro']) once(world, 'outroEnded')
	}
})

export const fireSequences = [begin, firstRush, atWicks, ridersPass, woundedWords, theDawn]
export const fireListeners = [fireArrows, granaryCaught, riderDown, riderTreated, riderFinished, lost, dawnChoice, outroOver]
export const fireTimers = [rush, trample, wicks]
export const fireComponents = [fireState]
export const fireHooks = [harrowsGuest]
export const fireBrains = [redhand]

/** What The First Fire carries on: whether Tomas's men rode after the raiders, and whether Cade was taken */
export function fireCarry(world: World): Pick<WardenData, 'pursued' | 'cade'> {
	return { pursued: !!stateOf(world).pursued, cade: stateOf(world).cade }
}

/** Gives the mission: once, as the world is made (`fresh`); a game loaded from a save has it all already */
export function fire(world: World, fresh: boolean, difficulty?: string, _data: Partial<WardenData> = {}): void {
	if (!fresh) return
	const { objectives } = world
	objectives.add(PLAYER, holdTheHall)
	objectives.add(PLAYER, bringTheWicksOut, { progress: { value: 0, max: WICKS.length } })
	objectives.add(PLAYER, decideAtDawn)
	objectives.add(PLAYER, theWounded)
	objectives.add(PLAYER, keepTheGranary)
	keepHearth(world, PLAYER)
	setDowning(world, true)
	world.computers.seat(ENEMY, { brain: redhand })

	const rushes = atDifficulty(difficulty, { warden: FIRE.rushes, ledger: FIRE.ledgerRushes })
	change(world, {
		rushes,
		catches: atDifficulty(difficulty, { warden: FIRE.catches, ledger: FIRE.ledgerCatches }),
		dawnAt: FIRE.dawn,
		hall: world.named('hall')?.id,
		granary: world.named('granary')?.id
	})
	world.timers.after(rushes[0], rush, {})
	world.timers.every(3, trample, { data: {} })
	world.timers.every(1, wicks, { data: {} })

	// the Wick farm already burning: the house and the byre; two of the family burned
	for (const name of ['wickHouse', 'byre']) {
		const building = world.named(name)
		if (building) ignite(world, building, name === 'byre' && difficulty === 'ledger' ? 4 : 2)
	}
	for (const name of WICKS.slice(0, 2)) {
		const wick: Entity | undefined = world.named(name)
		if (wick) wick.health = Math.max(1, Math.round(wick.maxHealth * 0.3))
	}

	world.sequences.start(begin)
	world.sequences.start(theDawn)
}
