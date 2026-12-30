/**
 * How the fortress falls, for good: what stands in the way is a thing of the rules (`types.ts`), what is seen of it are the scenery's own walls and
 * towers under the same place. When the one is broken, the other goes through its steps (`lib/fall.ts`), and takes its neighbours with it
 */
import { type Entity, entityDied, type Mission, setGate, type Vec2, type World } from '@v12-engine/engine'
import { cameDown } from '../../lib/fall'
import { hasTag } from './beasts'
import { ENEMY } from '../../../ids'
import { bringDown, burn, byDifficulty, smoke } from '../../lib/index'
import { CHAPEL, at as cell, CROSSING, GATE, GREAT_GATE, HALL, QUARTERS, SOUTH_DOOR, TOWERS, WEAK } from './places'
import { BARRACKS, CURTAIN, GATE_TYPE, gone, GREAT, HOUSE, isStone, REACH, TOWER, WALL } from './types'

interface Part {
	type: string
	at: Vec2
	/** The scenery that comes down with it, by name, the middle one first */
	things: readonly string[]
}
export const PARTS: Record<string, Part> = {
	'stone-gate': { type: GATE_TYPE, at: GATE, things: ['gate', 'wall-w0', 'wall-e0'] },
	'stone-west': { type: WALL, at: WEAK.west, things: ['wall-w6', 'wall-w5', 'wall-w7'] },
	'stone-east': { type: WALL, at: WEAK.east, things: ['wall-e5', 'wall-e4', 'wall-e6'] },
	'stone-great-gate': { type: GREAT, at: GREAT_GATE, things: ['great-gate', 'inner-w0', 'inner-e0'] },
	'stone-hall': { type: BARRACKS, at: HALL, things: ['hall'] },
	'stone-barracks': { type: BARRACKS, at: { x: cell(133, 0).x, z: HALL.z }, things: ['barracks'] },
	...Object.fromEntries(TOWERS.map((at, k) => [`stone-tower-${k + 1}`, { type: TOWER, at, things: [`tower-${k + 1}`] }]))
}
/** What else of the scenery can be pointed at, and told what it is: the walls between, every house. By the names the map gives them */
const POINTED: readonly [RegExp, string][] = [
	[/^(wall-[we]\d+|inner-[we]\d)$/, CURTAIN],
	[/-house-\d+$/, HOUSE]
]
/** Seconds from one look out of a tower to the next */
const WATCH = 2
const OUTER = ['stone-gate', 'stone-west', 'stone-east']

/** Something of the fortress is down, and by whose hand */
export type Fell = (world: World, what: { part: string; tower?: number; by?: number }) => void

/** How much of a blow gets through a wall or a gate, of whoever was not made for it */
const IRON = 0.22
/** Kilnbacks were made for this */
const KILNBACK = 1.9
/** And so were the bone rams */
const RAM = 3.2
/** What a tower's bolt does to a large beast */
const NAILED = { easy: 1.7, normal: 2.3, hard: 2.7 }

