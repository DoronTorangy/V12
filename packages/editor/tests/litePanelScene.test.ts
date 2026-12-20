/**
 * A panel's frame hooks (`EditorPanelScene`): run while the panel shows, not while hidden nor once closed, one that
 * throws taken out without stopping the frame, the editor's plain hooks every frame. What a panel draws into the view
 * (`panel.draw`): on a stage with no lines it is said once by its panel's name and draws nothing; on the stage
 * (`panelLines.ts`) its maker is handed lines (`isLitePanelScene`), made as the panel shows, hidden while it cannot be
 * seen (drawn on where it asks), made again on the map's changes it asked for, taken away as it closes, seen through
 * where it asks; a maker that throws said by its panel, the editor drawing on
 */
import { createTestRenderer } from '@v12-engine/render/testing'
import { describe, expect, it } from 'vitest'
import { EditorBus, type MapChange } from '#editor/editor/bus'
import { type DrawingPanel, EditorPanelScene, isLitePanelScene } from '#editor/editor/parts/panelScene'
import { LitePanelLineStream } from '#editor/lite/panelLines'

function stage() {
	const said: string[] = []
	const part = new EditorPanelScene({ bus: new EditorBus(), stage: { notYet: (what) => void said.push(what) } })
	const panel = (id: string): DrawingPanel & { set(shown: boolean): void } => {
		let shown = true
		return { id, title: () => id, shown: () => shown, set: (next) => (shown = next) }
	}
	return { part, panel, said }
}

describe('what a panel draws and does each frame (panelScene.dom.test.ts, on the lite stage)', () => {
	it('a frame hook runs while the panel shows, and one that throws is taken out without stopping the frame', () => {
		const { part, panel } = stage()
		const waves = panel('waves')
		const other = panel('other')
		const seen: number[] = []
		part.frame(waves, (dt) => seen.push(dt))
		let bad = 0
		part.frame(other, () => {
			bad++
			throw new Error('a mistake of the panel')
		})
		let plain = 0
		part.onFrame(() => plain++)
		expect(() => part.tick(0.016)).not.toThrow()
		part.tick(0.016)
		expect(seen).toEqual([0.016, 0.016])
		expect(bad).toBe(1)
		expect(plain).toBe(2)
		waves.set(false)
		part.tick(0.016)
		expect(seen).toHaveLength(2)
		part.closed(waves)
		waves.set(true)
		part.tick(0.016)
		expect(seen).toHaveLength(2)
		part.dispose()
	})

	it('a drawing into the view is said by its panel’s name and made never: no lines on the stage to hand it', () => {
		const { part, panel, said } = stage()
		let made = 0
		const remove = part.draw(panel('waves'), () => {
			made++
			return undefined as never
		})
		expect(made).toBe(0)
		expect(said).toEqual(['what the waves panel draws into the view (panel.draw)'])
		expect(() => remove()).not.toThrow()
		part.dispose()
	})

})

/** The lite stage with its panels' lines (`panelLines.ts`) on the test renderer, its frames run by hand */
function linesStage() {
	const renderer = createTestRenderer({ card: true })
	const canvas = { clientWidth: 800, clientHeight: 600 } as HTMLCanvasElement
	const bus = new EditorBus()
	const made: LitePanelLineStream[] = []
	const said: string[] = []
	const part = new EditorPanelScene({
		bus,
		stage: {
			notYet: (what) => void said.push(what),
			panelLines: (name, onTop, onFrame) => {
				const lines = new LitePanelLineStream(renderer as never, canvas, onFrame, { name, onTop })
				made.push(lines)
				return lines
			}
		}
	})
	const panel = (id: string): DrawingPanel & { set(shown: boolean): void } => {
		let shown = true
		return { id, title: () => id, shown: () => shown, set: (next) => (shown = next) }
	}
	const changed = (parts: MapChange['parts']) =>
		bus.emit('map.changed', { name: 'x', how: 'done', parts, layers: [], whole: false, operation: {} as MapChange['operation'] })
	/** A frame: the part's hooks (the lines said to their streams), then the renderer's */
	const frame = () => {
		part.tick(0.016)
		renderer.frame(16)
	}
	/** The segments the renderer's panels' streams hold now */
	const drawn = () => renderer.recorded.streams.filter((stream) => !stream.disposed && String(stream.options.name).startsWith('panel ')).reduce((sum, stream) => sum + (stream.sends.at(-1) ?? 0), 0)
	return { part, panel, changed, frame, drawn, made, said, renderer }
}

