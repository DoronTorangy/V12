/**
 * What the Cinematic panel does beside its model for the one who writes a cinematic (CN40-CN43), driven with no page
 * as its components drive it: a template put in at the playhead as one step of the history, and a selection saved as
 * a snippet and put in again by its name
 */
import { createRoot, createSignal } from 'solid-js'
import { describe, expect, it } from 'vitest'
import { BUILT_IN_LANES, cinematicCode, LaneRegistry } from '@v12-engine/client'
import { EditorChanges } from '#editor/editor/changes'
import { createRecorder, createScript, createSnippets, createSubtitles } from '#editor/editor/cinematicAuthoring'
import { type CinematicPreviewPlayer, createCinematicModel, type CinematicModelHost } from '#editor/editor/cinematicModel'
import { type EditorFiles, EditorGameFiles } from '#editor/editor/gameFiles'
import type { EditorPanelProps, EditorPanelState } from '#editor/editor/panels'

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
	const done: { name: string; undo: () => void }[] = []
	let pose = { x: 10, z: 20, distance: 30, yaw: 0.5, pitch: 0.9, fov: 34 }
	const editor = {
		files: new EditorGameFiles(store, () => {}),
		lanes: { registry: () => new LaneRegistry(BUILT_IN_LANES) },
		view: { cinematics: { speakers: { 'td.king': {}, 'td.hero': {} } } },
		history: {
			// as the editor's: a step of the `merge` of the one before is that one, undone to where it began
			step(step: { name: string; do: () => void; undo: () => void; merge?: string }) {
				step.do()
				const last = done.at(-1) as { merge?: string } | undefined
				if (step.merge && last?.merge === step.merge) return
				done.push(step)
			}
		},
		changes: new EditorChanges(),
		say: (text: string) => said.push(text),
		keys: { key: () => '' },
		camera: { pose: () => pose, held: false },
		inspect: () => {},
		prefs: { inspectorOnSelect: false },
		playing: () => false,
		map: { cameras: [], paths: [], points: [], objects: [], regions: [] },
		canvas: { parentElement: null },
		redraw: () => {}
	}
	return {
		editor: editor as unknown as CinematicModelHost,
		kept,
		said,
		done,
		undo: () => done.pop()?.undo(),
		look: (to: Partial<typeof pose>) => (pose = { ...pose, ...to })
	}
}

/** A panel's handle as the model asks of it: its state in signals, shown; its frames run by the test */
function panelOf() {
	const frames = new Set<(dt: number) => void>()
	const reveals = new Set<(entry: string) => void>()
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
		onReveal: (listener: (entry: string) => void) => (reveals.add(listener), () => reveals.delete(listener)),
		provide: () => {},
		frame: (run: (dt: number) => void) => (frames.add(run), () => frames.delete(run)),
		draw: () => () => {},
		pick: async () => undefined,
		failed: () => {}
	}
	return {
		panel: panel as unknown as EditorPanelProps['panel'],
		frame: (dt: number) => frames.forEach((run) => run(dt)),
		reveal: (entry: string) => reveals.forEach((listener) => listener(entry))
	}
}

/** A preview whose clock goes on by the frames it is given while it plays */
function playerOf() {
	const state = { running: false, time: 0, shown: [] as unknown[] }
	const player = {
		running: () => state.running,
		get time() {
			return state.time
		},
		show: (def: unknown, at: number) => {
			state.shown.push(def)
			state.time = at
		},
		seek: (at: number) => void (state.time = at),
		play: () => void (state.running = true),
		pause: () => void (state.running = false),
		stop: () => void (state.running = false),
		setRate: () => {},
		setLoop: () => {},
		ui: { line: () => undefined },
		next: () => false,
		held: false,
		input: () => {},
		frame: (dt: number) => {
			if (state.running) state.time += dt
			return false
		},
		release: () => {},
		dispose: () => {},
		mount: () => () => {}
	}
	return { player: player as unknown as CinematicPreviewPlayer, state }
}

