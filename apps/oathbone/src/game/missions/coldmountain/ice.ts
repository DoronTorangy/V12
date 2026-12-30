/**
 * The frozen lake bears a few and not a crowd. Where the ice is blue it is thin: more weight on such a place than it bears and it cracks,
 * a warning of some seconds, and then it is water, with whoever still stood there in it. It does so under anybody: a host lured over it
 * goes in no less than the player's own
 */
import { defineEvent, type Entity, exactMath, type Mission, supplyOf, terrainPatch, type Vec2, type World } from '@v12-engine/engine'
import { PLAYER } from '../../../ids'
import { away, isSomeone } from '../../lib/index'
import { rules } from '../../rules'

const THIN = ['thin1', 'thin2', 'thin3', 'thin4'] as const
/** What a place bears, in the food they eat; seconds from the first crack to the last */
const BEARS = 9
const HOLDS = 3
const DEEP = 2
/** How far under the ground's own height the water stands */
const UNDER = 0.3

/** Somebody went through, and how many of whom */
export const wentUnder = rules.event(defineEvent<{ owner: number; count: number }>({ id: 'coldmountain.wentUnder' }))

const weighs = (one: Entity) => supplyOf(one.def)
const walks = (one: Entity) => isSomeone(one) && !one.hidden && !one.def.flying

export function theIce(mission: Mission) {
	/** Each place that is cracking: the seconds it has; 0 once it is open */
	const cracks = mission.component<Record<string, number>>({ id: 'ice', default: () => ({}) })

	const middle = (world: World, name: string): Vec2 & { radius: number } => {
		const shape = world.map.regions.find((region) => region.name === name)?.shape
		if (shape?.kind !== 'circle') throw new Error(`The map has no round region "${name}"`)
		return shape
	}

	function opens(world: World, name: string): void {
		const { x, z, radius } = middle(world, name)
		const { width } = world.terrain
		const [x0, z0, side] = [Math.floor(x - radius), Math.floor(z - radius), Math.ceil(radius * 2) + 1]
		const patch = terrainPatch(world.terrain, { x: x0, z: z0, width: side, depth: side })
		const row = patch.width + 1
		for (let i = 0; i < patch.water.length; i++) {
			const [cx, cz] = [i % patch.width, Math.floor(i / patch.width)]
			if (away({ x: x0 + cx + 0.5, z: z0 + cz + 0.5 }, { x, z }) > radius - 0.6 || patch.water[i]) continue
			patch.water[i] = DEEP
			for (const corner of [0, 1, row, row + 1]) {
				const at = cz * row + cx + corner
				patch.waterHeights[at] = patch.heights[at] - UNDER
			}
		}
		delete patch.cells
		world.reshapeGround(patch)
		for (let i = 0; i < 5; i++) {
			const at = { x: x + exactMath.cos(i * 1.26) * radius * 0.55, z: z + exactMath.sin(i * 1.26) * radius * 0.55 }
			world.fx('splash', { at, params: { size: 2.2, ...(i === 0 && { sound: 'stone-breaks' }) } })
		}
		const under: Record<number, number> = {}
		for (const one of world.query({ near: { x, z }, radius, kinds: ['unit'] }).filter(walks)) {
			if (world.terrain.water[Math.floor(one.pos.z) * width + Math.floor(one.pos.x)] !== DEEP) continue
			// (heroes climb out again, wet and the worse for it)
			if (one.def.hero) {
				const [dx, dz] = [one.pos.x - x, one.pos.z - z]
				const far = exactMath.hypot(dx, dz) || 1
				world.place(one, { x: x + (dx / far || 1) * (radius + 1.5), z: z + (dz / far) * (radius + 1.5) })
				world.damage(one, one.maxHealth * 0.35, undefined, { damageType: 'true' })
				continue
			}
			under[one.owner] = (under[one.owner] ?? 0) + 1
			world.kill(one)
		}
		for (const [owner, count] of Object.entries(under)) world.events.emit(wentUnder, { owner: Number(owner), count })
	}

	const bears = mission.timer({
		id: 'ice',
		run(world) {
			const state = world.state(cracks)
			const next = { ...state }
			for (const name of THIN) {
				if (state[name] === 0) continue
				const at = middle(world, name)
				const on = world.query({ near: at, radius: at.radius, kinds: ['unit'] }).filter(walks)
				const weight = on.reduce((sum, one) => sum + weighs(one), 0)
				if (state[name] === undefined) {
					if (weight <= BEARS) continue
					next[name] = HOLDS
					world.fx('ground-crack', { at, params: { size: at.radius * 0.5, sound: 'stone-breaks' } })
					if (on.some((one) => one.owner === PLAYER)) world.message(PLAYER, 'coldmountain.ice.cracks')
				} else if (weight <= BEARS * 0.5) {
					// (off it in time: it holds, and will crack again as soon as the next crowd comes)
					delete next[name]
				} else if (state[name] - 0.5 <= 0) {
					next[name] = 0
					opens(world, name)
				} else {
					next[name] = state[name] - 0.5
					world.fx('ground-crack', { at: { x: at.x + world.rng.range(-3, 3), z: at.z + world.rng.range(-3, 3) }, params: { size: 1.6 } })
				}
			}
			world.setState(cracks, next)
		}
	})

	return { thaw: (world: World) => void world.timers.every(0.5, bears, {}) }
}
export type Ice = ReturnType<typeof theIce>
