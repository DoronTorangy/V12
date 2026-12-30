/**
 * The five stones and the grass round them: who stands at each as the day begins, which of them have been the player's, and the herd that is
 * driven up to each once it is. Kell takes the one at the river with his own
 */
import { applyBuff, captureOf, capturePoint, captured, type Entity, exactMath, hasBuff, type Mission, type World } from '@v12-engine/engine'
import { PLAYER } from '../../../ids'
import { type Band, order, reinforce, stonesOf } from '../../lib/index'
import { BRINE, calls, CAMP, FOLDS, FORGE, GRAZING, kellOf, KIN, MOTH, RIDER, type Stone, STONE_NAMES, STONES } from './places'
import { COW } from './types'

/** Who has slept at each stone, and gets up as the player comes */
const GUARDS: Record<Stone, { player: number; units: Band }[]> = {
	south: [{ player: BRINE, units: { shoalguard: 2, barbcaster: 1 } }],
	west: [{ player: BRINE, units: { shoalguard: 4, barbcaster: 3 } }],
	hub: [{ player: FORGE, units: { shardrunner: 3, slagbarrel: 2 } }],
	north: [{ player: FORGE, units: { shardrunner: 4, slagbarrel: 2, emberwright: 1 } }],
	river: [{ player: MOTH, units: { gloomstitch: 3, duskneedle: 1 } }]
}
const KELLS: Band = { [RIDER]: 4, kitelancer: 2 }
/** Round the stones and never past one: whose people stand at a stone and whose do not is counted, and a cow counts */
const EAST = [
	{ x: 166, z: 102 },
	{ x: 171, z: 128 }
]
const UP: Record<Stone, readonly { x: number; z: number }[]> = {
	south: [],
	hub: EAST,
	north: [...EAST, { x: 163, z: 152 }, { x: 152, z: 158 }],
	west: [{ x: 130, z: 98 }],
	river: [{ x: 166, z: 98 }]
}
/** Who comes up with a herd */
const DROVERS: Band = { gustcleaver: 2, kitelancer: 1 }
/** Head of cattle in a herd */
export const HEADS = 4

/** The folds each stone's herd comes from; the last three stay in the camp */
const FOLD_OF: Record<Stone, number> = { south: 0, hub: 7, north: 1, west: 2, river: 6 }
const STAY = [3, 4, 5]

export interface Herd {
	/** Where it is from, or the stone it feeds at */
	at: Stone | 'camp'
	/** Whether it has been driven up */
	fed: boolean
	cows: number[]
}

