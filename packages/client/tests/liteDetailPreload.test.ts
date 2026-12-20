/**
 * The lite twin of `preload.test.ts`: how far past the view what is there is said to be ready (`WorldDetail.preloadMargin`,
 * `DetailLook.preload`, `MapDetail.preload`) on lite's `client.detail`, the client's own `WorldDetail` by the renderer's
 * camera (`liteDetailCamera`): code's over the map's over the game's, none below nothing; let go of with the detail; and
 * a map's margin out of its range a problem of the map's.
 *
 * Obsolete on lite: what is within the margin drawn by Babylon's scene ahead of the camera, its frustum's planes grown
 * for the pick of what it draws and put back after (`withPreload`): Babylon makes a mesh's shaders and sends its
 * buffers the first time it draws it, so drawing ahead had it ready before it came into view. On the renderer a
 * material's pipelines are made as its batch is (`Renderer.prepare`, and `ready` the loading screen waits on) and a
 * geometry's buffers as it is made, whether it is in view or not: there is nothing a first draw does to do ahead, and
 * the renderer's culling is its view's alone (the lite `DetailCamera` grows nothing).
 */
import { checkMap, createMap, createRegistry, type Rules } from '@v12-engine/engine'
import { createTestRenderer } from '@v12-engine/render/testing'
import { describe, expect, it } from 'vitest'
import { LOOK_RULES } from '#client/client/maps/lookRules'
import { WorldDetail } from '#client/client/WorldDetail'
import { liteDetailCamera } from '#client/lite/client/detailCamera'

describe('what is past the view said to be ready (preload.test.ts)', () => {
	it('is code’s over the map’s over the game’s, and none below nothing', () => {
		const detail = new WorldDetail(liteDetailCamera(createTestRenderer()))
		expect(detail.preloadMargin).toBe(0)
		detail.look = { preload: 12 }
		expect(detail.preloadMargin).toBe(12)
		detail.map = { preload: 20 }
		expect(detail.preloadMargin).toBe(20)
		detail.preloadMargin = 4
		expect(detail.preloadMargin).toBe(4)
		detail.preloadMargin = undefined
		expect(detail.preloadMargin).toBe(20)
		detail.map = { preload: -3 }
		expect(detail.preloadMargin).toBe(0)
		detail.dispose()
	})

	it('grows nothing of the renderer’s view: its planes and what its pass keeps are as they were', () => {
		const renderer = createTestRenderer()
		const detail = new WorldDetail(liteDetailCamera(renderer))
		renderer.frame()
		const planes = Array.from(renderer.viewPlanes)
		detail.look = { preload: 40 }
		renderer.frame()
		expect(Array.from(renderer.viewPlanes)).toEqual(planes)
		detail.dispose()
	})

	it('a map’s margin out of its range is a problem', () => {
		const rules = (preload: number) => {
			const map = createMap({ width: 16, depth: 16 })
			map.environment = { detail: { preload } }
			return checkMap(map, createRegistry({ id: 'ahead', name: 'Ahead', units: [], abilities: [] } as Rules), LOOK_RULES).map(
				(problem) => problem.rule
			)
		}
		expect(rules(16)).not.toContain('detail-range')
		expect(rules(-1)).toContain('detail-range')
		expect(rules(500)).toContain('detail-range')
	})
})
