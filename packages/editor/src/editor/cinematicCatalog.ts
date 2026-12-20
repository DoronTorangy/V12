import { formatTime } from '@v12-engine/client/common'
import type { MapProblem } from '@v12-engine/engine'
import type { CinematicDef, LaneItem, RefDef } from '@v12-engine/client'
import { isKey } from '@v12-engine/client/common'
import type { CinematicNames, LaneDef, LaneField } from '@v12-engine/client'
import { LaneRegistry } from '@v12-engine/client/common'
import { BUILT_IN_LANES, PRESET_FX } from '@v12-engine/client/common'
import { cinematicIdOf, CinematicFiles, fieldOf } from './cinematic'
import type { EditorClient } from './EditorClient'
import { mediaNames } from './assets/media'
import type { PanelSearchEntry } from './panels'

/*
 * The game's cinematics as the editor knows them all at once (cinematic plan E4), not only the one the Cinematic panel
 * shows: each file of `cinematics/` read and kept, read again as it changes (here, on disk, in another tab), so that
 * the checks of the map (the Problems panel) and the search of everything (⌘K) can say what is in them without waiting
 * for a file.
 *
 * A cinematic talks of the map's things by name: a unit placed on the map (`hero`), a region, a view, a path a rail
 * runs along, another cinematic it includes. A name the map no longer has (a unit renamed) is a problem until the map or
 * the cinematic is changed to agree, said with where it is (`td.intro: no unit is called "hero" on the map, Dialog at
 * 2s`); a click on it opens the panel on that clip. What a name may be is what the lane's fields say they are
 * (`LaneField.kind`: `unit`, `region`, `camera`...), and a lane of a game's checks its own (`LaneEditor.check`).
 */

/**
 * The rule a cinematic's problems break: what silences them for a map (`GameMap.silence`) or a game
 *
 * @internal
 */
export const CINEMATIC_RULE = 'cinematic'

export type { CinematicNames } from '@v12-engine/client'
/**
 * The entry of the Cinematic panel a problem or a search opens at (`panel.onReveal`): a cinematic, a marker, an item
 *
 * @internal
 */
export const cinematicEntry = {
	cinematic: (id: string) => `c:${id}`,
	marker: (id: string, index: number) => `m:${id}:${index}`,
	item: (id: string, lane: string, index: number) => `i:${id}:${index}:${lane}`
}

/**
 * An entry of the Cinematic panel read back: what to open, and what to select there
 *
 * @internal
 */
export function readCinematicEntry(entry: string): { id: string; marker?: number; item?: { lane: string; index: number } } | undefined {
	const [kind, id, index, ...lane] = entry.split(':')
	if (!id) return undefined
	if (kind === 'c') return { id }
	if (kind === 'm') return { id, marker: Number(index) }
	if (kind === 'i') return { id, item: { lane: lane.join(':'), index: Number(index) } }
	return undefined
}

/**
 * What is wrong with a cinematic's names: each a problem of the map's (rule `cinematic`, a warning) that opens the
 * Cinematic panel on the item it is about (`reveal`)
 *
 * @beta
 */
export function cinematicProblems(def: CinematicDef, names: CinematicNames, lanes: LaneRegistry): MapProblem[] {
	const out: MapProblem[] = []
	const units = new Set([...names.units, ...Object.keys(def.refs ?? {}), ...Object.keys(def.params ?? {}), ...spawnedIn(def)])
	const say = (message: string, entry: string) =>
		out.push({ message: `${def.id}: ${message}`, rule: CINEMATIC_RULE, reveal: { panel: 'cinematic', entry } })
	for (const [name, ref] of Object.entries(def.refs ?? {})) {
		const wrong = refProblem(ref, names, def)
		if (wrong) say(`the ref ${name}: ${wrong}`, cinematicEntry.cinematic(def.id))
	}
	for (const lane of def.lanes) {
		const laneDef = lanes.get(lane.kind)
		if (!laneDef) {
			say(`nothing plays a lane of the kind ${lane.kind} (no lane of the game’s is registered for it)`, cinematicEntry.cinematic(def.id))
			continue
		}
		const where = (item: LaneItem) => `${lane.name ?? laneDef.name} at ${formatTime(item.at)}`
		lane.items.forEach((item, index) => {
			const entry = cinematicEntry.item(def.id, lane.id, index)
			for (const wrong of itemProblems(item, laneDef, units, names, def)) say(`${wrong}, ${where(item)}`, entry)
		})
	}
	return out
}

