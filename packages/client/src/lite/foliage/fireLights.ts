/**
 * The lights a fire over burning grass glows by on the renderer (`FoliageFireLights`, the client's `WorldLights`): the
 * world's lamps (`lite/world/lamps.ts` `WorldLamps`, which flicker them and put them out by the quality), a few made
 * ahead as the layer is and taken as the front needs them, and the quality of the lights as the client's knob says
 * (`client.lights.quality`: none along the front at `low` or `off`)
 */
import type { FoliageFireLights } from '#client/client/foliageFire'
import type { LightDef, LightHandle, LightsQuality } from '#client/client/lights'

/** The fire's lights on lights that add a light by its description (`WorldLamps.add`), at the quality `quality` says */
export function fireLights(lights: { add(def: LightDef): LightHandle }, quality: () => LightsQuality = () => 'high'): FoliageFireLights {
	const spare: LightHandle[] = []
	return {
		get quality() {
			return quality()
		},
		made: {
			get spare() {
				return spare.length
			}
		},
		reserve(count: number) {
			while (spare.length < count) spare.push(lights.add({ x: 0, y: 0, z: 0, on: false, when: 'always' }))
		},
		add(def: LightDef) {
			const kept = spare.pop()
			if (!kept) return lights.add(def)
			kept.set(def)
			return kept
		}
	}
}
