/**
 * Chapter 3, "The Dead Get Up": Torrun of the Windhollow takes the last good grass from three armies and holds it until midday. At midday
 * nobody on the field is dead any more. Then he has to get his herds away, over the one ford that leads out. This file is the day in its
 * order; the rest has a file each: the stones and the herds that feed there (`grass.ts`), the three armies (`armies.ts`), who was left lying
 * (`wounded.ts`), the dead (`dead.ts`), the way out (`flight.ts`), Torrun and Ilka (`heroes.ts`), who is on this field alone (`types.ts`)
 */
import { captured, cinematic, ping, type Step, talk, type Vec2, wait, waitUntil, type World } from '@v12-engine/engine'
import { bodiesLie } from 'folk'
import { PLAYER } from '../../../ids'
import { type Band, byDifficulty, countdown, countdownEnded, onItsMap, openWay, order, reinforce, timeLeft } from '../../lib/index'
import { rules } from '../../rules'
import { theArmies } from './armies'
import { theDead } from './dead'
import { NEEDED, theFlight } from './flight'
import { theGrass } from './grass'
import { rest, teach, theFallen } from './heroes'
import {
	ARMIES,
	calls,
	CAMP,
	DEAD,
	FLIGHT,
	FORD,
	FROM,
	HUB,
	ilkaOf,
	KIN,
	RIDER,
	RING,
	says,
	type Stone,
	STONE_NAMES,
	STONES,
	torrunOf
} from './places'
import { theWounded } from './wounded'

const NOON = 'noon'
/** Seconds from the fifth stone to midday */
const HOLD = { easy: 220, normal: 240, hard: 255 }
/** Stones that must be the player's then */
const ENOUGH = 3
/** One that was lost no longer ago than this counts as held */
const LATELY = { easy: 25, normal: 15, hard: 6 }
/** Who is left in the camp, and comes up as the last stone is taken */
const CAMPS: Record<'easy' | 'normal' | 'hard', Band> = {
	easy: { gustcleaver: 5, [RIDER]: 4, kitelancer: 5 },
	normal: { gustcleaver: 4, [RIDER]: 3, kitelancer: 4 },
	hard: { gustcleaver: 4, [RIDER]: 2, kitelancer: 3 }
}
/** Seconds the ford is held at least, and at most: whatever is still on this side by then is lost */
const AT_FORD = { least: 34, most: 80 }
/** How many the player may have, with what the camp feeds */
const ROOM = 90
const CAME = 56

/** A film, the world held while it plays. Whoever is still speaking stops: a line of the rules would stand under all of it */
function film(id: string): Step<undefined>[] {
	const [begin, ...over] = cinematic<undefined>(`stones.${id}`, { to: PLAYER, hold: true, wait: 'ended' })
	const quietly: Step<undefined> = (world, data, run) => {
		world.dialog.skip(PLAYER)
		if (typeof begin === 'function') begin(world, data, run)
	}
	return [quietly, ...over]
}
const look = (world: World, at: Vec2) => ping(world, PLAYER, at, 'look')

