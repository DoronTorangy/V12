/** How what stands on the Cold Mountain alone looks (`game/missions/coldmountain/types.ts`): a chimney of brick with the Black Furnace's breath in it */
import type { FxDef, UnitLook } from '@v12-engine/client'

const MOUTH: [number, number, number] = [0, 3.2, 0]

/** Its breath: hot smoke with sparks in it, drawn up in one slow beat after another */
const breath: FxDef = {
	priority: 1,
	parts: [
		{
			offset: MOUTH,
			particles: {
				texture: 'fx/smoke.png',
				fallback: 'puff',
				flipbook: { columns: 4, rows: 2, fps: 0, random: true },
				shape: { type: 'cylinder', radius: 0.45, height: 0.2 },
				direction: [0, 1, 0],
				rate: 7,
				lifetime: [2.4, 4],
				speed: [1.2, 2],
				size: [
					[0, 0.8, 1.1],
					[1, 2.8, 3.8]
				],
				color: [
					[0, '#ff8a4a'],
					[0.12, '#7a5a56'],
					[1, '#4c4448']
				],
				alpha: [
					[0, 0],
					[0.1, 0.8],
					[1, 0]
				],
				angle: [0, 6.28],
				rotation: [-0.3, 0.3],
				blend: 'alpha',
				lit: true,
				wind: 0.9,
				prewarm: 3
			}
		},
		{
			offset: MOUTH,
			particles: {
				texture: 'fx/ember.png',
				fallback: 'dot',
				shape: { type: 'cylinder', radius: 0.4, height: 0.2 },
				direction: [
					[-0.3, 1, -0.3],
					[0.3, 1, 0.3]
				],
				rate: 9,
				lifetime: [1.2, 2.4],
				speed: [1.4, 3],
				noise: 0.8,
				size: [
					[0, 0.1, 0.16],
					[1, 0]
				],
				color: ['#ffd08a', '#ff4a1c'],
				blend: 'add',
				wind: 0.8,
				prewarm: 2
			}
		}
	]
}

export const coldmountainLooks: Record<string, UnitLook> = {
	kilnvent: {
		height: 4.2,
		model: {
			src: 'harrowfell/kiln_vent.glb',
			scale: 1,
			turn: Math.PI,
			lights: [{ offset: [0, 2.6, 0], color: [1, 0.42, 0.16], intensity: 2, range: 10, flicker: 0.3 }]
		},
		damaged: [{ id: 'breath', below: 2, fx: breath }],
		death: { collapse: { look: 'crumble', pieces: 40 } },
		blood: false,
		shapes: [
			{ shape: 'cylinder', size: [2.8, 1.6, 2.8], offset: [0, 0.8, 0], color: [0.36, 0.2, 0.17] },
			{ shape: 'cylinder', size: [1.7, 2.2, 1.7], offset: [0, 2.4, 0], color: [0.24, 0.16, 0.16] }
		]
	}
}
