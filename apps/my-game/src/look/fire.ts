import { cylinder, type KitCopy, type LiteRendererFactory } from '@v12-engine/client'
import type { Burning } from '../game/systems/fire'

/*
 * What burns, on the renderer of the library's own (`fire.ts`, shape for shape): flames over each building on fire,
 * as many as the fire is fierce (`warden.burning`), and a column of smoke over them. They flicker by the seconds
 * that pass (`fire.ts` moved its flicker on by the frame's `alpha`); they go as the fire goes out
 */

const fireOf = (components: Record<string, unknown> | undefined) => components?.['warden.burning'] as Burning | undefined

interface Flame {
	copy: KitCopy
	x: number
	y: number
	z: number
}

export const buildingFires: LiteRendererFactory = (kit) => {
	const fires = new Map<number, { flames: Flame[]; smoke: KitCopy; strength: number }>()
	const smoke = kit.draw.shape('fire-smoke', () => cylinder({ height: 5, diameterTop: 2.6, diameterBottom: 0.8, tessellation: 8 }), { seenThrough: true })
	// the flames of one fierceness are copies of one cone
	const flamesOf = (strength: number) =>
		kit.draw.shape(`fire-flame ${strength}`, () => cylinder({ height: 1.2 + strength * 0.3, diameterTop: 0, diameterBottom: 0.7, tessellation: 6 }), {
			unlit: true,
			seenThrough: true
		})
	let time = 0

	const drop = (id: number) => {
		const fire = fires.get(id)
		for (const flame of fire?.flames ?? []) flame.copy.remove()
		fire?.smoke.remove()
		fires.delete(id)
	}

	return {
		sync(changes) {
			for (const entity of changes.removed) drop(entity.id)
			for (const entity of kit.state.entities.values()) {
				const fire = fireOf(entity.state.components)
				const was = fires.get(entity.id)
				if (!fire) {
					if (was) drop(entity.id)
					continue
				}
				if (was?.strength === fire.strength) continue
				drop(entity.id)
				const ground = kit.terrain.heightAt(entity.pos.x, entity.pos.z)
				const top = kit.visualOf(entity)?.height ?? 2.5
				const radius = Math.max(0.6, entity.def.radius * 0.7)
				const set = flamesOf(fire.strength)
				const flames: Flame[] = []
				for (let i = 0; i < fire.strength + 1; i++) {
					const turn = (i / (fire.strength + 1)) * Math.PI * 2
					const at = { x: entity.pos.x + Math.cos(turn) * radius, y: ground + top * 0.6, z: entity.pos.z + Math.sin(turn) * radius }
					flames.push({ copy: set.add(at, { colour: [1, 0.5, 0.12], alpha: 0.85 }), ...at })
				}
				const column = smoke.add({ x: entity.pos.x, y: ground + top + 2.5, z: entity.pos.z }, { colour: [0.12, 0.11, 0.1], alpha: 0.45 })
				fires.set(entity.id, { flames, smoke: column, strength: fire.strength })
			}
		},
		frame(_alpha, dt) {
			time += dt
			for (const [id, { flames }] of fires)
				flames.forEach(({ copy, x, y, z }, i) => copy.set({ x, y, z, scale: [1, 1 + Math.sin(time * 11 + id + i * 1.7) * 0.18, 1] }))
		},
		dispose() {
			for (const id of [...fires.keys()]) drop(id)
		}
	}
}
