/**
 * What comes over the water: rafts of powder, two at a time, each for a stretch of the sea wall. One that gets there takes most of a stretch
 * with it; one that is shot takes those beside it. Where the wall is down, the rafts after them put raiders ashore
 */
import { defineEvent, type Entity, type Mission, type World } from '@v12-engine/engine'
import { rules } from '../../rules'
import { byDifficulty, order, placeOf, reinforce } from '../../lib/index'
import { RAID } from './places'
import { WALLS } from './types'

/** A stretch of the sea wall is down */
export const wallDown = rules.event(defineEvent<{ wall: string }>({ id: 'harbor.wallDown' }))

interface Crossing {
	/** The stretch each raft is for */
	rafts: Record<number, string>
	/** Pairs of powder rafts yet to come, and rafts with raiders on them */
	powder: number
	raiders: number
	/** Who has come ashore, for the attack they are of */
	ashore: number[]
	/** The stretches that are down */
	down: string[]
}

/** How far before the wall a raft has arrived, and seconds between two pairs */
const THERE = 4.2
const EVERY = 7

export function theRafts(mission: Mission) {
	const crossing = mission.component<Crossing>({ id: 'crossing', default: () => ({ rafts: {}, powder: 0, raiders: 0, ashore: [], down: [] }) })
	/** Where each stretch stands, or stood */
	const spots = mission.component<Record<string, { x: number; z: number }>>({ id: 'wallSpots', default: () => ({}) })
	const change = (world: World, part: Partial<Crossing>) => world.setState(crossing, { ...world.state(crossing), ...part })
	const standing = (world: World) => WALLS.filter((name) => world.named(name)?.alive)

	function launch(world: World, type: 'powderraft' | 'landingraft', aside: number, goal: string): void {
		const start = placeOf(world, 'rafts')
		const { x, z } = world.state(spots)[goal]
		const raft = world.spawn(type, RAID, { x: start.x + aside, z: start.z + aside * 1.5 }, { facing: -Math.PI / 2 })
		order(world, [raft], { type: 'move', point: { x: x + 3, z } })
		change(world, { rafts: { ...world.state(crossing).rafts, [raft.id]: goal } })
	}

	const pairs = mission.timer({
		id: 'rafts',
		run(world) {
			const { powder, raiders, down } = world.state(crossing)
			if (powder) {
				// what is cracked already first: he wants a hole, not a scratch along all of it
				const aims = standing(world).sort((a, b) => world.named(a)!.health - world.named(b)!.health)
				for (let i = 0; i < 2 && aims.length; i++) launch(world, 'powderraft', i * 3, aims[i % aims.length])
				change(world, { powder: powder - 1 })
			} else if (raiders && down.length) {
				launch(world, 'landingraft', 0, down[raiders % down.length])
				change(world, { raiders: raiders - 1 })
			} else return change(world, { raiders: 0 })
			world.timers.after(EVERY, pairs)
		}
	})

	/** One that has arrived: powder goes off against the wall, raiders go ashore where there is none */
	function arrive(world: World, raft: Entity, goal: string): void {
		if (raft.def.id === 'powderraft') return world.kill(raft)
		const { x, z } = world.state(spots)[goal]
		const band = reinforce(world, {
			player: RAID,
			units: { shardrunner: 4, slagbarrel: 1 },
			at: { x: x - 4, z },
			to: 'great-lamp',
			facing: -Math.PI / 2
		})
		change(world, { ashore: [...world.state(crossing).ashore, ...band.map(({ id }) => id)] })
		world.kill(raft, undefined, false, 'removed')
	}

	const watch = mission.timer({
		id: 'raftWatch',
		run(world, _, timer) {
			for (const [key, goal] of Object.entries(world.state(crossing).rafts)) {
				const raft = world.get(Number(key))
				if (raft?.alive && raft.pos.x <= world.state(spots)[goal].x + THERE) arrive(world, raft, goal)
				if (raft?.alive) continue
				const { [Number(key)]: _gone, ...rafts } = world.state(crossing).rafts
				change(world, { rafts })
			}
			for (const wall of WALLS) {
				const { down } = world.state(crossing)
				if (down.includes(wall) || world.named(wall)?.alive) continue
				change(world, { down: [...down, wall] })
				world.events.emit(wallDown, { wall })
			}
			if (!coming(world)) world.timers.cancel(timer.id)
		}
	})

	/** Whether any are on the water, or yet to be */
	function coming(world: World): boolean {
		const { rafts, powder, raiders } = world.state(crossing)
		return powder > 0 || raiders > 0 || Object.keys(rafts).length > 0
	}

	return {
		coming,
		ashore: (world: World): number[] => world.state(crossing).ashore,
		put(world: World): void {
			world.setState(spots, Object.fromEntries(WALLS.map((name) => [name, placeOf(world, name)])))
			change(world, { powder: byDifficulty(world, { easy: 4, normal: 6, hard: 8 }), raiders: byDifficulty(world, { easy: 1, normal: 2 }) })
			world.timers.after(0.1, pairs)
			world.timers.every(0.25, watch, {})
		}
	}
}
export type Rafts = ReturnType<typeof theRafts>
