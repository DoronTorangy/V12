/**
 * The props lane (a cinematic's models of its own, by name): put down where its first item says, moved over an
 * item's seconds to a point or along a path of the map, facing the way it goes, worked out from the items at any
 * moment (a seek puts it where it would be), taken away by an item or as the cinematic ends. And a unit sent along a
 * path of the map by the units lane: its order to each point in turn, queued
 */
import { nullCinematicStage } from '#client/client/cinematic'
import { describe, expect, it } from 'vitest'
import { Cut, readCinematic } from '@v12-engine/client'
import type { Stage } from '#client/client/cinematic'
import { propAt, type PropsClip } from '#client/client/cinematics/lanes/props'

const ROAD = [
	{ x: 0, z: 0 },
	{ x: 10, z: 0 },
	{ x: 10, z: 10 }
]

function staged() {
	const placed: { model: unknown; at: { x: number; z: number }; spots: { x: number; z: number; facing?: number }[]; removed: boolean }[] = []
	const sent: unknown[] = []
	const stage = {
		...nullCinematicStage(),
		path: (name: string) => (name === 'road' ? ROAD : undefined),
		camera: { pose: () => ({ x: 0, z: 0, distance: 20, yaw: 0, pitch: 0.8 }), setPose: () => {}, shake: () => {} },
		where: () => ({ x: 4, z: 4 }),
		named: (name: string) => (name === 'scout' ? 5 : undefined),
		playClip: () => false,
		send: (command: unknown) => void sent.push(command),
		prop: async (model: unknown, at: { x: number; z: number }) => {
			const prop = { model, at, spots: [] as { x: number; z: number; facing?: number }[], removed: false }
			placed.push(prop)
			return {
				root: { position: { x: 0, y: 0, z: 0, set() {} }, rotation: { y: 0 } },
				play: () => true,
				place: (to: { x: number; z: number }, facing?: number) => void prop.spots.push({ x: to.x, z: to.z, facing }),
				remove: () => void (prop.removed = true)
			}
		}
	} as unknown as Stage
	const cut = new Cut(stage)
	const frames = async (seconds: number) => {
		for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
			cut.frame(1 / 60)
			await Promise.resolve()
		}
		for (let i = 0; i < 5; i++) await Promise.resolve()
	}
	return { cut, frames, placed, sent }
}

const places = { unit: () => ({ x: 4, z: 4 }), path: (name: string) => (name === 'road' ? ROAD : undefined) }

describe('where a prop is', () => {
	it('is where its first item puts it, moved straight to a point over an item, facing the way it goes', () => {
		const items: PropsClip[] = [
			{ at: 0, prop: 'cart', model: 'cart.glb', where: { x: 0, z: 0 } },
			{ at: 2, for: 2, prop: 'cart', to: { x: 0, z: 8 } }
		]
		expect(propAt(items, -1, places)).toBeUndefined()
		expect(propAt(items, 1, places)).toEqual({ x: 0, z: 0, facing: 0 })
		expect(propAt(items, 3, places)).toMatchObject({ x: 0, z: 4 })
		expect(propAt(items, 3, places)!.facing).toBeCloseTo(0, 5)
		expect(propAt(items, 9, places)).toMatchObject({ x: 0, z: 8 })
	})

	it('goes along a path of the map, or the part of it `along` says, facing the way it goes; a unit’s spot by its name', () => {
		const items: PropsClip[] = [
			{ at: 0, prop: 'cart', where: 'scout' },
			{ at: 1, for: 2, prop: 'cart', path: 'road' }
		]
		expect(propAt(items, 0.5, places)).toMatchObject({ x: 4, z: 4 })
		// half of 20 along the road: its corner
		expect(propAt(items, 2, places)).toMatchObject({ x: 10, z: 0 })
		expect(propAt(items, 2, places)!.facing).toBeCloseTo(Math.PI / 2, 5)
		expect(propAt(items, 3, places)).toMatchObject({ x: 10, z: 10 })
		const back = propAt([{ at: 0, for: 1, prop: 'cart', path: 'road', along: [1, 0.75] }], 1, places)!
		expect(back).toMatchObject({ x: 10, z: 5 })
	})

	it('is nowhere once an item takes it away', () => {
		const items: PropsClip[] = [
			{ at: 0, prop: 'cart', where: { x: 1, z: 1 } },
			{ at: 2, prop: 'cart', remove: true }
		]
		expect(propAt(items, 1, places)).toBeDefined()
		expect(propAt(items, 3, places)).toBeUndefined()
	})
})

