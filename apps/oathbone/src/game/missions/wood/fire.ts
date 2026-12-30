/** The four great trees: Ashka or Fusewick stands at the roots until the fire takes, and the wood round it goes with it, for good */
import { burnt, defineEvent, type Entity, type Mission, setAlight, type World } from '@v12-engine/engine'
import { greatLook } from '../../../look/greatLook'
import { ENEMY, PLAYER } from '../../../ids'
import { away, type Band, burn, isSomeone, woodFire } from '../../lib/index'
import { rules } from '../../rules'
import { ARCHER, ashkaOf, DANCER, fusewickOf, NEEDLE } from './places'
import type { Raids } from './raids'

const RULE = {
	/** How near they have to stand, for how many seconds in all */
	near: 7,
	takes: 9,
	/** Seconds a great tree burns before it stands black */
	burns: 42,
	/** How far its fire goes into the wood, and how fast */
	reach: 44,
	speed: 0.85
} as const

/** Who stands at each, and who comes as it catches, from which way */
const GUARDS: Band[] = [
	{ [NEEDLE]: 3, [ARCHER]: 1 },
	{ [NEEDLE]: 4, [ARCHER]: 2 },
	{ [NEEDLE]: 4, [ARCHER]: 2, [DANCER]: 1 },
	{ [NEEDLE]: 5, [ARCHER]: 3, [DANCER]: 1 }
]
const COMES: { from: string; units: Band }[] = [
	{ from: 'raid-3a', units: { [NEEDLE]: 3, [ARCHER]: 1 } },
	{ from: 'raid-3a', units: { [NEEDLE]: 4, [ARCHER]: 2 } },
	{ from: 'raid-4b', units: { [NEEDLE]: 4, [ARCHER]: 2 } },
	{ from: 'raid-4a', units: { [NEEDLE]: 5, [ARCHER]: 2, [DANCER]: 1 } }
]

/** A great tree has caught: which, from 1, and how many have by now */
export const caught = defineEvent<{ nth: number; count: number }>({ id: 'wood.caught' })
rules.event(caught)

export function theFire(mission: Mission, raids: Raids) {
	const state = mission.component<{ on: boolean; worked: number[]; lit: number[] }>({
		id: 'fire',
		default: () => ({ on: false, worked: [0, 0, 0, 0], lit: [] })
	})
	const treeOf = (world: World, nth: number) => world.named(`great-tree-${nth}`)

	const looks = mission.timer({
		id: 'atTheRoots',
		run(world) {
			const now = world.state(state)
			if (!now.on) return
			const heroes = [ashkaOf(world), fusewickOf(world)].filter((one): one is Entity => !!one && isSomeone(one))
			for (let nth = 1; nth <= 4; nth++) {
				const tree = treeOf(world, nth)
				if (!tree || now.lit.includes(nth) || !heroes.some((one) => away(one.pos, tree.pos) < RULE.near)) continue
				const worked = [...world.state(state).worked]
				worked[nth - 1]++
				world.setState(state, { ...world.state(state), worked })
				world.fx('embers', { at: { x: tree.pos.x, z: tree.pos.z - 1.6 } })
				if (worked[nth - 1] === 1) raids.band(world, COMES[nth - 1].units, COMES[nth - 1].from, `great-tree-${nth}`)
				world.hint(PLAYER, 'wood.alight', { seconds: 1.5 })
				if (worked[nth - 1] >= RULE.takes) light(world, nth)
			}
		}
	})

	function light(world: World, nth: number): void {
		const tree = treeOf(world, nth)
		const now = world.state(state)
		if (!tree || now.lit.includes(nth)) return
		const lit = [...now.lit, nth]
		world.setState(state, { ...now, lit })
		setAlight(world, tree, { seconds: RULE.burns })
		woodFire(world, { id: `great-tree-${nth}`, from: { x: tree.pos.x, z: tree.pos.z }, reach: RULE.reach, speed: RULE.speed, grown: 3 })
		// (the street catches from the sparks of the third)
		if (lit.length === 3) for (const each of ['house *', 'walk *', 'stairs']) burn(world, each, { over: 50 })
		world.events.emit(caught, { nth, count: lit.length })
	}

	// what is left of one stands there black
	mission.on(burnt, (world, { entity }) => {
		const one = world.get(entity)
		if (one?.def.id !== 'greattree') return
		const kind = Number(one.look?.at(-1) ?? 1)
		world.spawn('greattree', ENEMY, { x: one.pos.x, z: one.pos.z }, { facing: one.facing, look: greatLook(kind, 'burnt') })
	})

	return {
		begin(world: World): void {
			world.setState(state, { ...world.state(state), on: true })
			GUARDS.forEach((units, i) => raids.band(world, units, `great-tree-${i + 1}`))
			world.timers.every(1, looks, {})
		},
		lit: (world: World) => world.state(state).lit.length,
		light
	}
}
export type Fire = ReturnType<typeof theFire>