describe('what a panel draws into the view on the lite stage (panelScene.dom.test.ts: panel.draw)', () => {
	it('is made as the panel shows with lines, hidden while it cannot be seen, and taken away as it closes', () => {
		const { part, panel, frame, drawn, made, said } = linesStage()
		const waves = panel('waves')
		let count = 0
		let handed: unknown
		const remove = part.draw(waves, (scene) => {
			count++
			handed = scene
			if (!isLitePanelScene(scene)) throw new Error('no lines handed')
			scene.circle({ x: 4, y: 0, z: 4 }, 2, [1, 0.5, 0])
			scene.line({ x: 0, y: 0, z: 0 }, { x: 8, y: 0, z: 8 })
		})
		expect(count).toBe(1)
		expect(isLitePanelScene(handed)).toBe(true)
		expect(said).toEqual([])
		frame()
		expect(drawn()).toBe(33)
		waves.set(false)
		part.shown(waves)
		frame()
		expect(drawn()).toBe(0)
		waves.set(true)
		part.shown(waves)
		frame()
		expect(drawn()).toBe(33)
		// made once: showing again is not a reason to make it again
		expect(count).toBe(1)
		remove()
		frame()
		expect(drawn()).toBe(0)
		expect(made[0].segments).toBe(0)
		expect(part.empty).toBe(true)
		part.dispose()
	})

	it('is made again on the changes of the map it asked for, as it shows; drawn while hidden where asked; seen through where asked', () => {
		const { part, panel, changed, frame, drawn, made } = linesStage()
		const waves = panel('waves')
		let count = 0
		part.draw(
			waves,
			(scene) => {
				count++
				if (isLitePanelScene(scene)) for (let i = 0; i < count; i++) scene.line({ x: i, y: 0, z: 0 }, { x: i, y: 1, z: 0 })
			},
			{ again: (change) => change.parts.has('paths') }
		)
		frame()
		expect(drawn()).toBe(1)
		changed(new Set(['objects']))
		expect(count).toBe(1)
		changed(new Set(['paths']))
		expect(count).toBe(2)
		frame()
		// what it says then, not added to what it said before
		expect(drawn()).toBe(2)
		// a change while hidden: made again as it shows
		waves.set(false)
		part.shown(waves)
		changed(new Set(['paths']))
		expect(count).toBe(2)
		waves.set(true)
		part.shown(waves)
		expect(count).toBe(3)
		// kept while hidden, where it asks; on top where it asks (a stream that shows through)
		const always = panel('always')
		part.draw(always, (scene) => void (isLitePanelScene(scene) && scene.line({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 })), { hidden: true, onTop: true })
		always.set(false)
		part.shown(always)
		frame()
		expect(made[1].segments).toBe(1)
		part.dispose()
	})

	it('a maker that throws is said by its panel, and the editor draws on', () => {
		const { part, panel, frame } = linesStage()
		const failed: string[] = []
		const waves = { ...panel('waves'), failed: (_error: unknown, where: string) => void failed.push(where) }
		part.draw(waves, (scene) => {
			// (a panel that asks the lines for what they have not)
			;(scene as unknown as { getMeshByName(name: string): unknown }).getMeshByName('ring')
		})
		expect(failed).toEqual(['drawing into the view'])
		expect(() => frame()).not.toThrow()
		part.dispose()
	})
})
