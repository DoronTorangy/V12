import type { CameraLaneKey, CinematicDef, LaneData, LaneItem, Marker, RefDef } from '@v12-engine/client'
import { cameraKeysFromPath, cinematicLength, isKey, readCinematic, trackToCinematic, writeCinematic } from '@v12-engine/client/common'
import type { CinematicTrack } from '@v12-engine/client'
import { BUILT_IN_LANES } from '@v12-engine/client/common'
import type { EaseRegistry, LaneDef, RailValue } from '@v12-engine/client'
import type { Vec2 } from '@v12-engine/engine'
import type { EditorGameFiles } from './gameFiles'

/*
 * What the Cinematic panel does to a cinematic, as plain functions of its data (`CinematicDef`), apart from how the
 * panel draws it: a game's panel, a test or a script does the same edits with them. Each takes a def and what is
 * selected and gives a new def and what is selected after (`CinematicEdit`); the def handed in is never changed, so
 * the panel keeps the one before for undo (`editor.history.step`).
 *
 * A timeline is lanes of things on a clock (see `client/cinematics/def.ts`): a lane holds keys (a value at a moment:
 * where the camera is) or clips (something that starts and lasts: a line of dialog). Here an item is found by its lane's
 * id and its place in the lane (`ItemRef`), the lane's items always in order of time, as the file has them. A lane's
 * items do not lie over each other (two clips at once, two keys on a frame): what is moved, trimmed, added, duplicated
 * or pasted goes where it is free, and two things at once go on two lanes (but for what a lane lets lie over each other,
 * `LaneEditor.slot`: a shake while the camera follows, two units, the screen's clips).
 *
 * Also here: snapping (an item dragged near another's start or end, a marker, the playhead or a whole second lands on
 * it), the ruler's ticks at a zoom, what part of a lane is in view (only that is drawn), and the cinematics of a game as
 * files (`cinematics/<id>.json` through `editor.files`, `CinematicFiles`).
 */

/**
 * How many frames a second the panel counts in, where a game says nothing: the engine's ticks a second
 *
 * @beta
 */
export const CINEMATIC_FPS = 30

/**
 * The folder of a game's cinematics, a file each (`cinematics/td.intro.json`)
 *
 * @beta
 */
export const CINEMATICS_FOLDER = 'cinematics'

/**
 * The file of a cinematic, by its id
 *
 * @beta
 */
export const cinematicFile = (id: string): string => `${CINEMATICS_FOLDER}/${id}.json`

/**
 * The id of a cinematic from its file's path; nothing for a file that is not one
 *
 * @beta
 */
export function cinematicIdOf(path: string): string | undefined {
	const match = /^cinematics\/([^/]+)\.json$/.exec(path)
	return match?.[1]
}

/**
 * What an id may be: words, digits, dots and dashes, as a file is named (as `readCinematic` checks it)
 *
 * @beta
 */
export const CINEMATIC_ID = /^[a-z0-9][a-z0-9_.-]*$/i

/**
 * An item of a cinematic: its lane's id and its place among the lane's items (in order of time)
 *
 * @beta
 */
export interface ItemRef {
	/** The id of the lane the item is in */
	lane: string
	/** The item's place among its lane's items, which are in order of time */
	index: number
}

/**
 * What is selected in a cinematic: items of its lanes and its markers (by their place, in order of time)
 *
 * @beta
 */
export interface CinematicSelection {
	/** The items that are selected */
	items: ItemRef[]
	/** The times of the selected markers, in seconds */
	markers: number[]
}

/**
 * A cinematic after an edit, and what is selected in it
 *
 * @beta
 */
export interface CinematicEdit {
	/** The cinematic as it is after the edit */
	def: CinematicDef
	/** What is selected in it after the edit */
	selection: CinematicSelection
}

/**
 * What is copied (Ctrl+C): items with their lane's id and kind, and markers, their times from the first of them
 *
 * @beta
 */
export interface CinematicClipboard {
	/** The copied items, each with its lane's id, its lane's kind and the item */
	items: { lane: string; kind: string; item: LaneItem }[]
	/** The copied markers, their times counted from the first of the copied things */
	markers: Marker[]
}

/**
 * How an edit is done: lanes not to touch (locked), and the lanes' defs (the client's own when left out): how long their
 * clips last where they do not say (`LaneDef.length`), what of a lane an item takes up (`LaneEditor.slot`)
 *
 * @beta
 */
export interface EditOptions {
	/** The ids of lanes whose items an edit must not touch */
	locked?: ReadonlySet<string>
	/** The lanes' defs the edit reads (`LaneDef.length`, `LaneEditor.slot`); the client's own when left out */
	lanes?: readonly LaneDef[]
}

/**
 * The selection with nothing selected, no items and no markers
 *
 * @beta
 */
export const NO_SELECTION: CinematicSelection = { items: [], markers: [] }

/**
 * The shortest a clip may be trimmed to: a frame
 *
 * @beta
 */
export const SHORTEST = 1 / CINEMATIC_FPS

/**
 * An empty cinematic of an id, to make one from nothing
 *
 * @beta
 */
export function newCinematic(id: string, name?: string): CinematicDef {
	return { id, ...(name && { name }), lanes: [], markers: [] }
}

/**
 * The lane of that id in the cinematic, or `undefined` when it has none
 *
 * @beta
 */
export const laneOf = (def: CinematicDef, id: string): LaneData | undefined => def.lanes.find((lane) => lane.id === id)

/**
 * The item a reference points to, or `undefined` when its lane or place is not there
 *
 * @beta
 */
export const itemAt = (def: CinematicDef, ref: ItemRef): LaneItem | undefined => laneOf(def, ref.lane)?.items[ref.index]

/**
 * How many things are selected, items and markers together
 *
 * @beta
 */
export const selectionSize = (selection: CinematicSelection): number => selection.items.length + selection.markers.length

/**
 * Whether two references point to the same place of the same lane
 *
 * @beta
 */
export const sameRef = (a: ItemRef, b: ItemRef): boolean => a.lane === b.lane && a.index === b.index

/**
 * How long an item lasts: as it says (`for`), as its lane measures it (a line's reading time), or not at all (a key, a
 * clip whose end the lane cannot know)
 *
 * @beta
 */
export function itemLength(item: LaneItem, lane?: LaneDef): number {
	if (isKey(item)) return 0
	const span = item.for ?? lane?.length?.(item as never) ?? 0
	return Number.isFinite(span) ? span : 0
}

/**
 * Where an item ends: its start, and how long it lasts
 *
 * @beta
 */
export const itemEnd = (item: LaneItem, lane?: LaneDef): number => item.at + itemLength(item, lane)

const byTime = <T extends { at: number }>(items: readonly T[]): T[] =>
	items
		.map((item, i) => ({ item, i }))
		.sort((a, b) => a.item.at - b.item.at || a.i - b.i)
		.map(({ item }) => item)

/** A time kept to whole thousandths of a second, so that a file reads `1.25`, not `1.2500000000000002` */
const tidy = (t: number) => Math.round(t * 1000) / 1000

const lanesBy = (options: EditOptions) => new Map((options.lanes ?? BUILT_IN_LANES).map((lane) => [lane.kind, lane]))

/**
 * Makes a def from lanes whose items may be out of order, and what is selected in it from the objects to select: each
 * lane's items put in order of time, the objects found where they are then
 */