export function theGrass(mission: Mission) {
	const herds = mission.component<Herd[]>({ id: 'herds', default: () => [] })
	/** The stones that have been the player's at some time today */
	const taken = mission.component<Stone[]>({ id: 'taken', default: () => [] })

	/** When each stone was last taken from the player */
	const lost = mission.component<Partial<Record<Stone, number>>>({ id: 'lostAt', default: () => ({}) })

	/** What the player holds, and what Kell does */
	const held = (world: World): string[] => [...stonesOf(world, PLAYER), ...stonesOf(world, KIN)]
	/** What they hold, and what somebody has only just stepped up to: a day is not lost by who stands where in its last seconds */
	const stillHeld = (world: World, seconds: number): string[] => {
		const now = held(world)
		return STONE_NAMES.filter((stone) => now.includes(stone) || world.time - (world.state(lost)[stone] ?? -1000) < seconds)
	}

	/** A herd goes from its fold to a stone's good grass */
	function driveUp(world: World, stone: Stone): void {
		const all = world.state(herds)
		const herd = all.find(({ at }) => at === stone)
		if (!herd || herd.fed) return
		world.setState(
			herds,
			all.map((one) => (one === herd ? { ...one, fed: true } : one))
		)
		const grass = GRAZING[stone]
		// (whoever has driven it up stays there: the player has more people with every stone)
		if (stone !== 'river') {
			const drovers = reinforce(world, { player: PLAYER, units: DROVERS, at: { x: CAMP.x + 4, z: CAMP.z + 20 }, facing: 0, exact: true })
			order(world, drovers, { type: 'attackMove', point: { x: STONES[stone].x + 3, z: STONES[stone].z - 4 } })
		}
		herd.cows.forEach((id, i) => {
			const cow = world.get(id)
			if (!cow?.alive) return
			order(world, [cow], { type: 'move', point: { x: CAMP.x + (i % 2) * 2, z: CAMP.z + 24 } })
			for (const { x, z } of UP[stone]) order(world, [cow], { type: 'move', point: { x: x + (i % 2) * 2, z } }, true)
			order(world, [cow], { type: 'move', point: { x: grass.x + ((i % 2) - 0.5) * 4.4, z: grass.z + (Math.floor(i / 2) - 0.5) * 4 } }, true)
		})
	}

	mission.on(captured, (world, { id, owner }) => {
		const stone = STONE_NAMES.find((name) => name === id)
		// (it shines for whoever has got it back; once the land is dead no stone does any more)
		const one = stone && world.named(stone)
		if (one && one.look !== 'dead') one.look = owner === PLAYER || owner === KIN ? 'held' : 'old'
		if (stone && owner !== PLAYER && owner !== KIN && world.state(taken).includes(stone))
			world.setState(lost, { ...world.state(lost), [stone]: world.time })
		if (!stone || (owner !== PLAYER && owner !== KIN)) return
		// (somebody of the herds' stood first there: it is the player's all the same)
		if (owner === KIN && stone !== 'river') return void capturePoint(world, stone, PLAYER)
		const before = world.state(taken)
		if (before.includes(stone)) return
		world.setState(taken, [...before, stone])
		driveUp(world, stone)
	})

	return {
		herds,
		held,
		stillHeld,
		taken: (world: World): Stone[] => world.state(taken),
		has: (stone: Stone) => (world: World) => world.state(taken).includes(stone),
		/** Everybody where they are as the sun comes up */
		settle(world: World): void {
			for (const stone of STONE_NAMES)
				for (const { player, units } of GUARDS[stone]) {
					const { x, z } = STONES[stone]
					const towards = exactMath.atan2(CAMP.x - x, CAMP.z - z)
					// (asleep round it, on the side one comes from)
					reinforce(world, { player, units, at: { x: x + exactMath.sin(towards) * 4.4, z: z + exactMath.cos(towards) * 4.4 }, facing: towards })
					const point = captureOf(world, stone)
					if (!point) continue
					capturePoint(world, stone, player)
					// (a rider somebody has put on their feet stands there too, and is of a team of their own: one alone holds nothing up)
					point.contested = 'majority'
				}
			const drive = (at: Herd['at'], fold: number): Herd => ({
				at,
				fed: false,
				cows: Array.from({ length: HEADS }, (_, i) => {
					const { x, z } = FOLDS[fold]
					const cow = world.spawn(COW, KIN, { x: x + ((i % 2) - 0.5) * 3, z: z + (Math.floor(i / 2) - 0.5) * 3 }, { facing: i * 1.9 + fold })
					applyBuff(world, cow, 'grazing')
					return cow.id
				})
			})
			world.setState(herds, [...STONE_NAMES.map((stone) => drive(stone, FOLD_OF[stone])), ...STAY.map((fold) => drive('camp', fold))])
		},
		/** Kell and his own, on their way to the river stone before anybody has said yes */
		kellRides(world: World): Entity[] {
			const [kell] = reinforce(world, { player: KIN, units: { hornrider_kell: 1 }, at: { x: CAMP.x + 17, z: CAMP.z + 22 }, facing: 0.6, exact: true })
			world.setName(kell, 'kell')
			const band = [kell, ...reinforce(world, { player: KIN, units: KELLS, at: { x: CAMP.x + 15, z: CAMP.z + 18 }, facing: 0.6, exact: true })]
			order(world, band, { type: 'attackMove', point: { x: 186, z: 104 } })
			order(world, band, { type: 'attackMove', point: { x: STONES.river.x - 3, z: STONES.river.z - 3 } }, true)
			return band
		},
		/** Those who hold the river with Kell */
		kells: (world: World): Entity[] => world.find({ owner: KIN }).filter((one) => one.alive && one.def.id !== COW && !hasBuff(one, 'wounded')),
		kell: kellOf,
		says: (world: World, stone: Stone) => stone === 'river' && calls(world, 'kell', 'stones.river.kell', 4)
	}
}
export type Grass = ReturnType<typeof theGrass>
