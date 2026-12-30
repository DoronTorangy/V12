/** What a sea is made of (`lite/water`): its swell, and the picture of its small waves */
import { describe, expect, it } from 'vitest'
import { RIPPLE_SIZE, ripplePicture } from '#client/lite/water/ripples'
import { Swell, SWELL_FLOATS, SWELL_TRAINS, swellWgsl } from '#client/lite/water/swell'

/** The surface over a field of places, and over some seconds */
function heights(swell: Swell, seconds = 20): number[] {
	const all: number[] = []
	for (let time = 0; time < seconds; time++) {
		swell.frame(1)
		for (let x = 0; x < 120; x += 7) for (let z = 0; z < 120; z += 7) all.push(swell.at(x, z).y)
	}
	return all
}

describe('a swell', () => {
	it('stands about as high as it is told, and is flat where it is told so', () => {
		const swell = new Swell()
		swell.set({ height: 1 })
		const all = heights(swell)
		const mean = Math.sqrt(all.reduce((sum, y) => sum + y * y, 0) / all.length)
		// (a sea's high waves stand four times its mean way from level)
		expect(mean * 4).toBeGreaterThan(0.7)
		expect(mean * 4).toBeLessThan(1.4)
		expect(Math.max(...all)).toBeLessThan(1.2)
		swell.set({ height: 0 })
		expect(Math.max(...heights(swell).map(Math.abs))).toBe(0)
	})

	it('never folds over itself, however sharp', () => {
		const swell = new Swell()
		swell.set({ height: 3, length: 12, sharp: 1 }, 90)
		swell.frame(3)
		// along the wind, places stay in their order
		let last = -Infinity
		for (let x = 0; x < 80; x += 0.1) {
			const here = x + swell.at(x, 0).x
			expect(here).toBeGreaterThan(last)
			last = here
		}
	})

	it('runs with the wind', () => {
		const swell = new Swell()
		// toward +x
		swell.set({ height: 1, spread: 0, speed: 1 }, 90)
		const line = () => Array.from({ length: 200 }, (_, i) => swell.at(i * 0.25, 0).y)
		const was = line()
		swell.frame(0.2)
		const now = line()
		const alike = (by: number) => was.slice(8, 192).reduce((sum, y, i) => sum + y * now[i + 8 + by], 0)
		expect(alike(3)).toBeGreaterThan(alike(-3))
	})

	it('says how high the water stands at a place of the map, whichever water that is', () => {
		const swell = new Swell()
		swell.set({ height: 1.2, length: 18 }, 40)
		swell.frame(5)
		const { x, y, z } = swell.at(30, 40)
		expect(swell.heightAt(30 + x, 40 + z)).toBeCloseTo(y, 1)
	})

	it('is handed to a shader whole', () => {
		const data = new Float32Array(SWELL_FLOATS + 8)
		const swell = new Swell()
		swell.set({ height: 1 })
		swell.write(data, 4)
		expect([...data.slice(0, 4), ...data.slice(-4)]).toEqual([0, 0, 0, 0, 0, 0, 0, 0])
		expect(Array.from({ length: SWELL_TRAINS }, (_, i) => data[4 + i * 8 + 2] > 0)).not.toContain(false)
		expect(swellWgsl('sea.swell')).toContain('sea.swell[i * 2]')
	})
})

describe('the picture of small waves', () => {
	const picture = ripplePicture()
	const at = (x: number, y: number, part: number) =>
		picture[(((y + RIPPLE_SIZE) % RIPPLE_SIZE) * RIPPLE_SIZE + ((x + RIPPLE_SIZE) % RIPPLE_SIZE)) * 4 + part]

	it('is level on the whole, and has foam and holes in it', () => {
		const mean = (part: number) => picture.reduce((sum, value, i) => (i % 4 === part ? sum + value : sum), 0) / RIPPLE_SIZE ** 2
		expect(mean(0)).toBeCloseTo(127.5, -0.5)
		expect(mean(1)).toBeCloseTo(127.5, -0.5)
		const lace = picture.filter((_, i) => i % 4 === 2)
		expect(lace.some((value) => value > 220)).toBe(true)
		expect(lace.some((value) => value < 20)).toBe(true)
	})

	it('goes on from its last column into its first', () => {
		for (const part of [0, 1, 2]) {
			const step = (x: number) =>
				Array.from({ length: RIPPLE_SIZE }, (_, y) => Math.abs(at(x, y, part) - at(x + 1, y, part))).reduce((sum, by) => sum + by, 0)
			const inside = (step(40) + step(90) + step(170)) / 3
			expect(step(RIPPLE_SIZE - 1)).toBeLessThan(inside * 1.8)
		}
	})

	it('is made once', () => expect(ripplePicture()).toBe(picture))
})

it('a blended batch has a velocity only where it is asked for', async () => {
	const { createTestRenderer } = await import('@v12-engine/render/testing')
	const renderer = createTestRenderer()
	const geometry = renderer.geometry({ positions: new Float32Array(9), indices: new Uint32Array([0, 1, 2]) })
	const kind = { name: 'sea', streams: [], copyFloats: () => 0, view: () => 'view', cascade: () => undefined, layer: () => 'velocity of the sea' }
	const material = renderer.kindMaterial(kind, { bindings: [], resources: {}, blend: true })
	const place = () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
	expect(renderer.batch(geometry, material, place(), 1, { moving: true }).previous).toBeUndefined()
	expect(renderer.batch(geometry, material, place(), 1, { velocity: true }).previous).toBeDefined()
	expect(await renderer.behind()).toBeDefined()
})
