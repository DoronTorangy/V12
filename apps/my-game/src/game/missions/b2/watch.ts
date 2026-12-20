import {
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
import { bandBrain } from '../../ai/b2'
import type { WardenData } from '../../carry'
import { atDifficulty } from '../../difficulty'
import { rate, starsFor } from '../../rating'
import { captivesDropped, chaseOf, chaseState, kraalBurned, setKraals, startColumn, watchStained } from '../../systems/chase'
import { finished, isCaptive, isDown, setDowning } from '../../systems/downed'

/*
 * II.9 The Watch (`campaign.md` Part 4, Book II; `book-two.md` §10): Year 8, autumn. Caddoc's hundred ride after
 * Brannoc's band east over the meadow and onto the moors, with Edrin's three things as the mission's optional objectives
 * (no kraal burned, no prisoner killed, the people before the cattle), each broken a stain on the Watch. The band keeps
 * its pace on its road (`chase.ts`), leaves the taken at the drops as the Watch nears, lights the kraals' beacons as it
 * passes (five riders come to each) unless the Watch is there first; Caddoc may burn a kraal (its people out first).
 * Tarin's riders come alongside as far as the moor's edge. Caught before the far bank: the band turns and fights, its
 * downed riders are prisoners (killing one breaks a thing), the taken still with it recovered, the cattle by how many of
 * them fell; Brannoc and ten ride on over the bog the horses will not cross. Back to the Reach at dusk; the title card
 */

/** The names the mission reads on its map (`campaign.md`, II.9's _Engine notes_) */
export const WATCH_NAMES = [
	'graves',
	'meadow',
	'moorEdge',
	'bog',
	'bandPath',
	'bandStart',
	'kraal1',
	'kraal2',
	'kraal3',
	'beacon1',
	'beacon2',
	'beacon3',
	'dropped1',
	'dropped2',
	'dropped3',
	'farBank',
	'cross',
	'tarinLeaves',
	'tarin',
	'caddoc',
	'hesk'
] as const

export const catchTheBand = defineObjective({ id: OBJ['warden.b2.watch.band'], text: MSG['b2.watch.obj.band'] })
export const noKraalBurned = defineObjective({ id: OBJ['warden.b2.watch.kraals'], text: MSG['b2.watch.obj.kraals'], required: false })
export const noPrisonerKilled = defineObjective({ id: OBJ['warden.b2.watch.prisoners'], text: MSG['b2.watch.obj.prisoners'], required: false })
export const peopleFirst = defineObjective({ id: OBJ['warden.b2.watch.people'], text: MSG['b2.watch.obj.people'], required: false })

/** The numbers of the mission */
export const WATCH = {
	/** The band: forty riders, the taken and the cattle, its pace (faster on Ledger) */
	riders: 40,
	taken: 30,
	cattle: 40,
	pace: 1.2,
	ledgerPace: 1.4,
	drop: 8,
	/** How near the band's lead the Watch is to have caught it */
	caught: 12,
	/** Brannoc and his best, who ride on over the bog */
	brannocs: 10,
	/** How long after the catch the fight is over, and Tarin's leaving when the band nears the moor's edge */
	fight: 60,
	tarinLeavesAt: 96
}

type Phase = 'chase' | 'caught' | 'outro' | 'over'

export interface WatchMission {
	active: boolean
	phase: Phase
	band: number[]
	/** Brannoc and his best, who ride on over the bog */
	gone: number[]
	brannoc?: number
	caughtAt: number
	fell: number
	cattle: number
	said: string[]
}

export const watchMission = defineComponent<WatchMission>({ id: 'warden.b2.watch', default: () => ({ active: false, phase: 'chase', band: [], gone: [], caughtAt: 0, fell: 0, cattle: 0, said: [] }) })

const stateOf = (world: World) => world.state(watchMission)
const change = (world: World, to: Partial<WatchMission>) => world.setState(watchMission, { ...stateOf(world), ...to })
const open = (world: World, id: string) => world.objectives.has(PLAYER, id) && world.objectives.get(PLAYER, id).status === 'open'
const say = (world: World, speaker: string, text: string, seconds = 4) => world.dialog.say(PLAYER, { speaker, text, seconds })
const distance = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)

