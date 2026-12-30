/**
 * Mission III, "What the Wind Owes": Torrun and Ilka of the Windhollow, five markstones in the high grass, and a people of the kilns who have
 * been told the land is theirs now. This file is the course of it; each part has a file of its own in `windsteads/`: the stones, the camp that
 * walks, Bram and his herd, the storm, the kilns' own player (`kiln.ts`) and what comes down the mountain (`oma.ts`)
 */
import { entityDied, learn, ping, setHeroLevel, talk, wait, waitUntil, type World } from '@v12-engine/engine'
import { ENEMY, PLAYER, RIVAL } from '../../ids'
import { type Band, byDifficulty, onItsMap, order, reinforce } from '../lib/index'
import { rules } from '../rules'
import { theCamp } from './windsteads/camp'
import { theHerd } from './windsteads/herd'
import { seatTheKiln } from './windsteads/kiln'
import { theColumn } from './windsteads/oma'
import { film, held, heroOfType, near, NEEDED, says } from './windsteads/places'
import { theStones } from './windsteads/stones'
import { theStorm } from './windsteads/storm'

/** Seconds between two strikes of the whole host while the storm is held */
const STRIKES = 40
/** Seconds into the mission before which Oma does not set out: her column is more than a first dozen can meet */
const OMA_FROM = { easy: 420, normal: 330, hard: 270 }
/** Who stands by the stones as the day begins: a hill three of them watch, and then what the kilns think is worth keeping */
const WATCH: Record<string, Band> = {
	cairn: { shardrunner: 3, slagbarrel: 1 },
	giant: { shardrunner: 4, slagbarrel: 2, embermaw: 1, emberwright: 1 },
	ford: { shardrunner: 4, embermaw: 2, slagbarrel: 1, emberwright: 1, kilnback: 1 },
	fold: { shardrunner: 4, slagbarrel: 3, kilnback: 2 }
}

export const windsteads = rules.mission('windsteads', (everywhere) => {
	const mission = onItsMap(everywhere)
	const stones = theStones(mission)
	const camp = theCamp(mission)
	const herd = theHerd(mission)
	const storm = theStorm(mission)
	const column = theColumn(mission)

	/** What is looked at once a second, from the start to the end */
	const second = mission.timer({
		id: 'second',
		run(world) {
			stones.second(world)
			camp.second(world)
			herd.second(world)
			column.second(world)
			storm.gathers(world, stones.most(world))
			world.timers.after(1, second)
		}
	})
	const strike = mission.timer({
		id: 'strikes',
		run(world) {
			column.strikes(world)
			world.timers.after(STRIKES, strike)
		}
	})
	mission.on(entityDied, (world, { entity }) => {
		if (entity.def.kind === 'building' && world.nameOf(entity) === 'hidehall') stones.lose(world, 'windsteads.defeat.camp')
	})

	const course = mission.sequence({
		id: 'course',
		steps: [
			film('opening'),
			(world) => {
				stones.give(world)
				world.hint(PLAYER, 'windsteads.hint.charge', { seconds: 16 })
				ping(world, PLAYER, world.map.point('cairnView'), 'look')
			},

			// ---- the cairn: a running start at three who think the hill is theirs
			waitUntil((world) => near(world, 'cairn', 15)),
			...talk<undefined>(PLAYER, [says('raider', 'windsteads.cairn.raider', 2.5), says('skyquiver', 'windsteads.cairn.ilka', 2)]),
			waitUntil((world) => held(world) >= 1),
			(world) => {
				camp.comes(world)
				world.checkpoint('windsteads.checkpoint.cairn')
			},
			...talk<undefined>(PLAYER, [says('stormshepherd', 'windsteads.cairn.torrun', 3), says('skyquiver', 'windsteads.camp.comes', 3)]),

			// ---- the second: the clouds close up, and somebody has seen Bram
			waitUntil((world) => held(world) >= 2),
			wait(2),
			...talk<undefined>(PLAYER, [says('skyquiver', 'windsteads.herd.ilka', 3), says('stormshepherd', 'windsteads.herd.torrun', 2.5)]),
			(world) => {
				herd.give(world)
				ping(world, PLAYER, herd.pens(world), 'look')
				world.reveal(world.player(PLAYER).team, herd.pens(world), 11, 12)
			},

			// ---- the third: Oma comes for it herself. Whoever was quick has a while to make an army first
			waitUntil((world) => stones.most(world) >= 3 && (world.tick / world.tickRate >= byDifficulty(world, OMA_FROM) || held(world) >= NEEDED)),
			wait(5),
			(world) => world.checkpoint('windsteads.checkpoint.oma'),
			film('oma'),
			(world) => column.comes(world),

			// ---- the fourth: it breaks, and now they only have to stay
			waitUntil((world) => held(world) >= NEEDED),
			(world) => storm.breaks(world),
			film('storm'),
			(world) => {
				stones.holdOn(world)
				column.everything(world)
				world.timers.after(12, strike)
				world.checkpoint('windsteads.checkpoint.storm')
				world.hint(PLAYER, 'windsteads.hint.hold', { seconds: 14 })
			},
			waitUntil(stones.heldLongEnough),
			(world) => {
				for (const player of [ENEMY, RIVAL]) world.sides.setRelation(player, PLAYER, 'neutral')
			},
			film('ending'),
			(world) => world.objectives.complete(PLAYER, stones.hold.id)
		]
	})

	mission.plays('windsteads').onStart((world, { fresh }) => {
		if (!fresh) return
		stones.begin(world)
		arrive(world)
		for (const [stone, units] of Object.entries(WATCH)) reinforce(world, { player: RIVAL, units, at: stone, facing: 3.9 })
		herd.stand(world)
		seatTheKiln(world, world.map.point('camp'))
		world.sequences.start(course)
		world.timers.after(1, second)
	})
})

/** Torrun and Ilka know their trade; what they learn from here on is the player's. The hands are at the vein before anybody asks */
function arrive(world: World): void {
	const vein = world.named('camp-gold')
	if (vein) order(world, world.find({ owner: PLAYER, type: 'flockhand' }), { type: 'harvest', target: vein.id })
	for (const [type, ability] of [
		['stormshepherd', 'forklight'],
		['skyquiver', 'fanquill']
	] as const) {
		const hero = heroOfType(world, type)
		if (!hero) continue
		setHeroLevel(world, hero, 2)
		learn(world, hero, ability)
	}
}