/**
 * What is wrong with each item of a cinematic, by `lane:index` (`itemKey`): what the timeline marks on its clips, and
 * the next one the panel's key goes to
 *
 * @internal
 */
export function cinematicItemProblems(def: CinematicDef, names: CinematicNames, lanes: LaneRegistry): Map<string, string[]> {
	const out = new Map<string, string[]>()
	const units = new Set([...names.units, ...Object.keys(def.refs ?? {}), ...Object.keys(def.params ?? {}), ...spawnedIn(def)])
	for (const lane of def.lanes) {
		const laneDef = lanes.get(lane.kind)
		if (!laneDef) continue
		lane.items.forEach((item, index) => {
			const wrong = itemProblems(item, laneDef, units, names, def)
			if (wrong.length) out.set(itemKey(lane.id, index), wrong)
		})
	}
	return out
}

/** An item of a cinematic as a key of a map: its lane's id and its place there */
export const itemKey = (lane: string, index: number) => `${lane}:${index}`

/** What is wrong with a ref: a name it gives the map has not */
function refProblem(ref: RefDef, names: CinematicNames, def: CinematicDef): string | undefined {
	if ('name' in ref) return ref.name && !names.units.has(ref.name) ? `no unit is called "${ref.name}" on the map` : undefined
	if ('region' in ref) return ref.region && !names.regions.has(ref.region) ? `the map has no region "${ref.region}"` : undefined
	if ('camera' in ref) return ref.camera && !names.cameras.has(ref.camera) ? `the map has no view "${ref.camera}"` : undefined
	if ('param' in ref) return ref.param && !def.params?.[ref.param] ? `the cinematic has no param "${ref.param}"` : undefined
	if ('query' in ref) {
		const near = ref.query.near
		if (typeof near === 'string' && !def.refs?.[near] && !names.units.has(near))
			return `it is near "${near}", which is neither a ref nor a unit of the map`
	}
	return undefined
}

/** The units a cinematic puts down itself (the director's `spawn`, campaign plan CI1), by the names its items give them */
const spawnedIn = (def: CinematicDef): string[] =>
	def.lanes.flatMap((lane) =>
		lane.items.flatMap((item) => {
			const { spawn, unit } = item as { spawn?: unknown; unit?: unknown }
			return typeof spawn === 'string' && typeof unit === 'string' ? [unit] : []
		})
	)

/** A file's name that is an address rather than a path in the game's folder: `https://...`, `/clips/a.mp4`, `./a.mp4` */
const ADDRESS = /^([a-z][a-z\d+.-]*:|\/|\.\.?\/)/i

/** The names an item gives that are not there, by its lane's fields */
function itemProblems(item: LaneItem, lane: LaneDef, units: ReadonlySet<string>, names: CinematicNames, def: CinematicDef): string[] {
	const out: string[] = []
	fieldProblems(item, (lane.editor?.fields ?? []) as readonly LaneField[], out, units, names)
	// another cinematic played inside this one (D3)
	const include = (item as Record<string, unknown>).include
	if (!isKey(item) && typeof include === 'string' && include && !names.cinematics.has(include))
		out.push(`there is no cinematic "${include}" to include`)
	const own = lane.editor?.check?.(item, names, def)
	if (own) out.push(...[own].flat())
	return out
}

/** The names the fields of an item, or of a step of its, give that are not there: into `out` */
function fieldProblems(item: LaneItem, fields: readonly LaneField[], out: string[], units: ReadonlySet<string>, names: CinematicNames): void {
	const unit = (name: unknown) => {
		if (typeof name === 'string' && name && !units.has(name)) out.push(`no unit is called "${name}" on the map`)
	}
	for (const field of fields) {
		if (field.when && !field.when(item)) continue
		const value = fieldOf(item, field.key)
		if (value === undefined || value === '') continue
		switch (field.kind) {
			case 'unit':
			case 'ref':
				for (const each of [value].flat()) unit(each)
				break
			case 'region':
				if (typeof value === 'string' && !names.regions.has(value)) out.push(`the map has no region "${value}"`)
				break
			case 'fx':
				if (names.effects && typeof value === 'string' && !names.effects.has(value))
					out.push(
						value in PRESET_FX
							? `the game has not taken the ready-made effect "${value}" (pick it again in the Inspector to take it)`
							: `the game has no effect "${value}" (yet: the code is to have it)`
					)
				break
			case 'sound':
				if (names.sounds && typeof value === 'string' && !names.sounds.has(value)) out.push(`the game has no sound "${value}"`)
				break
			case 'video':
				// an address of its own (`https://...`) is not the game's to have
				if (names.videos && typeof value === 'string' && !ADDRESS.test(value) && !names.videos.has(value))
					out.push(`the game has no video "${value}"`)
				break
			case 'speaker':
				if (names.speakers && typeof value === 'string' && !names.speakers.has(value) && !units.has(value))
					out.push(`the game has no speaker "${value}"`)
				break
			case 'camera': {
				if (typeof value === 'string') {
					if (!names.cameras.has(value)) out.push(`the map has no view "${value}"`)
					break
				}
				const shot = value as Record<string, unknown>
				if (typeof shot.view === 'string' && shot.view && !names.cameras.has(shot.view)) out.push(`the map has no view "${shot.view}"`)
				if (typeof shot.rail === 'string' && shot.rail && !names.paths.has(shot.rail)) out.push(`the map has no path "${shot.rail}" to run along`)
				const look = shot.lookAt as { unit?: unknown } | undefined
				if (look && typeof look.unit === 'string') unit(look.unit)
				break
			}
			// the steps of a sequence, by the fields of a step
			case 'steps':
				for (const step of [value].flat() as LaneItem[]) if (step) fieldProblems(step, field.fields?.() ?? [], out, units, names)
				break
		}
	}
}

