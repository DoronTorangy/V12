import type { Logger } from '@v12-engine/engine'
import { readRef, type RefResolver } from './refs'
import type { CutUiContent } from './cutUi'
import { codeKey, codeValue } from '#client/client/codeText'
import { clientLog } from '#client/client/log'
import type { Cinematic, CinematicTrack, Cut, CutHooks, PlayOptions } from '#client/client/cinematic'
import type { AnyLane, LaneDef, RawItem } from './lanes'
import { BUILT_IN_LANES } from './lanes/index'
import { bool, isObject, list, seconds, text } from '@v12-engine/engine'

/**
 * The cinematic as data: what the editor's Cinematic panel edits, a game keeps in `cinematics/<id>.json`, and the
 * runtime plays (`cut.play(def)`). It is the one model the whole system shares: a script (`Cinematic`, a function of a
 * `Cut`) drives the same lanes through the cut's methods, so what is made in the editor and what is written in code are
 * not two systems but two ways into one.
 *
 * A cinematic is lanes of things on a clock, the way a film editor's timeline is. A lane holds either keys (a value at
 * a time, joined by a curve: where the camera is, how dark the grade) or clips (something that starts at a time and
 * lasts: a line of dialog, a letterbox, a wait). Keys are sampled: ask what the value is at a time and get it, pure, so
 * scrubbing backwards is free. Clips are run: they start, do, and end. Markers are named moments (a hook runs there, a
 * script waits for one, the editor jumps to one). Params are what the cinematic expects to be handed when it is played
 * (the road of the map being played, the hero); refs are the things it talks of by name, resolved when they are needed.
 *
 * This file is the data and its reading and writing only: `readCinematic` checks a file and fills what it leaves out;
 * `writeCinematic` gives JSON that reads in a diff; `cinematicCode` the same as a script; `trackToCinematic` brings a `tracks.json` track (the model before
 * this one) in. What each lane's items mean is each lane's (`cinematics/lanes`, from A3); how they are played on time
 * is the cut's (`cinematic.ts`, the clock from A2)
 */

/**
 * A key of a lane: the lane's value at a moment (`at`, in seconds from the start of the cinematic), reached along a
 * curve named by `ease` (`ease` of `viewTimers`: `linear`, `inOutQuad`, `outBack`...; straight when left out). What
 * `value` is depends on the lane: a pose or a view's name for the camera, a colour for a tint
 *
 * @beta
 */
export interface Key {
	/** The moment of the key, in seconds from the start of the cinematic */
	at: number
	/** The lane's value at that moment; its shape depends on the lane */
	value: unknown
	/** The name of the curve the value is reached along from the key before; straight when left out */
	ease?: string
}

/**
 * A clip of a lane: something that starts at `at` and lasts `for` seconds (as long as it takes when left out: a line
 * for as long as it is read, a clip of a unit until its animation ends). The rest of its fields are the lane's: a line
 * has a `speaker` and `text`, a unit's clip a `unit` and `clip`. `when` is a condition it is played under (A5: on a
 * param, on a ref being alive); `ease` how it comes in, where the lane eases
 *
 * @public
 */
export interface Clip {
	/** The moment the clip starts, in seconds from the start of the cinematic */
	at: number
	/** Seconds the clip lasts; as long as what it plays takes when left out */
	for?: number
	/** The name of the curve it comes in along, where the lane eases */
	ease?: string
	/** A condition it is played under; always played when left out */
	when?: Condition
	/**
	 * It lasts as long as what it plays (a sound, a video: its lane's `LaneRun.ended`), not `for`: over as that ends.
	 * The editor keeps `for` at the file's length, which the cinematic's own length goes by
	 */
	whole?: boolean
	/** Its name for code (`cut.running(id)`, the hooks `item:<id>:start` and `item:<id>:end`), and for pins */
	id?: string
	/** The rest of a clip's fields, which belong to its lane */
	[field: string]: unknown
}

/**
 * A condition a clip is played under, or a wait waits on. The words it is made of are A5's (`{ param: 'hard' }`,
 * `{ ref, alive }`, `{ any }`, `{ all }`, `{ not }`) and the world's (`{ arrived: unit }`, `{ dead: unit }`,
 * `{ inRange: [a, b, cells] }`)
 *
 * @beta
 */
export type Condition = Record<string, unknown>

