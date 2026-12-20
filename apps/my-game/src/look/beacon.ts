import { cylinder, type KitCopy, type LiteRendererFactory } from '@v12-engine/client'

/*
 * A beacon's fire on the renderer of the library's own (`beacon.ts`, shape for shape): a tall flame in the
 * fire-cage of each beacon that burns (`warden.beaconLit`); none on one that is dark. It flickers by the seconds
 * that pass (`beacon.ts` moved its flicker on by the frame's `alpha`, the first of `frame`'s two numbers)
 */

export const beaconFires: LiteRendererFactory = (kit) => {
	const fires = new Map<number, { copy: KitCopy; x: number; y: number; z: number }>()
	const flames = kit.draw.shape('beacon-fire', () => cylinder({ height: 2.4, diameterTop: 0, diameterBottom: 1.1, tessellation: 8 }), { unlit: true, seenThrough: true })
	let time = 0

	const drop = (id: number) => {
		fires.get(id)?.copy.remove()
		fires.delete(id)
	}

	return {
		sync(changes) {
			for (const entity of changes.removed) drop(entity.id)
			for (const entity of kit.state.entities.values()) {
				const lit = entity.state.components?.['warden.beaconLit'] === true
				if (!lit) {
					if (fires.has(entity.id)) drop(entity.id)
					continue
				}
				if (fires.has(entity.id)) continue
				const at = { x: entity.pos.x, y: kit.terrain.heightAt(entity.pos.x, entity.pos.z) + 5.6, z: entity.pos.z }
				fires.set(entity.id, { copy: flames.add(at, { colour: [1, 0.55, 0.18], alpha: 0.9 }), ...at })
			}
		},
		frame(_alpha, dt) {
			time += dt
			for (const [id, { copy, x, y, z }] of fires) copy.set({ x, y, z, scale: [1, 1 + Math.sin(time * 9 + id) * 0.12, 1] })
		},
		dispose() {
			for (const id of [...fires.keys()]) drop(id)
			flames.dispose()
		}
	}
}