/**
 * The lanes the editor knows: the client's own, the game's (`GameView.cinematics.lanes`) and those of its editor's extensions (`editor.lanes`)
 *
 * @internal
 */
export function editorLanes(editor: Pick<EditorClient, 'lanes' | 'view'>): LaneRegistry {
	return editor.lanes?.registry() ?? new LaneRegistry([...BUILT_IN_LANES, ...(editor.view.cinematics?.lanes ?? [])])
}

/**
 * What the map and the game's files name now, for the checks of the cinematics
 *
 * @internal
 */
export function namesOf(
	editor: Pick<EditorClient, 'map' | 'view'> & Partial<Pick<EditorClient, 'assets' | 'assetIndex' | 'pack'>>,
	cinematics: Iterable<string>
): CinematicNames {
	const named = (list: readonly { name?: string }[]) => new Set(list.flatMap((each) => (each.name ? [each.name] : [])))
	const { map } = editor
	return {
		units: named(map.objects),
		regions: named(map.regions),
		cameras: named(map.cameras),
		paths: named(map.paths),
		cinematics: new Set(cinematics),
		speakers: editor.view.cinematics?.speakers ? new Set(Object.keys(editor.view.cinematics?.speakers)) : undefined,
		effects: editor.view.fx?.defs ? new Set(Object.keys(editor.view.fx.defs)) : undefined,
		// the sounds there are, once the files are known (none known: none said missing)
		sounds: editor.assets?.soundNames().length ? new Set(editor.assets.soundNames()) : undefined,
		// the videos there are, once the listing of the files has been read (the shared ones are only in it): none read, none said missing
		videos: videosOf(editor)
	}
}

/** The videos the editor knows of, by their path in `videos/`, once the listing of the files has been read */
function videosOf(editor: Partial<Pick<EditorClient, 'assets' | 'assetIndex' | 'pack'>>): ReadonlySet<string> | undefined {
	const { assets, assetIndex, pack } = editor
	if (!assets || !assetIndex?.all.length || !pack) return undefined
	return new Set(mediaNames({ assets, assetIndex, pack }, 'video').keys())
}

/** How often the list of the folder is asked for again, for a file made elsewhere (on disk), in milliseconds */
const LIST_EVERY = 5000

/**
 * What the cinematics' catalog reaches of the editor: these, and nothing else of it
 *
 * @beta
 */
export type CinematicCatalogHost = Pick<EditorClient, 'doc' | 'files' | 'lanes' | 'map' | 'view'> &
	Partial<Pick<EditorClient, 'assets' | 'assetIndex' | 'pack'>>

/**
 * The game's cinematics, each read and kept as it changes: see the top of this file. `defs()` and `failed()` as they
 * are now; `problems()` what is wrong with them against the map as it is now
 *
 * @beta
 */
export class CinematicCatalog {
	private readonly read = new Map<string, CinematicDef>()
	private readonly broken = new Map<string, string>()
	private readonly watching = new Map<string, () => void>()
	private readonly stops: (() => void)[] = []
	private files?: CinematicFiles
	private started = false
	private checked?: { version: number; defs: number; problems: MapProblem[] }
	private changes = 0

	constructor(
		private readonly editor: CinematicCatalogHost,
		private readonly changed: () => void = () => {}
	) {}

