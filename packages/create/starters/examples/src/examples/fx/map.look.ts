/**
 * Effects laid on the map, on the client's side. A map's file keeps its own effects (`MapEnvironment.fx`: an effect of
 * the game's by name, where, its knobs, when it plays), its lights (`lights`) and the marks on its ground (`decals`, by
 * the game's decal looks, `presetDecals`); the editor's effect tool (X) places them. Here they are laid in code with
 * `client.setEnvironment`, which a map's file does as it loads, and found again by name with `client.mapFx.named`
 */
import type { GameClientApi, MapDecal, MapFx, MapLightSource } from '@v12-engine/client'
import type { MapEnvironment } from '@v12-engine/engine'
import { type ExampleLook, slider, toggle } from '../../shell/look'
import { CAMP } from './map'
import { aim } from './stage'

const { x, z } = CAMP

/** The effects of the map: each plays for as long as the map does, or at night alone (`when`) */
const FX: MapFx[] = [
	{ id: 1, name: 'campfire', fx: 'campfire', x, z, params: { size: 0.9 } },
	// four torches round the camp, lit at night
	...[0, 1, 2, 3].map((i): MapFx => {
		const angle = (i / 4) * Math.PI * 2 + Math.PI / 4
		return { id: 2 + i, name: `torch ${i + 1}`, fx: 'torch', x: x + Math.cos(angle) * 6, z: z + Math.sin(angle) * 6, height: 1.6, when: 'night' }
	}),
	{ id: 6, name: 'smoke', fx: 'chimney', x: x - 7, z: z + 5, height: 2.5 },
	{ id: 7, name: 'mist', fx: 'mist', x: x + 8, z: z + 8, params: { radius: 5 } },
	{ id: 8, name: 'portal', fx: 'portal', x: x + 7, z: z - 6, params: { size: 0.9 } },
	{ id: 9, name: 'wisp', fx: 'glow', x: x - 6, z: z - 5, height: 1.4, params: { color: '#7fe0ff' }, when: 'night' },
	{ id: 10, name: 'wisp 2', fx: 'glow', x: x - 8, z: z - 2, height: 2, params: { color: '#b48cff', size: 0.7 }, when: 'night' },
	{ id: 11, name: 'sparkle', fx: 'sparkle', x: x - 6, z: z - 5, params: { color: '#a8e6ff' } },
	{ id: 12, name: 'embers', fx: 'embers', x: x + 3.5, z: z + 6.5, params: { radius: 1 } }
]

/** The map's own lights besides what the effects bring: a cold one over the runes, always on */
const LIGHTS: MapLightSource[] = [
	{ id: 1, name: 'rune light', x: x - 6, z: z - 5, height: 2, color: [0.45, 0.75, 1], intensity: 1.4, range: 7, when: 'always' }
]

/** The marks on the ground: runes that glow, a scorch round the fire, cracks, cart ruts */
const DECALS: MapDecal[] = [
	{ id: 1, look: 'scorch', x, z, size: 3.4 },
	{ id: 2, look: 'rune', x: x - 6, z: z - 5, size: 3.5 },
	{ id: 3, look: 'glyph', x: x + 7, z: z - 6, size: 4.2, tint: [0.75, 0.5, 1] },
	{ id: 4, look: 'crack', x: x + 5, z: z + 3, size: 3, facing: 0.6 },
	{ id: 5, look: 'ruts', x: x - 3, z: z + 7, size: 4, facing: 1.2 },
	{ id: 6, look: 'blood', x: x + 2.5, z: z - 3.2, size: 1.2, fade: 0.3 }
]

/** The night the example opens on (the game's look named `night`, `src/view.ts`), and the day turned to */
const NIGHT: Partial<MapEnvironment> = {
	sky: [0.05, 0.07, 0.14],
	light: { sunUp: 35, sunAround: 200, sunColor: [0.55, 0.65, 1], sun: 0.35, ambient: 0.25, ambientColor: [0.35, 0.4, 0.7] },
	fog: { start: 40, end: 160 }
}
const DAY: Partial<MapEnvironment> = {
	sky: [0.55, 0.72, 0.95],
	light: { sunUp: 50, sunAround: 210, sun: 1.1, ambient: 0.6, sunColor: [1, 0.97, 0.9], ambientColor: [0.85, 0.9, 1] },
	fog: { start: 80, end: 260 }
}

/** The fire's size, through what plays of it on the map */
const fire = (client: GameClientApi, size: number) => client.mapFx?.named('campfire')?.set({ size })

export const mapLook: ExampleLook = {
	controls: [
		toggle(
			'Day',
			false,
			(client, on) => client.setEnvironment(on ? DAY : NIGHT, { over: 1.5 }),
			'Day or night, over a second and a half: the torches and wisps play by night alone (`when: night`)'
		),
		slider(
			'Fire',
			{ min: 0.2, max: 2.5, step: 0.05, value: 0.9 },
			(client, size) => fire(client, size),
			"How big the campfire burns: the map's effect changed while it plays (`client.mapFx.named('campfire').set`)"
		),
		toggle(
			'Torches',
			true,
			(client, on) => client.setEnvironment({ fx: FX.map((each) => (each.fx === 'torch' ? { ...each, on } : each)) }),
			'Puts the torches round the camp out or lights them again (`on: false` on the map effect)'
		),
		toggle(
			'Marks on the ground',
			true,
			(client, on) => client.setEnvironment({ decals: on ? DECALS : [] }),
			'The marks painted on the ground round the camp: a scorch, runes, a crack, ruts and blood (`decals`)'
		)
	],
	ready: (client) => {
		client.setEnvironment({ fx: FX, lights: LIGHTS, decals: DECALS })
		aim(client, { x: x - 0.5, z: z - 0.5 }, 24, 0.68)
	}
}
