import { formatTime } from '@v12-engine/client/common'
import { createEffect, createMemo, createRoot, createSignal, on, onCleanup } from 'solid-js'
import { cinematicCode } from '@v12-engine/client/common'
import { type MenuItem, pickFiles } from '@v12-engine/client/kit'
import { addLane, selectionSize } from './cinematic'
import type { CinematicModel } from './cinematicModel'
import { type CameraSample, putTake, simplifyTake, TAKE_TOLERANCE, type TakeTolerance } from './cinematicRecord'
import {
	type CinematicSnippet,
	insertSnippet,
	SNIPPET_TEMPLATES,
	SNIPPETS_FOLDER,
	SnippetFiles,
	snippetOf,
	snippetSummary,
	type SnippetTemplate
} from './cinematicSnippets'
import { addLineAfter, addLineAt, deleteLine, type ScriptLine, scriptLines, setLine } from './cinematicScript'
import { applyTranslation, keyLines, localizationRows, readTranslation, subtitleCues, toCsv, toMessages, toSrt, toVtt } from './cinematicSubtitles'
import type { EditorClient } from './EditorClient'
import type { PanelSearchEntry } from './panels'

/*
 * What the Cinematic panel does beside its model for the one who writes a cinematic (CN40-CN43): templates and snippets
 * put in at the playhead, the script, subtitles and translations, a camera move recorded. Made in the panel's owner
 * with its model, as the model is; its actions are the panel's (`model.addAction`), its keys in the list of every key with the rest.
 */

/**
 * The entry of the Cinematic panel the search puts a template or a snippet in with (`panel.onReveal`)
 *
 * @internal
 */
export const snippetEntry = (name: string, template = false) => `${template ? 'template' : 'snippet'}:${name}`

/** The view's speakers and effects, and where it looks: what a template is made for */
const contextOf = (model: CinematicModel) => ({
	pose: model.viewShot(),
	speakers: Object.keys(model.editor.view.cinematics?.speakers ?? {}),
	effects: Object.keys(model.editor.view.fx?.defs ?? {}),
	units: model.editor.map.objects.flatMap((each) => (each.name ? [each.name] : []))
})

/**
 * Templates and snippets: the editor's templates and the game's snippets put in at the playhead (one step of the
 * history), what is selected saved as a snippet, the Insert menu's lines
 *
 * @internal
 */