/**
 * What a lane holds at a moment: a key or a clip. A key is told by its `value`
 *
 * @beta
 */
export type LaneItem = Key | Clip

/**
 * Whether an item of a lane is a key (a value at a moment) rather than a clip (something that lasts)
 *
 * @beta
 */
export const isKey = (item: LaneItem): item is Key => 'value' in item

/**
 * A lane of a cinematic: what it holds (`kind`: `camera`, `dialog`, `units`... or a kind of the game's own), its items
 * by time, and what the editor calls it. A muted lane is kept but not played: the editor's way of trying without
 *
 * @beta
 */
export interface LaneData {
	/** Its own among the cinematic's lanes: a cinematic may have two lanes of one kind (two units' clips side by side) */
	id: string
	/** The lane's kind: `camera`, `dialog`, `units`... or a kind of the game's own, as registered in the lane registry */
	kind: string
	/** What the editor calls the lane */
	name?: string
	/** A group of lanes it is drawn in, by its name: lanes of one group side by side, folded away together (the editor's) */
	group?: string
	/** Whether the lane is kept but not played */
	muted?: boolean
	/** The lane's keys or clips, by time */
	items: LaneItem[]
}

/**
 * A named moment: where a hook runs (`marker:<name>`, A4), where a script waits (`cut.untilMarker`), where the editor
 * jumps to. The colour is the editor's flag of it
 *
 * @beta
 */
export interface Marker {
	/** The moment the marker marks, in seconds from the start of the cinematic */
	at: number
	/** The marker's name, as hooks (`marker:<name>`) and `cut.untilMarker` use it */
	name: string
	/** The colour of the marker's flag in the editor, as CSS has it */
	color?: string
	/**
	 * A section's start (D3): a long cinematic in parts the editor folds and code plays one at a time
	 * (`cut.section(name)`), each to the next section's marker
	 */
	kind?: 'section'
}

/**
 * What kind of thing a param is: a number, words, on or off, one of a few, a point of the map, a line of points (a
 * road), a unit, a region, a camera of the map by its name, or any plain data. The editor's Inspector draws a field for
 * each; the runtime checks what it is handed against it
 *
 * @beta
 */
export type ParamKind = 'number' | 'text' | 'toggle' | 'choice' | 'point' | 'points' | 'unit' | 'region' | 'camera' | 'data'

/**
 * The kinds a param can be
 *
 * @internal
 */
export const PARAM_KINDS: readonly ParamKind[] = ['number', 'text', 'toggle', 'choice', 'point', 'points', 'unit', 'region', 'camera', 'data']

/**
 * A param a cinematic expects to be handed when it is played (`playCinematic(world, id, { params })`, `client.play(id,
 * { params })`): what the screen does not know of itself, like the road of the map being played. The panel shows what
 * a cinematic expects; the runtime says what it was not given
 *
 * @beta
 */
export interface ParamDef {
	/** What type the param is (`ParamKind`), for the panel and for checking what was handed */
	kind: ParamKind
	/** What the editor calls the param */
	label?: string
	/** A line of help for the param in the editor */
	hint?: string
	/** The cinematic cannot do without it: a lane that needs it skips, and says so once, when it is missing */
	required?: boolean
	/** What it is when not handed */
	default?: unknown
	/** For `choice`: what it may be */
	options?: readonly string[]
}

/**
 * The params a cinematic expects, by name
 *
 * @beta
 */
export type ParamSchema = Record<string, ParamDef>

/**
 * How a cinematic finds a thing it talks of by name (`refs.hero`): a unit named on the map, a param, the unit that
 * answers a query of the game's state, a region's centre, a camera of the map, or code of the view's (A5 resolves them,
 * when they are asked for, so the unit nearest the gate when the clip runs is the one taken)
 *
 * @beta
 */
export type RefDef =
	| { name: string }
	| { param: string }
	| {
			query: {
				type?: string
				owner?: 'me' | 'enemy' | number
				near?: string | RefDef
				within?: number
				nearest?: boolean | string | RefDef
				name?: string
			}
	  }
	| { region: string }
	| { camera: string }
	| { code: string }

/**
 * A cinematic as data: lanes of keys and clips on a clock, markers at named moments, what it expects to be handed
 * (`params`) and what it talks of by name (`refs`), and how it likes to be played (`play`: held, skippable, the
 * letterbox...). `length` is seconds; left out, it ends with its last item (`cinematicLength`)
 *
 * @beta
 */
