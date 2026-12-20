/**
 * The lite twin of `cinematicModel.dom.test.ts`' camera paths in the scene (AU2): on the editor on the renderer of our
 * own the Cinematic panel draws the camera's paths through the stage (`editor.stage.cameraPaths`: `lite/cameraPaths.ts`'
 * `LiteCameraPaths`, lines of one stream said again each frame) and not through `panel.draw`: one stream made while
 * its key is dragged on the ground, the key's bead where it is now, nothing made again a move, and the stream let go of
 * as the model goes. The rest of the old file (the model, its files, its steps, the timeline) is on no renderer
 */
import { createRoot, createSignal } from 'solid-js'
import { describe, expect, it } from 'vitest'
import { BUILT_IN_LANES, LaneRegistry } from '@v12-engine/client'
import { EditorChanges } from '#editor/editor/changes'
import { type CinematicPreviewPlayer, createCinematicModel, type CinematicModelHost } from '#editor/editor/cinematicModel'
import { type EditorFiles, EditorGameFiles } from '#editor/editor/gameFiles'
import type { EditorPanelProps, EditorPanelState } from '#editor/editor/panels'
import { LiteCameraPaths } from '#editor/lite/cameraPaths'
import { LINE_FLOATS } from '#editor/lite/lineStream'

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

/** A renderer as far as the lines ask of one: its streams kept, with what each was last sent */
function keeping() {
	const streams: { data: ArrayBuffer; capacity: number; count: number; disposed: boolean; send(count: number): void; dispose(): void }[] = []
	return {
		streams,
		renderer: {
			uniforms: (data: Float32Array) => ({ data, write() {}, dispose() {} }),
			stream: (options: { capacity: number; stride: number }) => {
				const stream = {
					data: new ArrayBuffer(options.capacity * options.stride),
					capacity: options.capacity,
					count: 0,
					disposed: false,
					send: (count: number) => void (stream.count = count),
					dispose: () => void (stream.disposed = true)
				}
				streams.push(stream)
				return stream
			}
		}
	}
}

describe('the camera’s paths in the view (cinematicModel.dom.test.ts, on the lite stage)', () => {
	it('are drawn by one stream and moved in place as a key is dragged on the ground, not made again a move (AU2)', async () => {
		const made = editorOf()
		const host = made.editor as unknown as Record<string, unknown>
		host.inspected = undefined
		host.inspect = (what: unknown) => {
			host.inspected = what
			made.editor.changes.mark('inspected')
		}
		host.doc = { terrain: { heightAt: () => 0 } }
		host.picking = { project: (x: number, _y: number, z: number) => ({ x, y: z }) }
		let asked: { grab(at: { x: number; y: number }): { move(to: { ground: { x: number; z: number } }): void } | false } | undefined
		host.pickRequests = { ask: (options: typeof asked) => ((asked = options), () => {}) }
		// the editor's frames, run by hand; the stage's lines on a renderer that keeps what it is sent
		const frames = new Set<() => void>()
		host.screen = { onFrame: (run: () => void) => (frames.add(run), () => frames.delete(run)) }
		const { renderer, streams } = keeping()
		let paths = 0
		host.stage = {
			cameraPaths: (onFrame: (run: () => void) => () => void) => {
				paths++
				return new LiteCameraPaths(renderer as never, { clientWidth: 100, clientHeight: 100 } as never, onFrame)
			}
		}
		const frame = () => {
			for (const run of [...frames]) run()
		}
		/** The beads drawn last frame (stubs of lines straight up): where each stands on the ground */
		const beads = () => {
			const stream = streams.find((each) => !each.disposed)!
			const floats = new Float32Array(stream.data)
			const out: { x: number; z: number }[] = []
			for (let i = 0; i < stream.count; i++) {
				const at = i * LINE_FLOATS
				if (floats[at] === floats[at + 4] && floats[at + 2] === floats[at + 6]) out.push({ x: floats[at], z: floats[at + 2] })
			}
			return out
		}
		const { panel } = panelOf()
		let draws = 0
		;(panel as unknown as Record<string, unknown>).draw = () => (draws++, () => {})
		const inspected = {} as never
		const { model, dispose } = createRoot((dispose) => ({
			model: createCinematicModel(made.editor, panel, { player, inspector: () => inspected }),
			dispose
		}))
		model.create({
			id: 'td.intro',
			markers: [],
			lanes: [
				{
					id: 'cam',
					kind: 'camera',
					items: [
						{ at: 0, value: { x: 0, z: 0, distance: 20, yaw: 0, pitch: 0.8 } },
						{ at: 2, value: { x: 10, z: 0, distance: 20, yaw: 0, pitch: 0.8 }, path: 'bezier', handles: { in: { x: -3, z: 0 } } }
					]
				}
			]
		})
		await settle()
		made.editor.inspect(inspected)
		await settle()
		frame()
		expect(paths).toBe(1)
		expect(streams).toHaveLength(1)
		expect(beads()).toContainEqual({ x: 10, z: 0 })
		const drag = asked!.grab({ x: 10, y: 0 })
		expect(drag).not.toBe(false)
		for (let x = 11; x <= 20; x++) {
			;(drag as Exclude<typeof drag, false>).move({ ground: { x, z: 3 } })
			await settle()
			frame()
		}
		expect(model.def()!.lanes[0].items[1]).toMatchObject({ value: { x: 20, z: 3 } })
		// drawn by the one stream: the key's bead where it is now, nothing made again, nothing through panel.draw
		expect(paths).toBe(1)
		expect(streams).toHaveLength(1)
		expect(draws).toBe(0)
		expect(beads()).toContainEqual({ x: 20, z: 3 })
		dispose()
		expect(streams.every((stream) => stream.disposed)).toBe(true)
		expect(frames.size).toBe(0)
	})
})

