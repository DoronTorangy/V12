/**
 * Mission II, "Lantern Harbor": the great lamp is relit while the town is held against three attacks, and then the powder camp over the bay is
 * broken. Orsen has to ask his daughter for help, and it is worth more the sooner he does. Its parts are in `harbor/`; here is their order
 */
import { cinematic, entityDied, heroOf, type LineDef, type Step, talk, wait, waitUntil, type World } from '@v12-engine/engine'
import { season } from 'folk'
import { ALLY, PLAYER } from '../../ids'
import { byDifficulty, onItsMap, reinforce } from '../lib/index'
import { rules } from '../rules'
import type { Family } from './carried'
import { theAsides } from './harbor/aside'
import { theAttacks } from './harbor/attacks'
import { theCamp } from './harbor/camp'
import { theLamp } from './harbor/lamp'
import { harrowOf, orsenOf } from './harbor/places'
import { thePowder } from './harbor/powder'
import { theRafts, wallDown } from './harbor/rafts'
import { theTown } from './harbor/town'
import './harbor/types'
import { theDaughter } from './harbor/vaela'
import type { Speaker } from '../../cast'

/** Who came through the gate in mission I, and what they do for the harbour now: played by itself, everybody did */
const HELP: Record<Family, { type: string; count: number }> = {
	weir: { type: 'shoalguard', count: 2 },
	loft: { type: 'barbcaster', count: 2 },
	kiln: { type: 'ashraker', count: 2 }
}
/** Who saw the light, and comes with it */
const BOATS = { reefpiker: 6, pearlseer: 2, conchbreaker: 1 }
const START = { shoalguard: 2, barbcaster: 1 }
/** How many who fight are enough for the first attack: the first thing to do */
const WATCH = 14
/** Seconds of quiet before each attack is seen coming, and from then until it sets out */
const QUIET = { road: 215, sky: 150, sea: 165 }
const SEEN = 16

