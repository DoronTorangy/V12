import type { CinematicDef, LaneItem } from '@v12-engine/client'
import type { CinematicEdit, CinematicSelection, ItemRef } from './cinematic'

/*
 * Items pinned to a marker or to another item (`pin`): moved with it, by as much, as it is moved. A pin is the item's
 * own field in the file, `"pin": "marker:Battle"` (a marker by its name) or `"pin": "item:i3"` (an item by its `id`,
 * a field given to it as something is first pinned to it). The game reads neither; the editor keeps them: whatever an
 * edit moves (a drag, a nudge, the Inspector's time, a marker dragged, time put in or taken out), what is pinned to it
 * follows, unless the edit moved it too (it was selected with it). A marker renamed takes its pins with it
 */

/** What an item is pinned to, as its field says: `marker:<name>` or `item:<id>` */
export const pinOf = (item: LaneItem): string | undefined => {
	const pin = (item as unknown as Record<string, unknown>).pin
	return typeof pin === 'string' && pin ? pin : undefined
}

/** The id of an item, given to it as something is pinned to it */
export const idOf = (item: LaneItem): string | undefined => {
	const id = (item as unknown as Record<string, unknown>).id
	return typeof id === 'string' && id ? id : undefined
}

/** The pin to a marker, by its name */
export const markerPin = (name: string) => `marker:${name}`
/** The pin to an item, by its id */
export const itemPin = (id: string) => `item:${id}`

/**
 * An id no item of the cinematic has yet: `i1`, `i2`...
 *
 * @internal
 */
export function freeItemId(def: CinematicDef): string {
	const taken = new Set(def.lanes.flatMap((lane) => lane.items.map(idOf)))
	for (let i = 1; ; i++) if (!taken.has(`i${i}`)) return `i${i}`
}

/**
 * The item with this id, and where it is
 *
 * @internal
 */
export function findById(def: CinematicDef, id: string): (ItemRef & { item: LaneItem }) | undefined {
	for (const lane of def.lanes) {
		const index = lane.items.findIndex((item) => idOf(item) === id)
		if (index >= 0) return { lane: lane.id, index, item: lane.items[index] }
	}
	return undefined
}

/** Where each thing items may be pinned to is in a cinematic: its markers by name, its items with ids by id */
function anchors(def: CinematicDef): Map<string, number> {
	const out = new Map<string, number>()
	for (const marker of def.markers) out.set(markerPin(marker.name), marker.at)
	for (const lane of def.lanes)
		for (const item of lane.items) {
			const id = idOf(item)
			if (id && !out.has(itemPin(id))) out.set(itemPin(id), item.at)
		}
	return out
}

/**
 * An edit with what is pinned moved along: what is pinned to a marker or an item the edit moved moves by as much
 * (and what is pinned to that, in turn), unless the edit changed it itself; pins to a marker renamed renamed; an id the
 * edit copied (a duplicate, a paste) taken off the copy. What is selected stays selected
 *
 * @internal
 */
export function followPins(before: CinematicDef, edit: CinematicEdit): CinematicEdit {
	const after = edit.def
	if (before === after) return edit
	if (!after.lanes.some((lane) => lane.items.some((item) => pinOf(item) || idOf(item)))) return edit
	// a marker renamed: in its place of the list, at its time, its old name gone
	const renamed = new Map<string, string>()
	const names = new Set(after.markers.map((marker) => marker.name))
	before.markers.forEach((marker, i) => {
		const now = after.markers[i]
		if (now && now.name !== marker.name && now.at === marker.at && !names.has(marker.name)) renamed.set(markerPin(marker.name), markerPin(now.name))
	})
	// what each anchor moved by
	const was = anchors(before)
	const moved = new Map<string, number>()
	const oldName = new Map([...renamed].map(([from, to]) => [to, from]))
	for (const [pin, at] of anchors(after)) {
		const old = was.get(oldName.get(pin) ?? pin)
		if (old !== undefined && Math.abs(old - at) > 1e-9) moved.set(pin, at - old)
	}
	// what the edit left as it was is the same object as before: that alone follows its pin (the rest the edit set)
	const untouched = new Set(before.lanes.flatMap((lane) => lane.items))
	const picked = edit.selection.items.map((ref) => after.lanes.find((lane) => lane.id === ref.lane)?.items[ref.index])
	/** Each item as it is now, by what it was in the edit */
	const now = new Map<LaneItem, LaneItem>()
	const all = after.lanes.flatMap((lane) => lane.items)
	const current = (item: LaneItem) => now.get(item) ?? item
	const set = (item: LaneItem, fields: Record<string, unknown>) => now.set(item, { ...current(item), ...fields } as LaneItem)
	for (const item of all) {
		const pin = pinOf(item)
		const to = pin && renamed.get(pin)
		if (to) set(item, { pin: to })
	}
	// what follows its anchor, and what follows that in turn
	const shifted = new Set<LaneItem>()
	let more = moved.size > 0
	for (let round = 0; more && round < 16; round++) {
		more = false
		for (const item of all) {
			if (shifted.has(item) || !untouched.has(item)) continue
			const pin = pinOf(current(item))
			const by = pin === undefined ? undefined : moved.get(pin)
			if (by === undefined) continue
			shifted.add(item)
			set(item, { at: Math.max(0, Math.round((item.at + by) * 1e6) / 1e6) })
			const id = idOf(item)
			if (id && !moved.has(itemPin(id))) {
				moved.set(itemPin(id), by)
				more = true
			}
		}
	}
	// an id kept by one item alone: the one that had it before, else the first (a copy's taken off)
	const owner = new Map<string, LaneItem>()
	for (const item of all) {
		const id = idOf(item)
		if (id && untouched.has(item) && !owner.has(id)) owner.set(id, item)
	}
	for (const item of all) {
		const id = idOf(item)
		if (id && !owner.has(id)) owner.set(id, item)
	}
	for (const item of all) {
		const id = idOf(item)
		if (id && owner.get(id) !== item) {
			const { id: _, ...rest } = current(item) as unknown as Record<string, unknown>
			now.set(item, rest as unknown as LaneItem)
		}
	}
	if (!now.size) return edit
	// in time order again, what is selected found where it went
	const items: ItemRef[] = []
	const lanes = after.lanes.map((lane) => {
		const sorted = lane.items
			.map((item, i) => ({ item, i }))
			.sort((a, b) => current(a.item).at - current(b.item).at || a.i - b.i)
			.map(({ item }) => item)
		sorted.forEach((item, index) => {
			if (picked.includes(item)) items.push({ lane: lane.id, index })
		})
		return { ...lane, items: sorted.map(current) }
	})
	const selection: CinematicSelection = { ...edit.selection, items }
	return { def: { ...after, lanes }, selection }
}

