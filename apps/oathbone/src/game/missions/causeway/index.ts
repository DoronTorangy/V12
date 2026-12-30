/**
 * Chapter 1, "The Endless War": Orsen holds the causeway against Windhollow until noon, and only so long as it takes their army to come down
 * onto the low fields. Then he goes to open the sea gate. This file is the day itself, hour by hour; the rest has a file each: what comes
 * along the causeway (`attack.ts`), the villages nobody warns (`villages.ts`), the army (`army.ts`), the way to the gate and the house on it
 * (`headland.ts`), the heroes (`heroes.ts`)
 */
import { cinematic, ping, type Step, talk, wait, waitUntil, type World } from '@v12-engine/engine'
import { ALLY, ENEMY, PLAYER, RIVAL } from '../../../ids'
import { byDifficulty, countdown, countdownEnded, onItsMap, openWay } from '../../lib/index'
import { rules } from '../../rules'
import { theArmy } from './army'
import { eightHundred, theAttack, theWounded, type Wave } from './attack'
import { theHeadland } from './headland'
import { rest, says, teach, theFallen } from './heroes'
import { harrowOf, isIn, orsenOf } from './places'
import { savedVillages, theVillages } from './villages'

export { savedVillages } from './villages'

/** How many the player may have, as the bar at the top counts them */
const ROOM = 80
const NOON = 'noon'
/** Seconds from the end of the first film */
const HOLD = { easy: 270, normal: 270, hard: 285 }

/** A film, the world held while it plays. Whoever is still speaking stops: a line of the rules would stand under all of it, its clock held too */
function film(id: string, params?: Record<string, number>): Step<undefined>[] {
	const [begin, ...over] = cinematic<undefined>(`causeway.${id}`, { to: PLAYER, hold: true, wait: 'ended', ...(params && { params }) })
	const quietly: Step<undefined> = (world, data, run) => {
		world.dialog.skip(PLAYER)
		if (typeof begin === 'function') begin(world, data, run)
	}
	return [quietly, ...over]
}
const look = (world: World, point: string) => ping(world, PLAYER, world.map.point(point), 'look')

/** The last film says something else to a king whose daughter got nobody out */
const wheels = [film('wheel', { saved: 0 }), film('wheel', { saved: 1 })]
const wheel: Step<undefined>[] = [
	(world, data, run) => {
		const [begin] = wheels[savedVillages(world).length ? 1 : 0]
		if (typeof begin === 'function') begin(world, data, run)
	},
	wheels[0][1]
]