export interface CinematicDef {
	/** The cinematic's id among the game's cinematics, also its file's name in `cinematics/` */
	id: string
	/** What the editor and lists call it; the id when left out */
	name?: string
	/** Seconds it lasts; it ends with its last item when left out */
	length?: number
	/** Its lanes, each a kind with its keys or clips */
	lanes: LaneData[]
	/** Its named moments */
	markers: Marker[]
	/** What it expects to be handed when played, by name */
	params?: ParamSchema
	/** What it talks of by name (units, regions, cameras, code), resolved as asked for */
	refs?: Record<string, RefDef>
	/** How it likes to be played: held, skippable, the letterbox and the rest */
	play?: PlayOptions
	/**
	 * Played over and over (D3): from `from` (0) to `to` (its length) and back, until the script ends the loop
	 * (`cut.endLoop`), skips it or ends it (`cut.end`). A menu's fly-over behind its buttons
	 */
	loop?: { from?: number; to?: number }
	/**
	 * What to load ahead besides what its lanes name (D3): the models of unit types (`types`) a script places or
	 * spawns, models by their path (`models`: a prop's), and sounds. `client.cinematics.preload` and `cut.preload` load
	 * it, and the cinematics it includes
	 */
	preload?: { types?: string[]; models?: string[]; sounds?: string[] }
}

/**
 * The kinds of lane the client plays itself (`BUILT_IN_LANES`, each a plugin like a game's own). A lane of another
 * kind is a game's own: kept, and said once in the log (`readCinematic`) unless the game's lane is handed in
 *
 * @beta
 */
export const BUILT_IN_LANE_KINDS: readonly string[] = BUILT_IN_LANES.map((lane) => lane.kind)

/**
 * How a cinematic file is read
 *
 * @beta
 */
export interface ReadCinematicOptions {
	/** The id it has when the file gives none: its file's name */
	id?: string
	/**
	 * Lanes a game adds to the client's (`LaneDef`: their items are read by the lane's own reader), or kinds only
	 * (not reported as unknown). A built-in's kind given here puts the game's reader in the built-in's place
	 */
	lanes?: readonly (string | AnyLane)[]
	/** Where unknown kinds are said. The client's log when left out */
	log?: Logger
}

/** The kinds of lane already said to be unknown: each is said once, however many files have it */
const REPORTED = new Set<string>()

/** The top-level fields a cinematic file may have */
const DEF_FIELDS = ['id', 'name', 'length', 'lanes', 'markers', 'params', 'refs', 'play', 'loop', 'preload']
const LANE_FIELDS = ['id', 'kind', 'name', 'group', 'muted', 'items']
const MARKER_FIELDS = ['at', 'name', 'color', 'kind']
const PARAM_FIELDS = ['kind', 'label', 'hint', 'required', 'default', 'options']
/** What an id is: words, digits, dots and dashes, as a file is named */
const ID = /^[a-z0-9][a-z0-9_.-]*$/i

/**
 * A cinematic from its file, checked and filled in: lanes and markers in order of time. What is wrong throws with its path (`td.intro.lanes[2].items[0].at is a number`). A lane of a kind the
 * client does not know is kept as it is (it may be a game's own, played by a lane the game registers) and said once in
 * the log, so a typo in a kind is seen and a game's kind is not a wall of warnings
 *
 * @public
 */
