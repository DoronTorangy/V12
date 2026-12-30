/**
 * Mission I, "The Drowned Road": Orsen, a handful of guards and a tortoise who carries those that cannot walk, along the old kings' causeway to
 * Lantern Harbor, with the sea coming up behind them. This file is the road itself, place by place; what goes on beside it has a file each in
 * `drowned/`: the sea (`sea.ts`), Patience, the families, the bell, who bars the way (`raiders.ts`) and Fusewick at the gate (`yard.ts`)
 */
import { cinematic, learn, type LineDef, ping, talk, wait, waitUntil, type World } from '@v12-engine/engine'
import type { Word } from '../../words/en'
import type { Speaker } from '../../cast'
import { ALLY, ENEMY, PLAYER } from '../../ids'
import { onItsMap, order, reinforce } from '../lib/index'
import { rules } from '../rules'
import { theBell } from './drowned/bell'
import { theFamilies } from './drowned/families'
import { holdsOut, joins, rest, teach, theFallen } from './drowned/heroes'
import { thePatience } from './drowned/patience'
import { isIn, orsenOf, patienceOf, reached } from './drowned/places'
import './drowned/powder'
import { theRaiders } from './drowned/raiders'
import { theSea } from './drowned/sea'
import { theYard } from './drowned/yard'

export { savedFamilies } from './drowned/families'

/** How many the band may be, as the bar at the top counts them */
const ROOM = 60
/** A line, by who says it; short ones are over sooner */
const says = (speaker: Speaker, text: Word, seconds = 3): LineDef => ({ speaker, text, seconds })
const film = (id: string) => cinematic<undefined>(`drowned.${id}`, { to: PLAYER, hold: true, wait: 'ended' })
const look = (world: World, point: string) => ping(world, PLAYER, world.map.point(point), 'look')

