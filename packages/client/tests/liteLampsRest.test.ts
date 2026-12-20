/**
 * Part of the lite twin of `mapLights.test.ts` (with `liteWorld`'s lamps up at night and taken away): the lights of a
 * world on the renderer's lamps (`lite/world/lamps.ts`, `WorldLamps`, `MapLamps`). On as a function of the hour says;
 * as the map's lamps say (brighter or dimmer, up earlier or later); flickering within what it says; none lit where
 * they are switched off, each as it was once back on; a map's lights over the ground, one of the same id changed in
 * place, what the map no longer has taken away, standing again where the ground changed alone and only where it is
 * higher or lower; on between the hours a map says, over midnight too.
 *
 * Obsolete on lite: the nearest few drawn where Babylon cannot draw them together, of those in view (a light per mesh
 * pass, `clustered` false), and lights made ahead and kept (`reserve`, `made`): the renderer bins every lamp by tiles
 * of the screen and lights the nearest 256 along the view, and a lamp is a record of its store, nothing made ahead.
 *
 * The lights' quality (`client.lights.quality`: `WorldLamps.quality`): none lit at off; at low none flickers and at
 * most the game's cap of them lit, by their priority, then the nearest to what the camera looks at. A light riding a
 * unit (the client's `LightDef.follow` on a node of its model: a torch in its hand) is a light its model carries,
 * on the point it names, moving and turning with it (`UnitsView` `lamps`), out while unseen.
 */
import { LocalSession } from '@v12-engine/engine'
import { createTestRenderer } from '@v12-engine/render/testing'
import { describe, expect, it } from 'vitest'
import { GameState } from '#client/client/GameState'
import type { LightDef, LightHandle, LightWhen } from '#client/client/lights'
import type { ModelLightDef } from '#client/client/looks'
import type { UnitVisual } from '#client/lite/units/looks'
import { UnitsView } from '#client/lite/units/UnitsView'
import { MapLamps, mapLightWhen, WorldLamps } from '#client/lite/world/lamps'
import { PLAYER, testWorld } from './helpers'
import { keptRenderer } from './liteUnitsStage'

type Made = {
	on: boolean
	intensity: number
	removed: boolean
	position: number[]
	colour: number[]
	range: number
	direction?: number[]
	remove(): void
}

function world() {
	const made: Made[] = []
	const lamps = new WorldLamps({
		add: ({ position }: { position: number[] }) => {
			const lamp: Made = {
				on: true,
				intensity: 1,
				removed: false,
				position: [...position],
				colour: [0, 0, 0],
				range: 0,
				remove: () => (lamp.removed = true)
			}
			made.push(lamp)
			return lamp as never
		}
	} as never)
	const lit = () => made.filter((lamp) => !lamp.removed && lamp.on)
	return { lamps, made, lit }
}

describe('the lamps of a world (mapLights.test.ts: WorldLights)', () => {
	it('are on as a function of the hour says', () => {
		const { lamps, made } = world()
		const lamp = lamps.add({ x: 0, y: 2, z: 0, intensity: 2 })
		lamp.set({ when: ({ hour }) => (hour !== undefined && hour >= 20 ? 1 : 0) })
		lamps.frame(0, 1, 12)
		expect(made[0].on).toBe(false)
		lamps.frame(0, 1, 21)
		expect(made[0].on).toBe(true)
		expect(made[0].intensity).toBeCloseTo(2)
	})

	it("go as the map's lamps say: brighter or dimmer, up earlier or later", () => {
		const { lamps, made } = world()
		lamps.add({ x: 0, y: 2, z: 0, intensity: 2 })
		lamps.lamps = { brightness: 0.5 }
		lamps.frame(0, 0)
		expect(made[0].intensity).toBeCloseTo(1)
		lamps.lamps = { from: 0, full: 0.5 }
		lamps.frame(0, 0.5)
		expect(made[0].intensity).toBeCloseTo(2)
		lamps.lamps = { from: 0.6, full: 0.9 }
		lamps.frame(0, 0.5)
		expect(made[0].on).toBe(false)
	})

	it('flicker within what they say', () => {
		const { lamps, made } = world()
		lamps.add({ x: 0, y: 2, z: 0, intensity: 1, flicker: 0.4, when: 'always' })
		const seen: number[] = []
		for (let i = 0; i < 60; i++) {
			lamps.frame(1 / 30, 1)
			seen.push(made[0].intensity)
		}
		expect(Math.min(...seen)).toBeGreaterThanOrEqual(0.6 - 1e-6)
		expect(Math.max(...seen)).toBeLessThanOrEqual(1 + 1e-6)
		expect(Math.max(...seen) - Math.min(...seen)).toBeGreaterThan(0.05)
	})

	it('are none lit where they are switched off, every one kept and lit as it was once back on', () => {
		const { lamps, lit } = world()
		for (const x of [0, 5, 40]) lamps.add({ x, y: 2, z: 0, when: 'always' })
		lamps.frame(0, 1)
		expect(lit()).toHaveLength(3)
		lamps.enabled = false
		lamps.frame(0, 1)
		expect(lit()).toHaveLength(0)
		expect(lamps.count).toBe(3)
		lamps.enabled = true
		lamps.frame(0, 1)
		expect(lit()).toHaveLength(3)
	})
})

