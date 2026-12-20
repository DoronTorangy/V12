import { cylinder, type KitCopy, type KitShapeSet, type LiteRendererFactory, torus } from '@v12-engine/client'
import type { HearthLight } from '../game/systems/hearth'
import { HEARTH_GOLD } from './palette'

/*
 * The Hearth's light on the ground and its flame on the renderer of the library's own (`hearth.ts`, shape for
 * shape): a warm ring round each Hearth as far as its light reaches, a torus of its radius made again when the light
 * grows or shrinks, and over the bowl the flame, a cone as tall as the Ledger is long
 */

/** How tall the flame stands for so many named */
export const flameHeight = (named: number) => 0.6 * (1 + Math.min(named, 300) / 100)

const lightOf = (components: Record<string, unknown> | undefined) => components?.['warden.hearth'] as HearthLight | undefined

export const hearthRing: LiteRendererFactory = (kit) => {
	const rings = new Map<number, { ring: KitShapeSet; flame: KitCopy; radius: number; named: number }>()
	// one cone a unit tall and across for every flame, sized a copy
	const flames = kit.draw.shape('hearth-flame', () => cylinder({ height: 1, diameterTop: 0, diameterBottom: 1, tessellation: 8 }), { unlit: true, seenThrough: true })

	const drop = (id: number) => {
		const ring = rings.get(id)
		ring?.ring.dispose()
		ring?.flame.remove()
		rings.delete(id)
	}

	return {
		sync(changes) {
			for (const entity of changes.removed) drop(entity.id)
			for (const entity of kit.state.entities.values()) {
				const light = lightOf(entity.state.components)
				if (!light) continue
				const had = rings.get(entity.id)
				if (had && Math.abs(had.radius - light.radius) < 0.05 && had.named === light.named) continue
				drop(entity.id)
				const ground = kit.terrain.heightAt(entity.pos.x, entity.pos.z)
				const ring = kit.draw.once(torus({ diameter: light.radius * 2, thickness: 0.12, tessellation: 96 }), { unlit: true, seenThrough: true })
				ring.add({ x: entity.pos.x, y: ground + 0.08, z: entity.pos.z }, { colour: HEARTH_GOLD, alpha: 0.45 })
				const height = flameHeight(light.named)
				const flame = flames.add(
					{ x: entity.pos.x, y: ground + 0.85 + height / 2, z: entity.pos.z, scale: [0.5, height, 0.5] },
					{ colour: [1, 0.62, 0.22], alpha: 0.85 }
				)
				rings.set(entity.id, { ring, flame, radius: light.radius, named: light.named })
			}
		},
		frame() {},
		dispose() {
			for (const id of [...rings.keys()]) drop(id)
			flames.dispose()
		}
	}
}
