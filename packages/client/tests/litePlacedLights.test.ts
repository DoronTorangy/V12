/**
 * Part of the lite twin of `placed.test.ts` (`ThingLights`; the rest: `litePlaced`, `liteSceneryLevelSource`,
 * `liteSceneryBatching`): a thing's lights kept as a set, on lite the scenery's (`SceneryView` with `lights`, the
 * world's lamps). Its lights follow the thing moved; as many asked again: the same lamps, changed in place; more or fewer:
 * made again; all taken away with the view.
 */
import type { MapDoodad } from '@v12-engine/engine'
import { createTestRenderer } from '@v12-engine/render/testing'
import { describe, expect, it } from 'vitest'
import type { LightDef } from '#client/client/lights'
import type { ModelLightDef } from '#client/client/looks'
import { SceneryView } from '#client/lite/scenery/SceneryView'

describe('a thing’s lights kept as a set (placed.test.ts: ThingLights)', () => {
	it('moves its lights with it, keeps as many as before changed in place; makes them again where more or fewer are wanted; takes them all away', () => {
		const made: { def: LightDef; gone: boolean }[] = []
		const lamps = {
			add(def: LightDef) {
				const light = { def: { ...def }, gone: false }
				made.push(light)
				return {
					def: light.def,
					set: (change: Partial<LightDef>) => Object.assign(light.def, change),
					dispose: () => void (light.gone = true)
				} as never
			}
		}
		let wanted: ModelLightDef[] = [{ offset: [1, 2, 3] }, { offset: [4, 5, 6], range: 9 }]
		const view = new SceneryView(
			createTestRenderer(),
			{ heightAt: () => 0 },
			{
				assets: { modelUrl: () => 'none.glb', levelsOf: () => undefined },
				lights: { lamps, of: () => wanted },
				log: { warn: () => undefined, info: () => undefined } as never
			}
		)
		const live = () => made.filter((light) => !light.gone)
		const lamp: MapDoodad = { id: 1, model: 'props/lamppost.glb', x: 0, z: 0, yaw: 0, scale: [1, 1, 1] }
		view.add(lamp)
		expect(live().map((light) => light.def.x)).toEqual([1, 4])
		// moved (the doodad put down again elsewhere): its lights with it
		view.add({ ...lamp, x: 9 })
		expect(live().map((light) => light.def.x)).toEqual([10, 13])
		const [first, second] = live()
		const count = made.length
		// as many asked again, changed: the same lamps, set in place
		wanted = [{ offset: [2, 2, 3] }, { offset: [4, 5, 6], range: 12 }]
		view.relight()
		expect(live()[0]).toBe(first)
		expect(live()[1]).toBe(second)
		expect(made).toHaveLength(count)
		expect(live().map((light) => [light.def.x, light.def.range])).toEqual([
			[11, undefined],
			[13, 12]
		])
		// fewer: made anew
		wanted = [{ offset: [7, 7, 7] }]
		view.relight()
		expect(live()).toHaveLength(1)
		expect(live()[0]).not.toBe(first)
		expect(live()[0].def.x).toBe(16)
		view.dispose()
		expect(live()).toHaveLength(0)
	})
})