	/** Begins reading the game's cinematics, and keeping them as they change */
	start(): void {
		if (this.started || !this.editor.files) return
		this.started = true
		this.files = new CinematicFiles(this.editor.files, () => editorLanes(this.editor).list())
		void this.refresh()
		// one written here (the panel's edit, a new one, a rename) is read again at once; one made elsewhere, as the list is asked again
		this.stops.push(
			this.editor.files.onChange((path) => {
				const id = cinematicIdOf(path)
				if (id) void this.load(id)
			})
		)
		// a video taken in, or the listing read: checked again
		const listed = this.editor.assetIndex?.watch(() => {
			this.changes++
			this.changed()
		})
		if (listed) this.stops.push(listed)
		const timer = setInterval(() => {
			if (typeof document === 'undefined' || document.visibilityState !== 'hidden') void this.refresh()
		}, LIST_EVERY)
		this.stops.push(() => clearInterval(timer))
	}

	/** The cinematics read, by id */
	defs(): ReadonlyMap<string, CinematicDef> {
		return this.read
	}

	/** The ids of the cinematics there are files of, read or not */
	ids(): string[] {
		return [...new Set([...this.read.keys(), ...this.broken.keys()])].sort()
	}

	/** The cinematics whose file does not read, and why */
	failed(): ReadonlyMap<string, string> {
		return this.broken
	}

	/** What is wrong with the game's cinematics against the map as it is now: worked out again as either changes */
	problems(): MapProblem[] {
		const version = this.editor.doc.version
		if (this.checked && this.checked.version === version && this.checked.defs === this.changes) return this.checked.problems
		const names = namesOf(this.editor, this.ids())
		const lanes = editorLanes(this.editor)
		const problems: MapProblem[] = []
		for (const [id, error] of this.broken)
			problems.push({
				message: `cinematics/${id}.json does not read: ${error}`,
				error: true,
				rule: CINEMATIC_RULE,
				reveal: { panel: 'cinematic', entry: cinematicEntry.cinematic(id) }
			})
		for (const def of this.read.values()) problems.push(...cinematicProblems(def, names, lanes))
		this.checked = { version, defs: this.changes, problems }
		return problems
	}

	/** Reads the list of the folder again: those new read, those gone forgotten */
	async refresh(): Promise<void> {
		const files = this.files
		if (!files) return
		const ids = await files.list().catch(() => undefined)
		if (!ids) return
		for (const id of [...this.watching.keys()]) if (!ids.includes(id)) this.forget(id)
		await Promise.all(ids.filter((id) => !this.watching.has(id)).map((id) => this.load(id)))
	}

	/** Stops keeping them */
	dispose(): void {
		for (const stop of this.stops.splice(0)) stop()
		for (const stop of this.watching.values()) stop()
		this.watching.clear()
	}

	private async load(id: string): Promise<void> {
		const files = this.files
		if (!files) return
		if (!this.watching.has(id))
			this.watching.set(
				id,
				files.watch(id, () => void this.load(id))
			)
		try {
			const def = await files.read(id)
			if (def) {
				this.read.set(id, def)
				this.broken.delete(id)
			} else this.forget(id)
		} catch (error) {
			this.read.delete(id)
			this.broken.set(id, error instanceof Error ? error.message : String(error))
		}
		this.changes++
		this.changed()
	}

	private forget(id: string): void {
		this.watching.get(id)?.()
		this.watching.delete(id)
		const had = this.read.delete(id) || this.broken.delete(id)
		if (had) {
			this.changes++
			this.changed()
		}
	}
}

/**
 * The game's cinematics and their markers for the search of everything (⌘K; "c intro" searches them alone): a
 * cinematic picked opens in the Cinematic panel, a marker at its moment, selected
 *
 * @internal
 */
export function cinematicSearch(editor: EditorClient): PanelSearchEntry[] {
	const out: PanelSearchEntry[] = []
	for (const def of editor.cinematics.defs().values()) {
		const label = def.name ?? def.id
		out.push({
			id: cinematicEntry.cinematic(def.id),
			label,
			kind: 'Cinematic',
			detail: `cinematics/${def.id}.json`,
			words: `cinematic cutscene ${def.id} ${def.lanes.map((lane) => lane.name ?? lane.kind).join(' ')}`
		})
		def.markers.forEach((marker, index) =>
			out.push({
				id: cinematicEntry.marker(def.id, index),
				label: marker.name,
				kind: marker.kind === 'section' ? 'Section of a cinematic' : 'Marker of a cinematic',
				detail: `${label} · ${formatTime(marker.at)}`,
				icon: 'marker',
				words: `marker ${def.id} ${label}`
			})
		)
	}
	return out
}