function settle(def: CinematicDef, lanes: LaneData[], markers: Marker[], picked: Set<LaneItem>, pickedMarkers: Set<Marker>): CinematicEdit {
	// a lane already in order is kept as it is: what draws it keeps what it drew (only the lanes an edit changed are new)
	const sortedLanes = lanes.map((lane) => {
		const items = byTime(lane.items)
		return items.length === lane.items.length && items.every((item, i) => item === lane.items[i]) ? lane : { ...lane, items }
	})
	const sortedMarkers = byTime(markers)
	const items: ItemRef[] = []
	for (const lane of sortedLanes) lane.items.forEach((item, index) => picked.has(item) && items.push({ lane: lane.id, index }))
	const markerRefs: number[] = []
	sortedMarkers.forEach((marker, index) => pickedMarkers.has(marker) && markerRefs.push(index))
	return { def: { ...def, lanes: sortedLanes, markers: sortedMarkers }, selection: { items, markers: markerRefs } }
}

/** The items and markers of a selection, as objects of the def */
function picked(def: CinematicDef, selection: CinematicSelection): { items: Set<LaneItem>; markers: Set<Marker> } {
	return {
		items: new Set(selection.items.map((ref) => itemAt(def, ref)).filter((item): item is LaneItem => !!item)),
		markers: new Set(selection.markers.map((index) => def.markers[index]).filter(Boolean))
	}
}

// ---- a lane's items do not lie over each other

/** Moments closer than this are one: what lies against another does not lie over it */
const EPS = 1e-6

/**
 * Where an item lies on its lane, for what it may not lie over: a clip from its start to its end (a frame at the least:
 * a moment, one whose end the lane cannot know), a key a frame at its moment; and what it takes up of the lane (its
 * `slot`, `LaneEditor.slot`): it lies over those of its slot only, and over nothing with none
 */
interface Span {
	from: number
	to: number
	slot: string | null
}

const spanOf = (item: LaneItem, lane?: LaneDef): Span => ({
	from: item.at,
	to: item.at + Math.max(itemLength(item, lane), SHORTEST),
	slot: lane?.editor?.slot ? lane.editor.slot(item as never) : isKey(item) ? 'key' : 'clip'
})

/** What lies on a lane, by slot, in order of time: asked fast whether a stretch of it is free */
class Taken {
	private readonly slots = new Map<string, TakenOfKind>()
	constructor(spans: readonly Span[]) {
		for (const span of spans) {
			if (span.slot === null) continue
			let slot = this.slots.get(span.slot)
			if (!slot) this.slots.set(span.slot, (slot = new TakenOfKind()))
			slot.spans.push(span)
		}
		for (const slot of this.slots.values()) slot.settle()
	}

	private of(span: Span): TakenOfKind | undefined {
		return span.slot === null ? undefined : this.slots.get(span.slot)
	}

	/** Whether a span, `shift` seconds on, lies over any of its slot */
	hits(span: Span, shift = 0): boolean {
		return !!this.of(span)?.hits(span.from + shift, span.to + shift)
	}

	/** Where the first of its slot to start after a span's start does: Infinity for none */
	nextStart(span: Span): number {
		return this.of(span)?.nextStart(span.from) ?? Infinity
	}

	/** Where the last to end of those of its slot a span lies over ends */
	endOf(span: Span): number {
		return this.of(span)?.endOf(span.from, span.to) ?? span.from
	}

	/** The shifts between `lo` and `hi` at which a span would lie over one of its slot, as open stretches, onto `out` */
	blocking(span: Span, lo: number, hi: number, out: [number, number][]): void {
		this.of(span)?.blocking(span, lo, hi, out)
	}
}

/** The spans of one slot of a lane */
class TakenOfKind {
	readonly spans: Span[] = []
	/** The furthest end of the spans up to each: how far back one may still reach */
	private reach: number[] = []

	settle(): void {
		this.spans.sort((a, b) => a.from - b.from)
		let most = -Infinity
		this.reach = this.spans.map((span) => (most = Math.max(most, span.to)))
	}

	nextStart(from: number): number {
		return this.spans.find((span) => span.from > from + EPS)?.from ?? Infinity
	}

	endOf(from: number, to: number): number {
		let end = from
		for (const span of this.spans) if (span.from < to - EPS && span.to > from + EPS) end = Math.max(end, span.to)
		return end
	}

	hits(from: number, to: number): boolean {
		const { spans, reach } = this
		for (let i = this.startingBefore(to - EPS) - 1; i >= 0 && reach[i] > from + EPS; i--) if (spans[i].to > from + EPS) return true
		return false
	}

	blocking(span: Span, lo: number, hi: number, out: [number, number][]): void {
		const { spans, reach } = this
		// shifted by `shift`, it lies over one from `from - span.to` to `to - span.from` (open): those that reach the stretch
		const after = lo + span.from + EPS
		for (let i = this.startingBefore(hi + span.to - EPS) - 1; i >= 0 && reach[i] > after; i--) {
			const other = spans[i]
			if (other.to > after) out.push([other.from - span.to + EPS, other.to - span.from - EPS])
		}
	}

	/** How many start before a time: those that may lie over what ends there */
	private startingBefore(time: number): number {
		const { spans } = this
		let lo = 0
		let hi = spans.length
		while (lo < hi) {
			const mid = (lo + hi) >> 1
			if (spans[mid].from < time) lo = mid + 1
			else hi = mid
		}
		return lo
	}
}

/**
 * The shift nearest `wanted`, at `least` or more, at which nothing placed lies over what else is on its lane: `wanted`
 * where that is free, else where the first of them lies against another, before it or after. What is placed and what
 * else is there go by lane id. Looked for near `wanted` first, then further out: a drag asks it every move
 */
function freeShift(placed: ReadonlyMap<string, Span[]>, others: ReadonlyMap<string, Taken>, wanted: number, least = -Infinity): number {
	const want = Math.max(wanted, least)
	for (let reach = 2; reach < 1e7; reach *= 8) {
		const lo = Math.max(want - reach, least)
		const hi = want + reach
		// the shifts at which one of them would lie over another: open stretches, its ends free
		const blocked: [number, number][] = []
		for (const [lane, spans] of placed) {
			const there = others.get(lane)
			if (there) for (const span of spans) there.blocking(span, lo, hi, blocked)
		}
		const found = nearestFree(blocked, want, lo, hi)
		if (found !== undefined) return found
	}
	return want
}

/** The time nearest `want` between `lo` and `hi` that none of the open stretches holds, or nothing */
function nearestFree(blocked: [number, number][], want: number, lo: number, hi: number): number | undefined {
	if (!blocked.length) return want
	blocked.sort((a, b) => a[0] - b[0])
	// the stretches run together: where they only touch, the moment between is free
	const merged: [number, number][] = []
	for (const [from, to] of blocked) {
		const last = merged.at(-1)
		if (last && from < last[1]) last[1] = Math.max(last[1], to)
		else merged.push([from, to])
	}
	const holding = merged.find(([from, to]) => want > from && want < to)
	if (!holding) return want
	const [before, after] = holding
	const fits = [before, after].filter((t) => t >= lo - EPS && t <= hi + EPS)
	if (!fits.length) return undefined
	return fits.reduce((best, t) => (Math.abs(t - want) < Math.abs(best - want) ? t : best))
}

