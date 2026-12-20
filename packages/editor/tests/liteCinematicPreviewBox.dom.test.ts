/**
 * The lite twin of `cinematicPreviewBox.dom.test.ts`: the preview's dialog box on the editor on the renderer of our own
 * (the lite client's screen and transitions on the test renderer, a stand-in for the scene): every case of the old file,
 * its setup alone changed
 */
import { describe, expect, it, vi } from 'vitest'
import { createTestRenderer } from '@v12-engine/render/testing'
import { createScreenStages, LiteScreenPass, LiteTransitionPass, ViewTimers } from '#editor/lite/client'
import { BUILT_IN_LANES, type CameraPose, type CinematicPose, EaseRegistry, LaneRegistry, readCinematic } from '@v12-engine/client'
import { GameState } from '@v12-engine/client/common'
import { createRegistry, MAP_NEUTRAL, type Rules } from '@v12-engine/engine'
import { fixtureGame } from '@v12-engine/engine/testing'
import { CinematicPreview, type CinematicPreviewHost } from '#editor/editor/cinematicPreview'

const game: Rules = fixtureGame()
const registry = createRegistry(game)
const pose = (x: number): CameraPose => ({ x, z: 0, distance: 20, yaw: 0, pitch: 0.8 })

/**
 * The editor's stage on the renderer of our own as far as the preview asks of it: the lite client's screen and
 * transitions on the renderer's stages (`lite/index.ts`' `cinematicPasses`, on the test renderer), what is not there
 * said
 */
function liteStage() {
	const renderer = createTestRenderer()
	const canvas = { width: 160, height: 90, clientWidth: 160, clientHeight: 90 }
	const size = () => ({ ...canvas })
	return {
		notYet: () => undefined,
		cinematicPasses(_timers: unknown, heightAt: (x: number, z: number) => number) {
			const timers = new ViewTimers()
			renderer.onFrame((deltaMs) => timers.update(Math.min(deltaMs / 1000, 0.1)))
			const stages = (renderer.post.settings.screen ??= createScreenStages())
			const screen = new LiteScreenPass({ stages, size, picture: (source) => renderer.picture(source) }, timers)
			const transitions = new LiteTransitionPass(
				{
					stages,
					settings: () => renderer.post.settings,
					view: (viewOptions) => renderer.view(viewOptions),
					planes: () => ({ near: renderer.camera.near, far: renderer.camera.far }),
					size,
					project: () => undefined
				},
				heightAt
			)
			return { screen: screen as never, transitions: transitions as never }
		}
	}
}

/** An editor of plain data, as much of it as the preview reaches with no world: its camera, its drawing, its map */
function editorOf() {
	let at: CinematicPose = pose(0)
	const state = new GameState(registry, MAP_NEUTRAL, -1)
	const kit = {
		timers: { tween: () => 0, after: () => 0, cancel: () => {}, update: () => {} },
		playClip: () => true,
		releaseClip: () => {},
		hide: () => {},
		tint: () => {},
		ink: () => {},
		flash: () => {},
		fx: { play: () => undefined },
		onMark: () => () => {},
		swing: () => undefined
	}
	const host = {
		// (the editor on the renderer of our own: a stand-in for the scene, the stage's screen and transitions)
		scene: { animationTimeScale: 1 },
		stage: liteStage(),
		camera: { held: false, camera: null, pose: () => at, setPose: (next: CinematicPose) => void (at = next), easeTo: vi.fn() },
		drawing: { renderer: { kit }, state, worldShown: false, showWorld() {}, showSnapshot() {}, setAlpha() {} },
		map: { cameras: [], paths: [], players: [{ id: 1 }], objects: [] },
		doc: { version: 1, terrain: { heightAt: () => 0 } },
		options: { rules: game, view: { units: { looks: {} } } },
		data: { asData: () => ({}) },
		pack: {},
		view: { cinematics: { speakers: { hero: { name: 'Aldric' } } }, units: { looks: {} } },
		assets: { textureUrl: (path: string) => path },
		registry,
		keys: { key: () => 'Enter' },
		say: () => {},
		redraw: () => {}
	} as unknown as CinematicPreviewHost
	return new CinematicPreview(host, { lanes: () => new LaneRegistry(BUILT_IN_LANES), eases: () => new EaseRegistry() })
}

const def = readCinematic({
	id: 'td.line',
	lanes: [{ id: 'dialog', kind: 'dialog', items: [{ at: 1, for: 2, speaker: 'hero', text: 'Hold the line.' }] }],
	length: 4
})

describe('(cinematicPreviewBox.dom.test.ts, lite) the preview’s dialog box over the editor’s view', () => {
	it('shows the line scrubbed into, at the HUD’s scale of 1', async () => {
		const preview = editorOf()
		const scene = document.createElement('div')
		document.body.append(scene)
		const unmount = preview.mount(scene)
		preview.show(def, 0)
		await preview.settled()
		expect(() => preview.seek(2)).not.toThrow()
		await Promise.resolve()
		expect(scene.textContent).toContain('Hold the line.')
		expect(scene.textContent).toContain('Aldric')
		unmount()
		preview.dispose()
		scene.remove()
	})

	it('is taken off as a line shows (what draws it failed) with no error of the lane’s, and the line goes with it', async () => {
		const preview = editorOf()
		preview.show(def, 0)
		await preview.settled()
		// what the panel's error boundary does as the box fails on the line: the preview taken off, then and there
		const show = preview.ui.setLine.bind(preview.ui)
		let once = true
		preview.ui.setLine = (line) => {
			show(line)
			if (line && once) {
				once = false
				preview.stop()
			}
		}
		expect(() => preview.seek(2)).not.toThrow()
		await Promise.resolve()
		expect(preview.dialog.head()).toBeNull()
		expect(preview.ui.line()).toBeNull()
		preview.dispose()
	})
})