export const harbor = rules.mission('harbor', (everywhere) => {
	const mission = onItsMap(everywhere)
	const muster = mission.objective({ id: 'muster', text: 'quest.harbor.muster', detail: 'quest.harbor.muster.detail' })
	const clock = mission.component<number>({ id: 'clock', default: () => 0 })

	const lamp = theLamp(mission, lose)
	const rafts = theRafts(mission)
	const attacks = theAttacks(mission, rafts)
	const daughter = theDaughter(mission)
	const town = theTown(mission)
	const camp = theCamp(mission)
	const asides = theAsides(mission)
	thePowder(mission)

	// ---- the evening, step by step

	const said = (speaker: Speaker, key: string, seconds = 3): LineDef => ({ speaker, text: `harbor.${key}`, seconds })
	/** Quiet for a while, longer on easy. On hard more of them come, and the bases too: the time to build a first town in stays as it is */
	const quiet = (seconds: number): Step<undefined>[] => [
		(world) => world.setState(clock, world.tick + seconds * byDifficulty(world, { easy: 1.35, normal: 1 }) * world.tickRate),
		waitUntil((world) => world.tick >= world.state(clock))
	]
	const film = (id: string) => cinematic(`harbor.${id}`, { to: PLAYER, hold: true, wait: 'ended' })
	const attack = (which: 'road' | 'sky' | 'sea'): Step<undefined>[] => [
		(world) => {
			attacks.warn(world, which)
			town.hide(world)
		},
		wait(SEEN),
		(world) => attacks.send(world, which),
		wait(4),
		waitUntil(attacks.beaten),
		(world) => {
			lamp.on(world)
			town.out(world)
		}
	]

	const evening = mission.sequence({
		id: 'evening',
		steps: [
			film('opening'),
			(world) => {
				lamp.begin(world)
				world.objectives.add(PLAYER, muster, { progress: { value: fighters(world), max: WATCH } })
				world.timers.every(2, counting, {})
				world.hint(PLAYER, 'hint.harbor.yard', { seconds: 12 })
			},
			quiet(45),
			(world) => world.hint(PLAYER, 'hint.harbor.bloodpool', { seconds: 12 }),
			quiet(40),
			talk(PLAYER, [said('pell', 'menders.ask', 4)]),
			(world) => asides.give(world, 'menders'),
			quiet(QUIET.road - 85),
			(world) => world.checkpoint('checkpoint.harbor.road'),
			attack('road'),
			(world) => mustered(world),

			talk(PLAYER, [
				said('whalebane', 'ask.one'),
				said('tidesworn', 'ask.two', 2),
				said('whalebane', 'ask.three'),
				said('tidesworn', 'ask.four', 2.5)
			]),
			(world) => daughter.offer(world),
			quiet(QUIET.sky),
			(world) => {
				world.checkpoint('checkpoint.harbor.sky')
				town.dusk(world)
			},
			attack('sky'),

			(world) => town.night(world),
			talk(PLAYER, [said('warden', 'night.one'), said('tidesworn', 'night.two', 2.5)]),
			quiet(QUIET.sea),
			(world) => {
				world.checkpoint('checkpoint.harbor.sea')
				if (daughter.isHere(world)) daughter.call(world)
			},
			attack('sea'),
			// nobody has had to ask her yet: he does now, with nothing left to fear but the answer
			(world) => ask(world),
			waitUntil(daughter.isHere),
			wait(2),

			(world) => {
				camp.offer(world)
				lamp.burn(world)
			},
			film('lit'),
			(world) => {
				asides.give(world, 'upper')
				reinforce(world, { player: PLAYER, units: BOATS, at: 'seaGate', facing: -Math.PI / 2 })
				world.checkpoint('checkpoint.harbor.camp')
			},
			wait(2),
			talk(PLAYER, [said('warden', 'camp.boats'), said('krakenbride', 'camp.one'), said('tidesworn', 'camp.two', 2.5)]),
			waitUntil(camp.isBroken),
			wait(3.5),
			film('end'),
			(world) => {
				asides.close(world)
				camp.close(world)
			}
		]
	})

	// ---- the sea gate

	/** He asks her: by himself, at the gate, or over the noise once the wall is down */
	const asking = mission.sequence<{ late: boolean }>({
		id: 'asking',
		steps: [
			wait(0.2),
			...talk<{ late: boolean }>(PLAYER, [said('tidesworn', 'asks', 2.4)]),
			(world) => daughter.open(world),
			...cinematic<{ late: boolean }>('harbor.asked', { to: PLAYER, hold: true, wait: 'ended' }),
			(world, { late }) => {
				daughter.come(world)
				if (late && rafts.coming(world)) daughter.call(world, [86, 96, 106])
			}
		]
	})
	const askedOnce = mission.component<boolean>({ id: 'askedOnce', default: () => false })
	function ask(world: World, late = false): void {
		if (world.state(askedOnce)) return
		world.setState(askedOnce, true)
		world.sequences.start(asking, { late })
	}
	const atGate = mission.timer({
		id: 'atGate',
		run(world, _, timer) {
			if (daughter.isAsked(world)) ask(world)
			if (world.state(askedOnce)) world.timers.cancel(timer.id)
		}
	})
	mission.on(wallDown, (world) => ask(world, true))

	// ---- who there is to hold it with

	const fighters = (world: World): number =>
		world.query({ owner: PLAYER, kinds: ['unit'], where: (one) => !!one.def.attacks?.length && !one.def.harvester }).length
	const counting = mission.timer({
		id: 'counting',
		run(world, _, timer) {
			const many = fighters(world)
			if (world.objectives.get(PLAYER, muster.id).status !== 'open') world.timers.cancel(timer.id)
			else if (many >= WATCH) mustered(world)
			else world.objectives.progress(PLAYER, muster.id, many)
		}
	})
	/** Done, once there are enough of them, or they have shown that they were */
	function mustered(world: World): void {
		if (world.objectives.get(PLAYER, muster.id).status !== 'open') return
		world.objectives.complete(PLAYER, muster.id)
	}

	// ---- how it is lost

	/** Whatever is asked of the player now can no longer be done, and this is why */
	function lose(world: World, why: string): void {
		const open = world.objectives.of(PLAYER).find(({ required, status }) => required && status === 'open')
		if (open) world.objectives.fail(PLAYER, open.id, why)
	}
	mission.on(entityDied, (world, { entity }) => {
		if (entity.owner !== PLAYER || !entity.def.tags?.includes('hall') || !world.named('great-lamp')) return
		if (!world.query({ owner: PLAYER, kinds: ['building'], where: (one) => one !== entity && !!one.def.tags?.includes('hall') }).length)
			lose(world, 'defeat.harbor.hall')
	})

	mission.plays('harbor').onStart((world, context) => {
		if (!context.fresh) return
		world.sides.setRelation(PLAYER, ALLY, 'ally')
		for (const [one, level] of [
			[orsenOf(world), 4],
			[harrowOf(world), 3]
		] as const)
			if (one && (heroOf(one)?.level ?? 1) < level) season(world, one, level)
		const saved = (context as { progress?: { data?: { savedFamilies?: Family[] } } }).progress?.data?.savedFamilies ?? (Object.keys(HELP) as Family[])
		const guard = world.map.point('guard')
		const band = [...Object.entries(START).map(([type, count]) => ({ type, count })), ...saved.map((family) => HELP[family])].flatMap(
			({ type, count }) => Array<string>(count).fill(type)
		)
		for (const [i, type] of band.entries())
			world.spawn(type, PLAYER, { x: guard.x - 5 + (i % 6) * 1.5, z: guard.z - Math.floor(i / 6) * 1.5 }, { facing: guard.facing })
		town.begin(world)
		camp.begin(world)
		asides.begin(world)
		world.timers.every(0.5, atGate, {})
		world.sequences.start(evening)
	})
})
