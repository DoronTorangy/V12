/**
 * The groups of a look of grass in a map or a game's file (`readMapBushes`): read as they are, each field checked, a
 * wrong one refused with a message that names it
 */
import { describe, expect, it } from 'vitest'
import { readMapBushes } from '#client/client/maps/mapBushes'

describe('a look of grass as data', () => {
	it('reads its shape, sizes, turning, colours, placing, seed, patches, light and levels', () => {
		const look = {
			shape: { kind: 'blade', blades: 4, width: 0.05, taper: 0.8, curve: 0.4, droop: 0.2, spread: 0.1, segments: [4, 2, 1] },
			sizes: { each: [1.4, 0.6], width: [0.8, 1.2], noise: { scale: 10, amount: 0.3 }, edge: { cells: 2, to: 0.4 } },
			rotation: { yaw: [0, 90], faceWind: 0.5, lean: 15, leanTo: 'wind', upright: false },
			colors: {
				foot: [0.1, 0.3, 0.1],
				tip: [0.5, 0.7, 0.2],
				stops: [{ at: 0.5, color: [0.3, 0.5, 0.1] }],
				vary: 0.2,
				hue: 0.05,
				saturation: 0.1,
				patches: { amount: 0.5, to: [0.7, 0.6, 0.3] },
				ground: 0.3,
				dry: { to: [0.7, 0.6, 0.3], amount: 0.2 },
				tint: [1, 0.9, 0.9]
			},
			placing: {
				clump: { amount: 0.5 },
				edge: { cells: 3, to: 0 },
				jitter: 0.5,
				slope: [0, 35],
				tiles: ['grass'],
				notTiles: ['road'],
				keepOff: { water: false, roads: true }
			},
			seed: 12,
			noise: 6,
			light: { shadows: true, normals: 'true', translucency: 0.4, specular: 0.1, footFade: 0.2 },
			levels: { mid: 40, far: 80, cull: 120, midKeeps: 0.5, farKeeps: 0.2, fade: 6 }
		}
		const read = readMapBushes(look, 'bush')
		// as given, the sizes' pair in order
		expect(read).toEqual({ ...look, sizes: { ...look.sizes, each: [0.6, 1.4] } })
	})

	it('takes what a style draws and whether its models cast shadows, a style of models among grass', () => {
		const look = {
			density: 3,
			shadow: 'near',
			styles: { 2: { draw: 'models', models: [{ src: 'forest/bush_common.glb', weight: 2 }], density: 0.7, shadow: true }, 3: { draw: 'grass' } }
		}
		expect(readMapBushes(look, 'bush')).toEqual(look)
		expect(readMapBushes({ shadow: false }, 'bush')).toEqual({ shadow: false })
	})

	it('takes how it burns (`fire`), the layer’s and a style’s, or false for none of it', () => {
		const fire = {
			flames: 'burning-ground',
			smoke: false,
			embers: 'embers',
			light: { color: [1, 0.6, 0.2], range: 10, intensity: 2 },
			color: [1, 0.5, 0.1],
			bright: 1.3,
			smoky: 0.5,
			scorch: 0.6,
			sound: 'fire-loop',
			catches: false
		}
		expect(readMapBushes({ fire, styles: { 2: { fire: { smoky: 2, light: false, scorch: false } } } }, 'bush')).toEqual({
			fire,
			styles: { 2: { fire: { smoky: 2, light: false, scorch: false } } }
		})
		expect(readMapBushes({ fire: false }, 'bush')).toEqual({ fire: false })
		expect(() => readMapBushes({ fire: { flames: 3 } }, 'bush')).toThrow('bush.fire (or false).flames is a name, or false for none')
		expect(() => readMapBushes({ fire: { bright: 9 } }, 'bush')).toThrow('bush.fire (or false).bright is a number from 0 to 4')
		expect(() => readMapBushes({ fire: { light: { range: -1 } } }, 'bush')).toThrow(/bush\.fire \(or false\)\.light \(or true, false\)\.range/)
		expect(() => readMapBushes({ fire: { scorch: 2 } }, 'bush')).toThrow('bush.fire (or false).scorch (or false) is a number from 0 to 1')
		expect(() => readMapBushes({ fire: { ash: 1 } }, 'bush')).toThrow(/bush\.fire \(or false\)\.ash: not a field of it/)
		expect(() => readMapBushes({ fire: true }, 'bush')).toThrow(/bush\.fire \(or false\) is \{ flames, smoke/)
	})

	it('refuses a field that is not of its group, or not of its kind, naming it', () => {
		expect(() => readMapBushes({ shape: { kind: 'star' } }, 'bush')).toThrow('bush.shape.kind is tuft, blade, cross, mesh')
		expect(() => readMapBushes({ shape: { blades: 2.5 } }, 'bush')).toThrow('bush.shape.blades is a whole number from 1 to 16')
		expect(() => readMapBushes({ sizes: { big: 2 } }, 'bush')).toThrow(/bush\.sizes\.big: not a field of it/)
		expect(() => readMapBushes({ colors: { tip: [2, 0, 0] } }, 'bush')).toThrow('bush.colors.tip[0] is a number from 0 to 1')
		expect(() => readMapBushes({ colors: { patches: { amount: 0.5 } } }, 'bush')).toThrow('bush.colors.patches.to is wanted')
		expect(() => readMapBushes({ placing: { tiles: 'grass' } }, 'bush')).toThrow("bush.placing.tiles is a list of tiles' ids")
		expect(() => readMapBushes({ rotation: { leanTo: 'up' } }, 'bush')).toThrow(/bush\.rotation\.leanTo/)
		expect(() => readMapBushes({ shape: { texture: '../secret.png' } }, 'bush')).toThrow(/bush\.shape\.texture is a file of the game's/)
		expect(() => readMapBushes({ light: { normals: 'down' } }, 'bush')).toThrow('bush.light.normals is up, true')
		expect(() => readMapBushes({ levels: { midKeeps: 2 } }, 'bush')).toThrow('bush.levels.midKeeps is a number from 0 to 1')
		expect(() => readMapBushes({ draw: 'trees' }, 'bush')).toThrow('bush.draw is grass, models')
		expect(() => readMapBushes({ shadow: 'far' }, 'bush')).toThrow("bush.shadow (or 'near') is true or false")
		// the ruined group is read since GR12 (foliageRuin.test.ts), walked since GR11
		expect(readMapBushes({ walked: { flatten: 0.5, recover: 0, trail: false, wobble: 1.5 } }, 'bush')).toEqual({
			walked: { flatten: 0.5, recover: 0, trail: false, wobble: 1.5 }
		})
		expect(() => readMapBushes({ walked: { flatten: 2 } }, 'bush')).toThrow('bush.walked.flatten is a number from 0 to 1')
		expect(() => readMapBushes({ walked: { lie: 1 } }, 'bush')).toThrow(/bush\.walked\.lie: not a field of it/)
	})
})