describe('the props lane in a cinematic', () => {
	it('puts the prop down, moves it as the time goes, and takes it away as the cut ends', async () => {
		const { cut, frames, placed } = staged()
		const def = readCinematic({
			id: 'cart',
			length: 4,
			lanes: [
				{
					id: 'p',
					kind: 'props',
					items: [
						{ at: 0, prop: 'cart', model: 'cart.glb', where: { x: 0, z: 0 } },
						{ at: 1, for: 2, prop: 'cart', path: 'road' }
					]
				}
			]
		})
		const done = cut.play(def).catch(() => {})
		await frames(2.05)
		expect(placed).toHaveLength(1)
		expect(placed[0].model).toBe('cart.glb')
		const last = placed[0].spots.at(-1)!
		expect(last.x).toBeGreaterThan(9)
		expect(last.z).toBeLessThan(1)
		await frames(2.5)
		await done
		expect(placed[0].removed).toBe(false)
		cut.skip()
		expect(placed[0].removed).toBe(true)
	})

	it('refuses a move to a point and along a path at once', () => {
		expect(() =>
			readCinematic({ id: 'x', lanes: [{ id: 'p', kind: 'props', items: [{ at: 0, prop: 'c', to: { x: 1, z: 1 }, path: 'road' }] }] })
		).toThrow(/not both/)
	})
})

describe('clips by kind in the lanes (CN1)', () => {
	it('hands a kind to the prop and to the unit, which the model maps to its own clip', async () => {
		const played: unknown[][] = []
		const { cut, frames, placed } = staged()
		const stage = (cut as unknown as { stage: { playClip: (...args: unknown[]) => boolean; prop: (...args: unknown[]) => Promise<unknown> } }).stage
		stage.playClip = (...args) => (played.push(['unit', ...args]), true)
		const make = stage.prop
		stage.prop = async (...args) => {
			const prop = (await make(...args)) as { play: (...a: unknown[]) => boolean }
			prop.play = (...a) => (played.push(['prop', ...a]), true)
			return prop
		}
		void cut
			.play(
				readCinematic({
					id: 'k',
					length: 2,
					lanes: [
						{
							id: 'p',
							kind: 'props',
							items: [
								{ at: 0, prop: 'guard', model: 'guard.glb', where: { x: 0, z: 0 } },
								{ at: 1, prop: 'guard', clip: 'attack', loop: false }
							]
						},
						{ id: 'u', kind: 'units', items: [{ at: 0.5, unit: 'scout', clip: 'cast' }] }
					]
				})
			)
			.catch(() => {})
		await frames(1.2)
		expect(placed).toHaveLength(1)
		expect(played).toEqual([
			['unit', 5, 'cast', { loop: undefined, from: undefined }],
			['prop', 'attack', false, undefined]
		])
	})
})

describe('a unit sent along a path', () => {
	it('is ordered to each of its points in turn, the first at once and the rest queued', async () => {
		const { cut, frames, sent } = staged()
		void cut
			.play(readCinematic({ id: 'u', length: 1, lanes: [{ id: 'u', kind: 'units', items: [{ at: 0, unit: 'scout', path: 'road' }] }] }))
			.catch(() => {})
		await frames(0.1)
		expect(sent).toEqual([
			{ type: 'order', entities: [5], order: { type: 'move', point: { x: 0, z: 0 } } },
			{ type: 'order', entities: [5], order: { type: 'move', point: { x: 10, z: 0 } }, queue: true },
			{ type: 'order', entities: [5], order: { type: 'move', point: { x: 10, z: 10 } }, queue: true }
		])
	})
})
