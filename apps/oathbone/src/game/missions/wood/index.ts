/**
 * Chapter 2, "The Uncharted Wood": Coldforge builds a camp in a wood that is on no map, cuts it, finds that somebody lives in it, and burns
 * it. This file is the day in its order; the rest has a file each: the camp (`camp.ts`), the clearings and the loggers (`fell.ts`), who comes
 * out of the trees and the lamps they see by (`raids.ts`), the eleven who went for water (`missing.ts`), the great trees (`fire.ts`), the way
 * out (`wagons.ts`), Ashka and Fusewick (`heroes.ts`)
 */
import { cinematic, ping, type Step, talk, wait, waitUntil, type World } from '@v12-engine/engine'
import { environments } from '../../../look/environments'
import { ALLY, ENEMY, PLAYER } from '../../../ids'
import { onItsMap, openWay } from '../../lib/index'
import { rules } from '../../rules'
import { theCamp } from './camp'
import { cleared, theFelling } from './fell'
import { caught, theFire } from './fire'
import { rest, says, teach, theFallen } from './heroes'
import { theMissing } from './missing'
import { theRaids } from './raids'
import { things } from './things'
import { theVillagers } from './villagers'
import { theWagons, wagonsOut } from './wagons'

for (const thing of things) rules.unit(thing)

/** How many the player may have here, however many halls and stores */
const ROOM = 70
/** For how many of them there is food on the wagons they came with */
const CAME = 24
/** Seconds the light takes from day to dusk, and from dusk to night with the fire in it */
const DUSK = 40

/** A film, the world held while it plays. Whoever is still speaking stops: their line would stand under all of it */
function film(id: string): Step<undefined>[] {
	const [begin, ...over] = cinematic<undefined>(`wood.${id}`, { to: PLAYER, hold: true, wait: 'ended' })
	const quietly: Step<undefined> = (world, data, run) => {
		world.dialog.skip(PLAYER)
		if (typeof begin === 'function') begin(world, data, run)
	}
	return [quietly, ...over]
}
const look = (world: World, point: string) => ping(world, PLAYER, world.map.point(point), 'look')