/**
 * Pins what is selected to a marker (by its name) or an item (given an id, if it has none), or takes their pins away
 * (`undefined`). The item pinned to is never pinned to itself
 *
 * @internal
 */
export function pinSelected(def: CinematicDef, selection: CinematicSelection, to: { marker: string } | { item: ItemRef } | undefined): CinematicEdit {
	let pin: string | undefined
	let target: LaneItem | undefined
	let lanes = def.lanes
	if (to && 'marker' in to) pin = markerPin(to.marker)
	else if (to) {
		target = def.lanes.find((lane) => lane.id === to.item.lane)?.items[to.item.index]
		if (!target) return { def, selection }
		let id = idOf(target)
		if (!id) {
			id = freeItemId(def)
			const named = { ...target, id } as LaneItem
			lanes = lanes.map((lane) => (lane.id === to.item.lane ? { ...lane, items: lane.items.map((item) => (item === target ? named : item)) } : lane))
		}
		pin = itemPin(id)
	}
	const picked = new Set(selection.items.map((ref) => `${ref.lane}:${ref.index}`))
	lanes = lanes.map((lane) => ({
		...lane,
		items: lane.items.map((item, index) => {
			if (!picked.has(`${lane.id}:${index}`) || def.lanes.find((each) => each.id === lane.id)?.items[index] === target) return item
			const { pin: _, ...rest } = item as unknown as Record<string, unknown>
			return (pin ? { ...rest, pin } : rest) as unknown as LaneItem
		})
	}))
	return { def: { ...def, lanes }, selection }
}

/**
 * What an item is pinned to, said: `the marker win`, `Explosion at 0:02.00`; nothing when it is pinned to nothing
 *
 * @internal
 */
export function pinTarget(def: CinematicDef, pin: string): { marker: string } | ({ item: ItemRef } & { at: number }) | undefined {
	if (pin.startsWith('marker:')) {
		const name = pin.slice('marker:'.length)
		return def.markers.some((marker) => marker.name === name) ? { marker: name } : undefined
	}
	if (pin.startsWith('item:')) {
		const found = findById(def, pin.slice('item:'.length))
		return found ? { item: { lane: found.lane, index: found.index }, at: found.item.at } : undefined
	}
	return undefined
}

/**
 * Names an item for code and pins (`id`: `cut.running(id)`, the hooks `item:<id>:...`), what is pinned to it by its
 * old name pinned to it by the new; none takes its name away (and what was pinned to it lets go). A name another item
 * has is refused: nothing changes
 *
 * @internal
 */
export function setItemId(def: CinematicDef, ref: ItemRef, id: string | undefined): CinematicDef {
	const target = def.lanes.find((lane) => lane.id === ref.lane)?.items[ref.index]
	if (!target) return def
	const name = id?.trim() || undefined
	const was = idOf(target)
	if (name === was) return def
	if (name && findById(def, name)) return def
	const lanes = def.lanes.map((lane) => ({
		...lane,
		items: lane.items.map((item) => {
			let next = item as unknown as Record<string, unknown>
			if (item === target) {
				const { id: _, ...rest } = next
				next = name ? { ...rest, id: name } : rest
			}
			if (was && pinOf(item) === itemPin(was)) {
				const { pin: _, ...rest } = next
				next = name ? { ...rest, pin: itemPin(name) } : rest
			}
			return next === (item as unknown) ? item : (next as unknown as LaneItem)
		})
	}))
	return { ...def, lanes }
}
