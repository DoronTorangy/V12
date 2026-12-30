/**
 * Nine wagons of timber, and a burning wood to bring them out of. They stand where the clearings were, roll by themselves in three trains,
 * and stop while somebody is at them. Until then they are scenery: nobody fights over an empty cart
 */
import { changeScenery, defineEvent, type Entity, entityDied, type MapDoodad, type Mission, type ObjectiveDef, type World } from '@v12-engine/engine'
import { ALLY, ENEMY, PLAYER } from '../../../ids'
import { away, type Band, byDifficulty, order } from '../../lib/index'
import { rules } from '../../rules'
import type { Fallen } from './heroes'
import { ARCHER, DANCER, isIn, NEEDLE } from './places'
import type { Raids } from './raids'

const ALL = 9
const NEEDED = 6
/** Seconds between one train and the next */
const APART = { easy: 54, normal: 48, hard: 39 }
/** Seconds a train has rolled when those who wait for it come out: time to be there */
const LURK = { easy: 14, normal: 9, hard: 3 }
/** Seconds until the first: time to come there from the last tree */
const FIRST = 26
const CART_IDS = 1_410_000_000
/** How near an enemy stops them */
const FEARS = 5

/** From which clearing each train comes, by which ways to the camp and on, and who waits for it where */
const TRAINS: { clearing: number; ways: [path: string, back: boolean][]; band: { from: string; units: Band }[] }[] = [
	{ clearing: 2, ways: [['to-north', true]], band: [{ from: 'raid-camp-north', units: { [NEEDLE]: 4, [ARCHER]: 1 } }] },
	{
		clearing: 3,
		ways: [
			['to-middle', true],
			['to-first', true]
		],
		band: [{ from: 'raid-1a', units: { [NEEDLE]: 4, [ARCHER]: 2 } }]
	},
	{
		clearing: 4,
		ways: [
			['to-east', true],
			['to-first', true]
		],
		band: [
			{ from: 'raid-1b', units: { [NEEDLE]: 5, [ARCHER]: 2 } },
			{ from: 'raid-camp-east', units: { [NEEDLE]: 4, [ARCHER]: 2, [DANCER]: 1 } }
		]
	}
]

/** Every wagon is on the road or lost, and there are enough */
export const wagonsOut = defineEvent<{ saved: number }>({ id: 'wood.wagonsOut' })
rules.event(wagonsOut)