function once(world: World, what: string): boolean {
	const { said } = stateOf(world)
	if (said.includes(what)) return false
	change(world, { said: [...said, what] })
	return true
}

const WATCHMEN = new Set<string>([UNIT.caddoc, UNIT.watchman, UNIT.watchRider])
const theWatch = (world: World) => [...world.index.ownedBy(PLAYER)].filter((each) => each.alive && WATCHMEN.has(each.def.id))

/** The band's riders still in the fight: not down, not held */
const bandStanding = (world: World): Entity[] =>
	stateOf(world).band.flatMap((id) => {
		const each = world.get(id)
		return each?.alive && each.def.id !== UNIT.cow && !isDown(each) && !isCaptive(each) ? [each] : []
	})

// ---- the chase

/** Every second: the band's lead and the Watch: caught, or gone over the far bank; Tarin's leaving; the first kraal */
export const chaseClock = defineTimer<object>({ id: 'warden.b2.watch.chase', run: (world) => {
	const state = stateOf(world)
	const chase = chaseOf(world)
	if (!state.active || state.phase !== 'chase' || !chase.column) return
	const path = world.map.path('bandPath')
	const lead = path.at(chase.column.along)
	const watch = theWatch(world)
	// Tarin's riders go no further than the moor's edge
	if (lead.x >= WATCH.tarinLeavesAt && once(world, 'tarinLeaves')) world.sequences.start(tarinLeaves)
	// the first kraal near: Hesk's word
	const kraal1 = world.map.regions.find((each) => each.name === 'kraal1')!.shape as { x: number; z: number }
	if (watch.some((each) => distance(each.pos, kraal1) < 26) && once(world, 'kraal')) world.sequences.start(theFirstKraal)
	if (watch.some((each) => distance(each.pos, lead) <= WATCH.caught)) {
		world.sequences.start(caught)
		return
	}
	if (chase.column.along >= path.length - 1 && open(world, catchTheBand.id)) world.objectives.fail(PLAYER, catchTheBand.id)
} })

const begin = defineSequence({ id: 'warden.b2.watch.begin', steps: [
	wait(0),
	cinematic(CINE['b2.watch.intro'], { to: PLAYER, hold: true, wait: 'ended' }),
	(world) => {
		world.hint(PLAYER, MSG['b2.watch.hint.pace'], { seconds: 12 })
		world.hint(PLAYER, MSG['b2.watch.hint.dropped'], { seconds: 12 })
		world.hint(PLAYER, MSG['b2.watch.hint.bog'], { seconds: 12 })
	}
] })

const tarinLeaves = defineSequence({ id: 'warden.b2.watch.tarin', steps: [
	...talk(PLAYER, [{ speaker: SPEAKER['warden.tarin'], text: MSG['b2.watch.tarin.1'], seconds: 4 }]),
	(world) => {
		const away = world.map.point('tarinLeaves')
		const harrow = [...world.index.ownedBy(ALLY)].filter((each) => each.alive && each.def.kind === 'unit').map((each) => each.id)
		if (harrow.length) world.issue({ type: 'order', player: ALLY, entities: harrow, order: { type: 'move', point: away } })
	}
] })

const theFirstKraal = defineSequence({ id: 'warden.b2.watch.kraal', steps: [
	cinematic(CINE['b2.watch.kraal'], { to: PLAYER, hold: true, wait: 'ended' }),
	(world) => world.hint(PLAYER, MSG['b2.watch.hint.kraal'], { seconds: 12 })
] })