export const stones = rules.mission('stones', (everywhere) => {
	const mission = onItsMap(everywhere)
	const take = mission.objective({ id: 'take', text: 'quest.stones.take', detail: 'quest.stones.take.detail' })
	const hold = mission.objective({ id: 'hold', text: 'quest.stones.hold', detail: 'quest.stones.hold.detail' })
	const herds = mission.objective({ id: 'herds', text: 'quest.stones.herds', detail: 'quest.stones.herds.detail' })
	const ford = mission.objective({ id: 'ford', text: 'quest.stones.ford', detail: 'quest.stones.ford.detail' })
	const dead = theDead(mission)
	const fallen = theFallen(mission, [take, hold, herds, ford], (world) => world.state(dead.up))
	const grass = theGrass(mission)
	const armies = theArmies(mission)
	const wounded = theWounded(mission)
	const flight = theFlight(mission, grass, herds, fallen)
	const running = mission.component<number>({ id: 'morningRun', default: () => 0 })
	const fordHeld = mission.component<number>({ id: 'fordSince', default: () => 0 })

	/** The way to the next stone, open in the fog, and a mark on it */
	const showStone = (world: World, stone: Stone) => {
		const from = stone === 'south' ? CAMP : stone === 'hub' ? STONES.south : HUB
		openWay(world, [from, STONES[stone]], 14, { seconds: 20 })
		look(world, STONES[stone])
	}

	mission.on(captured, (world, { id, owner }) => {
		if (!world.objectives.has(PLAYER, take.id) || world.objectives.get(PLAYER, take.id).status !== 'open') return
		if (owner !== PLAYER && owner !== KIN) return
		world.objectives.progress(PLAYER, take.id, grass.taken(world).length)
		if (id === 'river') grass.says(world, 'river')
	})

	/** From first light until all five have been the player's */
	const morning = mission.sequence({
		id: 'morning',
		steps: [
			// (nobody's screen is there yet as the mission is set up: a film asked for then is never seen, and never over)
			wait(0),
			...film('armies'),
			(world) => {
				world.objectives.add(PLAYER, take, { progress: { value: 0, max: 5 } })
				showStone(world, 'south')
				world.hint(PLAYER, 'stones.hint.take', { seconds: 16 })
				grass.kellRides(world)
			},
			waitUntil((world) => STONE_NAMES.some((stone) => stone !== 'river' && grass.has(stone)(world))),
			...talk<undefined>(PLAYER, [says('stormshepherd', 'stones.first.torrun', 4.5)]),
			(world) => {
				armies.probe(world)
				teach(world, 'torrun', 'forklight', 2, 'stones.hint.forklight')
				showStone(world, 'hub')
				world.checkpoint('stones.checkpoint.stones')
			},
			waitUntil(grass.has('hub')),
			(world) => {
				teach(world, 'ilka', 'fanquill', 2, 'stones.hint.fanquill')
				showStone(world, 'west')
				showStone(world, 'north')
			},
			wait(5),
			(world) => {
				armies.askBearer(world)
				look(world, { x: 82, z: 128 })
			},
			wait(9),
			(world) => world.hint(PLAYER, 'stones.hint.train', { seconds: 12 }),
			waitUntil((world) => grass.taken(world).length === STONE_NAMES.length),
			wait(1),
			(world) => {
				// (the next before the one that is done: with nothing left to do the mission would be won)
				world.objectives.add(PLAYER, hold)
				world.objectives.complete(PLAYER, take.id)
				countdown(world, { id: NOON, seconds: byDifficulty(world, HOLD), label: 'stones.noon' })
				armies.begin(world, byDifficulty(world, HOLD))
				rest(world, 0.4)
				// (everybody who can sit on a horse comes up from the camp for it)
				const last = reinforce(world, {
					player: PLAYER,
					units: byDifficulty(world, CAMPS),
					at: { x: CAMP.x, z: CAMP.z + 19 },
					facing: 0,
					exact: true
				})
				order(world, last, { type: 'attackMove', point: { x: HUB.x, z: HUB.z - 8 } })
				teach(world, 'torrun', 'skybreak', 3, 'stones.hint.skybreak')
				for (const army of ARMIES) look(world, FROM[army])
				world.checkpoint('stones.checkpoint.held')
			},

			// ---- everybody else wants them too
			wait(18),
			(world) => world.hint(PLAYER, 'stones.hint.armies', { seconds: 12 }),
			// (she looks for them herself, if nobody comes by one: a goal has to leave time enough to be met)
			waitUntil((world) => wounded.passed(world) || (timeLeft(world, NOON) ?? 0) < byDifficulty(world, HOLD) - 26),
			...talk<undefined>(PLAYER, [says('skyquiver', 'stones.wounded.ilka', 4), says('stormshepherd', 'stones.wounded.torrun', 2.5)]),
			(world) => wounded.ask(world)
		]
	})

	/** Half the time gone: what happens at the river while nobody looks */
	const river = mission.sequence({
		id: 'river',
		steps: [
			wait(56),
			...talk<undefined>(PLAYER, [says('skyquiver', 'stones.moth.ilka', 4)]),
			wait(22),
			(world) => armies.againstKell(world),
			wait(24),
			(world) => {
				// (wherever it stands by then: he does not come out of this)
				for (const one of grass.kells(world)) world.kill(one, world.query({ near: one, radius: 14, is: 'enemy', of: KIN, kinds: ['unit'] })[0])
			},
			wait(5),
			...talk<undefined>(PLAYER, [
				says('messenger', 'stones.kell.down', 4),
				says('stormshepherd', 'stones.kell.who', 3),
				says('messenger', 'stones.kell.hear', 2.5),
				says('stormshepherd', 'stones.kell.heard', 3)
			]),
			(world) => {
				look(world, STONES.river)
				teach(world, 'ilka', 'updraft', 3, 'stones.hint.updraft')
			}
		]
	})

	/** The last seconds: it is the animals who know */
	const stillness = mission.timer({ id: 'stillness', run: (world) => calls(world, 'skyquiver', 'stones.quiet.ilka', 3) })

	/** Midday, and what is left of the day */
	const turn = mission.sequence({
		id: 'turn',
		steps: [
			(world) => armies.over(world),
			...film('silence'),
			(world) => {
				world.objectives.add(PLAYER, herds, { progress: { value: 0, max: NEEDED } })
				world.objectives.complete(PLAYER, hold.id)
				rest(world, 0.6)
				teach(world, 'torrun', 'tempest', 6)
				teach(world, 'ilka', 'arrowfall', 6)
				dead.getUp(world)
				fallen.watch(world)
				// (now he has to know where they all are)
				world.sides.shareVision(world.player(KIN).team, world.player(PLAYER).team)
				wounded.left(world)
				flight.begin(world)
				for (const way of [FLIGHT.south, FLIGHT.west, FLIGHT.river]) openWay(world, way, 14, { seconds: 90 })
				look(world, FORD)
				world.hint(PLAYER, 'stones.hint.herds', { seconds: 16 })
				world.checkpoint('stones.checkpoint.turn')
			},
			wait(7),
			...talk<undefined>(PLAYER, [says('stormshepherd', 'stones.after.torrun.slow', 4.5)]),
			(world) => world.hint(PLAYER, 'stones.hint.kill', { seconds: 12 }),
			waitUntil((world) => flight.over(world) >= NEEDED),

			// ---- the ford
			(world) => {
				world.objectives.add(PLAYER, ford)
				world.objectives.complete(PLAYER, herds.id)
				flight.bolt(world)
				rest(world, 0.4)
				dead.last(world)
				world.setState(fordHeld, world.time)
				look(world, FORD)
				world.checkpoint('stones.checkpoint.ford')
			},
			waitUntil((world) => {
				const held = world.time - world.state(fordHeld)
				return held > AT_FORD.most || (held > AT_FORD.least && !flight.left(world))
			}),
			...film('kell'),
			(world) => world.objectives.complete(PLAYER, ford.id)
		]
	})

	mission.on(countdownEnded, (world, { id }) => {
		if (id !== NOON || world.objectives.get(PLAYER, hold.id).status !== 'open') return
		if (grass.stillHeld(world, byDifficulty(world, LATELY)).length < ENOUGH) return fallen.lost(world, 'stones.defeat.stones')
		world.sequences.stop(world.state(running))
		world.sequences.start(turn)
	})
	mission.on(captured, (world) => {
		// (once, as the fifth has been theirs: from there the clock runs)
		if (grass.taken(world).length !== STONE_NAMES.length || !dead.first(world, 'half')) return
		world.sequences.start(river)
		world.timers.after(byDifficulty(world, HOLD) - 9, stillness, {})
	})

	mission.before('supplyCap', (_, asked) => {
		if (asked.player === PLAYER && asked.pool === 'supply') asked.cap = Math.min(asked.cap + CAME, ROOM)
	})

	mission.plays('stones').onStart((world, { fresh }) => {
		if (!fresh) return
		world.sides.setRelation(PLAYER, KIN, 'ally')
		for (const other of [...ARMIES, DEAD]) world.sides.setRelation(KIN, other, 'enemy')
		// (who falls today still lies there at midday: that is what the day is about)
		bodiesLie(world, 3600)
		openWay(world, [CAMP, STONES.south], 16, { seconds: 5 })
		world.reveal(PLAYER, STONES.south, RING / 2, 5)
		grass.settle(world)
		armies.settle(world)
		wounded.settle(world)
		const at = { x: CAMP.x, z: CAMP.z + 17 }
		reinforce(world, { player: PLAYER, units: { gustcleaver: 5, [RIDER]: 5, kitelancer: 5 }, at, facing: 0, exact: true })
		const more = byDifficulty(world, { easy: 5, normal: 3, hard: 2 })
		reinforce(world, { player: PLAYER, units: { [RIDER]: more }, at: { x: at.x, z: at.z - 6 }, facing: 0, exact: true })
		for (const hero of [torrunOf(world), ilkaOf(world)]) if (hero) hero.health = hero.maxHealth
		world.setState(running, world.sequences.start(morning))
	})
})