export function createSnippets(model: CinematicModel) {
	const files = new SnippetFiles(model.editor.files)
	const [saved, setSaved] = createSignal<CinematicSnippet[]>([])
	const refresh = async () => setSaved(await files.all())
	void refresh()
	onCleanup(model.editor.files.onChange((path) => path.startsWith(`${SNIPPETS_FOLDER}/`) && void refresh()))

	/** Puts a snippet in at the playhead: one step of the history, what it put in selected */
	const insert = (snippet: CinematicSnippet) => {
		if (!model.def()) return void model.editor.say('Open a cinematic to put it in')
		model.edit(`Insert ${snippet.label ?? snippet.name}`, (current) => insertSnippet(current, snippet, model.playhead(), model.editOptions()))
	}
	const insertTemplate = (template: SnippetTemplate) => insert(template.make(contextOf(model)))
	/** A template or a snippet by its name (`template:intro`, `snippet:talk`, or a name alone: a snippet's, else a template's) */
	const insertNamed = (entry: string) => {
		const [kind, ...rest] = entry.includes(':') ? entry.split(':') : ['', entry]
		const name = rest.join(':')
		const template = kind !== 'snippet' ? SNIPPET_TEMPLATES.find((each) => each.name === name) : undefined
		const snippet = kind !== 'template' ? saved().find((each) => each.name === name) : undefined
		if (snippet) return (insert(snippet), true)
		if (template) return (insertTemplate(template), true)
		if (kind === 'snippet' && !saved().length) {
			// not read yet (the panel just opened for it)
			void files.read(name).then((read) => (read ? insert(read) : model.editor.say(`There is no snippet "${name}"`)))
			return true
		}
		model.editor.say(`There is no template or snippet "${name}"`)
		return true
	}
	/** What is selected, saved under a name asked for: a file of the game's (`cinematics/snippets/<name>.json`) */
	const save = () => {
		const now = model.def()
		const picked = model.selection()
		if (!now || !selectionSize(picked)) return void model.editor.say('Select what the snippet is to hold first')
		const snippet = snippetOf(now, picked, 'snippet')
		model.ask('Snippet called', 'snippet', (name) => {
			const taken = saved().some((each) => each.name === name)
			files
				.write({ ...snippet, name })
				.then(() => {
					model.editor.say(`${taken ? 'Saved over' : 'Saved'} the snippet ${name} (${SNIPPETS_FOLDER}/${name}.json): ${snippetSummary(snippet)}`)
					return refresh()
				})
				.catch((error: unknown) => model.editor.say(error instanceof Error ? error.message : String(error)))
		})
	}
	/** A snippet of the game's taken away, by a name asked for: its file gone (a change until the map is saved) */
	const remove = () => {
		const first = saved()[0]
		if (!first) return void model.editor.say('The game has no snippets')
		model.ask('Delete the snippet', first.name, (name) => {
			if (!saved().some((each) => each.name === name)) return void model.editor.say(`There is no snippet "${name}"`)
			model.editor.files
				.remove(`${SNIPPETS_FOLDER}/${name}.json`)
				.then(() => {
					model.editor.say(`Deleted the snippet ${name} (until the map is saved, the file is still there)`)
					return refresh()
				})
				.catch((error: unknown) => model.editor.say(error instanceof Error ? error.message : String(error)))
		})
	}
	/** The lines of the Insert menu: the editor's templates, the game's snippets, and saving what is selected */
	const menu = (): MenuItem[] => [
		...SNIPPET_TEMPLATES.map((template) => ({ label: template.label, hint: template.hint, run: () => insertTemplate(template) })),
		...saved().map((snippet, i) => ({
			label: snippet.label ?? snippet.name,
			hint: snippet.hint ?? `${snippetSummary(snippet)}: ${SNIPPETS_FOLDER}/${snippet.name}.json`,
			separator: i === 0,
			run: () => insert(snippet)
		})),
		{
			label: 'Save selection as snippet…',
			hint: 'What is selected, kept under a name in cinematics/snippets/<name>.json (in git with the game), to put in again from here or ⌘K',
			separator: true,
			disabled: !selectionSize(model.selection()),
			run: save
		},
		{
			label: 'Delete a snippet…',
			hint: 'Takes one of the game’s snippets away, by its name: its file (cinematics/snippets/<name>.json) goes as the map is saved',
			danger: true,
			disabled: !saved().length,
			run: remove
		}
	]

	onCleanup(model.addAction('insert', (action) => (action.includes(':') ? insertNamed(action.slice('insert:'.length)) : false)))
	onCleanup(model.addAction('save-snippet', () => (save(), true)))
	// picked in the search (⌘K): put in once the cinematic open is read
	onCleanup(
		model.panel.onReveal((entry) => {
			if (!entry.startsWith('template:') && !entry.startsWith('snippet:')) return
			if (model.def() || !model.open()) return void insertNamed(entry)
			createRoot((dispose) => {
				createEffect(
					on(model.def, (shown) => {
						if (!shown) return
						dispose()
						insertNamed(entry)
					})
				)
				setTimeout(dispose, 5000)
			})
		})
	)

	return { saved, refresh, insert, insertTemplate, save, menu }
}

/**
 * The templates and the game's snippets for the search of everything (⌘K): picked, put in the cinematic open at the playhead
 *
 * @internal
 */
export async function snippetSearch(editor: EditorClient): Promise<PanelSearchEntry[]> {
	const saved = editor.files ? await new SnippetFiles(editor.files).all().catch(() => []) : []
	return [
		...SNIPPET_TEMPLATES.map((template) => ({
			id: snippetEntry(template.name, true),
			label: `Insert ${template.label}`,
			kind: 'Cinematic template',
			detail: template.hint,
			icon: 'add',
			words: `cinematic template snippet insert ${template.name}`
		})),
		...saved.map((snippet) => ({
			id: snippetEntry(snippet.name),
			label: `Insert ${snippet.label ?? snippet.name}`,
			kind: 'Cinematic snippet',
			detail: `${snippetSummary(snippet)}: ${SNIPPETS_FOLDER}/${snippet.name}.json`,
			icon: 'add',
			words: `cinematic snippet insert ${snippet.name}`
		}))
	]
}