/** The items of each lane as spans, by lane id: those `left` out (moving, or being placed) not among them */
function takenOf(lanes: readonly LaneData[], options: EditOptions, left?: ReadonlySet<LaneItem>): Map<string, Taken> {
	const measure = lanesBy(options)
	return new Map(
		lanes.map((lane) => [lane.id, new Taken(lane.items.filter((item) => !left?.has(item)).map((item) => spanOf(item, measure.get(lane.kind))))])
	)
}

/** Whether any of the spans lie over each other */
function overlapAmong(spans: readonly Span[]): boolean {
	const reach = new Map<string, number>()
	for (const span of [...spans].sort((a, b) => a.from - b.from)) {
		if (span.slot === null) continue
		if (span.from < (reach.get(span.slot) ?? -Infinity) - EPS) return true
		reach.set(span.slot, Math.max(reach.get(span.slot) ?? -Infinity, span.to))
	}
	return false
}

/**
 * Where an item goes on a lane, at its time or the first free one after: a clip that would run into the next is cut short
 * to end where that begins (where it says how long it lasts: a line's reading time is not cut, nor a key), else it goes
 * after that one too. What is on the lane is `taken`
 */
function placeFree<T extends LaneItem>(item: T, taken: Taken, lane?: LaneDef): T {
	const { slot } = spanOf(item, lane)
	const length = Math.max(itemLength(item, lane), SHORTEST)
	const cut = !isKey(item) && item.for !== undefined
	let at = Math.max(0, item.at)
	// each round goes past what it ran into: it ends
	for (;;) {
		const span = { from: at, to: at + length, slot }
		if (!taken.hits(span)) return at === item.at ? item : { ...item, at: tidy(at) }
		const start = { from: at, to: at + SHORTEST, slot }
		const free = !taken.hits(start)
		if (free && cut) return { ...item, at: tidy(at), for: tidy(taken.nextStart(span) - at) }
		at = taken.endOf(free ? span : start)
	}
}

/**
 * Puts an item on a lane (at its time among the others), selected: where it is free, at its time or the first free one
 * after, cut short to the gap there where it says how long it lasts (a lane's items do not lie over each other)
 *
 * @beta
 */
export function addItem(def: CinematicDef, laneId: string, item: LaneItem, options: EditOptions = {}): CinematicEdit {
	const target = laneOf(def, laneId)
	if (!target) throw new Error(`${def.id} has no lane "${laneId}"`)
	const measure = lanesBy(options).get(target.kind)
	const added = placeFree({ ...item, at: tidy(Math.max(0, item.at)) } as LaneItem, takenOf([target], options).get(laneId)!, measure)
	const lanes = def.lanes.map((lane) => (lane.id === laneId ? { ...lane, items: [...lane.items, added] } : lane))
	return settle(def, lanes, def.markers, new Set([added]), new Set())
}

/**
 * A new item of a lane at a time, as a double-click or the lane's + puts one down: a key where the lane keys a value
 * (`value`: the camera's, the editor's view as it is), else a clip of a second; its fields as its lane's editor lists
 * them, each an empty start (the first speaker, the first of a choice, a point at the corner), so that it reads back
 *
 * @beta
 */
export function defaultItem(lane: LaneDef | undefined, at: number, context: { pose?: unknown; speaker?: string } = {}): LaneItem {
	const fields = lane?.editor?.fields ?? []
	if (fields.some((field) => field.key === 'value')) return { at: tidy(at), value: context.pose ?? 0 }
	// a lane of keys whose value has fields of its own (the picture's): a key that names none of them yet
	if (fields.some((field) => field.key.startsWith('value.'))) return { at: tidy(at), value: {} }
	// a moment (a hook run, a wave called in) has no length to give
	const item: Record<string, unknown> = lane?.editor?.moment ? { at: tidy(at) } : { at: tidy(at), for: 1 }
	for (const field of fields) {
		if (field.key === 'for' || field.key === 'ease' || field.optional) continue
		if (
			field.kind === 'text' ||
			field.kind === 'unit' ||
			field.kind === 'ref' ||
			field.kind === 'clip' ||
			field.kind === 'fx' ||
			field.kind === 'sound' ||
			field.kind === 'music' ||
			field.kind === 'video' ||
			field.kind === 'region' ||
			field.kind === 'camera'
		)
			item[field.key] = ''
		else if (field.kind === 'speaker') item[field.key] = context.speaker ?? ''
		else if (field.kind === 'choice' && field.options?.length) item[field.key] = field.options[0]
		else if (field.kind === 'point') item[field.key] = { x: 0, z: 0 }
		// a number it must have (the time lane's rate): 1, which changes nothing yet
		else if (field.kind === 'number') item[field.key] = 1
	}
	return item as LaneItem
}

/**
 * Changes the fields of an item (`at` kept in order with the others), selected
 *
 * @beta
 */
export function setItem(def: CinematicDef, ref: ItemRef, fields: Partial<LaneItem> & Record<string, unknown>): CinematicEdit {
	const was = itemAt(def, ref)
	if (!was) return { def, selection: NO_SELECTION }
	const next = { ...was, ...fields } as LaneItem
	for (const key of Object.keys(fields)) if (fields[key] === undefined) delete (next as Record<string, unknown>)[key]
	next.at = tidy(Math.max(0, next.at))
	const lanes = def.lanes.map((lane) =>
		lane.id === ref.lane ? { ...lane, items: lane.items.map((item, i) => (i === ref.index ? next : item)) } : lane
	)
	return settle(def, lanes, def.markers, new Set([next]), new Set())
}

/**
 * How long a rail runs that is the last key of its lane, when it is made into keys: it had nothing to run to
 *
 * @beta
 */
export const LAST_RAIL_SECONDS = 4

/**
 * A rail key of the camera lane made into keys (`cameraKeysFromPath`): the camera's run along the path, as the rail
 * ran it, as keys a designer changes one by one, selected. From the rail's time to a frame before the key after it
 * (`LAST_RAIL_SECONDS` when it is the last), its bends rounded as the rail rounds them (a key at each of the path's
 * points for a rail that does not), spread in time by the ease the rail ran with (the key after's); the first key is
 * reached as the rail was (its `path`, `ease`, handle in and transition). Nothing for a key that is no rail, or a
 * rail of a path the map has not (`path` finds the map's paths)
 *
 * @beta
 */
export function keysOfRail(
	def: CinematicDef,
	ref: ItemRef,
	context: { path: (name: string) => readonly Vec2[] | undefined; eases?: EaseRegistry }
): CinematicEdit | undefined {
	const lane = laneOf(def, ref.lane)
	const item = lane?.items[ref.index] as CameraLaneKey | undefined
	if (!lane || lane.kind !== 'camera' || !item || !isKey(item)) return undefined
	const value = item.value as RailValue
	if (typeof value?.rail !== 'string') return undefined
	const points = context.path(value.rail)
	if (!points?.length) return undefined
	const next = (lane.items as LaneItem[]).filter((each) => isKey(each) && each.at > item.at + EPS).sort((a, b) => a.at - b.at)[0] as
		CameraLaneKey | undefined
	// a frame before the key after: the run ends as the rail's did, and the key after is cut to
	const end = next ? Math.floor((next.at - SHORTEST) * 1000) / 1000 : item.at + LAST_RAIL_SECONDS
	if (end <= item.at) return undefined
	const { rail: _rail, from, to, yaw, smooth, ...pose } = value
	const keys = cameraKeysFromPath(points, {
		...pose,
		at: item.at,
		seconds: end - item.at,
		from,
		to,
		yaw,
		smooth: smooth ?? false,
		ease: next?.ease ? (context.eases?.of(next.ease) ?? undefined) : undefined
	})
	if (!keys.length) return undefined
	// reached as the rail was
	const [first] = keys
	if (item.path) first.path = item.path
	if (item.ease) first.ease = item.ease
	if (item.transition) first.transition = item.transition
	if (item.handles?.in) first.handles = { ...first.handles, in: item.handles.in }
	const lanes = def.lanes.map((each) =>
		each.id === ref.lane ? { ...each, items: [...each.items.filter((_, i) => i !== ref.index), ...(keys as LaneItem[])] } : each
	)
	return settle(def, lanes, def.markers, new Set(keys as LaneItem[]), new Set())
}