export function readCinematic(data: unknown, options: ReadCinematicOptions = {}): CinematicDef {
	if (!isObject(data)) throw new Error(`${options.id ?? 'a cinematic'} is a cinematic: { id, lanes, markers... }`)
	const raw = data
	const id = raw.id === undefined ? options.id : raw.id
	if (typeof id !== 'string' || !ID.test(id)) throw new Error(`${options.id ?? 'the cinematic'}.id is a name: words, digits, dots and dashes`)
	for (const key of Object.keys(raw)) if (!DEF_FIELDS.includes(key)) throw new Error(`${id}.${key}: a cinematic has no such field`)
	const def: CinematicDef = { id, lanes: [], markers: [] }
	if (raw.name !== undefined) def.name = text(raw.name, `${id}.name`)
	if (raw.length !== undefined) def.length = seconds(raw.length, `${id}.length`)
	// each lane's items as its own reader has them: the client's lanes, and the game's over them
	const readers = new Map<string, LaneDef>(BUILT_IN_LANES.map((lane) => [lane.kind, lane]))
	for (const lane of options.lanes ?? []) if (typeof lane !== 'string') readers.set(lane.kind, lane)
	def.lanes = list(raw.lanes, `${id}.lanes`).map((lane, i) => readLane(lane, `${id}.lanes[${i}]`, readers))
	const ids = new Set<string>()
	for (const lane of def.lanes) {
		if (ids.has(lane.id)) throw new Error(`${id}.lanes: two lanes are called "${lane.id}"`)
		ids.add(lane.id)
	}
	def.markers = list(raw.markers, `${id}.markers`)
		.map((marker, i) => readMarker(marker, `${id}.markers[${i}]`))
		.sort((a, b) => a.at - b.at)
	if (raw.params !== undefined) {
		if (!isObject(raw.params)) throw new Error(`${id}.params is params by name`)
		def.params = Object.fromEntries(Object.entries(raw.params).map(([name, param]) => [name, readParam(param, `${id}.params.${name}`)]))
	}
	if (raw.refs !== undefined) {
		if (!isObject(raw.refs)) throw new Error(`${id}.refs is refs by name`)
		def.refs = Object.fromEntries(Object.entries(raw.refs).map(([name, ref]) => [name, readRef(ref, `${id}.refs.${name}`)]))
	}
	if (raw.loop !== undefined) {
		if (!isObject(raw.loop)) throw new Error(`${id}.loop is where it loops: { from, to } (seconds; the whole of it for {})`)
		def.loop = {}
		if (raw.loop.from !== undefined) def.loop.from = seconds(raw.loop.from, `${id}.loop.from`)
		if (raw.loop.to !== undefined) def.loop.to = seconds(raw.loop.to, `${id}.loop.to`)
		if (def.loop.to !== undefined && def.loop.to <= (def.loop.from ?? 0)) throw new Error(`${id}.loop.to comes after its from`)
	}
	if (raw.preload !== undefined) {
		if (!isObject(raw.preload)) throw new Error(`${id}.preload is what to load ahead: { types, models, sounds }`)
		def.preload = {}
		for (const key of ['types', 'models', 'sounds'] as const) {
			const names = raw.preload[key]
			if (names === undefined) continue
			if (!Array.isArray(names) || names.some((name) => typeof name !== 'string')) throw new Error(`${id}.preload.${key} is a list of names`)
			def.preload[key] = [...(names as string[])]
		}
	}
	if (raw.play !== undefined) {
		if (!isObject(raw.play)) throw new Error(`${id}.play is how it is played: { hold, skippable, letterbox, back }`)
		def.play = { ...(raw.play as PlayOptions) }
	}
	// a kind the client does not play: a game's, or a typo; said once either way
	const known = new Set([...BUILT_IN_LANE_KINDS, ...(options.lanes ?? []).map((lane) => (typeof lane === 'string' ? lane : lane.kind))])
	for (const lane of def.lanes) {
		if (known.has(lane.kind) || REPORTED.has(lane.kind)) continue
		REPORTED.add(lane.kind)
		;(options.log ?? clientLog).warn('cinematic', `"${id}" has a lane of a kind the client does not know: "${lane.kind}" (a game's own, or a typo)`, {
			cinematic: id,
			lane: lane.id,
			kind: lane.kind
		})
	}
	return def
}

function readLane(data: unknown, what: string, readers: Map<string, LaneDef>): LaneData {
	if (!isObject(data)) throw new Error(`${what} is a lane: { id, kind, items }`)
	for (const key of Object.keys(data)) if (!LANE_FIELDS.includes(key)) throw new Error(`${what}.${key}: a lane has no such field`)
	const lane: LaneData = { id: text(data.id, `${what}.id`), kind: text(data.kind, `${what}.kind`), items: [] }
	if (!lane.id) throw new Error(`${what}.id is empty`)
	if (!lane.kind) throw new Error(`${what}.kind is empty`)
	if (data.name !== undefined) lane.name = text(data.name, `${what}.name`)
	if (data.group !== undefined) lane.group = text(data.group, `${what}.group`)
	if (data.muted !== undefined) lane.muted = bool(data.muted, `${what}.muted`)
	const read = readers.get(lane.kind)?.read
	lane.items = list(data.items, `${what}.items`)
		.map((item, i) => {
			const generic = readItem(item, `${what}.items[${i}]`)
			return read ? read(generic as RawItem, `${what}.items[${i}]`) : generic
		})
		// a stable sort: two at one moment stay in the order the file has them
		.map((item, i) => ({ item, i }))
		.sort((a, b) => a.item.at - b.item.at || a.i - b.i)
		.map(({ item }) => item)
	return lane
}