/** The model and what is made beside it, as the panel makes them */
function authoringOf() {
	const made = editorOf()
	const panel = panelOf()
	const preview = playerOf()
	// the files downloaded, and the one picked next
	const files = {
		saved: [] as { name: string; text: string }[],
		picked: undefined as string | undefined,
		save: (name: string, text: string) => void files.saved.push({ name, text }),
		open: async () => files.picked
	}
	const { model, snippets, script, subtitles, recorder, dispose } = createRoot((dispose) => {
		const model = createCinematicModel(made.editor, panel.panel, { player: () => preview.player })
		return {
			model,
			snippets: createSnippets(model),
			script: createScript(model),
			subtitles: createSubtitles(model, files),
			recorder: createRecorder(model),
			dispose
		}
	})
	model.keys(() => true)
	return { ...made, ...panel, preview, model, snippets, script, subtitles, recorder, files, dispose }
}

const settle = () => new Promise((done) => setTimeout(done, 0))

describe('the Cinematic panel’s templates and snippets', () => {
	it('put a template in at the playhead, the lanes it needs made: one step of the history', async () => {
		const { model, done, undo, dispose } = authoringOf()
		model.create({ id: 'td.intro', lanes: [], markers: [] })
		await settle()
		model.seek(3)
		expect(model.run('insert:template:intro', true)).toBe(true)
		expect(done.at(-1)?.name).toBe('Insert Intro')
		expect(model.def()!.lanes.map((lane) => lane.kind)).toEqual(['camera', 'screen'])
		expect(model.def()!.lanes[0].items.map((item) => item.at)).toEqual([3, 7])
		expect(model.selection().items).toHaveLength(4)
		undo()
		expect(model.def()!.lanes).toEqual([])
		dispose()
	})

	it('save what is selected as a snippet of a name, a file of the game’s, and put it in again by it', async () => {
		const { model, snippets, editor, said, dispose } = authoringOf()
		model.create({ id: 'td.intro', lanes: [], markers: [] })
		await settle()
		model.run('insert:template:explosion', true)
		model.run('save-snippet', true)
		model.asking()!.done('boom')
		await settle()
		await settle()
		expect(said.at(-1)).toMatch(/^Saved the snippet boom \(cinematics\/snippets\/boom.json\): 4 items/)
		expect(JSON.parse((await editor.files.read('cinematics/snippets/boom.json'))!).items).toHaveLength(4)
		expect(snippets.saved().map((each) => each.name)).toEqual(['boom'])
		expect(snippets.menu().map((line) => line.label)).toEqual([
			'Intro',
			'Outro',
			'Dialog exchange',
			'Explosion beat',
			'Duel',
			'boom',
			'Save selection as snippet…',
			'Delete a snippet…'
		])
		model.seek(10)
		model.run('insert:snippet:boom', true)
		expect(
			model
				.def()!
				.lanes.flatMap((lane) => lane.items)
				.filter((item) => item.at === 10)
		).toHaveLength(4)
		dispose()
	})

	it('put in what the search picked once the cinematic open is read', async () => {
		const { model, reveal, dispose } = authoringOf()
		model.create({ id: 'td.intro', lanes: [], markers: [] })
		await settle()
		reveal('template:outro')
		expect(model.def()!.lanes.map((lane) => lane.kind)).toEqual(['screen', 'audio'])
		dispose()
	})
})

describe('the Cinematic panel’s Copy as code', () => {
	const clipboarded = (write: (text: string) => Promise<void>) =>
		Object.defineProperty(navigator, 'clipboard', { value: { writeText: write }, configurable: true })

	it('puts the cinematic as it is now on the clipboard, and says so', async () => {
		const { model, said, dispose } = authoringOf()
		const copied: string[] = []
		clipboarded(async (text) => void copied.push(text))
		model.create({ id: 'td.talk', lanes: [], markers: [] })
		await settle()
		model.run('insert:template:dialog', true)
		expect(model.run('copy-code', true)).toBe(true)
		await settle()
		expect(copied).toEqual([cinematicCode(model.def()!)])
		expect(copied[0]).toContain('await cut.play(')
		expect(copied[0]).toContain('td.king')
		expect(said.at(-1)).toContain('td.talk, as code, is on the clipboard')
		dispose()
	})

	it('says when there is nothing to copy, and when the browser refuses, rather than that it is copied', async () => {
		const { model, script, said, dispose } = authoringOf()
		clipboarded(() => Promise.reject(new Error('denied')))
		await script.copyCode()
		expect(said.at(-1)).toBe('Open a cinematic to copy it')
		model.create({ id: 'td.talk', lanes: [], markers: [] })
		await settle()
		await script.copyCode()
		expect(said.at(-1)).toBe('The browser did not let the clipboard be written')
		dispose()
	})
})