/**
 * The script view: every line of the cinematic in the order said, its words and speaker changed where they are (one
 * step of the history as they are typed), a line put in after another or at the playhead, one taken out; a line picked
 * selected, the playhead at it
 *
 * @internal
 */
export function createScript(model: CinematicModel) {
	/** Whether the panel shows the script in the place of the timeline: the panel's, not the file's */
	const shown = model.panel.state('script', false)
	const lines = createMemo(() => {
		const now = model.def()
		return now ? scriptLines(now, model.editOptions()) : []
	})
	const speakers = () => Object.keys(model.editor.view.cinematics?.speakers ?? {})
	const locked = (line: ScriptLine) => model.has('locked', line.ref.lane)
	/** A line picked: selected, the playhead at it */
	const pick = (line: ScriptLine) => {
		const picked = model.selection().items
		if (picked.length !== 1 || picked[0].lane !== line.ref.lane || picked[0].index !== line.ref.index)
			model.setSelection({ items: [line.ref], markers: [] })
		model.seek(line.at)
	}
	const setText = (line: ScriptLine, text: string) =>
		!locked(line) && model.edit('Change a line', (current) => setLine(current, line.ref, { text }), 'script.text')
	const setSpeaker = (line: ScriptLine, speaker: string) =>
		!locked(line) && model.edit('Change who says a line', (current) => setLine(current, line.ref, { speaker }), 'script.speaker')
	/** A line after one, or at the playhead: gives back where the new one is in the script */
	const add = (after?: ScriptLine): number | undefined => {
		if (after && locked(after)) return undefined
		model.edit('Add a line', (current) =>
			after ? addLineAfter(current, after.ref, model.editOptions()) : addLineAt(current, model.playhead(), speakers()[0] ?? '', model.editOptions())
		)
		const made = model.selection().items[0]
		const at = made ? lines().findIndex((line) => line.ref.lane === made.lane && line.ref.index === made.index) : -1
		return at >= 0 ? at : undefined
	}
	const remove = (line: ScriptLine) => !locked(line) && model.edit('Delete a line', (current) => deleteLine(current, line.ref, model.editOptions()))
	/** The cinematic as code on the clipboard: as it is now, saved or not */
	const copyCode = async () => {
		const now = model.def()
		if (!now) return void model.editor.say('Open a cinematic to copy it')
		try {
			await navigator.clipboard.writeText(cinematicCode(now))
			model.editor.say(`${now.id}, as code, is on the clipboard: a line of the view's cinematics.defs`)
		} catch {
			model.editor.say('The browser did not let the clipboard be written')
		}
	}
	onCleanup(model.addAction('script', () => (shown.set(!shown()), true)))
	onCleanup(model.addAction('copy-code', () => (void copyCode(), true)))
	return { shown, lines, speakers, locked, pick, setText, setSpeaker, add, remove, copyCode }
}