/** An item of a lane: what every item has is checked; the rest is the lane's, kept as it is */
function readItem(data: unknown, what: string): LaneItem {
	if (!isObject(data)) throw new Error(`${what} is a key or a clip: { at, ... }`)
	const item: Record<string, unknown> = { ...data, at: seconds(data.at, `${what}.at`) }
	if (data.for !== undefined) item.for = seconds(data.for, `${what}.for`)
	if (data.ease !== undefined) item.ease = text(data.ease, `${what}.ease`)
	if (data.whole !== undefined) item.whole = bool(data.whole, `${what}.whole`)
	if (data.id !== undefined) item.id = text(data.id, `${what}.id`)
	if (data.when !== undefined && !isObject(data.when)) throw new Error(`${what}.when is a condition`)
	if ('value' in data && data.value === undefined) throw new Error(`${what}.value is a value`)
	return item as LaneItem
}

function readMarker(data: unknown, what: string): Marker {
	if (!isObject(data)) throw new Error(`${what} is a marker: { at, name }`)
	for (const key of Object.keys(data)) if (!MARKER_FIELDS.includes(key)) throw new Error(`${what}.${key}: a marker has no such field`)
	const marker: Marker = { at: seconds(data.at, `${what}.at`), name: text(data.name, `${what}.name`) }
	if (!marker.name) throw new Error(`${what}.name is empty`)
	if (data.color !== undefined) marker.color = text(data.color, `${what}.color`)
	if (data.kind !== undefined) {
		if (data.kind !== 'section') throw new Error(`${what}.kind is section, or left out`)
		marker.kind = 'section'
	}
	return marker
}

function readParam(data: unknown, what: string): ParamDef {
	if (!isObject(data)) throw new Error(`${what} is a param: { kind }`)
	for (const key of Object.keys(data)) if (!PARAM_FIELDS.includes(key)) throw new Error(`${what}.${key}: a param has no such field`)
	const kind = text(data.kind, `${what}.kind`)
	if (!PARAM_KINDS.includes(kind as ParamKind)) throw new Error(`${what}.kind is one of ${PARAM_KINDS.join(', ')}`)
	const param: ParamDef = { kind: kind as ParamKind }
	if (data.label !== undefined) param.label = text(data.label, `${what}.label`)
	if (data.hint !== undefined) param.hint = text(data.hint, `${what}.hint`)
	if (data.required !== undefined) {
		if (typeof data.required !== 'boolean') throw new Error(`${what}.required is true or false`)
		param.required = data.required
	}
	if (data.default !== undefined) param.default = data.default
	if (data.options !== undefined) {
		if (!Array.isArray(data.options) || !data.options.every((option) => typeof option === 'string'))
			throw new Error(`${what}.options is a list of words`)
		param.options = data.options as string[]
	}
	return param
}

/**
 * Seconds a cinematic lasts: as it says, or until its last item or marker is over: a clip for as long as it says
 * (`for`) or its lane measures it (a line's reading time), by the client's lanes and the game's handed in. 0 with
 * nothing in it
 *
 * @beta
 */
export function cinematicLength(def: CinematicDef, lanes: readonly LaneDef[] = []): number {
	if (def.length !== undefined) return def.length
	const measures = new Map<string, LaneDef>([...BUILT_IN_LANES, ...lanes].map((lane) => [lane.kind, lane]))
	let end = 0
	for (const lane of def.lanes) {
		const measure = measures.get(lane.kind)?.length
		for (const item of lane.items) {
			const span = isKey(item) ? 0 : (item.for ?? measure?.(item) ?? 0)
			end = Math.max(end, item.at + (Number.isFinite(span) ? span : 0))
		}
	}
	for (const marker of def.markers) end = Math.max(end, marker.at)
	return end
}