export const causeway = rules.mission('causeway', (everywhere) => {
	const mission = onItsMap(everywhere)
	const hold = mission.objective({ id: 'hold', text: 'quest.causeway.hold', detail: 'quest.causeway.hold.detail' })
	const gate = mission.objective({ id: 'gate', text: 'quest.causeway.gate', detail: 'quest.causeway.gate.detail' })
	const house = mission.objective({ id: 'house', text: 'quest.causeway.house', detail: 'quest.causeway.house.detail' })
	const fallen = theFallen(mission, [hold, gate, house])
	const attack = theAttack(mission, fallen)
	const villages = theVillages(mission)
	const army = theArmy(mission)
	const headland = theHeadland(mission)

	/** The run of the morning, for noon to end it */
	const running = mission.component<number>({ id: 'morningRun', default: () => 0 })
	const send = (wave: Wave) => (world: World) => attack.send(world, wave)

	/** From the camp to noon. The clock ends it, wherever it is by then */
	const morning = mission.sequence({
		id: 'morning',
		steps: [
			// (nobody's screen is there yet as the mission is set up: a film asked for then is never seen, and never over)
			wait(0),
			...film('wall'),
			(world) => {
				world.objectives.add(PLAYER, hold)
				// (down the cut and along the causeway: that is where they come from)
				openWay(world, 'causeway', 20, { from: 'camp', long: 96, seconds: 45 })
				countdown(world, { id: NOON, seconds: byDifficulty(world, HOLD), label: 'causeway.noon' })
				attack.begin(world)
				look(world, 'wall')
				world.hint(PLAYER, 'causeway.hint.move', { seconds: 14 })
			},

			// ---- the first of them: only to walk, and to fight
			wait(8),
			send('first'),
			wait(6),
			...talk<undefined>(PLAYER, [says('whalebane', 'causeway.first.harrow', 3.5), says('tidesworn', 'causeway.first.orsen', 3.5)]),
			(world) => world.hint(PLAYER, 'causeway.hint.fight', { seconds: 12 }),
			waitUntil(attack.beaten('first', 1)),

			// ---- more of them, and Breaker
			send('second'),
			waitUntil(attack.near('second')),
			(world) => teach(world, 'orsen', 'breaker', 2, 'causeway.hint.breaker'),
			...talk<undefined>(PLAYER, [says('soldier', 'causeway.second.soldier', 2.5), says('tidesworn', 'causeway.second.orsen', 2.5)]),
			waitUntil(attack.beaten('second', 1)),

			// ---- a breath, and what Vaela asks: early enough that all three villages can be reached
			...talk<undefined>(PLAYER, [says('krakenbride', 'causeway.vaela.asks', 5)]),
			(world) => {
				villages.ask(world)
				for (const path of ['pans-path', 'salt-path', 'eel-path', 'ramp']) openWay(world, path, 12, { seconds: 40 })
				teach(world, 'vaela', 'grasp', 3)
				look(world, 'low-haven')
				world.hint(PLAYER, 'causeway.hint.vaela', { seconds: 14 })
			},
			wait(10),

			// ---- one who gives the orders, and Reel In
			send('captain'),
			waitUntil(attack.near('captain')),
			(world) => teach(world, 'harrow', 'reelin', 2, 'causeway.hint.reelin'),
			...talk<undefined>(PLAYER, [says('whalebane', 'causeway.captain.harrow')]),
			waitUntil(attack.beaten('captain', 2)),

			// ---- a breath, and the ones who can't stand
			theWounded,
			(world) => rest(world, 0.4),
			...talk<undefined>(PLAYER, [says('soldier', 'causeway.wounded.soldier')]),

			// ---- from two sides
			send('fourth'),
			wait(5),
			send('planks'),
			waitUntil(attack.near('planks', 92)),
			(world) => {
				look(world, 'postern')
				world.hint(PLAYER, 'causeway.hint.planks', { seconds: 12 })
			},
			...talk<undefined>(PLAYER, [says('soldier', 'causeway.planks.soldier')]),
			waitUntil((world) => attack.beaten('fourth', 2)(world) && attack.beaten('planks', 1)(world)),

			// ---- and all they have, until noon
			send('fifth'),
			waitUntil(attack.near('fifth')),
			(world) => teach(world, 'orsen', 'standfast', 3, 'causeway.hint.standfast'),
			waitUntil(attack.beaten('fifth', 3)),
			send('last'),
			waitUntil(attack.near('last')),
			(world) => teach(world, 'harrow', 'runthrough', 3, 'causeway.hint.runthrough')
		]
	})

	const isUp = (world: World) => [orsenOf(world), harrowOf(world)].every((one) => isIn(world, one, 'headland'))
	const quiet = (world: World) => !world.query({ near: world.map.point('yard'), radius: 13, is: 'enemy', of: PLAYER, kinds: ['unit'] }).length

	/** From noon to the wheel */
	const noon = mission.sequence({
		id: 'afterNoon',
		steps: [
			(world) => {
				attack.turnBack(world)
				army.pour(world)
				headland.stand(world)
				for (const [who, ability] of [
					['orsen', 'breaker'],
					['harrow', 'reelin'],
					['orsen', 'standfast'],
					['harrow', 'runthrough']
				] as const)
					teach(world, who, ability, 4)
				rest(world, 0.6)
			},
			...talk<undefined>(PLAYER, [says('whalebane', 'causeway.noon.harrow', 4)]),
			(world) => {
				// (the next before the one that is done: with nothing left to do the mission would be won)
				world.objectives.add(PLAYER, gate)
				world.objectives.complete(PLAYER, hold.id)
				// (up the high road, and along the dyke)
				openWay(world, 'to-gate-house', 16, { seconds: 90 })
				look(world, 'yard')
				world.checkpoint('causeway.checkpoint.noon')
			},
			...talk<undefined>(PLAYER, [says('tidesworn', 'causeway.noon.orsen', 3.5)]),
			waitUntil((world) => (orsenOf(world)?.pos.z ?? 0) > 164),
			...talk<undefined>(PLAYER, [says('whalebane', 'causeway.dyke.harrow')]),
			waitUntil((world) => isUp(world) && quiet(world)),
			// (what the fight has set flying is down before the film stops the world)
			wait(1.5),
			...film('door'),
			(world) => {
				rest(world, 0.5)
				headland.bar(world)
				world.objectives.add(PLAYER, house)
				world.objectives.complete(PLAYER, gate.id)
				look(world, 'door')
				world.checkpoint('causeway.checkpoint.house')
				world.hint(PLAYER, 'causeway.hint.door', { seconds: 14 })
			},
			...talk<undefined>(PLAYER, [says('guard', 'causeway.house.guard', 2.5)]),
			waitUntil(headland.broken),
			wait(1),
			(world) => villages.counted(world),
			...wheel,
			(world) => world.objectives.complete(PLAYER, house.id)
		]
	})

	mission.on(countdownEnded, (world, { id }) => {
		if (id !== NOON) return
		world.sequences.stop(world.state(running))
		// (a clock that ran out on a road already lost says nothing)
		if (world.objectives.get(PLAYER, hold.id).status === 'open') world.sequences.start(noon)
	})

	// nothing is built or paid for here: room for all there are, and no gold or wood
	mission.before('supplyCap', (_, asked) => {
		if (asked.player === PLAYER && asked.pool === 'supply') asked.cap = Math.max(asked.cap, ROOM)
	})

	mission.plays('causeway').onStart((world, { fresh }) => {
		if (!fresh) return
		const { resources } = world.player(PLAYER)
		for (const kind of Object.keys(resources)) resources[kind] = 0
		world.sides.setRelation(PLAYER, ALLY, 'ally')
		world.sides.setRelation(ALLY, ENEMY, 'enemy')
		world.sides.setRelation(ALLY, RIVAL, 'ally')
		world.sides.setRelation(ENEMY, RIVAL, 'ally')
		openWay(world, 'causeway', 20, { from: 'camp', long: 96, seconds: 5 })
		eightHundred(world)
		villages.live(world)
		world.setState(running, world.sequences.start(morning))
	})
})