/** Caught: the band turns, its taken recovered; Brannoc and his best ride on over the bog */
const caught = defineSequence({ id: 'warden.b2.watch.caught', steps: [
	(world) => {
		if (stateOf(world).phase !== 'chase') return
		const chase = chaseOf(world)
		change(world, { phase: 'caught', caughtAt: world.time })
		// the column stops; the taken still with it are the Watch's again
		world.setState(chaseState, { ...chase, column: undefined, recovered: chase.recovered + chase.captives, captives: 0 })
		world.computers.tell(ENEMY, 'caught', {})
		const best = bandStanding(world)
			.filter((each) => each.def.id !== UNIT.cow)
			.slice(0, WATCH.brannocs)
			.map((each) => each.id)
		const brannoc = world.get(stateOf(world).brannoc ?? -1)
		const bank = world.map.point('farBank')
		const gone = [...(brannoc?.alive ? [brannoc.id] : []), ...best]
		change(world, { gone })
		world.computers.tell(ENEMY, 'bog', { units: gone, to: { x: bank.x, z: bank.z } })
		if (open(world, catchTheBand.id)) world.objectives.progress(PLAYER, catchTheBand.id, 1)
	},
	cinematic(CINE['b2.watch.bog'], { to: PLAYER, hold: true, wait: 'ended' }),
	(world) => {
		// Brannoc and his best over the bog the horses will not cross: gone
		for (const id of stateOf(world).gone) {
			const each = world.get(id)
			if (each?.alive) world.kill(each, undefined, false, 'removed')
		}
	},
	waitUntil((world) => !bandStanding(world).length || world.time - stateOf(world).caughtAt >= WATCH.fight),
	(world) => {
		// the cattle by how many of them fell; those who rode on over the bog gone
		const state = stateOf(world)
		const riders = state.band.filter((id) => world.get(id)?.def.id !== UNIT.cow)
		const fell = riders.filter((id) => {
			const each = world.get(id)
			return !each?.alive || isDown(each) || isCaptive(each)
		}).length
		const cattle = Math.round(WATCH.cattle * (fell / Math.max(1, riders.length)))
		change(world, { phase: 'outro', fell, cattle })
		for (const id of state.band) {
			const each = world.get(id)
			if (each?.alive && !isDown(each) && !isCaptive(each)) world.kill(each, undefined, false, 'removed')
		}
		const chase = chaseOf(world)
		playCinematic(world, CINE['b2.watch.outro'], {
			to: PLAYER,
			hold: true,
			params: { kraals: chase.kraalsBurned > 0 ? 'yes' : 'no', recovered: chase.recovered }
		})
	},
	waitUntil((world) => stateOf(world).said.includes('outroEnded')),
	(world) => {
		change(world, { phase: 'over' })
		const chase = chaseOf(world)
		rate(world, starsFor([chase.kraalsBurned === 0, chase.watchStain === 0, chase.recovered >= 28]))
		for (const objective of [catchTheBand, noKraalBurned, noPrisonerKilled, peopleFirst])
			if (open(world, objective.id)) world.objectives.complete(PLAYER, objective.id)
	}
] })

// ---- the listeners

/** A stain: the thing of Edrin's it broke */
const stained = defineListener({
	id: 'warden.b2.watch.stained',
	event: watchStained,
	run(world, { why }) {
		if (!stateOf(world).active) return
		if (why === 'passed') {
			say(world, SPEAKER['warden.hesk'], MSG['b2.watch.droppedPast.1'], 4)
			if (open(world, peopleFirst.id)) world.objectives.fail(PLAYER, peopleFirst.id)
		}
	}
})

/** A kraal burned at Caddoc's word: his bark, and the first of Edrin's things broken */
const burned = defineListener({
	id: 'warden.b2.watch.burned',
	event: kraalBurned,
	run(world) {
		if (!stateOf(world).active) return
		say(world, SPEAKER['warden.caddoc'], MSG['b2.watch.caddoc.burn'], 3)
		if (open(world, noKraalBurned.id)) world.objectives.fail(PLAYER, noKraalBurned.id)
	}
})

/** The taken left in the heather: the child with the broken arm */
const dropped = defineListener({
	id: 'warden.b2.watch.dropped',
	event: captivesDropped,
	run(world) {
		if (stateOf(world).active && once(world, 'dropped')) say(world, SPEAKER['warden.hesk'], MSG['b2.watch.dropped.1'], 5)
	}
})