describe('the Cinematic panel’s script', () => {
	it('lists the lines in the order said; a line picked is selected, the playhead at it', async () => {
		const { model, script, dispose } = authoringOf()
		model.create({ id: 'td.talk', lanes: [], markers: [] })
		await settle()
		model.run('insert:template:dialog', true)
		expect(script.lines().map((line) => line.speaker)).toEqual(['td.king', 'td.hero', 'td.king', 'td.hero'])
		script.pick(script.lines()[2])
		expect(model.playhead()).toBe(6)
		expect(model.selection().items).toEqual([script.lines()[2].ref])
		dispose()
	})

	it('changes a line as it is typed: one step of the history, undone to the words before', async () => {
		const { model, script, done, undo, dispose } = authoringOf()
		model.create({ id: 'td.talk', lanes: [], markers: [] })
		await settle()
		model.run('insert:template:dialog', true)
		const steps = done.length
		script.pick(script.lines()[1])
		script.setText(script.lines()[1], 'W')
		script.setText(script.lines()[1], 'We')
		script.setText(script.lines()[1], 'We ride.')
		expect(done.length).toBe(steps + 1)
		expect(script.lines()[1].text).toBe('We ride.')
		undo()
		expect(script.lines()[1].text).toBe('The other answers.')
		script.setSpeaker(script.lines()[1], 'td.king')
		expect(script.lines()[1].speaker).toBe('td.king')
		dispose()
	})

	it('puts a line in after another and at the playhead, takes one out, and leaves a locked lane’s as they are', async () => {
		const { model, script, dispose } = authoringOf()
		model.create({ id: 'td.talk', lanes: [], markers: [] })
		await settle()
		model.seek(1)
		expect(script.add()).toBe(0)
		expect(model.def()!.lanes.map((lane) => lane.kind)).toEqual(['dialog'])
		expect(script.lines()[0]).toMatchObject({ at: 1, speaker: 'td.king', text: '' })
		expect(script.add(script.lines()[0])).toBe(1)
		expect(script.lines()[1].at).toBe(3)
		script.remove(script.lines()[0])
		expect(script.lines()).toHaveLength(1)
		model.setFlag('locked', 'dialog', true)
		script.setText(script.lines()[0], 'No')
		script.remove(script.lines()[0])
		expect(script.lines()).toMatchObject([{ text: '' }])
		// Shift+S shows it in the place of the timeline, and the timeline again
		model.run('script', true)
		expect(script.shown()).toBe(true)
		model.run('script', true)
		expect(script.shown()).toBe(false)
		dispose()
	})
})

describe('the Cinematic panel’s subtitles and translations', () => {
	it('export the lines as subtitles and to translate, and read a translation back as one step of the history', async () => {
		const { model, files, said, done, undo, dispose } = authoringOf()
		model.create({ id: 'td.talk', lanes: [], markers: [] })
		await settle()
		model.run('insert:template:dialog', true)
		model.run('export:srt', true)
		expect(files.saved.at(-1)).toMatchObject({ name: 'td.talk.srt' })
		expect(files.saved.at(-1)!.text.split('\n').slice(0, 3)).toEqual(['1', '00:00:00,000 --> 00:00:02,800', 'td.king: A line of the first.'])
		model.run('export:csv', true)
		expect(files.saved.at(-1)!.name).toBe('td.talk.lines.csv')
		expect(said.at(-1)).toBe('Exported 4 lines of td.talk to translate; 4 lines are known by their place (Key every line keeps them)')
		// keyed, they keep their keys
		model.run('key-lines', true)
		expect(
			model
				.def()!
				.lanes.find((lane) => lane.kind === 'dialog')!
				.items.map((item) => (item as { key?: string }).key)
		).toEqual(['td.talk.1', 'td.talk.2', 'td.talk.3', 'td.talk.4'])
		const steps = done.length
		files.picked = 'key,speaker,text\ntd.talk.2,td.hero,L’autre répond.\ntd.talk.4,td.hero,Et le dernier mot.\n'
		model.run('import-translation', true)
		await settle()
		expect(done.length).toBe(steps + 1)
		expect(
			model
				.def()!
				.lanes.find((lane) => lane.kind === 'dialog')!
				.items.map((item) => (item as { text?: string }).text)
		).toEqual(['A line of the first.', 'L’autre répond.', 'The first again.', 'Et le dernier mot.'])
		expect(said.at(-1)).toBe('2 lines of td.talk in the translation’s words; 2 had none in it (td.talk.1, td.talk.3)')
		undo()
		expect((model.def()!.lanes.find((lane) => lane.kind === 'dialog')!.items[1] as { text?: string }).text).toBe('The other answers.')
		files.picked = '{ "nope'
		model.run('import-translation', true)
		await settle()
		expect(said.at(-1)).toMatch(/^The translation does not read/)
		dispose()
	})
})