/** The order the fields of a cinematic file are written in: what it is first, then what is in it */
const ORDER = [...DEF_FIELDS, ...LANE_FIELDS, ...MARKER_FIELDS, ...PARAM_FIELDS, 'at', 'for', 'whole', 'value', 'ease', 'when']

/**
 * A cinematic as its file: fields in one order, lanes in theirs (the order the panel shows them in is the designer's),
 * items and markers by time, a tab in, a line at the end. The same def gives the same text, so a diff of the file reads
 *
 * @beta
 */
export function writeCinematic(def: CinematicDef): string {
	const ordered = (value: unknown): unknown => {
		if (Array.isArray(value)) return value.map(ordered)
		if (!isObject(value)) return value
		const keys = Object.keys(value).sort((a, b) => {
			const ai = ORDER.indexOf(a)
			const bi = ORDER.indexOf(b)
			// the fields every item has first, in their order; a lane's own after, by name
			if (ai !== -1 && bi !== -1) return ai - bi
			if (ai !== -1) return -1
			if (bi !== -1) return 1
			return a < b ? -1 : a > b ? 1 : 0
		})
		return Object.fromEntries(keys.filter((key) => value[key] !== undefined).map((key) => [key, ordered(value[key])]))
	}
	const byTime = <T extends { at: number }>(items: T[]) =>
		items
			.map((item, i) => ({ item, i }))
			.sort((a, b) => a.item.at - b.item.at || a.i - b.i)
			.map(({ item }) => item)
	const out = ordered({
		...def,
		lanes: def.lanes.map((lane) => ({ ...lane, items: byTime(lane.items) })),
		markers: byTime(def.markers)
	})
	return `${JSON.stringify(out, null, '\t')}\n`
}

/**
 * A cinematic written as TypeScript, for a game that keeps it in code (the Cinematic panel's Copy as code): a line of
 * the view's `cinematics.defs`, the `Cut` script it plays as. That is `cut.play` of its data: the lanes are what the cut
 * plays, whatever calls a script may make of its own around them. How it likes to be played (`def.play`) stands beside
 * the script, as an entry has it, since `cut.play` does not read it
 *
 * @beta
 */
export function cinematicCode(def: CinematicDef): string {
	// as the file has it: fields in their order, items by time, what is undefined gone
	const { play, ...data } = JSON.parse(writeCinematic(def)) as CinematicDef
	const script = (indent: string) => `async (cut) => {\n${indent}\tawait cut.play(${codeValue(data, `${indent}\t`)})\n${indent}}`
	const options = Object.entries(play ?? {}).map(([name, value]) => `,\n\t${codeKey(name)}: ${codeValue(value, '\t')}`)
	return `${codeKey(def.id)}: ${options.length ? `{\n\tplay: ${script('\t')}${options.join('')}\n}` : script('')}`
}

/**
 * A track of a `tracks.json` (the model before this one: three fixed lists) as a cinematic: its camera keys on a
 * `camera` lane (a view's name as `{ view }`, a pose as itself), its lines on a `dialog` lane (`speaker`, `text`, and
 * `seconds` as `for`), its clips on a `units` lane (`unit`, `clip`). `cut.track` plays through it; the editor's
 * Cinematic panel makes a cinematic of a track this way (New › From a track of tracks.json)
 *
 * @beta
 */
export function trackToCinematic(id: string, track: CinematicTrack): CinematicDef {
	const lanes: LaneData[] = []
	if (track.camera.length)
		lanes.push({
			id: 'camera',
			kind: 'camera',
			items: track.camera.map((key) => ({ at: key.at, value: typeof key.view === 'string' ? { view: key.view } : { ...key.view } }))
		})
	if (track.lines.length)
		lanes.push({
			id: 'dialog',
			kind: 'dialog',
			items: track.lines.map((line) => ({
				at: line.at,
				...(line.seconds !== undefined && { for: line.seconds }),
				speaker: line.speaker,
				text: line.text
			}))
		})
	if (track.clips.length)
		lanes.push({ id: 'units', kind: 'units', items: track.clips.map((clip) => ({ at: clip.at, unit: clip.unit, clip: clip.clip })) })
	return { id, length: track.length, lanes, markers: [] }
}

