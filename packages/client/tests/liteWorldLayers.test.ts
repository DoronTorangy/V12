/**
 * The world's glow and see-through on the renderer (`lite/world/glow.ts`, `lite/world/seeThrough.ts`): the layer's
 * brightness and spread as the game and the map say by the hour, the night told the views that glow by it; what the
 * see-through is handed of the world: a unit where it is drawn and as tall as its box, a point in the view by the
 * renderer's planes, a building told how much of it to draw, a doodad not (the scenery has no faded copy)
 */
import type { Renderer } from '@v12-engine/render'
import { describe, expect, it } from 'vitest'
import type { GameState } from '#client/client/GameState'
import { LiteGlow } from '#client/lite/world/glow'
import { nightOf } from '#client/lite/world/lamps'
import { seeThroughHost } from '#client/lite/world/seeThrough'

const glowRenderer = () => ({ glow: { intensity: 1, kernel: 32, quality: 'high' as 'off' | 'low' | 'high' } }) as unknown as Renderer

describe('the world’s glow', () => {
	it('is as bright as the game’s look times the map’s, by day and by night, and as wide at either size', () => {
		const renderer = glowRenderer()
		const glow = new LiteGlow(renderer)
		glow.look = { strength: 2, night: 4, spread: 1.5 }
		glow.apply({ glow: { strength: 0.5 } })
		glow.frame(1)
		expect(renderer.glow.intensity).toBeCloseTo(1)
		expect(renderer.glow.kernel).toBe(48)
		glow.frame(0)
		expect(renderer.glow.intensity).toBeCloseTo(2)
		glow.quality = 'low'
		glow.frame(0)
		expect(renderer.glow.kernel).toBe(24)
	})

	it('tells the views how far into the night it is as it changes, in steps, and not again while it does not', () => {
		const glow = new LiteGlow(glowRenderer())
		let told = 0
		const view = {
			set night(night: number) {
				told++
				this.at = night
			},
			at: -1
		}
		glow.told.push(view)
		glow.frame(1)
		expect([told, view.at]).toEqual([1, 0])
		glow.frame(1)
		expect(told).toBe(1)
		glow.frame(0.3)
		expect(view.at).toBeCloseTo(nightOf(0.3), 1)
		expect(told).toBe(2)
		// the map's lamps come up later
		glow.apply({ lamps: { from: 0.9, full: 0.95 } })
		glow.frame(0.3)
		expect(view.at).toBe(0)
	})
})

describe('what the world hands the see-through', () => {
	const unit = { id: 1, owner: 1, isUnit: true, isBuilding: false, isResource: false, hidden: false, inSight: true, pos: { x: 5, z: 5 }, def: { radius: 0.6 } }
	const made = () => {
		const shown: [number, number][] = []
		// a view looking along +z from z = 0: its only plane keeps what is ahead
		const renderer = { camera: { position: [1, 2, 3] }, viewPlanes: new Float32Array([0, 0, 1, 0]) } as unknown as Renderer
		const state = { entities: new Map([[1, unit]]), isFriend: () => true } as unknown as GameState
		const terrain = { heightAt: () => 0.5 } as never
		const host = seeThroughHost(
			renderer,
			state,
			terrain,
			{
				placeOf: (id) => (id === 1 ? { x: 5.5, y: 0.5, z: 5.2, visible: true } : undefined),
				boxOf: (id) => (id === 1 ? { min: [5, 0.5, 4.7], max: [6, 2.3, 5.7] } : id === 2 ? { min: [0, 0, 0], max: [3, 5, 4] } : undefined),
				seeThrough: (id, share) => shown.push([id, share])
			},
			() => new Set([1])
		)
		return { host, shown }
	}

	it('places a unit where it is drawn, its feet the bottom of its box and as tall as it', () => {
		const { host } = made()
		const out = host.place(unit as never, { x: 0, y: 0, z: 0, height: 0, radius: 0 })
		expect(out).toMatchObject({ x: 5.5, z: 5.2, y: 0.5, radius: 0.6 })
		expect(out.height).toBeCloseTo(1.8)
		expect(host.eye()).toEqual({ x: 1, y: 2, z: 3 })
		expect(host.selected().has(1)).toBe(true)
	})

	it('has a point in the view by the renderer’s planes, with some slack', () => {
		const { host } = made()
		expect(host.inView(0, 0, 10)).toBe(true)
		expect(host.inView(0, 0, -1)).toBe(true)
		expect(host.inView(0, 0, -10)).toBe(false)
	})

	it('sizes a building by its box, and tells a building how much of it to draw but not a doodad', () => {
		const { host, shown } = made()
		expect(host.size({ id: 2 } as never)).toEqual({ radius: 2.5, top: 5 })
		expect(host.size({ id: 3 } as never)).toBeUndefined()
		host.show({ kind: 'building', id: 2 } as never, 0.3)
		host.show({ kind: 'doodad', id: 2 } as never, 0.3)
		expect(shown).toEqual([[2, 0.3]])
	})
})