export const drowned = rules.mission('drowned', (everywhere) => {
	const mission = onItsMap(everywhere)
	const quest = mission.objective({ id: 'road', text: 'quest.drowned.road', detail: 'quest.drowned.road.detail' })
	const sea = theSea(mission)
	const patience = thePatience(mission)
	const raiders = theRaiders(mission)
	const families = theFamilies(mission)
	const fallen = theFallen(mission, quest)
	const bell = theBell(mission, { sea, raiders })
	const yard = theYard(mission, { raiders, fallen })
	const { beaten } = raiders

	const road = mission.sequence({
		id: 'road',
		steps: [
			// (nobody's screen is there yet as the mission is set up: a film asked for then is never seen, and never over)
			wait(0),
			film('dawn'),
			(world) => {
				world.objectives.add(PLAYER, quest)
				patience.upTo(world, 'boats')
				world.hint(PLAYER, 'drowned.hint.move', { seconds: 12 })
			},

			// ---- the burning boats: the first fight, and Breaker
			waitUntil(reached('boatsNear')),
			...talk<undefined>(PLAYER, [says('raider', 'drowned.boats.raider'), says('tidesworn', 'drowned.boats.orsen', 2.5)]),
			(world) => world.hint(PLAYER, 'drowned.hint.breaker', { seconds: 12 }),
			waitUntil(beaten('boats')),
			wait(1),

			// ---- the weir house: the first family
			(world) => {
				families.give(world)
				patience.upTo(world, 'stop-weir')
				look(world, 'weir')
				world.hint(PLAYER, 'drowned.hint.families', { seconds: 10 })
			},
			...talk<undefined>(PLAYER, [says('pell', 'drowned.weir.pell'), says('tidesworn', 'drowned.weir.orsen', 2.5)]),

			// ---- the watch at the corner has seen the fight: it comes to them
			waitUntil((world) => reached('weirNear')(world) && raiders.alive(world, 'corner').length > 0),
			wait(7),
			(world) => {
				order(world, raiders.alive(world, 'corner'), { type: 'attackMove', point: world.map.point('stop-weir') })
				teach(world, 'standfast', 3)
			},
			...talk<undefined>(PLAYER, [says('raider', 'drowned.corner.raider', 2.5)]),
			waitUntil(beaten('corner')),
			(world) => patience.upTo(world, 'corner'),

			// ---- the corner of the bay, and the broken causeway
			waitUntil(reached('cornerNear')),
			...talk<undefined>(PLAYER, [says('pell', 'drowned.corner.pell'), says('tidesworn', 'drowned.corner.orsen', 2.5)]),
			(world) => {
				bell.give(world)
				look(world, 'bell')
				world.checkpoint('drowned.checkpoint.village')
			},

			// ---- Low Haven, half under water
			waitUntil(reached('villageNear')),
			...talk<undefined>(PLAYER, [says('pell', 'drowned.village.pell', 3.5)]),
			(world) => look(world, 'loft'),
			waitUntil(beaten('village')),
			(world) => {
				patience.upTo(world, 'stop-loft')
				bell.hurry(world)
			},
			// (from the bell there is a way along the shore too, that comes out beyond them)
			waitUntil((world) => reached('kingsNear')(world) || reached('wreckNear')(world)),

			// ---- the kings' headland: a breath, and what is behind them
			(world) => {
				bell.missed(world)
				patience.upTo(world, 'kings')
				rest(world)
			},
			film('kings'),
			(world) => {
				holdsOut(world)
				teach(world, 'breaker', 5)
				reinforce(world, { player: PLAYER, units: { shoalguard: 1, barbcaster: 1 }, at: 'kings', exact: true })
				world.checkpoint('drowned.checkpoint.kings')
			},

			// ---- the last ship, and Harrow
			waitUntil(reached('wreckNear')),
			(world) => {
				for (const one of raiders.alive(world, 'wreck')) order(world, [one], { type: 'attackMove', point: world.map.point('wreck') })
			},
			waitUntil(beaten('wreck')),
			// (what the fight has set flying is down before the film stops the world: it would hang in the air)
			wait(2),
			film('harrow'),
			(world) => {
				joins(world)
				patience.upTo(world, 'stop-wreck')
			},
			waitUntil(beaten('engine')),

			// ---- the salt pans: the sea runs
			waitUntil(reached('pansNear')),
			(world) => {
				sea.race(world, true)
				patience.upTo(world, 'stop-yard')
				look(world, 'hut')
			},
			...talk<undefined>(PLAYER, [
				says('whalebane', 'drowned.pans.harrow', 2.5),
				says('tidesworn', 'drowned.pans.orsen', 2),
				says('whalebane', 'drowned.pans.smoke', 3)
			]),

			// ---- the yard before the gate
			waitUntil(reached('yardNear')),
			(world) => {
				sea.race(world, false)
				rest(world, 0.5)
				teach(world, 'highwater', 6)
				yard.give(world)
				world.checkpoint('drowned.checkpoint.yard')
			},
			film('fusewick'),
			(world) => world.hint(PLAYER, 'drowned.hint.powder', { seconds: 12 }),
			...yard.fight,

			// ---- and through it, all of them
			(world) => {
				yard.open(world)
				patience.goesIn(world)
			},
			...talk<undefined>(PLAYER, [says('warden', 'drowned.gate.warden', 2.5)]),
			waitUntil((world) => isIn(world, patienceOf(world), 'gateNear')),
			(world) => families.counted(world),
			film('gate'),
			(world) => yard.shut(world),
			film('lamp'),
			(world) => world.objectives.complete(PLAYER, quest.id)
		]
	})

	// nothing is built or paid for on this road: room for all who come along, and no gold or wood
	mission.before('supplyCap', (_, asked) => {
		if (asked.player === PLAYER && asked.pool === 'supply') asked.cap = Math.max(asked.cap, ROOM)
	})

	mission.plays('drowned').onStart((world, { fresh }) => {
		if (!fresh) return
		const { resources } = world.player(PLAYER)
		for (const kind of Object.keys(resources)) resources[kind] = 0
		world.sides.setRelation(PLAYER, ALLY, 'ally')
		world.sides.setRelation(ALLY, ENEMY, 'enemy')
		learn(world, orsenOf(world)!, 'breaker')
		for (const raid of ['boats', 'corner', 'village', 'loft', 'bell', 'wreck', 'engine', 'west', 'east'] as const) raiders.stand(world, raid)
		yard.ready(world)
		families.waits(world)
		patience.comes(world)
		sea.rise(world)
		world.sequences.start(road)
	})
})
