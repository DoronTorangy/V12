/** How a thing of the scenery comes down: cut into pieces of itself, each let go of in its time, all of it gone in the end */
import type { MapDoodad, SceneryFall } from '@v12-engine/engine'
import type { Renderer } from '@v12-engine/render'
import { expect, it } from 'vitest'
import { FALL_TIME, FallingScenery, letGoAt, soupOf } from '../src/lite/scenery/falls'
import type { DrawnModel, DrawnPiece } from '../src/lite/scenery/models'

const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]

/** A wall `wide` across and `high` up, of two triangles */
function wall(wide: number, high: number): DrawnPiece {
	return {
		look: { material: () => ({}) },
		positions: new Float32Array([0, 0, 0, wide, 0, 0, wide, high, 0, 0, high, 0]),
		normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]),
		uvs: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
		indices: new Uint32Array([0, 1, 2, 0, 2, 3])
	} as unknown as DrawnPiece
}

const model = { pieces: [wall(4, 6)], size: [4, 6, 1] } as unknown as DrawnModel
const doodad: MapDoodad = { id: 1, model: 'tower', x: 10, z: 10, yaw: 0, scale: [1, 1, 1] }

/** A renderer that counts what it holds, and keeps where each batch is */
function counting() {
	const live = new Set<object>()
	const made: Float32Array[] = []
	const one = () => {
		const it = { touch: () => {}, dispose: () => live.delete(it) }
		live.add(it)
		return it
	}
	const renderer = {
		geometry: one,
		batch: (_geometry: object, _material: object, matrices: Float32Array) => {
			made.push(matrices)
			return one()
		}
	} as unknown as Renderer
	return { renderer, live, made }
}

it('cuts long walls before it breaks them, their pictures in place', () => {
	const soup = soupOf(wall(4, 6), IDENTITY)
	expect(soup.positions.length / 9).toBeGreaterThan(40)
	for (let i = 0; i < soup.positions.length / 3; i++) {
		expect(soup.uvs![i * 2]).toBeCloseTo(soup.positions[i * 3] / 4, 5)
		expect(soup.uvs![i * 2 + 1]).toBeCloseTo(soup.positions[i * 3 + 1] / 6, 5)
	}
})

it('lets the roof go before the walls, and the middle before the rest where it caves in', () => {
	expect(letGoAt('crumble', 1, 1, 0.5, 0.5)).toBeLessThan(letGoAt('crumble', 1, 0, 0.5, 0.5))
	expect(letGoAt('cave', 1, 0.5, 0, 0.5)).toBeLessThan(letGoAt('cave', 1, 0.5, 1, 0.5))
	expect(letGoAt('sink', 1, 0.5, 0, 0.5)).toBe(Infinity)
})

it.each(Object.keys(FALL_TIME) as SceneryFall[])('leaves nothing behind (%s)', (how) => {
	const { renderer, live, made } = counting()
	const falls = new FallingScenery(renderer, { heightAt: () => 0 })
	falls.fall(doodad, model, { how, to: { x: 20, z: 10 } })
	expect(made.length).toBe(how === 'sink' ? 1 : made.length)
	if (how !== 'sink') expect(made.length).toBeGreaterThan(10)
	for (let i = 0; i < 90; i++) falls.frame(1 / 30)
	// what topples lies on the side it was to fall to
	if (how === 'topple') expect(made.reduce((sum, matrix) => sum + matrix[12], 0) / made.length).toBeGreaterThan(13)
	for (let i = 0; i < 600; i++) falls.frame(1 / 30)
	expect(live.size).toBe(0)
	expect(falls.size).toBe(0)
})

it('goes down whole where there is no debris', () => {
	const { renderer, live, made } = counting()
	const falls = new FallingScenery(renderer, { heightAt: () => 0 })
	falls.most = 0
	falls.fall(doodad, model, { how: 'crumble' })
	expect(made.length).toBe(1)
	for (let i = 0; i < 200; i++) falls.frame(1 / 30)
	expect(live.size).toBe(0)
})