/**
 * The value of a field of an item, by its key: `text`, or a field of a field (`value.hour`, the picture's keys'
 * fields), as the lanes' editors name them (`LaneField.key`)
 *
 * @beta
 */
export function fieldOf(item: LaneItem, key: string): unknown {
	let value: unknown = item
	for (const part of key.split('.')) value = value && typeof value === 'object' ? (value as Record<string, unknown>)[part] : undefined
	return value
}

/**
 * An item with a field changed (`undefined` takes it out, and a field of a field left empty with it), the item handed in
 * kept. A number in the key is a place in a list (`steps.1.order`, `until.inRange.2`), the list kept a list
 *
 * @beta
 */
export function withField<T extends LaneItem>(item: T, key: string, value: unknown): T {
	const set = (on: Record<string, unknown> | unknown[], parts: string[]): Record<string, unknown> | unknown[] => {
		const [head, ...rest] = parts
		const next = (Array.isArray(on) ? [...on] : { ...on }) as Record<string, unknown>
		if (!rest.length) {
			if (value === undefined) delete next[head]
			else next[head] = value
			return tidyList(next)
		}
		const held = next[head]
		const inner = held && typeof held === 'object' ? (held as Record<string, unknown>) : /^\d+$/.test(rest[0]) ? [] : {}
		const changed = set(inner, rest)
		// a field of fields with none left is gone (a key of the picture's keeps its `value`, empty; a step of a list its place)
		if (!Object.keys(changed).length && head !== 'value' && !Array.isArray(next)) delete next[head]
		else next[head] = changed
		return tidyList(next)
	}
	const next = set(item as Record<string, unknown>, key.split('.')) as T
	if (key === 'at') next.at = tidy(Math.max(0, next.at))
	return next
}

/** A list with places left empty as a file can have them, and with nothing left at its end */
function tidyList(list: Record<string, unknown> | unknown[]): Record<string, unknown> | unknown[] {
	if (!Array.isArray(list)) return list
	const out = Array.from(list, (each) => each ?? null)
	while (out.length && out[out.length - 1] === null) out.pop()
	return out
}

/** What is the sequence's own, of an item made into a sequence: what it does goes into its first step */
const SEQUENCE_KEEPS = new Set(['at', 'for', 'whole', 'ease', 'when', 'id', 'unit', 'holds', 'steps'])

/**
 * The items selected made sequences (`UnitsClip.steps`): what each does becomes its first step, and a second is added to
 * be filled in. An item that is one gets one more step
 *
 * @beta
 */
export function addStep(def: CinematicDef, selection: CinematicSelection, options: EditOptions = {}): CinematicEdit {
	const { items, markers } = picked(def, selection)
	const changed = new Set<LaneItem>()
	const lanes = def.lanes.map((lane) => {
		if (options.locked?.has(lane.id) || !lane.items.some((item) => items.has(item))) return lane
		return {
			...lane,
			items: lane.items.map((item) => {
				if (!items.has(item)) return item
				const fields = item as Record<string, unknown>
				const kept = Object.entries(fields).filter(([key]) => SEQUENCE_KEEPS.has(key))
				const doing = Object.entries(fields).filter(([key]) => !SEQUENCE_KEEPS.has(key))
				const steps = (fields.steps as unknown[] | undefined) ?? (doing.length ? [Object.fromEntries(doing)] : [])
				const next = { ...Object.fromEntries(kept), steps: [...steps, {}] } as unknown as LaneItem
				changed.add(next)
				return next
			})
		}
	})
	for (const item of items) if (!changed.has(item)) changed.add(item)
	return settle(def, lanes, def.markers, changed, markers)
}

/**
 * Sets a field (`fieldOf`'s key) of every item selected to one value: what the Inspector does with several selected,
 * one step. Items of locked lanes are left as they are; what is selected stays so. Set to a time (`at`) or a length
 * (`for`) that would lie over another item of their lane, they go where they are free (as `addItem` puts one)
 *
 * @beta
 */
export function setSelected(def: CinematicDef, selection: CinematicSelection, key: string, value: unknown, options: EditOptions = {}): CinematicEdit {
	const { items, markers } = picked(def, selection)
	const changed = new Set<LaneItem>()
	const lanes = def.lanes.map((lane) => {
		if (options.locked?.has(lane.id) || !lane.items.some((item) => items.has(item))) return lane
		return {
			...lane,
			items: lane.items.map((item) => {
				if (!items.has(item)) return item
				const next = withField(item, key, value)
				changed.add(next)
				return next
			})
		}
	})
	// those of locked lanes stay selected as they were
	for (const item of items) if (!changed.has(item)) changed.add(item)
	return settle(def, key === 'at' || key === 'for' ? keptFree(lanes, changed, options) : lanes, def.markers, changed, markers)
}

/**
 * The lanes with the items changed (their time, or how long they last) where they are free: each in its turn put at the
 * first free time from where it was set to, cut short to the gap there (`placeFree`). `changed` is kept to the items
 * as they are after
 */
function keptFree(lanes: LaneData[], changed: Set<LaneItem>, options: EditOptions): LaneData[] {
	const measure = lanesBy(options)
	return lanes.map((lane) => {
		if (!lane.items.some((item) => changed.has(item))) return lane
		const lengths = measure.get(lane.kind)
		const kept = lane.items.filter((item) => !changed.has(item))
		for (const item of byTime(lane.items.filter((each) => changed.has(each)))) {
			const placed = placeFree(item, new Taken(kept.map((each) => spanOf(each, lengths))), lengths)
			if (placed !== item) {
				changed.delete(item)
				changed.add(placed)
			}
			kept.push(placed)
		}
		return { ...lane, items: kept }
	})
}

/**
 * Names a ref of the cinematic (`refs.hero`), changes it, or takes it away (`undefined`); with `rename`, under another name
 *
 * @beta
 */
export function setRef(def: CinematicDef, name: string, ref: RefDef | undefined, rename?: string): CinematicDef {
	const refs = { ...def.refs }
	const at = rename && rename !== name ? rename : name
	const order = Object.keys(refs)
	delete refs[name]
	if (ref) refs[at] = ref
	// a renamed ref keeps its place in the list
	const sorted: Record<string, RefDef> = {}
	for (const key of order.includes(name) ? order.map((each) => (each === name ? at : each)) : [...order, at]) if (refs[key]) sorted[key] = refs[key]
	const next: CinematicDef = { ...def, refs: sorted }
	if (!Object.keys(sorted).length) delete next.refs
	return next
}

/**
 * A name for a new ref free among the cinematic's (`unit`, `unit-2`...)
 *
 * @beta
 */