describe('the lights’ quality (mapLights.test.ts: WorldLights.quality)', () => {
	it('lights none at off; at low none flickers, and no more than the cap, by priority then the nearest to the camera’s target', () => {
		const { lamps, made, lit } = world()
		for (const x of [0, 5, 40, 60]) lamps.add({ x, y: 2, z: 0, when: 'always', flicker: 0.4 })
		lamps.add({ x: 90, y: 2, z: 0, when: 'always', priority: 1 })
		lamps.frame(0, 1)
		expect(lit()).toHaveLength(5)
		lamps.quality = 'off'
		lamps.frame(0, 1)
		expect(lit()).toHaveLength(0)
		// low: two at most, the one that says it goes first, then the nearest to what the camera looks at
		lamps.quality = 'low'
		lamps.most = 2
		lamps.target = () => ({ x: 42, y: 0, z: 0 })
		lamps.frame(0, 1)
		expect(lit().map((lamp) => lamp.position[0]).sort((a, b) => a - b)).toEqual([40, 90])
		// steady: no flicker at low
		const seen = new Set<number>()
		for (let i = 0; i < 30; i++) {
			lamps.frame(1 / 30, 1)
			seen.add(made[2].intensity)
		}
		expect([...seen]).toEqual([1])
		// high again: all of them, flickering
		lamps.quality = 'high'
		lamps.frame(1 / 30, 1)
		expect(lit()).toHaveLength(5)
	})
})

describe('a light riding a unit (mapLights.test.ts: LightDef.follow, a torch in its hand)', () => {
	it('is lit on the point of the model it names, moved with the unit, out while it is unseen and when it goes', async () => {
		keptRenderer()
		const world = await testWorld()
		const session = new LocalSession(world, PLAYER)
		const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
		state.apply(session.snapshot())
		const renderer = createTestRenderer()
		Object.assign(renderer.camera, { position: [24, 8, 16], target: [24, 0, 24] })
		const added: { def: LightDef; gone: boolean }[] = []
		const lamps = {
			add: (def: LightDef): LightHandle => {
				const made = { def: { ...def }, gone: false }
				added.push(made)
				return { get def() { return made.def }, set: (change) => void Object.assign(made.def, change), dispose: () => void (made.gone = true) }
			}
		}
		const torch: ModelLightDef = { name: 'torch', at: 'handslot.r', offset: [0, 0.35, 0], color: [1, 0.7, 0.4], range: 6 }
		const feet: ModelLightDef = { name: 'glow', offset: [0, 1, 0] }
		const visual: UnitVisual = { height: 1.8, shapes: [], model: { src: 'characters/knight.glb', scale: 0.7, lights: [torch, feet] } }
		const view = new UnitsView(renderer, { ground: session.terrain, state, visualOf: () => visual, assets: { modelUrl: (src) => src }, aspect: () => renderer.aspect, baked: false, lamps })
		const tick = (dt = 1 / 20) => {
			for (const taken of session.update(dt)) view.sync(state.apply(taken))
			view.frame(session.alpha, dt)
			renderer.frame(dt * 1000)
		}
		const knight = world.spawn('soldier', PLAYER, { x: 24, z: 24 })
		tick()
		await view.prepare([visual.model!])
		for (let i = 0; i < 4; i++) tick()
		const live = () => added.filter((each) => !each.gone)
		expect(live().map((each) => each.def.name)).toEqual(['torch', 'glow'])
		// the glow over its feet, by its offset in the model's units; the torch at its hand, up off the ground
		const [lit, glow] = live()
		expect(glow.def.x).toBeCloseTo(24, 0)
		expect(glow.def.y).toBeGreaterThan(0.3)
		const hand = view.point(knight.id, 'handslot.r')!
		expect(hand).toBeDefined()
		expect(lit.def.x).toBeCloseTo(hand.x, 1)
		expect(lit.def.y).toBeGreaterThan(hand.y)
		// moved with the unit: sent off, its torch where its hand is each frame
		session.send({ type: 'order', entities: [knight.id], order: { type: 'move', point: { x: 34, z: 24 } } })
		for (let i = 0; i < 20; i++) tick()
		const now = view.point(knight.id, 'handslot.r')!
		expect(view.drawn(knight.id)!.x).toBeGreaterThan(25)
		expect(lit.def.x).toBeCloseTo(now.x, 1)
		expect(lit.def.z).toBeCloseTo(now.z, 1)
		expect(live()).toHaveLength(2)
		// unseen: out; seen again: lit anew
		view.hide(knight.id, true)
		tick()
		expect(live()).toHaveLength(0)
		view.hide(knight.id, false)
		tick()
		expect(live()).toHaveLength(2)
		// the view let go of: out
		view.dispose()
		expect(live()).toHaveLength(0)
	})
})

