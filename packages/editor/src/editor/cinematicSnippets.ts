import type { CinematicDef, LaneItem, Marker } from '@v12-engine/client'
import { isKey } from '@v12-engine/client/common'
import {
	type CinematicClipboard,
	type CinematicEdit,
	CINEMATIC_ID,
	CINEMATICS_FOLDER,
	copySelection,
	type CinematicSelection,
	type EditOptions,
	paste
} from './cinematic'
import type { EditorGameFiles } from './gameFiles'

/*
 * Templates and snippets of the Cinematic panel (CN40): a group of items put in at the playhead at once, as a paste
 * puts what was copied. The editor's own (an intro, an outro, a talk, an explosion) are made for the view as it is (the
 * camera's keys where it looks, the game's speakers); a game's are the user's, a selection saved under a name, a file
 * each in `cinematics/snippets/<name>.json` (in git with the rest; the game's `cinematics/*.json` reads none of them).
 *
 * Put in, a snippet is pasted (`paste`): each lane's items onto a lane of their kind where they lie over nothing, else a
 * new one; the lanes a cinematic has none of yet are made. Its times are from the playhead.
 */

/**
 * The folder of a game's snippets of cinematics, a file each (`cinematics/snippets/talk.json`)
 *
 * @beta
 */
export const SNIPPETS_FOLDER = `${CINEMATICS_FOLDER}/snippets`

/**
 * A group of items to put in a cinematic at once: items with the lane they were on and its kind, and markers, their
 * times from its start (`CinematicClipboard`, named)
 *
 * @beta
 */
export interface CinematicSnippet extends CinematicClipboard {
	/** The snippet's name, the file it is kept under in the snippets folder */
	name: string
	/** What the menus call it: its name when left out */
	label?: string
	/** What it puts in, for a tooltip */
	hint?: string
}

/**
 * What a template of the editor's is made for: the view as a shot of the camera (`viewShot`), the game's speakers and
 * effects (the first of them are used)
 *
 * @beta
 */
export interface SnippetContext {
	/** The view as a camera shot (`x`, `z`, `distance`, `yaw`, `pitch`...), used by templates that put in a shot */
	pose: Record<string, unknown>
	/** The game's speakers' ids; a template that needs one uses the first */
	speakers?: readonly string[]
	/** The game's effects' ids; a template that needs one uses the first */
	effects?: readonly string[]
	/** The units named on the map */
	units?: readonly string[]
}

/**
 * A template of the editor's: made for the view as it is when it is put in
 *
 * @beta
 */
export interface SnippetTemplate {
	/** The template's id, what a snippet made from it is named by */
	name: string
	/** The text the template is listed under */
	label: string
	/** What the template puts in, for a tooltip */
	hint: string
	/** Makes a snippet from the context: the items and markers to put in a cinematic */
	make(context: SnippetContext): CinematicSnippet
}

const shot = (pose: Record<string, unknown>, change: Record<string, number>) => {
	const out: Record<string, unknown> = { ...pose }
	for (const [key, by] of Object.entries(change))
		out[key] = Math.round(((typeof pose[key] === 'number' ? (pose[key] as number) : 0) + by) * 1000) / 1000
	return out
}
const item = (lane: string, kind: string, fields: Record<string, unknown>) => ({ lane, kind, item: fields as unknown as LaneItem })

/**
 * The editor's templates: an intro, an outro, a talk of two, an explosion, a duel
 *
 * @beta
 */