describe('a cinematic path drawn again (outlive.dom.test.ts, on the lite stage)', () => {
	it('is said again each frame on one stream as a key is dragged: the picked key white and bigger, no handle where none is, all let go of with it', () => {
		const pathOf = (lane: string, x: number, handles = true) => ({
			lane,
			line: Array.from({ length: 20 }, (_, i) => ({ x: x + i, z: 0 })),
			keys: [0, 1, 2].map((index) => ({
				ref: { lane, index },
				at: index,
				fixed: false,
				point: { x: x + index * 5, z: 0 },
				...(handles && index > 0 && { in: { x: x + index * 5 - 1, z: 1 } })
			}))
		})
		let picked = -1
		const look = { heightAt: () => 1, color: '#4f8fd6', selected: (ref: { index: number }) => ref.index === picked }
		const { renderer, streams } = keeping()
		let frame = () => {}
		const lines = new LiteCameraPaths(renderer as never, { clientWidth: 100, clientHeight: 100 } as never, (run) => ((frame = run), () => (frame = () => {})))
		/** The beads drawn last frame: where each is, how wide, its colour */
		const beads = () => {
			const stream = streams[0]
			const floats = new Float32Array(stream.data)
			const out: { x: number; y: number; z: number; width: number; colour: number[] }[] = []
			for (let i = 0; i < stream.count; i++) {
				const at = i * LINE_FLOATS
				if (floats[at] === floats[at + 4] && floats[at + 2] === floats[at + 6])
					out.push({ x: floats[at], y: floats[at + 1], z: floats[at + 2], width: floats[at + 3], colour: [...floats.subarray(at + 8, at + 11)] })
			}
			return out
		}
		lines.update([pathOf('a', 0), pathOf('b', 50)] as never, look as never)
		frame()
		// three keys and two handles a path
		expect(beads()).toHaveLength(10)
		picked = 0
		for (let x = 1; x <= 10; x++) {
			lines.update([pathOf('a', x), pathOf('b', 50)] as never, look as never)
			frame()
		}
		expect(streams).toHaveLength(1)
		const key = beads().find((bead) => bead.x === 10 && bead.z === 0)!
		// lifted over the ground (1 and the path's lift), white and bigger: picked
		expect(key.y).toBeCloseTo(1.3, 1)
		expect(key.colour).toEqual([1, 1, 1])
		expect(key.width).toBeGreaterThan(beads().find((bead) => bead.x === 15)!.width)
		// a path that lost its handles: its keys alone
		lines.update([pathOf('a', 10, false), pathOf('b', 50)] as never, look as never)
		frame()
		expect(beads()).toHaveLength(3 + 5)
		lines.dispose()
		expect(streams[0].disposed).toBe(true)
	})
})
