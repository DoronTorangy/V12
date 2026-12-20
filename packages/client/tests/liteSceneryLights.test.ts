/**
 * The lite twin of `sceneryLights.test.ts`: the lights scenery gives on the renderer of our own (`SceneryView` with
 * `lights`, what each gives by the world's `sceneryLightsOf`): every doodad of a model the game says gives light,
 * placed by the model's own units, turned, stretched and lifted with the doodad; decided for each one
 * (`sceneryLights`); a doodad's own over its model's; moved and taken away with it. The models need not load.
 */
import type { MapDoodad } from '@v12-engine/engine'
import { createTestRenderer } from '@v12-engine/render/testing'
import { describe, expect, it } from 'vitest'
import type { LightDef } from '#client/client/lights'
import type { ModelLightDef } from '#client/client/looks'
import type { GameView } from '#client/client/view'
import { SceneryView } from '#client/lite/scenery/SceneryView'
import { sceneryLightsOf } from '#client/lite/world/sceneryLights'

/** The scenery on ground 2 high, its lights kept as the world's lamps would (their defs, live) */
function world(view: Pick<GameView, 'ground'>) {
	const live: { def: LightDef; gone: boolean }[] = []
	const lamps = {
		add(def: LightDef) {
			const light = { def: { ...def }, gone: false }
			live.push(light)
			return { def: light.def, set: (change: Partial<LightDef>) => Object.assign(light.def, change), dispose: () => void (light.gone = true) } as never
		}
	}
	// (models that never load: the lights do not wait for them)
	const doodads = new SceneryView(createTestRenderer(), { heightAt: () => 2 }, {
		assets: { modelUrl: () => 'none.glb', levelsOf: () => undefined },
		lights: { lamps, of: sceneryLightsOf(view) },
		log: { warn: () => undefined, info: () => undefined } as never
	})
	return { doodads, lights: () => live.filter((light) => !light.gone).map((light) => light.def) }
}

const lamp = (id: number, change: Partial<MapDoodad> = {}): MapDoodad => ({ id, model: 'props/lamppost.glb', x: 10, z: 20, yaw: 0, scale: [1, 1, 1], ...change })
const LANTERN = { name: 'lantern', offset: [1, 3, 0] as [number, number, number], range: 9 }
const lit = (more: Partial<NonNullable<GameView['ground']>> = {}) => ({ ground: { scenery: { 'props/lamppost.glb': { lights: [LANTERN] } }, ...more } }) as never

describe('scenery lights (sceneryLights.test.ts)', () => {
	it('lights every doodad of a model at its offset, turned, stretched and lifted with it', () => {
		const { doodads, lights } = world(lit())
		doodads.add(lamp(1))
		doodads.add(lamp(2, { yaw: Math.PI / 2, scale: [2, 2, 2], y: 1 }))
		doodads.add({ ...lamp(3), model: 'nature/rock.glb' })
		const [first, second] = lights()
		expect(lights()).toHaveLength(2)
		expect([first.x, first.y, first.z]).toEqual([11, 5, 20])
		// twice as big, a quarter turn round y (x to -z), 1 higher on the ground's 2
		const turned = { x: 10, y: 9, z: 18 }
		expect(second.x).toBeCloseTo(turned.x)
		expect(second.y).toBeCloseTo(turned.y)
		expect(second.z).toBeCloseTo(turned.z)
		expect(second.range).toBe(9)
		doodads.dispose()
		expect(lights()).toHaveLength(0)
	})

	it('follows a doodad moved, and goes with it', () => {
		const { doodads, lights } = world(lit())
		doodads.add(lamp(1))
		doodads.add(lamp(1, { x: 30 }))
		expect(lights().map((def) => def.x)).toEqual([31])
		doodads.remove(1)
		expect(lights()).toHaveLength(0)
	})

	it('is decided for each doodad by the game: another colour by name, none for one put out', () => {
		const { doodads, lights } = world(
			lit({
				sceneryLights: (doodad: MapDoodad, declared: readonly ModelLightDef[]) =>
					doodad.name === 'out' ? [] : doodad.name === 'blue' ? declared.map((light) => ({ ...light, color: [0.4, 0.6, 1] as [number, number, number] })) : undefined
			})
		)
		doodads.add(lamp(1, { name: 'out' }))
		doodads.add(lamp(2, { name: 'blue' }))
		doodads.add(lamp(3))
		expect(lights().map((def) => def.color)).toEqual([[0.4, 0.6, 1], undefined])
	})

	it("lays a doodad's own over its model's lights: put out, another colour, between hours", () => {
		const { doodads, lights } = world(lit())
		doodads.add(lamp(1, { light: { on: false } }))
		doodads.add(lamp(2, { light: { color: [0.4, 0.6, 1], range: 12, when: { from: 18, to: 2 } } }))
		const [out, blue] = lights()
		expect(out.on).toBe(false)
		expect([blue.color, blue.range, blue.name]).toEqual([[0.4, 0.6, 1], 12, 'lantern'])
		expect(typeof blue.when).toBe('function')
	})
})