describe('the Cinematic panel’s recorder', () => {
	/** A cinematic with a camera lane keyed at 0, 3 and 10, open */
	async function flying() {
		const made = authoringOf()
		made.model.create({
			id: 'td.fly',
			lanes: [
				{
					id: 'camera',
					kind: 'camera',
					items: [
						{ at: 0, value: { view: 'gate' } },
						{ at: 3, value: { view: 'road' } },
						{ at: 10, value: { view: 'end' } }
					]
				}
			],
			markers: [],
			length: 12
		})
		await settle()
		return made
	}

	it('plays from the playhead, its camera lanes muted and the view free, keying it as it is flown: one step of the history', async () => {
		const { model, recorder, preview, editor, frame, look, done, undo, said, dispose } = await flying()
		model.seek(2)
		model.run('record', true)
		expect(recorder.recording()).toBe(true)
		expect(preview.state.running).toBe(true)
		expect((preview.state.shown.at(-1) as { lanes: { muted?: boolean }[] }).lanes[0].muted).toBe(true)
		expect((editor.camera as { held: boolean }).held).toBe(false)
		// flown along x at 4 a second for 2 seconds, then along z for one
		for (let i = 1; i <= 12; i++) {
			const t = i * 0.25
			look(t <= 2 ? { x: 10 + t * 4 } : { x: 18, z: 20 + (t - 2) * 4 })
			frame(0.25)
		}
		const steps = done.length
		model.run('deselect')
		expect(recorder.recording()).toBe(false)
		expect(preview.state.running).toBe(false)
		expect(done.length).toBe(steps + 1)
		expect(done.at(-1)!.name).toBe('Record the camera')
		const camera = model.def()!.lanes[0]
		// the key at 3 in the stretch is gone; those before and after it kept; the corner at 4 kept
		expect(camera.items.map((item) => item.at)).toEqual([0, 2, 4, 5, 10])
		expect(camera.items.map((item) => (item as { value: { x?: number } }).value.x)).toEqual([undefined, 10, 18, 18, undefined])
		expect(model.selection().items).toHaveLength(3)
		expect(said.at(-1)).toBe('Recorded the camera from 2s to 5s: 3 keys of 13 taken')
		// played again as it is: its camera lane not muted
		expect((preview.state.shown.at(-1) as { lanes: { muted?: boolean }[] }).lanes[0].muted).toBeUndefined()
		undo()
		expect(model.def()!.lanes[0].items.map((item) => item.at)).toEqual([0, 3, 10])
		dispose()
	})

	it('stops as the cinematic does, onto a camera lane made where there is none; Esc is the panel’s again after', async () => {
		const { model, recorder, frame, look, dispose } = authoringOf()
		model.create({ id: 'td.fly', lanes: [], markers: [], length: 1 })
		await settle()
		model.run('record', true)
		look({ x: 30 })
		frame(0.5)
		// (the preview stops at its end: the panel's Space does the same)
		model.run('play', true)
		frame(0.1)
		expect(recorder.recording()).toBe(false)
		expect(model.def()!.lanes.map((lane) => lane.kind)).toEqual(['camera'])
		expect(model.def()!.lanes[0].items.map((item) => item.at)).toEqual([0, 0.5])
		model.run('select-all', true)
		model.run('deselect', true)
		expect(model.selection().items).toEqual([])
		dispose()
	})
})