export function freeRefName(def: CinematicDef, name = 'unit'): string {
	const taken = new Set(Object.keys(def.refs ?? {}))
	if (!taken.has(name)) return name
	let n = 2
	while (taken.has(`${name}-${n}`)) n++
	return `${name}-${n}`
}

/**
 * The moments things start and end at, in order, each once: of the lanes given (those of what is selected), else of
 * every lane. Where the playhead steps to the key before or after (`,` and `.`)
 *
 * @beta
 */
export function keyTimes(def: CinematicDef, lanes?: readonly string[], options: EditOptions = {}): number[] {
	const measure = lanesBy(options)
	const times = new Set<number>()
	for (const lane of def.lanes) {
		if (lanes?.length && !lanes.includes(lane.id)) continue
		for (const item of lane.items) {
			times.add(item.at)
			times.add(itemEnd(item, measure.get(lane.kind)))
		}
	}
	return [...times].sort((a, b) => a - b)
}

/**
 * Moves what is selected by `dt` seconds (none before 0: the whole selection stops at it together), and its items
 * `rows` lanes down (up, below 0) where the lane there is of the same kind and not locked: a dialog line dragged onto
 * the other dialog lane. Where that would lie over another item of a lane, it goes by the nearest it may instead: up
 * against that one, before it or after (one dragged far enough past another jumps it)
 *
 * @beta
 */
export function moveSelection(def: CinematicDef, selection: CinematicSelection, dt: number, rows = 0, options: EditOptions = {}): CinematicEdit {
	const { items, markers } = picked(def, selection)
	const earliest = Math.min(...[...items, ...markers].map((each) => each.at))
	const target = (laneIndex: number): number => {
		if (!rows) return laneIndex
		const there = def.lanes[laneIndex + rows]
		const from = def.lanes[laneIndex]
		return there && there.kind === from.kind && !options.locked?.has(there.id) ? laneIndex + rows : laneIndex
	}
	// what moves, by the lane it goes to, as it is now
	const measure = lanesBy(options)
	const placed = new Map<string, Span[]>()
	const moving = new Set<LaneItem>()
	def.lanes.forEach((lane, laneIndex) => {
		if (options.locked?.has(lane.id)) return
		const to = def.lanes[target(laneIndex)]
		for (const item of lane.items) {
			if (!items.has(item)) continue
			moving.add(item)
			let spans = placed.get(to.id)
			if (!spans) placed.set(to.id, (spans = []))
			spans.push(spanOf(item, measure.get(to.kind)))
		}
	})
	// two lanes moved onto one, lying over each other there: they stay on their lanes
	if (rows && [...placed.values()].some(overlapAmong)) return moveSelection(def, selection, dt, 0, options)
	const shift = Number.isFinite(earliest) ? freeShift(placed, takenOf(def.lanes, options, moving), dt, -earliest) : 0
	const moved = new Set<LaneItem>()
	const lanes: LaneData[] = def.lanes.map((lane) => ({ ...lane, items: lane.items.filter((item) => !items.has(item)) }))
	def.lanes.forEach((lane, laneIndex) => {
		if (options.locked?.has(lane.id)) {
			// a locked lane's items stay where they are, selected or not
			for (const item of lane.items) if (items.has(item)) lanes[laneIndex].items.push(item)
			return
		}
		for (const item of lane.items) {
			if (!items.has(item)) continue
			const next = { ...item, at: tidy(item.at + shift) } as LaneItem
			moved.add(next)
			lanes[target(laneIndex)].items.push(next)
		}
	})
	const movedMarkers = new Set<Marker>()
	const allMarkers = def.markers.map((marker) => {
		if (!markers.has(marker)) return marker
		const next = { ...marker, at: tidy(marker.at + shift) }
		movedMarkers.add(next)
		return next
	})
	return settle(def, lanes, allMarkers, moved, movedMarkers)
}

/**
 * Time put in at a moment (ripple): what starts at or after it goes on by `seconds`, markers too; a clip it is in the
 * middle of stays where it starts and lasts as long. Locked lanes are left as they are
 *
 * @beta
 */
export function insertTime(def: CinematicDef, at: number, seconds: number, options: EditOptions = {}): CinematicEdit {
	if (seconds <= 0) return { def, selection: NO_SELECTION }
	const lanes = def.lanes.map((lane) =>
		options.locked?.has(lane.id) || !lane.items.some((item) => item.at >= at - 1e-6)
			? lane
			: { ...lane, items: lane.items.map((item) => (item.at >= at - 1e-6 ? ({ ...item, at: tidy(item.at + seconds) } as LaneItem) : item)) }
	)
	const markers = def.markers.map((marker) => (marker.at >= at - 1e-6 ? { ...marker, at: tidy(marker.at + seconds) } : marker))
	const length = def.length !== undefined && def.length > at ? { length: tidy(def.length + seconds) } : {}
	return settle({ ...def, ...length }, lanes, markers, new Set(), new Set())
}

/**
 * Time taken out between two moments (ripple delete): what starts in it is gone, markers too, and what starts after
 * comes back by its length; a clip that goes on into it (saying how long it lasts) is shorter by as much of it as it
 * had, so that it does not lie over what comes back. Locked lanes are left as they are
 *
 * @beta
 */
export function removeTime(def: CinematicDef, from: number, to: number, options: EditOptions = {}): CinematicEdit {
	const gap = to - from
	if (gap <= 0) return { def, selection: NO_SELECTION }
	const after = (at: number) => at >= to - 1e-6
	const inside = (at: number) => at >= from - 1e-6 && !after(at)
	// what it changes: what starts in it or after, and a clip going on into it
	const touched = (item: LaneItem) => item.at >= from - 1e-6 || (!isKey(item) && item.for !== undefined && item.at + item.for > from + 1e-6)
	const lanes = def.lanes.map((lane) =>
		options.locked?.has(lane.id) || !lane.items.some(touched)
			? lane
			: {
					...lane,
					items: lane.items
						.filter((item) => !inside(item.at))
						.map((item) => {
							if (after(item.at)) return { ...item, at: tidy(item.at - gap) } as LaneItem
							if (isKey(item) || item.for === undefined || item.at + item.for <= from + 1e-6) return item
							const end = item.at + item.for
							return { ...item, for: tidy(end <= to ? from - item.at : item.for - gap) } as LaneItem
						})
				}
	)
	const markers = def.markers
		.filter((marker) => !inside(marker.at))
		.map((marker) => (after(marker.at) ? { ...marker, at: tidy(marker.at - gap) } : marker))
	const length = def.length !== undefined && def.length > from ? { length: tidy(Math.max(from, def.length - gap)) } : {}
	return settle({ ...def, ...length }, lanes, markers, new Set(), new Set())
}

/**
 * Trims a clip at one of its edges to a time: its start (it ends where it did) or its end (it starts where it did),
 * never shorter than a frame, nor over the clip before or after it on its lane. A clip that did not say how long it
 * lasts says so after
 *
 * @beta
 */