/** A prisoner killed: a downed rider of the band finished by the Watch */
const prisonerKilled = defineListener({
	id: 'warden.b2.watch.prisoner',
	event: finished,
	run(world, { killer }) {
		if (!stateOf(world).active || world.get(killer ?? -1)?.owner !== PLAYER) return
		world.setState(chaseState, { ...chaseOf(world), watchStain: chaseOf(world).watchStain + 1 })
		if (open(world, noPrisonerKilled.id)) world.objectives.fail(PLAYER, noPrisonerKilled.id)
	}
})

/** Caddoc down: the Watch has no captain: lost */
const caddocFell = defineListener({
	id: 'warden.b2.watch.caddoc',
	event: entityDied,
	run(world, { entity, reason }) {
		if (!stateOf(world).active || reason === 'removed' || entity.def.id !== UNIT.caddoc || entity.owner !== PLAYER) return
		if (open(world, catchTheBand.id)) world.objectives.fail(PLAYER, catchTheBand.id)
	}
})

const outroOver = defineListener({
	id: 'warden.b2.watch.outroOver',
	event: cinematicEnded,
	run(world, { cinematic: id }) {
		if (stateOf(world).active && id === CINE['b2.watch.outro']) once(world, 'outroEnded')
	}
})

export const watchSequences = [begin, tarinLeaves, theFirstKraal, caught]
export const watchListeners = [stained, burned, dropped, prisonerKilled, caddocFell, outroOver]
export const watchTimers = [chaseClock]
export const watchComponents = [watchMission]

/** What The Watch carries on: the stain, the taken recovered, the cattle, the kraals burned */
export function watchCarry(world: World): Pick<WardenData, 'watchStain' | 'recovered' | 'cattle' | 'kraalsBurned'> {
	const chase = chaseOf(world)
	return { watchStain: chase.watchStain, recovered: chase.recovered, cattle: stateOf(world).cattle, kraalsBurned: chase.kraalsBurned }
}

/** Gives the mission: once, as the world is made (`fresh`); a game loaded from a save has it all already */
export function watch(world: World, fresh: boolean, difficulty?: string, _data: Partial<WardenData> = {}): void {
	if (!fresh) return
	change(world, { active: true })
	const { objectives } = world
	objectives.add(PLAYER, catchTheBand, { progress: { value: 0, max: 1 } })
	for (const objective of [noKraalBurned, noPrisonerKilled, peopleFirst]) objectives.add(PLAYER, objective)
	world.sides.setRelation(PLAYER, ALLY, 'ally')
	setDowning(world, true)
	world.computers.seat(ENEMY, { brain: bandBrain })

	// the band on its road: forty riders, Brannoc, the cattle; the taken as a count
	const start = world.map.point('bandStart')
	const riders = Array.from({ length: WATCH.riders }, (_, i) =>
		world.spawn(i % 4 === 0 ? UNIT.oathRider : UNIT.horseArcher, ENEMY, { x: start.x + (i % 8) * 1.6, z: start.z - 4 + Math.floor(i / 8) * 1.6 })
	)
	const cattle = Array.from({ length: WATCH.cattle }, (_, i) =>
		world.spawn(UNIT.cow, ENEMY, { x: start.x - 4 - (i % 8) * 1.6, z: start.z - 4 + Math.floor(i / 8) * 1.6 })
	)
	const brannoc = world.spawn(UNIT.brannoc, ENEMY, { x: start.x + 14, z: start.z })
	const band = [brannoc, ...riders, ...cattle]
	change(world, { band: band.map((each) => each.id), brannoc: brannoc.id })
	startColumn(world, band, {
		path: 'bandPath',
		pace: atDifficulty(difficulty, { warden: WATCH.pace, ledger: WATCH.ledgerPace }),
		captives: WATCH.taken,
		cattle: WATCH.cattle,
		drops: ['dropped1', 'dropped2', 'dropped3'].map((point) => ({ point, people: WATCH.drop }))
	})
	setKraals(
		world,
		[1, 2, 3].flatMap((i) => {
			const beacon = world.named(`beacon${i}`)
			return beacon ? [{ region: `kraal${i}`, beacon }] : []
		})
	)
	world.timers.every(1, chaseClock, { data: {} })
	world.sequences.start(begin)
}