/**
 * The cinematics of a folder of files, by id: `cinematicsFrom(import.meta.glob('./cinematics/*.json', { eager: true }))`.
 * A file is named for its cinematic (`td.intro.json` is `td.intro`): the id it gives inside wins, and the file's name
 * is the id of one that gives none. Each is read as `readCinematic` reads it
 *
 * @beta
 */
export function cinematicsFrom(files: Record<string, unknown>, options: Omit<ReadCinematicOptions, 'id'> = {}): Record<string, CinematicDef> {
	const out: Record<string, CinematicDef> = {}
	for (const [path, loaded] of Object.entries(files)) {
		// Vite's eager glob gives a module, the JSON its default export; a plain record of files is taken too
		const data = isObject(loaded) && 'default' in loaded ? loaded.default : loaded
		if (typeof data === 'function') throw new Error(`${path} is a loader, not a file: glob with { eager: true }`)
		const name = path
			.split('/')
			.pop()!
			.replace(/\.json$/, '')
		const def = readCinematic(data, { ...options, id: name })
		if (out[def.id]) throw new Error(`two files are the cinematic "${def.id}" (${path} among them)`)
		out[def.id] = def
	}
	return out
}

/**
 * Whether a value is a cinematic as data (`CinematicDef`), rather than a script or an entry of the view's
 *
 * @internal
 */
export const isCinematicDef = (value: unknown): value is CinematicDef => isObject(value) && Array.isArray(value.lanes) && typeof value.id === 'string'

/**
 * One of a game's cinematics (`GameView.cinematics.defs[id]`): as data, as a script, or both with how it is played. With a
 * def and a script, the def plays as the script starts and the cinematic is over when both are (the script around what
 * the editor made: a hook in code, a line that depends on the game); with `manual`, the script plays the def itself
 * (`cut.play(id)`) when it likes. `hooks` is code run at its moments (`CutHooks`: at a marker, a cue, its start and
 * end, a clip of the hooks lane), heard whenever the entry is played by its id
 *
 * @beta
 */
export type CinematicEntry =
	| Cinematic
	| CinematicDef
	| ({
			def?: CinematicDef
			play?: Cinematic
			hooks?: CutHooks
			/** Code answering the def's `{ code }` refs, by name (A5) */
			resolve?: Record<string, RefResolver>
			/** Code answering the def's `{ hook }` conditions, by name (A5) */
			conditions?: Record<string, (cut: Cut) => boolean>
			/** Parts of interface the `ui` lane's clips name, by name (C4): an element, a component, a mount */
			ui?: Record<string, CutUiContent>
	  } & PlayOptions)

/**
 * The data of an entry of the view's, where it has some
 *
 * @beta
 */
export function cinematicDefOf(entry: CinematicEntry | undefined): CinematicDef | undefined {
	if (!entry || typeof entry === 'function') return undefined
	return isCinematicDef(entry) ? entry : entry.def
}

/**
 * An entry of the view's as what the client plays: the script, and how it is played (what the def says, then what the
 * entry says over it). Nothing for an entry with neither data nor a script
 */
export function cinematicScriptOf(entry: CinematicEntry): { script: Cinematic; options: PlayOptions; hooks?: CutHooks } | undefined {
	if (typeof entry === 'function') return { script: entry, options: {} }
	if (isCinematicDef(entry)) return { script: (cut: Cut) => cut.play(entry), options: { ...entry.play } }
	const { def, play, hooks, resolve: _resolve, conditions: _conditions, ui: _ui, ...options } = entry
	const found = cinematicScriptOfParts(def, play, options)
	return found && hooks ? { ...found, hooks } : found
}

function cinematicScriptOfParts(
	def: CinematicDef | undefined,
	play: Cinematic | undefined,
	options: PlayOptions
): { script: Cinematic; options: PlayOptions } | undefined {
	const merged: PlayOptions = { ...def?.play, ...options }
	if (play && def && !options.manual) {
		// the data plays under the code; skipped, both end at once, and the cut's `Skipped` is the script's to see
		const script: Cinematic = async (cut, params) => {
			const playing = cut.play(def)
			// skipped while the script waits on something else, the def's end is heard below, not as an unhandled rejection
			playing.catch(() => {})
			await play(cut, params)
			await playing
		}
		return { script, options: merged }
	}
	if (play) return { script: play, options: merged }
	if (def) return { script: (cut: Cut) => cut.play(def), options: merged }
	return undefined
}