export function trimItem(def: CinematicDef, ref: ItemRef, edge: 'start' | 'end', t: number, options: EditOptions = {}): CinematicEdit {
	const item = itemAt(def, ref)
	const lane = laneOf(def, ref.lane)
	if (!item || !lane || isKey(item) || options.locked?.has(lane.id)) return { def, selection: { items: item ? [ref] : [], markers: [] } }
	const measure = lanesBy(options).get(lane.kind)
	const end = itemEnd(item, measure)
	// up to the clips before and after it, no further: those it lies over already (a file written so) do not stop it
	const { slot } = spanOf(item, measure)
	const others = lane.items
		.filter((other) => other !== item)
		.map((other) => spanOf(other, measure))
		.filter((other) => slot !== null && other.slot === slot)
	const before = Math.max(0, ...others.filter((other) => other.to <= item.at + EPS).map((other) => other.to))
	const next = Math.min(Infinity, ...others.filter((other) => other.from >= end - EPS).map((other) => other.from))
	if (edge === 'start') {
		const at = tidy(Math.min(Math.max(before, t), end - SHORTEST))
		return setItem(def, ref, { at, for: tidy(end - at) })
	}
	return setItem(def, ref, { for: tidy(Math.max(SHORTEST, Math.min(t, next) - item.at)) })
}

/**
 * Copies what is selected, `dt` seconds later (an Alt-drag's way, which moves them after), or where left out (Ctrl+D)
 * just after the last of it, later still where that is not free on their lanes. The copies are selected
 *
 * @beta
 */
export function duplicateSelection(def: CinematicDef, selection: CinematicSelection, dt?: number, options: EditOptions = {}): CinematicEdit {
	const { items, markers } = picked(def, selection)
	const measure = lanesBy(options)
	if (dt === undefined) {
		let start = Infinity
		let end = -Infinity
		for (const lane of def.lanes)
			for (const item of lane.items)
				if (items.has(item)) {
					start = Math.min(start, item.at)
					end = Math.max(end, itemEnd(item, measure.get(lane.kind)))
				}
		for (const marker of markers) {
			start = Math.min(start, marker.at)
			end = Math.max(end, marker.at)
		}
		dt = Number.isFinite(start) ? Math.max(end - start, SHORTEST) : 0
		const placed = new Map<string, Span[]>()
		for (const lane of def.lanes) {
			if (options.locked?.has(lane.id)) continue
			const spans = lane.items.filter((item) => items.has(item)).map((item) => spanOf(item, measure.get(lane.kind)))
			if (spans.length) placed.set(lane.id, spans)
		}
		dt = freeShift(placed, takenOf(def.lanes, options), dt, dt)
	}
	const copies = new Set<LaneItem>()
	const lanes = def.lanes.map((lane) => {
		if (options.locked?.has(lane.id)) return lane
		const added = lane.items.filter((item) => items.has(item)).map((item) => ({ ...structuredClone(item), at: tidy(item.at + dt) }) as LaneItem)
		for (const item of added) copies.add(item)
		return added.length ? { ...lane, items: [...lane.items, ...added] } : lane
	})
	const markerCopies = [...markers].map((marker) => ({ ...marker, at: tidy(marker.at + dt), name: uniqueName(def.markers, marker.name) }))
	return settle(def, lanes, [...def.markers, ...markerCopies], copies, new Set(markerCopies))
}

/**
 * Takes away what is selected (but what is on a locked lane)
 *
 * @beta
 */
export function deleteSelection(def: CinematicDef, selection: CinematicSelection, options: EditOptions = {}): CinematicEdit {
	const { items, markers } = picked(def, selection)
	const lanes = def.lanes.map((lane) => (options.locked?.has(lane.id) ? lane : { ...lane, items: lane.items.filter((item) => !items.has(item)) }))
	return settle(
		def,
		lanes,
		def.markers.filter((marker) => !markers.has(marker)),
		new Set(),
		new Set()
	)
}

/**
 * What is selected, to paste: its times from the first of it
 *
 * @beta
 */
export function copySelection(def: CinematicDef, selection: CinematicSelection): CinematicClipboard {
	const { items, markers } = picked(def, selection)
	const start = Math.min(...[...items, ...markers].map((each) => each.at))
	const out: CinematicClipboard = { items: [], markers: [] }
	for (const lane of def.lanes)
		for (const item of lane.items)
			if (items.has(item)) out.items.push({ lane: lane.id, kind: lane.kind, item: { ...structuredClone(item), at: tidy(item.at - start) } })
	for (const marker of markers) out.markers.push({ ...marker, at: tidy(marker.at - start) })
	return out
}

/**
 * Pastes what was copied at a time: the items of each lane copied onto `into` where that lane is of their kind (lines
 * pasted onto the other dialog lane), else onto the lane they came from, else onto another of their kind, the first
 * where they lie over nothing; else onto a new lane of their kind (two things at once are on two lanes). Markers keep
 * their names where those are free. What was pasted is selected
 *
 * @beta
 */
export function paste(def: CinematicDef, clipboard: CinematicClipboard, at: number, into?: string, options: EditOptions = {}): CinematicEdit {
	const lanes = def.lanes.map((lane) => ({ ...lane, items: [...lane.items] }))
	const measure = lanesBy(options)
	const free = (lane: LaneData | undefined, kind: string) => lane && lane.kind === kind && !options.locked?.has(lane.id)
	const pasted = new Set<LaneItem>()
	// the items copied of each lane, together
	const groups = new Map<string, { kind: string; items: LaneItem[] }>()
	for (const { lane, kind, item } of clipboard.items) {
		const group = groups.get(lane) ?? { kind, items: [] }
		group.items.push({ ...structuredClone(item), at: tidy(Math.max(0, at + item.at)) } as LaneItem)
		groups.set(lane, group)
	}
	for (const [from, { kind, items }] of groups) {
		const lengths = measure.get(kind)
		const fits = (lane: LaneData) => {
			const taken = new Taken(lane.items.map((item) => spanOf(item, lengths)))
			return items.every((item) => !taken.hits(spanOf(item, lengths)))
		}
		const choices = [lanes.find((each) => each.id === into), lanes.find((each) => each.id === from), ...lanes].filter(
			(lane): lane is LaneData & { items: LaneItem[] } => !!free(lane, kind)
		)
		let lane = choices.find(fits)
		if (!lane) {
			lane = { id: uniqueLaneId(lanes, kind), kind, items: [] }
			// under the lane they were for, or the last of the cinematic's
			const near = lanes.findIndex((each) => each.id === (choices[0]?.id ?? from))
			lanes.splice(near >= 0 ? near + 1 : lanes.length, 0, lane)
		}
		lane.items.push(...items)
		for (const item of items) pasted.add(item)
	}
	const markers = [...def.markers]
	const pastedMarkers = new Set<Marker>()
	for (const marker of clipboard.markers) {
		const copy = { ...marker, at: tidy(Math.max(0, at + marker.at)), name: uniqueName(markers, marker.name) }
		markers.push(copy)
		pastedMarkers.add(copy)
	}
	return settle(def, lanes, markers, pasted, pastedMarkers)
}

/**
 * Cuts clips in two at a time: those selected that go across it, or every clip that does (but on a locked lane) with
 * nothing selected. Each half keeps the clip's fields; the second halves are selected. Keys are not cut
 *
 * @beta
 */