export const wood = rules.mission('wood', (everywhere) => {
	const mission = onItsMap(everywhere)
	const camp = theCamp(mission)
	const fell = mission.objective({ id: 'fell', text: 'quest.wood.fell', detail: 'quest.wood.fell.detail' })
	const fire = mission.objective({ id: 'burn', text: 'quest.wood.burn', detail: 'quest.wood.burn.detail' })
	const out = mission.objective({ id: 'wagons', text: 'quest.wood.wagons', detail: 'quest.wood.wagons.detail' })
	const fallen = theFallen(mission, [camp.quest, fell, fire, out])
	const felling = theFelling(mission)
	const villagers = theVillagers(mission)
	const raids = theRaids(mission)
	const missing = theMissing(mission, raids)
	const burning = theFire(mission, raids)
	const wagons = theWagons(mission, out, raids, fallen)

	const campRaid = mission.timer({
		id: 'campRaid',
		run(world) {
			if (world.objectives.has(PLAYER, fell.id) && world.objectives.get(PLAYER, fell.id).status === 'open') raids.atCamp(world)
		}
	})
	const cut = (world: World, nth: number, way: string) => {
		felling.cut(world, nth)
		openWay(world, way, 12, { seconds: 20 })
		look(world, `clearing-${nth}`)
	}
	const done = (nth: number) => (world: World) => (world.objectives.get(PLAYER, fell.id).progress?.value ?? 0) >= nth
	const enemyNear = (world: World) => felling.enemies(world).some((one) => world.isVisibleTo(one, world.player(PLAYER).team))

	mission.on(cleared, (world, { nth }) => {
		world.objectives.progress(PLAYER, fell.id, nth)
		wagons.stands(world, nth)
	})

	/** From the first night to the fourth clearing */
	const day = mission.sequence({
		id: 'day',
		steps: [
			// (nobody's screen is there yet as the mission is set up: a film asked for then is never seen, and never over)
			wait(0),
			...film('nine'),
			(world) => {
				camp.give(world)
				world.hint(PLAYER, 'wood.hint.camp', { seconds: 16 })
			},
			waitUntil((world) => camp.built(world) >= 2),
			...talk<undefined>(PLAYER, [says('fusewick', 'wood.camp.fusewick')]),
			(world) => world.hint(PLAYER, 'wood.hint.gather', { seconds: 14 }),
			waitUntil((world) => camp.built(world) >= 3),
			(world) => world.hint(PLAYER, 'wood.hint.tower', { seconds: 12 }),
			waitUntil(camp.stands),

			// ---- the first clearing: a wood that nobody has ever cut
			(world) => {
				world.objectives.add(PLAYER, fell, { progress: { value: 0, max: 4 } })
				world.objectives.complete(PLAYER, camp.quest.id)
				felling.begin(world)
				raids.begin(world)
				cut(world, 1, 'to-first')
				world.hint(PLAYER, 'wood.hint.fell', { seconds: 16 })
				world.checkpoint('wood.checkpoint.fell')
			},
			waitUntil(felling.isHeld),
			waitUntil(felling.share(1, 0.12)),
			...talk<undefined>(PLAYER, [says('logger', 'wood.first.logger', 4)]),
			waitUntil(felling.share(1, 0.24)),
			(world) => void felling.oneIsGone(world),
			wait(3),
			...talk<undefined>(PLAYER, [says('cinderhart', 'wood.gone.ashka', 4)]),
			(world) => void raids.send(world, 0, 0),
			waitUntil(enemyNear),
			...talk<undefined>(PLAYER, [says('fusewick', 'wood.seen.fusewick', 4)]),
			(world) => {
				teach(world, 'ashka', 'cinderleap', 2)
				world.hint(PLAYER, 'wood.hint.crew', { seconds: 12 })
			},
			waitUntil(felling.share(1, 0.6)),
			(world) => void raids.send(world, 0, 1),
			...talk<undefined>(PLAYER, [
				says('voice', 'wood.voice.leave', 4),
				says('cinderhart', 'wood.voice.ashka', 3),
				says('voice', 'wood.voice.found', 3.5)
			]),
			waitUntil(done(1)),

			// ---- the second, and who did not come back from the water
			(world) => {
				teach(world, 'fusewick', 'rockethop', 2)
				rest(world, 0.6)
				cut(world, 2, 'to-north')
				world.timers.after(70, campRaid)
				world.timers.after(260, campRaid)
				world.timers.after(420, campRaid)
				world.hint(PLAYER, 'wood.hint.mend', { seconds: 14 })
			},
			wait(5),
			(world) => {
				missing.ask(world)
				openWay(world, 'to-spring', 8, { seconds: 12 })
				look(world, 'spring')
			},
			waitUntil(felling.isHeld),
			waitUntil(felling.share(2, 0.1)),
			(world) => void raids.send(world, 1, 0),
			...talk<undefined>(PLAYER, [says('logger', 'wood.thread.logger', 4)]),
			(world) => raids.giveLamps(world),
			waitUntil(felling.share(2, 0.45)),
			(world) => void raids.send(world, 1, 1),
			waitUntil(felling.share(2, 0.8)),
			(world) => void raids.send(world, 1, 2),
			waitUntil(done(2)),

			// ---- the third
			(world) => {
				teach(world, 'ashka', 'heartfire', 3)
				rest(world, 0.6)
				cut(world, 3, 'to-middle')
			},
			waitUntil(felling.isHeld),
			waitUntil(felling.share(3, 0.1)),
			(world) => void raids.send(world, 2, 0),
			...talk<undefined>(PLAYER, [says('fusewick', 'wood.third.fusewick', 4)]),
			waitUntil(felling.share(3, 0.45)),
			(world) => void raids.send(world, 2, 1),
			waitUntil(felling.share(3, 0.8)),
			(world) => void raids.send(world, 2, 2),
			waitUntil(done(3)),

			// ---- the fourth, past the stream
			(world) => {
				teach(world, 'fusewick', 'kegtoss', 4)
				rest(world, 0.6)
				cut(world, 4, 'to-east')
			},
			waitUntil(felling.isHeld),
			waitUntil(felling.share(4, 0.1)),
			(world) => void raids.send(world, 3, 0),
			waitUntil(felling.share(4, 0.45)),
			(world) => void raids.send(world, 3, 1),
			waitUntil(felling.share(4, 0.8)),
			(world) => void raids.send(world, 3, 2),
			waitUntil(done(4)),
			// (what has been set flying is down before the film stops the world)
			wait(4),
			(world) => villagers.empty(world),
			...film('turn'),

			// ---- dusk, and the order
			(world) => {
				world.setEnvironment(environments.woodDusk, { over: DUSK })
				world.objectives.add(PLAYER, fire, { progress: { value: 0, max: 4 } })
				world.objectives.complete(PLAYER, fell.id)
				felling.stop(world)
				teach(world, 'ashka', 'phoenixfire', 6)
				teach(world, 'fusewick', 'grandfinale', 6)
				rest(world, 1)
				burning.begin(world)
				villagers.begin(world)
				for (const nth of [1, 2, 3, 4]) world.reveal(PLAYER, world.map.point(`great-tree-${nth}`), 12, 12)
				openWay(world, 'to-near-tree', 10, { seconds: 20 })
				look(world, 'great-tree-1')
				world.hint(PLAYER, 'wood.hint.burn', { seconds: 16 })
				world.checkpoint('wood.checkpoint.burn')
			},
			waitUntil((world) => burning.lit(world) === 4),
			(world) => world.setEnvironment(environments.woodBurning, { over: DUSK }),
			wait(9),

			// ---- what it was all for
			(world) => {
				wagons.begin(world)
				world.objectives.complete(PLAYER, fire.id)
				rest(world, 0.7)
				look(world, 'wagon-2')
				world.hint(PLAYER, 'wood.hint.wagons', { seconds: 16 })
				world.checkpoint('wood.checkpoint.wagons')
			}
		]
	})

	const smoke = mission.sequence({
		id: 'smoke',
		steps: [wait(2), ...film('smoke'), (world) => world.objectives.complete(PLAYER, out.id)]
	})

	mission.on(caught, (world, { count }) => {
		world.objectives.progress(PLAYER, fire.id, count)
		if (count === 1) world.setEnvironment(environments.woodDusk, { over: 5 })
		if (count === 2) villagers.inside(world)
	})
	mission.on(wagonsOut, (world) => void world.sequences.start(smoke))

	mission.before('supplyCap', (_, asked) => {
		if (asked.player === PLAYER && asked.pool === 'supply') asked.cap = Math.min(asked.cap + CAME, ROOM)
	})

	mission.plays('wood').onStart((world, { fresh }) => {
		if (!fresh) return
		world.sides.setRelation(PLAYER, ALLY, 'ally')
		world.sides.setRelation(ALLY, ENEMY, 'enemy')
		openWay(world, 'road', 16, { seconds: 4 })
		camp.settle(world)
		villagers.begin(world)
		world.sequences.start(day)
	})
})