export const SNIPPET_TEMPLATES: readonly SnippetTemplate[] = [
	{
		name: 'intro',
		label: 'Intro',
		hint: 'The letterbox in, a fade from black, and the camera pushed in to where the view looks over 4 seconds',
		make: ({ pose }) => ({
			name: 'intro',
			label: 'Intro',
			items: [
				item('camera', 'camera', { at: 0, value: shot(pose, { distance: (Number(pose.distance) || 30) * 0.4 }) }),
				item('camera', 'camera', { at: 4, value: { ...pose }, ease: 'inOutQuad' }),
				item('screen', 'screen', { at: 0, for: 8, letterbox: true, in: 1 }),
				item('screen', 'screen', { at: 0, for: 2, fade: 1, in: 0, out: 2 })
			],
			markers: []
		})
	},
	{
		name: 'outro',
		label: 'Outro',
		hint: 'A fade to black over 2 seconds, the letterbox out, the music faded away',
		make: () => ({
			name: 'outro',
			label: 'Outro',
			items: [
				item('screen', 'screen', { at: 0, for: 3, letterbox: true, in: 0, out: 1 }),
				item('screen', 'screen', { at: 1, for: 2, fade: 1, in: 2, out: 0 }),
				item('audio', 'audio', { at: 0, music: null, crossfade: 3 })
			],
			markers: []
		})
	},
	{
		name: 'dialog',
		label: 'Dialog exchange',
		hint: 'Two speakers, four lines, the camera cutting from one side to the other with each (the game’s first two speakers)',
		make: ({ pose, speakers = [] }) => {
			const a = speakers[0] ?? 'speaker'
			const b = speakers[1] ?? speakers[0] ?? 'speaker'
			const lines = [
				{ by: a, side: 'left', text: 'A line of the first.' },
				{ by: b, side: 'right', text: 'The other answers.' },
				{ by: a, side: 'left', text: 'The first again.' },
				{ by: b, side: 'right', text: 'And the last word.' }
			]
			return {
				name: 'dialog',
				label: 'Dialog exchange',
				items: lines.flatMap((line, i) => [
					item('dialog', 'dialog', { at: i * 3, for: 2.8, speaker: line.by, text: line.text, side: line.side }),
					// shot and reverse shot: a cut to each side as each speaks
					item('camera', 'camera', { at: i * 3, value: shot(pose, { yaw: i % 2 ? 0.35 : -0.35 }), hold: true })
				]),
				markers: []
			}
		}
	},
	{
		name: 'explosion',
		label: 'Explosion beat',
		hint: 'An effect where the view looks, the camera shaken, a sound and a white flash, all at once',
		make: ({ pose, effects = [] }) => ({
			name: 'explosion',
			label: 'Explosion beat',
			items: [
				item('fx', 'fx', {
					at: 0,
					for: 1.5,
					fx: effects.find((name) => /explo|blast|boom/i.test(name)) ?? effects[0] ?? 'explosion',
					where: { x: Number(pose.x) || 0, z: Number(pose.z) || 0 }
				}),
				item('camera', 'camera', { at: 0, for: 0.6, shake: 1 }),
				item('audio', 'audio', { at: 0, sound: 'explosion' }),
				item('screen', 'screen', { at: 0, for: 0.4, flash: '#ffffff', in: 0, out: 0 })
			],
			markers: []
		})
	},
	{
		name: 'duel',
		label: 'Duel',
		hint: 'The first two units named on the map fight with a fixed outcome: the first kills the second on a blow after 4 seconds, both unhurt until then',
		make: ({ units = [] }) => ({
			name: 'duel',
			label: 'Duel',
			items: [
				item('units', 'units', { at: 0, unit: units[0] ?? 'attacker', fight: { target: units[1] ?? 'defender', outcome: 'kill', seconds: 4 } })
			],
			markers: []
		})
	}
]

/**
 * Puts a snippet in a cinematic at a time, as a paste: each lane's items onto a lane of their kind where they lie over
 * nothing, else onto a new one (the lanes it has none of yet are made). What was put in is selected
 *
 * @beta
 */
export function insertSnippet(def: CinematicDef, snippet: CinematicClipboard, at: number, options: EditOptions = {}): CinematicEdit {
	return paste(def, snippet, at, undefined, options)
}

/**
 * What is selected, as a snippet of a name: its times from the first of it
 *
 * @beta
 */
export function snippetOf(def: CinematicDef, selection: CinematicSelection, name: string): CinematicSnippet {
	return { name, ...copySelection(def, selection) }
}

/**
 * A snippet read from its file, checked: its items `{ lane, kind, item: { at } }`, its markers `{ at, name }`. Throws with
 * the path of what is wrong
 *
 * @beta
 */
