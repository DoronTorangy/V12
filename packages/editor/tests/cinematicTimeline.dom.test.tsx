/**
 * The Cinematic timeline draws a pin on a pinned clip, and marks it `data-pinned`: a test finds a pinned clip by it
 * (B7: `Icon` passes no attribute on, so the mark is on the span around the icon)
 */
import { createRoot, createSignal } from 'solid-js'
import { afterEach, describe, expect, it } from 'vitest'
import { BUILT_IN_LANES, LaneRegistry, readCinematic } from '@v12-engine/client'
import { render, Splitter } from '@v12-engine/client/kit'
import { EditorChanges } from '#editor/editor/changes'
import { type CinematicPreviewPlayer, createCinematicModel, type CinematicModelHost } from '#editor/editor/cinematicModel'
import { type EditorFiles, EditorGameFiles } from '#editor/editor/gameFiles'
import type { EditorPanelProps, EditorPanelState } from '#editor/editor/panels'
import { CinematicTimeline } from '#editor/ui/CinematicTimeline.tsx'

afterEach(() => document.body.replaceChildren())

/** The steps of a history as the editor's keeps them: done as they are made, undone the last first */
function historyOf() {
	const done: { name: string; do: () => void; undo: () => void }[] = []
	return {
		done,
		step(step: { name: string; do: () => void; undo: () => void }) {
			step.do()
			done.push(step)
		},
		undo() {
			done.pop()?.undo()
		}
	}
}

/** An editor as the model reads it: its files in memory, a history, a camera looking at (10, 20) */
function editorOf() {
	const kept = new Map<string, string>()
	const store: EditorFiles = {
		read: async (path) => kept.get(path),
		write: async (path, text) => void kept.set(path, text),
		list: async (dir = '') => [...kept.keys()].filter((path) => path.startsWith(`${dir}/`)),
		remove: async (path) => void kept.delete(path)
	}
	const said: string[] = []
	const history = historyOf()
	const editor = {
		files: new EditorGameFiles(store, () => {}),
		lanes: { registry: () => new LaneRegistry(BUILT_IN_LANES) },
		view: {},
		history,
		changes: new EditorChanges(),
		say: (text: string) => said.push(text),
		keys: { key: () => '' },
		camera: { pose: () => ({ x: 10, z: 20, distance: 30, yaw: 0.5, pitch: 0.9, fov: 34 }) },
		inspect: () => {},
		prefs: { inspectorOnSelect: false },
		playing: () => false,
		map: { cameras: [], paths: [], points: [], objects: [], regions: [] },
		editor: { terrain: { heightAt: () => 0 } },
		canvas: { parentElement: null },
		redraw: () => {}
	}
	return { editor: editor as unknown as CinematicModelHost, kept, said, history }
}

/** A panel's handle as the model asks of it: its state in signals, shown, nothing drawn in the scene */
function panelOf() {
	const provided: Record<string, unknown> = {}
	const panel = {
		closed: false,
		shown: () => true,
		state<T>(_key: string, initial: T): EditorPanelState<T> {
			const [get, set] = createSignal(initial)
			const value = (() => get()) as EditorPanelState<T>
			value.get = get
			value.set = (next) => void set(next as never)
			return value
		},
		onReveal: () => {},
		provide: (api: Record<string, unknown>) => Object.assign(provided, api),
		frame: () => () => {},
		draw: () => () => {},
		pick: async () => undefined,
		failed: () => {}
	}
	return { panel: panel as unknown as EditorPanelProps['panel'], provided }
}

/** A preview that plays nothing, saying where it was sought */
const player = (): CinematicPreviewPlayer =>
	({
		running: () => false,
		time: 0,
		show: () => {},
		seek: () => {},
		play: () => {},
		pause: () => {},
		stop: () => {},
		setRate: () => {},
		setLoop: () => {},
		ui: { line: () => undefined },
		next: () => false,
		held: false,
		input: () => {},
		frame: () => false,
		release: () => {},
		dispose: () => {},
		mount: () => () => {}
	}) as unknown as CinematicPreviewPlayer

const settle = () => new Promise((done) => setTimeout(done, 0))

describe('the Cinematic timeline', () => {
	it('marks a pinned clip data-pinned, and an unpinned one not', async () => {
		const made = editorOf()
		const { panel } = panelOf()
		const { model, dispose } = createRoot((dispose) => ({ model: createCinematicModel(made.editor, panel, { player }), dispose }))
		model.create(
			readCinematic({
				id: 'td.pins',
				lanes: [
					{
						id: 'say',
						kind: 'dialog',
						items: [
							{ at: 1, for: 1, speaker: 'captain', text: 'Hold', id: 'hold' },
							{ at: 2, for: 1, speaker: 'captain', text: 'Now', pin: 'item:hold' }
						]
					}
				],
				markers: []
			})
		)
		await settle()
		const host = document.body.appendChild(document.createElement('div'))
		const stop = render(
			host,
			() => (
				<Splitter.Root panels={[{ id: 'time', minSize: 30 }]} defaultSize={[100]}>
					<CinematicTimeline model={model} focus={() => {}} />
				</Splitter.Root>
			),
			{}
		)
		await settle()
		expect(host.querySelectorAll('[data-pinned]').length).toBe(1)
		expect(host.querySelector('[data-pinned] svg')).not.toBeNull()
		stop()
		dispose()
	})
})