describe('the lights a map stands (mapLights.test.ts: MapLights)', () => {
	it('are drawn over the ground, one of the same id changed in place, what the map no longer has taken away', () => {
		const { lamps, made } = world()
		let ground = 2
		const map = new MapLamps(lamps, () => ground)
		const lamp = { id: 1, name: 'gate', x: 10, z: 12, height: 3, range: 9 }
		map.set([lamp, { id: 2, x: 0, z: 0 }])
		expect([map.of(1)!.def.y, map.of(2)!.def.y]).toEqual([5, 3.5])
		expect(made[0].range).toBe(9)
		const handle = map.of(1)
		map.set([{ ...lamp, x: 20 }])
		expect(lamps.count).toBe(1)
		expect(map.of(1)).toBe(handle)
		expect(handle!.def.x).toBe(20)
		expect(made[0].position[0]).toBe(20)
		expect(made[1].removed).toBe(true)
		expect(lamps.named('gate')).toEqual([handle])
		ground = 5
		map.groundChanged()
		expect(handle!.def.y).toBe(8)
		map.dispose()
		expect(lamps.count).toBe(0)
	})

	it('stand again over the ground where it changed alone, and only where it is higher or lower', () => {
		const { lamps } = world()
		let raised = { x: 0, z: 0, width: 0, depth: 0 }
		const inside = (x: number, z: number) => x >= raised.x && x < raised.x + raised.width && z >= raised.z && z < raised.z + raised.depth
		const map = new MapLamps(lamps, (x, z) => (inside(x, z) ? 2 : 0))
		map.set(Array.from({ length: 400 }, (_, i) => ({ id: i + 1, x: (i % 20) * 12 + 0.5, z: Math.floor(i / 20) * 12 + 0.5 })))
		const near = map.of(1)!
		const far = map.of(400)!
		const counted = (handle: typeof near) => {
			let count = 0
			const was = handle.set.bind(handle)
			handle.set = (change) => {
				count++
				was(change)
			}
			return () => count
		}
		const nearSets = counted(near)
		const farSets = counted(far)
		raised = { x: 0, z: 0, width: 4, depth: 4 }
		map.groundChanged(raised)
		expect(near.def.y).toBe(3.5)
		expect(far.def.y).toBe(1.5)
		expect(farSets()).toBe(0)
		map.groundChanged(raised)
		expect(nearSets()).toBe(1)
		raised = { x: 0, z: 0, width: 240, depth: 240 }
		map.groundChanged()
		expect(far.def.y).toBe(3.5)
	})

	it('are on between the hours a map says, over midnight too', () => {
		const night = mapLightWhen({ from: 20, to: 6 }) as Exclude<LightWhen, string>
		const evening = mapLightWhen({ from: 18, to: 22 }) as Exclude<LightWhen, string>
		expect([19, 21, 3, 7].map((hour) => night({ hour, daylight: 1 }))).toEqual([0, 1, 1, 0])
		expect([17, 19, 23].map((hour) => evening({ hour, daylight: 1 }))).toEqual([0, 1, 0])
		expect(mapLightWhen('always')).toBe('always')
	})
})