export function readSnippet(json: unknown, name: string): CinematicSnippet {
	const what = `${SNIPPETS_FOLDER}/${name}.json`
	if (!json || typeof json !== 'object' || Array.isArray(json)) throw new Error(`${what} is { items, markers }`)
	const raw = json as Record<string, unknown>
	if (!Array.isArray(raw.items)) throw new Error(`${what}.items is a list of { lane, kind, item }`)
	const items = raw.items.map((each: unknown, i) => {
		const entry = each as { lane?: unknown; kind?: unknown; item?: { at?: unknown } } | null
		if (!entry || typeof entry.lane !== 'string' || typeof entry.kind !== 'string' || typeof entry.item?.at !== 'number')
			throw new Error(`${what}.items[${i}] is { lane, kind, item: { at, ... } }`)
		return { lane: entry.lane, kind: entry.kind, item: entry.item as LaneItem }
	})
	const markers = (Array.isArray(raw.markers) ? raw.markers : []).map((each: unknown, i) => {
		const marker = each as Partial<Marker> | null
		if (!marker || typeof marker.at !== 'number' || typeof marker.name !== 'string') throw new Error(`${what}.markers[${i}] is { at, name }`)
		return marker as Marker
	})
	return {
		name,
		...(typeof raw.label === 'string' && { label: raw.label }),
		...(typeof raw.hint === 'string' && { hint: raw.hint }),
		items,
		markers
	}
}

/** What a snippet's file holds: its fields in one order, so that it reads in a diff */
function writeSnippet(snippet: CinematicSnippet): unknown {
	return {
		...(snippet.label && { label: snippet.label }),
		...(snippet.hint && { hint: snippet.hint }),
		items: snippet.items.map(({ lane, kind, item }) => ({ lane, kind, item })),
		markers: snippet.markers
	}
}

/**
 * What a snippet puts in, in a few words: `3 items on camera, screen`
 *
 * @beta
 */
export function snippetSummary(snippet: CinematicClipboard): string {
	const kinds = [...new Set(snippet.items.map((each) => each.kind))]
	const keys = snippet.items.filter((each) => isKey(each.item)).length
	const count = snippet.items.length
	const parts = [`${count} item${count === 1 ? '' : 's'}${kinds.length ? ` on ${kinds.join(', ')}` : ''}`]
	if (keys) parts.push(`${keys} of them keys`)
	if (snippet.markers.length) parts.push(`${snippet.markers.length} marker${snippet.markers.length === 1 ? '' : 's'}`)
	return parts.join(', ')
}

/**
 * The snippets of a game's cinematics as files (`cinematics/snippets/<name>.json`), through `editor.files`: what is
 * written is a change until the map is saved (Ctrl+S)
 *
 * @beta
 */
export class SnippetFiles {
	constructor(private readonly files: EditorGameFiles) {}

	/** The names of the game's snippets, in order */
	async list(): Promise<string[]> {
		const paths = await this.files.list(SNIPPETS_FOLDER).catch(() => [])
		return paths
			.map((path) => new RegExp(`^${SNIPPETS_FOLDER}/([^/]+)\\.json$`).exec(path)?.[1])
			.filter((name): name is string => !!name)
			.sort()
	}

	/** A snippet by its name: nothing for one that is not there; what is wrong with one, thrown */
	async read(name: string): Promise<CinematicSnippet | undefined> {
		const text = await this.files.read(`${SNIPPETS_FOLDER}/${name}.json`)
		return text === undefined ? undefined : readSnippet(JSON.parse(text), name)
	}

	/** Every snippet that reads; those that do not are left out */
	async all(): Promise<CinematicSnippet[]> {
		const read = await Promise.all((await this.list()).map((name) => this.read(name).catch(() => undefined)))
		return read.filter((snippet): snippet is CinematicSnippet => !!snippet)
	}

	/** Writes a snippet to its file, by its name (words, digits, dots and dashes, as a cinematic's id) */
	async write(snippet: CinematicSnippet): Promise<void> {
		if (!CINEMATIC_ID.test(snippet.name)) throw new Error(`"${snippet.name}" is not a snippet's name: words, digits, dots and dashes`)
		return this.files.write(`${SNIPPETS_FOLDER}/${snippet.name}.json`, writeSnippet(snippet))
	}

	/** Takes a snippet's file away */
	remove(name: string): Promise<void> {
		return this.files.remove(`${SNIPPETS_FOLDER}/${name}.json`)
	}
}