/** Hands words to the browser to download as a file */
function download(name: string, text: string, type: string): void {
	const url = URL.createObjectURL(new Blob([text], { type }))
	const link = document.createElement('a')
	link.href = url
	link.download = name
	link.click()
	setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/**
 * How subtitles and translations leave the editor and come back: a file downloaded, a file picked. The browser's when
 * left out
 *
 * @internal
 */
export interface SubtitleFiles {
	/** Hands the text of a subtitle file out to be saved under `name`, with `type` as its media type; the browser downloads it when left out */
	save?: (name: string, text: string, type: string) => void
	/** Asks for a subtitle file and gives back its text, or `undefined` when none was picked; the browser's file picker when left out */
	open?: () => Promise<string | undefined>
}

/**
 * What the cinematic's lines are exported as: subtitles (`srt`, `vtt`), lines to translate (`csv`), the game's messages (`json`)
 *
 * @internal
 */
export type SubtitleFormat = 'srt' | 'vtt' | 'csv' | 'json'

/**
 * Subtitles and translations: the lines exported as subtitles or to translate, a translation read back in the place of
 * their words (one step of the history), every line given a key
 *
 * @internal
 */
export function createSubtitles(model: CinematicModel, io: SubtitleFiles = {}) {
	const save = io.save ?? download
	const open =
		io.open ??
		(async () => {
			const [file] = await pickFiles({ accept: '.csv,.json,text/csv,application/json' })
			return file?.text()
		})
	const say = (text: string) => model.editor.say(text)
	const names = (speaker: string) => model.editor.view.cinematics?.speakers?.[speaker]?.name
	/** The lines as a file of a format, downloaded: `<id>.srt`, `<id>.vtt`, `<id>.lines.csv`, `<id>.messages.json` */
	const exportAs = (format: SubtitleFormat) => {
		const now = model.def()
		if (!now) return
		const options = model.editOptions()
		const rows = localizationRows(now, options)
		if (!rows.length) return say(`${now.id} has no lines to export`)
		const keyless = scriptLines(now, options).filter((line) => !line.key).length
		const byPlace = keyless
			? `; ${keyless} line${keyless === 1 ? ' is' : 's are'} known by ${keyless === 1 ? 'its' : 'their'} place (Key every line keeps them)`
			: ''
		if (format === 'srt' || format === 'vtt') {
			const cues = subtitleCues(now, { ...options, names })
			save(`${now.id}.${format}`, format === 'srt' ? toSrt(cues) : toVtt(cues), format === 'srt' ? 'application/x-subrip' : 'text/vtt')
			return say(`Exported ${cues.length} subtitles of ${now.id} (${now.id}.${format})`)
		}
		if (format === 'csv') save(`${now.id}.lines.csv`, toCsv(rows), 'text/csv')
		else save(`${now.id}.messages.json`, `${JSON.stringify(toMessages(rows), null, '\t')}\n`, 'application/json')
		say(`Exported ${rows.length} lines of ${now.id} to translate${byPlace}`)
	}
	/** A translation picked (CSV or JSON, by the lines' keys): its words in the place of the lines', one step of the history */
	const importTranslation = async () => {
		if (!model.def()) return
		const text = await open()
		if (text === undefined) return
		let words: Map<string, string>
		try {
			words = readTranslation(text)
		} catch (error) {
			return say(`The translation does not read: ${error instanceof Error ? error.message : String(error)}`)
		}
		let result: ReturnType<typeof applyTranslation> | undefined
		model.edit('Import a translation', (current, picked) => (result = applyTranslation(current, words, picked, model.editOptions())))
		if (!result) return
		const left = result.missing.length
			? `; ${result.missing.length} had none in it (${result.missing.slice(0, 3).join(', ')}${result.missing.length > 3 ? '…' : ''})`
			: ''
		const strangers = result.unknown.length ? `; ${result.unknown.length} of its keys are no line’s` : ''
		say(`${result.changed} line${result.changed === 1 ? '' : 's'} of ${model.def()!.id} in the translation’s words${left}${strangers}`)
	}
	const keyAll = () => model.edit('Key every line', (current, picked) => keyLines(current, picked, model.editOptions()))
	const menu = (): MenuItem[] => [
		{ label: 'Export subtitles (.srt)', hint: 'SubRip: a cue a line, the speaker’s name before the words', run: () => exportAs('srt') },
		{ label: 'Export subtitles (.vtt)', hint: 'WebVTT: a cue a line, the speaker as its voice', run: () => exportAs('vtt') },
		{
			label: 'Export lines to translate (.csv)',
			hint: 'key, speaker, text: a row a line, by its key (its own, or <cinematic>.<n> by its place)',
			separator: true,
			run: () => exportAs('csv')
		},
		{
			label: 'Export lines as messages (.json)',
			hint: 'Key to words, as GameView.hud.messages takes them: a translation is another such table',
			run: () => exportAs('json')
		},
		{
			label: 'Import a translation…',
			hint: 'A CSV (key, speaker, text) or JSON (key to words) of the lines: its words in the place of theirs, one step of the history',
			separator: true,
			run: () => void importTranslation()
		},
		{
			label: 'Key every line',
			hint: 'Gives each line without one a key (<cinematic>.<n>): the game says it by that message (GameView.hud.messages, in the player’s language), and it keeps its key as lines are put in',
			run: keyAll
		}
	]
	onCleanup(
		model.addAction('export', (action) => {
			const format = action.split(':')[1] as SubtitleFormat
			if (!['srt', 'vtt', 'csv', 'json'].includes(format)) return false
			exportAs(format)
			return true
		})
	)
	onCleanup(model.addAction('import-translation', () => (void importTranslation(), true)))
	onCleanup(model.addAction('key-lines', () => (keyAll(), true)))
	return { exportAs, importTranslation, keyAll, menu }
}

/**
 * Seconds of the cinematic between two samples of a take: the keys left after it is simplified are fewer
 *
 * @internal
 */
export const TAKE_EVERY = 0.25

/**
 * A camera move recorded: the cinematic plays from the playhead with its camera lanes muted, the view flown by hand;
 * where it looks is taken every `TAKE_EVERY` seconds of the cinematic, and as it stops (Record again, Esc, Space, its
 * end) the take, simplified, is the camera lane's keys over the stretch: one step of the history
 *
 * @internal
 */
export function createRecorder(model: CinematicModel, tolerance: TakeTolerance = TAKE_TOLERANCE) {
	const [take, setTake] = createSignal<{ lane?: string; samples: CameraSample[] }>()
	const recording = () => !!take()
	const sample = (at: number) => {
		const now = take()
		if (!now) return
		const last = now.samples.at(-1)
		if (last && at <= last.at + 1e-6) return
		now.samples.push({ at, value: model.viewShot() })
	}
	/** Lets the view be flown while the cinematic plays: its keys and dragging the editor's again */
	const free = () => {
		if (model.editor.camera.held) model.editor.camera.held = false
	}
	const start = () => {
		const now = model.def()
		if (!now || take()) return
		if (!model.previewOn()) model.previewOn.set(true)
		if (!model.previewing()) return void model.editor.say('The preview shows nowhere (Play here is on, or the panel is hidden): it records nothing')
		model.pause()
		const lane = now.lanes.find((each) => each.kind === 'camera' && !model.has('locked', each.id))?.id
		if (!lane && now.lanes.some((each) => each.kind === 'camera'))
			return void model.editor.say('Every camera lane is locked: unlock one to record onto it')
		setTake({ lane, samples: [] })
		// the camera's lanes are not played meanwhile: the view is the hand's
		model.mutePreview(new Set(now.lanes.filter((each) => each.kind === 'camera').map((each) => each.id)))
		model.play()
		free()
		sample(model.playhead())
		model.editor.say('Recording the camera: fly the view; Record again, Esc or Space stops')
	}
	/** Stops the take: kept (simplified, the camera lane's keys over its stretch, one step of the history), or let go of */
	const stop = (keep = true) => {
		const now = take()
		if (!now) return
		sample(model.player.time)
		setTake(undefined)
		model.pause()
		model.mutePreview(new Set())
		if (!keep) return
		if (now.samples.length < 2) return void model.editor.say('Too short a take: nothing recorded')
		const keys = simplifyTake(now.samples, tolerance)
		const from = now.samples[0].at
		const to = now.samples.at(-1)!.at
		model.edit('Record the camera', (current, picked) => {
			let base = current
			let lane = now.lane && current.lanes.some((each) => each.id === now.lane) ? now.lane : undefined
			if (!lane) ({ def: base, lane } = addLane(current, 'camera', { index: 0 }))
			return keys.length ? putTake(base, lane, keys) : { def: base, selection: picked }
		})
		model.editor.say(
			`Recorded the camera from ${formatTime(from, model.fps)} to ${formatTime(to, model.fps)}: ${keys.length} keys of ${now.samples.length} taken`
		)
	}
	const toggle = () => (take() ? stop() : start())
	onCleanup(
		model.panel.frame(() => {
			const now = take()
			if (!now) return
			// stopped (Space, its end, a loop round again): the take is over
			const t = model.player.time
			const last = now.samples.at(-1)
			if (!model.playing() || (last && t < last.at - 1e-6)) return stop()
			free()
			if (!last || t - last.at >= TAKE_EVERY - 1e-6) sample(t)
		})
	)
	onCleanup(model.addAction('record', () => (toggle(), true)))
	onCleanup(model.addAction('deselect', () => (recording() ? (stop(), true) : false)))
	onCleanup(() => stop(false))
	return { recording, start, stop, toggle }
}