export function splitAt(def: CinematicDef, selection: CinematicSelection, t: number, options: EditOptions = {}): CinematicEdit {
	const { items } = picked(def, selection)
	const all = !selection.items.length
	const measure = lanesBy(options)
	const seconds = new Set<LaneItem>()
	const lanes = def.lanes.map((lane) => {
		if (options.locked?.has(lane.id)) return lane
		const out: LaneItem[] = []
		for (const item of lane.items) {
			const end = itemEnd(item, measure.get(lane.kind))
			const across = !isKey(item) && item.at < t - 1e-6 && end > t + 1e-6
			if (!across || (!all && !items.has(item))) {
				out.push(item)
				continue
			}
			const second = { ...structuredClone(item), at: tidy(t), for: tidy(end - t) } as LaneItem
			out.push({ ...item, for: tidy(t - item.at) } as LaneItem, second)
			seconds.add(second)
		}
		return { ...lane, items: out }
	})
	return settle(def, lanes, def.markers, seconds, new Set())
}

/** A name not taken among others': the name, else with a number after it */
function uniqueName(markers: readonly { name: string }[], name: string): string {
	const taken = new Set(markers.map((marker) => marker.name))
	if (!taken.has(name)) return name
	const base = name.replace(/-\d+$/, '')
	let n = 2
	while (taken.has(`${base}-${n}`)) n++
	return `${base}-${n}`
}

/** A lane's id not taken: its kind, then with a number after it (`dialog`, `dialog-2`); dots of a game's kind made dashes */
function uniqueLaneId(lanes: readonly LaneData[], kind: string): string {
	const base = kind.replace(/[^\w-]/g, '-')
	const taken = new Set(lanes.map((lane) => lane.id))
	if (!taken.has(base)) return base
	let n = 2
	while (taken.has(`${base}-${n}`)) n++
	return `${base}-${n}`
}

/**
 * Puts a marker at a time (`marker-1`, `marker-2`... when not named), selected
 *
 * @beta
 */
export function addMarker(def: CinematicDef, at: number, name?: string): CinematicEdit {
	let chosen = name
	if (!chosen) {
		let n = def.markers.length + 1
		while (def.markers.some((marker) => marker.name === `marker-${n}`)) n++
		chosen = `marker-${n}`
	}
	const marker: Marker = { at: tidy(Math.max(0, at)), name: uniqueName(def.markers, chosen) }
	return settle(def, def.lanes, [...def.markers, marker], new Set(), new Set([marker]))
}

/**
 * Makes markers sections' starts, or plain markers again (D3): all of them sections unless all already are. The
 * markers at `indices`, else the one at `at` (the playhead)
 *
 * @beta
 */
export function toggleSections(def: CinematicDef, indices: readonly number[], at?: number): CinematicEdit {
	const chosen = indices.length ? indices : def.markers.flatMap((marker, i) => (at !== undefined && Math.abs(marker.at - at) < 1e-6 ? [i] : []))
	if (!chosen.length) return { def, selection: NO_SELECTION }
	const make = !chosen.every((i) => def.markers[i]?.kind === 'section')
	const markers = def.markers.map((marker, i) => {
		if (!chosen.includes(i)) return marker
		const next: Marker = { ...marker }
		if (make) next.kind = 'section'
		else delete next.kind
		return next
	})
	return settle(def, def.lanes, markers, new Set(), new Set(chosen.map((i) => markers[i])))
}

/**
 * The section `at` is in: from its marker to the next section's, or the end (`length`); nothing before the first
 *
 * @beta
 */
export function sectionAt(def: CinematicDef, at: number, length: number): { name: string; from: number; to: number } | undefined {
	const sections = def.markers.filter((marker) => marker.kind === 'section').sort((a, b) => a.at - b.at)
	let index = -1
	sections.forEach((marker, i) => {
		if (marker.at <= at + 1e-6) index = i
	})
	if (index < 0) return undefined
	return { name: sections[index].name, from: sections[index].at, to: sections[index + 1]?.at ?? length }
}

/**
 * The cinematic made to loop between two times when it is played (D3), or not (null)
 *
 * @beta
 */
export function setDefLoop(def: CinematicDef, loop: { from?: number; to?: number } | null): CinematicDef {
	const next = { ...def }
	if (!loop) delete next.loop
	else next.loop = { ...(loop.from && { from: tidy(loop.from) }), ...(loop.to !== undefined && { to: tidy(loop.to) }) }
	return next
}

/**
 * Changes a marker's name, time or colour; a name taken by another is made free (`gate-2`)
 *
 * @beta
 */
export function setMarker(def: CinematicDef, index: number, fields: Partial<Marker>): CinematicEdit {
	const was = def.markers[index]
	if (!was) return { def, selection: NO_SELECTION }
	const others = def.markers.filter((_, i) => i !== index)
	const next: Marker = { ...was, ...fields }
	if (fields.name !== undefined) next.name = uniqueName(others, fields.name.trim() || was.name)
	next.at = tidy(Math.max(0, next.at))
	if (next.color === undefined) delete next.color
	return settle(def, def.lanes, [...others, next], new Set(), new Set([next]))
}

/**
 * Adds a lane of a kind at the bottom (or at `index`): its id its kind, or with a number after it
 *
 * @beta
 */
export function addLane(def: CinematicDef, kind: string, options: { name?: string; index?: number } = {}): { def: CinematicDef; lane: string } {
	const lane: LaneData = { id: uniqueLaneId(def.lanes, kind), kind, ...(options.name && { name: options.name }), items: [] }
	const lanes = [...def.lanes]
	lanes.splice(options.index ?? lanes.length, 0, lane)
	return { def: { ...def, lanes }, lane: lane.id }
}

/**
 * Takes a lane away, with what is on it
 *
 * @beta
 */
export function removeLane(def: CinematicDef, id: string): CinematicDef {
	return { ...def, lanes: def.lanes.filter((lane) => lane.id !== id) }
}

/**
 * Changes a lane's name (none: its kind's) or whether it is muted (kept, not played)
 *
 * @beta
 */
export function setLane(def: CinematicDef, id: string, fields: { name?: string; muted?: boolean; group?: string }): CinematicDef {
	return {
		...def,
		lanes: def.lanes.map((lane) => {
			if (lane.id !== id) return lane
			const next = { ...lane, ...fields }
			if (!next.name) delete next.name
			if (!next.group) delete next.group
			if (!next.muted) delete next.muted
			return next
		})
	}
}

/**
 * Puts lanes in a group, by its name (none: out of any), and the group's lanes side by side: where its first lane is,
 * the others after it in their order
 *
 * @beta
 */
export function groupLanes(def: CinematicDef, ids: readonly string[], group: string | undefined): CinematicDef {
	const name = group?.trim() || undefined
	const named = new Set(ids)
	const lanes = def.lanes.map((lane) => {
		if (!named.has(lane.id)) return lane
		const next: LaneData = { ...lane, group: name }
		if (!next.group) delete next.group
		return next
	})
	if (!name) return { ...def, lanes }
	const inGroup = lanes.filter((lane) => lane.group === name)
	const first = lanes.findIndex((lane) => lane.group === name)
	const rest = lanes.filter((lane) => lane.group !== name)
	const before = lanes.slice(0, first).filter((lane) => lane.group !== name).length
	return { ...def, lanes: [...rest.slice(0, before), ...inGroup, ...rest.slice(before)] }
}

/**
 * Moves a lane to another place in the list (what the panel's drag of a lane's name does)
 *
 * @beta
 */
export function moveLane(def: CinematicDef, id: string, to: number): CinematicDef {
	const from = def.lanes.findIndex((lane) => lane.id === id)
	if (from < 0) return def
	const lanes = [...def.lanes]
	const [lane] = lanes.splice(from, 1)
	lanes.splice(Math.max(0, Math.min(lanes.length, to)), 0, lane)
	return { ...def, lanes }
}