export function theStone(mission: Mission) {
	/** Which parts are down, in their order */
	const down = mission.component<string[]>({ id: 'down', default: () => [] })
	/** Houses taken away because they have come down already */
	const hollow = new Set<number>()
	const heard: Fell[] = []
	const isDown = (world: World, part: string) => world.state(down).includes(part)

	mission.before('beforeDamage', (world, blow) => {
		const { target, source } = blow
		if (isStone(target)) {
			if (!source) return
			const beast = source.def.id === 'kilnback'
			if (beast) blow.amount *= KILNBACK
			else if (source.def.id === 'goreram') blow.amount *= RAM
			else if (target.def.id !== TOWER && !hasTag(source, 'siege')) blow.amount *= IRON
			// (told to fall, a wall smokes and cracks long before it does)
			const part = world.nameOf(target)
			if (part && PARTS[part] && target.health < target.maxHealth * 0.55) smoke(world, PARTS[part].things[0])
		} else if (source?.def.id === TOWER && hasTag(target, 'large')) blow.amount *= byDifficulty(world, NAILED)
	})

	mission.on(entityDied, (world, { entity, killer }) => {
		const name = world.nameOf(entity)
		const part = name && PARTS[name]
		// (a house that is broken by hand comes down like one that burns)
		if (name && entity.def.id === HOUSE && !hollow.has(entity.id)) bringDown(world, name.slice(6))
		if (!name || !part || isDown(world, name)) return
		world.setState(down, [...world.state(down), name])
		const tower = part.type === TOWER ? Number(name.slice(-1)) - 1 : undefined
		for (const [i, thing] of part.things.entries()) bringDown(world, thing, { look: i === 0, to: tower === undefined ? undefined : CROSSING })
		if (name === 'stone-west' || name === 'stone-east') clear(world, `patch-${name.slice(6)}`)
		if (tower !== undefined) {
			// (what falls among roofs sets them alight, one after another, for as long as the siege lasts)
			const { x, z } = TOWERS[tower]
			burn(world, `${QUARTERS[tower].name}-house-*`, { from: { x, z }, over: 320 })
		}
		if (name === 'stone-great-gate') burn(world, { kind: 'circle', x: CHAPEL.x, z: CHAPEL.z - 6, radius: 48 }, { from: GREAT_GATE, over: 240 })
		for (const hears of heard) hears(world, { part: name, tower, by: killer?.owner })
	})

	// what the scenery lets fall nobody can point at any more
	mission.on(cameDown, (world, { name }) => {
		const one = name === undefined ? undefined : world.named(`stone-${name}`)
		if (!one || (one.def.id !== HOUSE && one.def.id !== CURTAIN)) return
		hollow.add(one.id)
		gone(world, one)
		hollow.delete(one.id)
	})

	/**
	 * A tower looks out over the roofs. On the ground no look goes past a house or through the tower's own stone: it would aim by its soldiers'
	 * eyes alone, and stand there blind once they are dead
	 */
	const lookOut = mission.timer({
		id: 'lookOut',
		run(world) {
			for (const [k, tower] of TOWERS.entries())
				if (!isDown(world, `stone-tower-${k + 1}`)) world.reveal(world.player(ENEMY).team, tower, REACH + 4, WATCH + 0.2, { quiet: true })
			world.timers.after(WATCH, lookOut, {})
		}
	})

	return {
		isDown,
		/** Tells of each part as it falls */
		onFell: (hears: Fell) => void heard.push(hears),
		breached: (world: World) => OUTER.some((part) => isDown(world, part)),
		/** How many of the four towers are down */
		towers: (world: World) => TOWERS.filter((_, k) => isDown(world, `stone-tower-${k + 1}`)).length,
		part: (world: World, name: string): Entity | undefined => world.named(name),
		build(world: World): void {
			world.timers.after(0, lookOut, {})
			for (const [name, { type, at }] of Object.entries(PARTS)) world.spawn(type, ENEMY, at, { facing: Math.PI, name })
			const parts = new Set(Object.values(PARTS).map(({ things }) => things[0]))
			for (const { name, x, z } of world.map.doodads) {
				const [, type] = (name && !parts.has(name) && POINTED.find(([pattern]) => pattern.test(name))) || []
				if (type) world.spawn(type, ENEMY, { x, z }, { facing: Math.PI, name: `stone-${name}` })
			}
		},
		openDoor: (world: World) => {
			setGate(world, 'south-door', true)
			world.fx('dust', { at: SOUTH_DOOR, params: { size: 3, sound: 'gate-opens' } })
		},
		/** What is left of the walls goes too, as the town burns out */
		crumble(world: World, names: readonly string[]): void {
			for (const name of names) bringDown(world, name)
		},
		/** The end of a part without a fight: for tests */
		fell: (world: World, name: string) => gone(world, world.named(name))
	}
}
export type Stone = ReturnType<typeof theStone>

/** The stakes in a gap fall with the wall round them */
function clear(world: World, name: string): void {
	bringDown(world, name)
}
