/**
 * Brinehold's side: who stands on the wall and in the streets, who comes out against the siege while it stands about, and who comes up the road
 * from Lantern Harbor, more of them the longer it takes. Whoever's tower falls to the player puts down what they hold
 */
import { type Entity, type Mission, stance, type Vec2, type World } from '@v12-engine/engine'
import { ENEMY, PLAYER } from '../../../ids'
import { away, type Band, byDifficulty, order, reinforce } from '../../lib/index'
import { at, CAMP, CROSSING, GATE, HARBOR_ROAD, INNER_Z, OUTER_Z, piece, SOUTH_DOOR, SQUARE, TOWERS } from './places'
import type { Stone } from './stone'
import { gone, isStone } from './types'

/** On the bank behind the wall, by the piece they look over */
const ON_WALL: readonly [side: 'w' | 'e', k: number][] = [
	['w', 3],
	['w', 9],
	['w', 11],
	['e', 2],
	['e', 8],
	['e', 12]
]
/** Before the wall, in the trenches */
const OUTPOSTS: readonly [Vec2, Band][] = [
	[at(118, 61), { shoalguard: 2, barbcaster: 2 }],
	[at(98, 60), { shoalguard: 2, barbcaster: 1 }],
	[at(144, 60), { shoalguard: 3, barbcaster: 2 }],
	[at(36, 62), { shoalguard: 2, barbcaster: 1 }]
]
/** In each quarter, at the foot of its tower */
const QUARTER: readonly Band[] = [
	{ shoalguard: 4, reefpiker: 1, barbcaster: 3 },
	{ shoalguard: 4, reefpiker: 1, barbcaster: 3 },
	{ shoalguard: 4, reefpiker: 2, barbcaster: 3, pearlseer: 1 },
	{ shoalguard: 4, reefpiker: 2, barbcaster: 3, pearlseer: 1 }
]
/** Who comes out of a tower that still stands while somebody is at its foot, and out of the halls of the ward: standing about there costs */
const OUT_OF_TOWER: Band = { shoalguard: 2, barbcaster: 1 }
const OUT_OF_HALL: Band = { shoalguard: 2, barbcaster: 1 }
/** What the town throws at whoever has come so far: after two towers, and once all four are down. Half from the harbor's side, half out of the ward */
const STRIKES: readonly Band[] = [
	{ shoalguard: 4, reefpiker: 2, barbcaster: 2, conchbreaker: 1 },
	{ shoalguard: 4, reefpiker: 3, barbcaster: 3, clawtide: 1 }
]
/** Before the south door, on its inside */
const AT_DOOR: Band = { shoalguard: 3, barbcaster: 2 }
/** How many of a band there are: the hard day is hard by what they do, not by how many they are */
const SHARE = { easy: 0.65, normal: 0.8, hard: 1 }
const WARD: readonly [Vec2, Band][] = [
	[at(108, 168), { shoalguard: 5, reefpiker: 3 }],
	[at(98, 178), { barbcaster: 4, pearlseer: 1 }],
	[at(119, 178), { barbcaster: 4, clawtide: 1 }]
]
/** Out of the south door and back over the fields, at whatever stands before the wall */
const SALLIES: readonly Band[] = [
	{ shoalguard: 4, barbcaster: 2 },
	{ shoalguard: 3, reefpiker: 2, barbcaster: 3 },
	{ brinewing: 3, reefpiker: 3 },
	{ shoalguard: 5, reefpiker: 2, barbcaster: 3, conchbreaker: 1 }
]
/** Up the road from the harbor, one after another; the last again and again */
const RELIEF: readonly Band[] = [
	{ shoalguard: 4, barbcaster: 3 },
	{ shoalguard: 4, reefpiker: 3, barbcaster: 3 },
	{ shoalguard: 5, reefpiker: 3, barbcaster: 3, pearlseer: 1 },
	{ shoalguard: 5, reefpiker: 4, barbcaster: 4, clawtide: 1 },
	{ shoalguard: 6, reefpiker: 4, barbcaster: 5, clawtide: 2 }
]
/** Seconds: until the first sally, between two, between two bands on the harbor road once the wall is down */
const PACE = {
	easy: { first: 130, sally: 125, relief: 135, garrison: 60 },
	normal: { first: 100, sally: 95, relief: 118, garrison: 56 },
	hard: { first: 85, sally: 80, relief: 100, garrison: 46 }
}
/** Whoever of them is alive at once: more wait on the road */
const MOST = 116