export function theWagons(mission: Mission, quest: ObjectiveDef, raids: Raids, fallen: Fallen) {
	const state = mission.component<{ saved: number; lost: number; sent: number; over: boolean; stopped: number[]; trains: Record<number, number> }>({
		id: 'wagons',
		default: () => ({ saved: 0, lost: 0, sent: 0, over: false, stopped: [], trains: {} })
	})

	const cartAt = (world: World, clearing: number, nth: number): MapDoodad => {
		const { x, z } = world.map.point(`wagon-${clearing}`)
		return {
			id: CART_IDS + clearing * 10 + nth,
			model: 'harrowfell/timber_wagon.glb',
			x: x + nth * 3.4 - 1,
			z: z - (nth % 2) * 1.2,
			yaw: 0.5 - nth * 0.3,
			scale: [1, 1, 1]
		}
	}

	/** The points a wagon goes by, from a clearing to the road's end */
	const homeward = (world: World, train: (typeof TRAINS)[number]) => {
		const stops = train.ways.flatMap(([name, back]) => {
			const path = world.map.path(name)
			const count = Math.max(2, Math.round(path.length / 9))
			const line = Array.from({ length: count + 1 }, (_, i) => path.at((path.length * i) / count)).map(({ x, z }) => ({ x, z }))
			return back ? line.reverse() : line
		})
		const home = world.map.path('home')
		return [...stops, ...Array.from({ length: 7 }, (_, i) => home.at((home.length * i) / 6)).map(({ x, z }) => ({ x, z }))]
	}

	const roll = (world: World, wagon: Entity, train: (typeof TRAINS)[number]) => {
		const stops = homeward(world, train)
		// (from the stop it is nearest to, on)
		const from = stops.reduce((best, stop, i) => (away(stop, wagon.pos) < away(stops[best], wagon.pos) ? i : best), 0)
		stops.slice(Math.min(from + 1, stops.length - 1)).forEach((point, i) => order(world, [wagon], { type: 'move', point }, i > 0))
	}
	const trainOf = (world: World, wagon: Entity) => TRAINS[world.state(state).trains[wagon.id] ?? 0]

	/** They come out where the train is by then */
	const lurks = mission.timer<{ train: number }>({
		id: 'trainLurked',
		run(world, { train }) {
			const { clearing, band } = TRAINS[train]
			const last = world
				.find({ type: 'logwagon' })
				.filter((one) => one.alive && world.state(state).trains[one.id] === train)
				.at(-1)
			for (const { from, units } of band) raids.band(world, units, from, last ? { x: last.pos.x, z: last.pos.z } : `wagon-${clearing}`)
		}
	})

	const sends = mission.timer<{ train: number }>({
		id: 'trainSent',
		run(world, { train }) {
			const { clearing } = TRAINS[train]
			changeScenery(world, { remove: [0, 1, 2].map((nth) => cartAt(world, clearing, nth).id) })
			const trains = { ...world.state(state).trains }
			for (const nth of [0, 1, 2]) {
				const { x, z, yaw } = cartAt(world, clearing, nth)
				const wagon = world.spawn('logwagon', ALLY, { x, z }, { facing: yaw })
				trains[wagon.id] = train
				roll(world, wagon, TRAINS[train])
			}
			world.setState(state, { ...world.state(state), trains, sent: world.state(state).sent + 1 })
			world.timers.after(byDifficulty(world, LURK), lurks, { train })
		}
	})

	const rolls = mission.timer({
		id: 'rolls',
		run(world) {
			if (world.state(state).over || !world.state(state).sent) return
			const stopped = new Set(world.state(state).stopped)
			for (const wagon of world.find({ type: 'logwagon' })) {
				if (!wagon.alive) continue
				if (isIn(world, wagon, 'out')) {
					world.setHidden(wagon, true)
					world.kill(wagon, undefined, false, 'removed')
					const now = world.state(state)
					world.setState(state, { ...now, saved: now.saved + 1 })
					world.objectives.progress(PLAYER, quest.id, Math.min(now.saved + 1, NEEDED))
					world.hint(PLAYER, { key: 'wood.rolling', params: { count: now.saved + 1, most: ALL } }, { seconds: 5 })
					continue
				}
				const afraid = world.query({ near: wagon.pos, radius: FEARS, is: 'enemy', of: ALLY, kinds: ['unit'] }).some((foe) => foe.owner === ENEMY)
				if (afraid) {
					if (!stopped.has(wagon.id)) world.issue({ type: 'stop', player: ALLY, entities: [wagon.id] })
					stopped.add(wagon.id)
				} else if (stopped.delete(wagon.id) || !wagon.currentOrder) roll(world, wagon, trainOf(world, wagon))
			}
			const now = { ...world.state(state), stopped: [...stopped] }
			world.setState(state, now)
			if (now.sent === TRAINS.length && now.saved + now.lost === ALL && now.saved >= NEEDED) {
				world.setState(state, { ...now, over: true })
				world.events.emit(wagonsOut, { saved: now.saved })
			}
		}
	})

	mission.on(entityDied, (world, { entity, reason }) => {
		if (entity.def.id !== 'logwagon' || reason === 'removed') return
		const now = world.state(state)
		world.setState(state, { ...now, lost: now.lost + 1 })
		if (now.lost + 1 > ALL - NEEDED) fallen.lost(world, 'wood.defeat.wagons')
	})

	return {
		/** One stands where a clearing was cut, loaded */
		stands: (world: World, clearing: number) => changeScenery(world, { put: [cartAt(world, clearing, 1)] }),
		begin(world: World): void {
			world.objectives.add(PLAYER, quest, { progress: { value: 0, max: NEEDED } })
			// (what the first clearing gave stands with the north's)
			changeScenery(world, {
				put: TRAINS.flatMap(({ clearing }) => [0, 1, 2].map((nth) => cartAt(world, clearing, nth))),
				remove: [cartAt(world, 1, 1).id]
			})
			TRAINS.forEach((_, train) => world.timers.after(FIRST + train * byDifficulty(world, APART), sends, { train }))
			world.timers.every(0.5, rolls, {})
		},
		saved: (world: World) => world.state(state).saved,
		lost: (world: World) => world.state(state).lost
	}
}
export type Wagons = ReturnType<typeof theWagons>
