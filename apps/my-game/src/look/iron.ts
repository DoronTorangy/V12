import { disc, type KitShapeSet, type LiteRendererFactory, torus } from '@v12-engine/client'

/*
 * The iron's silence on the ground on the renderer of the library's own (`iron.ts`, shape for shape): a cold pale
 * disc as far as nothing is cast round it, rimmed with a ring of rime. Drawn once, from what the rules send
 * (`warden.ironLaid`)
 */

/** The silence's cold (`iron.ts`: `RIME`) */
const RIME = [0.62, 0.74, 0.86] as const

export const ironSilence: LiteRendererFactory = (kit) => {
	let drawn: KitShapeSet[] = []
	return {
		sync(changes) {
			if (drawn.length) return
			for (const event of changes.events) {
				if (event.type !== 'game' || event.event !== 'warden.ironLaid') continue
				const { x, z, radius } = event.payload as { x: number; z: number; radius: number }
				const y = kit.terrain.heightAt(x, z) + 0.05
				// (the disc faces -z as Babylon's did: pitched a quarter turn it lies on the ground, facing up)
				const cold = kit.draw.once(disc({ radius, tessellation: 48 }), { seenThrough: true })
				cold.add({ x, y, z, pitch: Math.PI / 2 }, { colour: RIME, glow: [RIME[0] * 0.35, RIME[1] * 0.35, RIME[2] * 0.35], alpha: 0.28 })
				const rime = kit.draw.once(torus({ diameter: radius * 2, thickness: 0.08, tessellation: 64 }), { seenThrough: true })
				rime.add({ x, y: y + 0.02, z }, { colour: [0.86, 0.92, 0.98], glow: [0.4, 0.46, 0.55], alpha: 0.7 })
				drawn = [cold, rime]
				return
			}
		},
		frame() {},
		dispose() {
			for (const each of drawn) each.dispose()
			drawn = []
		}
	}
}