/**
 * Everything of a lane, or of every lane, selected: Ctrl+A
 *
 * @beta
 */
export function selectAll(def: CinematicDef, lane?: string): CinematicSelection {
	const items: ItemRef[] = []
	for (const each of def.lanes) if (!lane || each.id === lane) each.items.forEach((_, index) => items.push({ lane: each.id, index }))
	return { items, markers: lane ? [] : def.markers.map((_, index) => index) }
}

/**
 * What a box drawn over the lanes takes: the items of the lanes it goes over (`lanes`, by id) that it touches between
 * two times, and the markers between them when it starts on the ruler (`markers`)
 *
 * @beta
 */
export function selectInBox(
	def: CinematicDef,
	box: { from: number; to: number; lanes: readonly string[]; markers?: boolean },
	options: EditOptions = {}
): CinematicSelection {
	const from = Math.min(box.from, box.to)
	const to = Math.max(box.from, box.to)
	const measure = lanesBy(options)
	const items: ItemRef[] = []
	for (const lane of def.lanes) {
		if (!box.lanes.includes(lane.id) || options.locked?.has(lane.id)) continue
		lane.items.forEach((item, index) => {
			if (item.at <= to && itemEnd(item, measure.get(lane.kind)) >= from) items.push({ lane: lane.id, index })
		})
	}
	const markers = box.markers ? def.markers.flatMap((marker, index) => (marker.at >= from && marker.at <= to ? [index] : [])) : []
	return { items, markers }
}

/**
 * Every start and end of the items, every marker, the playhead: what a time dragged near snaps to, but what is being dragged
 *
 * @beta
 */
export function snapTargets(def: CinematicDef, options: EditOptions & { except?: CinematicSelection; playhead?: number } = {}): number[] {
	const skip = options.except ? picked(def, options.except) : { items: new Set<LaneItem>(), markers: new Set<Marker>() }
	const measure = lanesBy(options)
	const out: number[] = [0]
	for (const lane of def.lanes)
		for (const item of lane.items) {
			if (skip.items.has(item)) continue
			out.push(item.at)
			const end = itemEnd(item, measure.get(lane.kind))
			if (end !== item.at) out.push(end)
		}
	for (const marker of def.markers) if (!skip.markers.has(marker)) out.push(marker.at)
	if (options.playhead !== undefined) out.push(options.playhead)
	return out.sort((a, b) => a - b)
}

/**
 * The items of a lane that a view between two times shows (with `margin` seconds either side): only those are drawn,
 * however many the lane has. Its items are in order of time; a clip that starts before the view and goes into it counts
 *
 * @beta
 */
export function itemsInView(items: readonly LaneItem[], from: number, to: number, lane?: LaneDef, margin = 0): { item: LaneItem; index: number }[] {
	const start = from - margin
	const end = to + margin
	// the first that starts after the view's end, by halving; of those before it, the ones that reach into the view
	let lo = 0
	let hi = items.length
	while (lo < hi) {
		const mid = (lo + hi) >> 1
		if (items[mid].at <= end) lo = mid + 1
		else hi = mid
	}
	const out: { item: LaneItem; index: number }[] = []
	for (let index = 0; index < lo; index++) {
		const item = items[index]
		if (itemEnd(item, lane) >= start || item.at >= start) out.push(shownItem(item, index))
	}
	return out
}

/** The same wrapping of the same item where it is: what lists them keeps what it drew of it as the view moves */
const SHOWN = new WeakMap<LaneItem, { item: LaneItem; index: number }>()
const shownItem = (item: LaneItem, index: number) => {
	const kept = SHOWN.get(item)
	if (kept?.index === index) return kept
	const made = { item, index }
	SHOWN.set(item, made)
	return made
}

/**
 * The length a panel shows a cinematic at: its own, else to its last item, never under `least` seconds
 *
 * @beta
 */
export function shownLength(def: CinematicDef, lanes: readonly LaneDef[] = [], least = 10): number {
	return Math.max(least, cinematicLength(def, lanes))
}

/**
 * The cinematics of a game as files (`cinematics/<id>.json`), through `editor.files`: what is written is a change
 * until the map is saved (Ctrl+S), as every panel's file is. Read with the game's lanes (`LaneDef`), so that what is
 * wrong in a file is said with its path
 *
 * @beta
 */
export class CinematicFiles {
	constructor(
		private readonly files: EditorGameFiles,
		private readonly lanes: () => readonly LaneDef[] = () => []
	) {}

	/** The ids of the game's cinematics, by name */
	async list(): Promise<string[]> {
		const paths = await this.files.list(CINEMATICS_FOLDER)
		return paths
			.map(cinematicIdOf)
			.filter((id): id is string => !!id)
			.sort()
	}

	/** A cinematic by its id, read and checked: nothing for one that is not there; what is wrong with one, thrown */
	async read(id: string): Promise<CinematicDef | undefined> {
		const text = await this.files.read(cinematicFile(id))
		if (text === undefined) return undefined
		return readCinematic(JSON.parse(text), { id, lanes: [...this.lanes()] })
	}

	/** Writes a cinematic to its file (by its id), as `writeCinematic` has it */
	async write(def: CinematicDef): Promise<void> {
		if (!CINEMATIC_ID.test(def.id)) throw new Error(`"${def.id}" is not a cinematic's id: words, digits, dots and dashes`)
		return this.files.write(cinematicFile(def.id), writeCinematic(def))
	}

	/** Takes a cinematic's file away */
	remove(id: string): Promise<void> {
		return this.files.remove(cinematicFile(id))
	}

	/** Gives a cinematic another id: written under the new, the old file taken away. Refused for an id taken */
	async rename(def: CinematicDef, id: string): Promise<CinematicDef> {
		if ((await this.list()).includes(id)) throw new Error(`There is a cinematic "${id}" already`)
		const next = { ...def, id }
		await this.write(next)
		await this.remove(def.id)
		return next
	}

	/** Told what a cinematic's file holds each time it changes (here, on disk, in another tab). Gives back what stops it */
	watch(id: string, listener: (text: string | undefined) => void): () => void {
		return this.files.watch(cinematicFile(id), listener)
	}

	/**
	 * Brings every track of `tracks.json` (the model before cinematics) in, each as a cinematic of its name
	 * (`trackToCinematic`), once: a track whose cinematic is there already is left (run again, it makes nothing), and
	 * nothing is deleted. Gives back the ids made
	 */
	async importTracks(tracks: Record<string, CinematicTrack>): Promise<string[]> {
		const taken = new Set(await this.list())
		const made: string[] = []
		for (const [name, track] of Object.entries(tracks)) {
			const id = name.replace(/[^a-z0-9_.-]/gi, '-').replace(/^[^a-z0-9]+/i, '') || 'track'
			if (taken.has(id)) continue
			await this.write(trackToCinematic(id, track))
			taken.add(id)
			made.push(id)
		}
		return made
	}

	/** An id not taken: the one asked, else with a number after it (`td.intro-2`) */
	async freeId(id: string): Promise<string> {
		const taken = new Set(await this.list())
		if (!taken.has(id)) return id
		const base = id.replace(/-\d+$/, '')
		let n = 2
		while (taken.has(`${base}-${n}`)) n++
		return `${base}-${n}`
	}
}