export function theDefenders(mission: Mission, stone: Stone) {
	const sent = mission.component<{ sallies: number; relief: number }>({ id: 'sent', default: () => ({ sallies: 0, relief: 0 }) })
	/** A band of theirs, as large as the day is hard */
	const come = (world: World, units: Band, where: Vec2, facing: number): Entity[] => {
		const share = byDifficulty(world, SHARE)
		const sized = Object.fromEntries(Object.entries(units).map(([type, count]) => [type, Math.max(1, Math.round((count ?? 0) * share))])) as Band
		return reinforce(world, { player: ENEMY, units: sized, at: where, facing, exact: true })
	}
	const living = (world: World) => world.find({ owner: ENEMY }).filter((one) => one.alive && one.isUnit)

	/** What a band goes for: the nearest kilnback, or else whoever of the player's is nearest, or else the camp */
	function prey(world: World, from: Vec2): Vec2 {
		const mine = world.find({ owner: PLAYER }).filter((one) => one.alive && one.isUnit)
		const beasts = mine.filter(({ def }) => def.id === 'kilnback')
		const [first] = (beasts.length ? beasts : mine).sort((a, b) => away(a.pos, from) - away(b.pos, from))
		return first ? { x: first.pos.x, z: first.pos.z } : CAMP
	}

	const sally = mission.timer({
		id: 'sally',
		run(world) {
			if (stone.breached(world)) return
			const now = world.state(sent)
			if (living(world).length < MOST) {
				const from = { x: at(176.3, 0).x, z: OUTER_Z - 7 }
				const band = come(world, SALLIES[now.sallies % SALLIES.length], from, Math.PI)
				order(world, band, { type: 'attackMove', point: prey(world, from) })
				order(world, band, { type: 'attackMove', point: CAMP }, true)
				world.setState(sent, { ...now, sallies: now.sallies + 1 })
			}
			world.timers.after(byDifficulty(world, PACE).sally, sally, {})
		}
	})

	const relief = mission.timer({
		id: 'relief',
		run(world) {
			const now = world.state(sent)
			if (living(world).length < MOST) {
				const units = RELIEF[Math.min(now.relief, RELIEF.length - 1)]
				const band = come(world, units, HARBOR_ROAD, -Math.PI / 2)
				order(world, band, { type: 'attackMove', point: CROSSING })
				order(world, band, { type: 'attackMove', point: prey(world, CROSSING) }, true)
				world.setState(sent, { ...now, relief: now.relief + 1 })
			}
			world.timers.after(byDifficulty(world, PACE).relief, relief, {})
		}
	})

	/** Every tower and hall that stands sends out a few more, as long as somebody is before it */
	const garrison = mission.timer({
		id: 'garrison',
		run(world) {
			world.timers.after(byDifficulty(world, PACE).garrison, garrison, {})
			for (const [k, name] of ['stone-tower-1', 'stone-tower-2', 'stone-tower-3', 'stone-tower-4', 'stone-hall', 'stone-barracks'].entries()) {
				const from = stone.part(world, name)
				if (!from?.alive || living(world).length >= MOST) continue
				const before = world.query({ near: from, radius: 24, owner: PLAYER, kinds: ['unit'], sort: 'nearest', limit: 1 })[0]
				if (!before) continue
				const at = k < 4 ? { x: from.pos.x, z: from.pos.z - 5 } : { x: from.pos.x + (from.pos.x < SQUARE.x ? 5.5 : -5.5), z: from.pos.z }
				const band = come(world, k < 4 ? OUT_OF_TOWER : OUT_OF_HALL, at, Math.PI)
				order(world, band, { type: 'attackMove', point: { x: before.pos.x, z: before.pos.z } })
			}
		}
	})

	const guards = (world: World, units: Band, where: Vec2, facing: number, stands: string) => {
		for (const one of come(world, units, where, facing)) one.set(stance, stands)
	}

	return {
		settle(world: World): void {
			for (const [side, k] of ON_WALL) {
				const { x } = piece(side, k)
				const thrown = byDifficulty(world, { easy: 3, normal: 3, hard: 4 })
				// (a line along the parapet, so that all of them see over it)
				for (let i = 0; i < thrown; i++) {
					const one = world.spawn('barbcaster', ENEMY, { x: x + (i - (thrown - 1) / 2) * 1.7, z: OUTER_Z + 2.6 }, { facing: Math.PI })
					one.set(stance, 'defensive')
				}
			}
			for (const [where, units] of OUTPOSTS) guards(world, units, where, Math.PI, 'aggressive')
			for (const [k, units] of QUARTER.entries()) guards(world, units, { x: TOWERS[k].x + 6.5, z: TOWERS[k].z - 5 }, Math.PI, 'aggressive')
			for (const [where, units] of WARD) guards(world, units, where, Math.PI, 'aggressive')
			guards(world, { shoalguard: 4, barbcaster: 2 }, { x: GATE.x, z: GATE.z + 12 }, Math.PI, 'aggressive')
			guards(world, AT_DOOR, { x: SOUTH_DOOR.x, z: OUTER_Z + 9 }, Math.PI, 'aggressive')
			world.timers.after(byDifficulty(world, PACE).first, sally, {})
		},
		/** The wall is down: nobody goes out any more, and somebody has ridden for the harbor */
		inTown(world: World): void {
			world.timers.after(byDifficulty(world, PACE).relief * 0.7, relief, {})
			world.timers.after(byDifficulty(world, PACE).garrison, garrison, {})
		},
		/** Whoever is left at a tower that fell: they are done with it */
		leave(world: World, tower: number): Entity[] {
			const left = world.query({ near: TOWERS[tower], radius: 15, owner: ENEMY, kinds: ['unit'] }).filter((one) => !isStone(one))
			for (const one of left) gone(world, one)
			return left
		},
		/** They come from two sides at once, at whoever hits hardest: the ones from the ward at the front, the others at the back */
		strike(world: World, nth: number): void {
			for (const from of [HARBOR_ROAD, { x: GATE.x, z: INNER_Z - 5 }]) {
				const band = come(world, STRIKES[nth], from, Math.PI)
				order(world, band, { type: 'attackMove', point: prey(world, from) })
				order(world, band, { type: 'attackMove', point: CROSSING }, true)
			}
		},
		inWard: (world: World) => world.query({ near: SQUARE, radius: 26, owner: ENEMY, kinds: ['unit'] }).length
	}
}
export type Defenders = ReturnType<typeof theDefenders>
