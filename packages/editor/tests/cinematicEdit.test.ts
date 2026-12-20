/**
 * The Cinematic panel's edits as plain functions (cinematic plan E1): what is selected moved, trimmed, copied, pasted,
 * cut and taken away; markers and lanes; snapping, the ruler and what is in view; the cinematics as files
 */
import { describe, expect, it } from 'vitest'
import { cameraPoseAt, readCinematic, writeCinematic } from '@v12-engine/client'
import { BUILT_IN_LANES } from '@v12-engine/client'
import { formatTime, rulerTicks, snapTime, toggleSelection } from '@v12-engine/client'
import {
	insertTime,
	removeTime,
	addItem,
	addLane,
	addMarker,
	CinematicFiles,
	copySelection,
	defaultItem,
	deleteSelection,
	duplicateSelection,
	itemsInView,
	keysOfRail,
	LAST_RAIL_SECONDS,
	moveLane,
	moveSelection,
	newCinematic,
	NO_SELECTION,
	paste,
	removeLane,
	selectAll,
	selectInBox,
	setLane,
	setSelected,
	setMarker,
	snapTargets,
	splitAt,
	trimItem
} from '#editor/editor/cinematic'
import { type EditorFiles, EditorGameFiles } from '#editor/editor/gameFiles'

const lanes = BUILT_IN_LANES

function intro() {
	return readCinematic({
		id: 'td.intro',
		lanes: [
			{
				id: 'camera',
				kind: 'camera',
				items: [
					{ at: 0, value: { view: 'gate' } },
					{ at: 4, value: { view: 'road' } }
				]
			},
			{
				id: 'dialog',
				kind: 'dialog',
				items: [
					{ at: 1, for: 2, speaker: 'td.commander', text: 'Hold the road.' },
					{ at: 5, for: 1, speaker: 'td.commander', text: 'Now.' }
				]
			},
			{ id: 'dialog-2', kind: 'dialog', items: [] }
		],
		markers: [{ at: 3, name: 'gate' }]
	})
}

describe('edits of a cinematic', () => {
	it('adds an item in order of time, selected, and never changes the def handed in', () => {
		const def = intro()
		const before = writeCinematic(def)
		const { def: next, selection } = addItem(def, 'dialog', { at: 3, speaker: 'td.commander', text: 'Here.' })
		expect(next.lanes[1].items.map((item) => item.at)).toEqual([1, 3, 5])
		expect(selection).toEqual({ items: [{ lane: 'dialog', index: 1 }], markers: [] })
		expect(writeCinematic(def)).toBe(before)
	})

	it('moves what is selected, never before 0, onto a lane of its kind, not onto a locked one', () => {
		const def = intro()
		const selection = { items: [{ lane: 'dialog', index: 0 }], markers: [0] }
		const later = moveSelection(def, selection, 1.5)
		expect(later.def.lanes[1].items.map((item) => item.at)).toEqual([2.5, 5])
		expect(later.def.markers[0].at).toBe(4.5)
		expect(later.selection).toEqual({ items: [{ lane: 'dialog', index: 0 }], markers: [0] })
		// the whole selection stops at 0 together
		expect(moveSelection(def, selection, -10).def.lanes[1].items[0].at).toBe(0)
		expect(moveSelection(def, selection, -10).def.markers[0].at).toBe(2)
		// a row down: the other dialog lane
		const down = moveSelection(def, selection, 0, 1)
		expect(down.def.lanes[2].items).toHaveLength(1)
		expect(down.selection.items).toEqual([{ lane: 'dialog-2', index: 0 }])
		// onto the camera lane: another kind, stays
		expect(moveSelection(def, selection, 0, -1).def.lanes[1].items).toHaveLength(2)
		expect(moveSelection(def, selection, 0, 1, { locked: new Set(['dialog-2']) }).def.lanes[2].items).toHaveLength(0)
		expect(moveSelection(def, selection, 1, 0, { locked: new Set(['dialog']) }).def.lanes[1].items[0].at).toBe(1)
	})

	it('trims a clip at either edge, never under a frame; a line that did not say how long now does', () => {
		const def = intro()
		const ref = { lane: 'dialog', index: 0 }
		expect(trimItem(def, ref, 'start', 2).def.lanes[1].items[0]).toMatchObject({ at: 2, for: 1 })
		expect(trimItem(def, ref, 'start', 9).def.lanes[1].items[0]).toMatchObject({ at: 2.967, for: 0.033 })
		expect(trimItem(def, ref, 'end', 4.5).def.lanes[1].items[0]).toMatchObject({ at: 1, for: 3.5 })
		const { def: bare } = addItem(def, 'dialog-2', { at: 0, speaker: 'x', text: 'one two three' })
		const trimmed = trimItem(bare, { lane: 'dialog-2', index: 0 }, 'start', 1, { lanes })
		// a line of three words is read in 1.5 + 3 × 0.32 seconds: it ends where it did
		expect(trimmed.def.lanes[2].items[0]).toMatchObject({ at: 1, for: 1.46 })
		// a key has no edges
		expect(trimItem(def, { lane: 'camera', index: 1 }, 'end', 9).def).toBe(def)
	})

	it('duplicates just after the selection, or by an Alt-drag’s time; the copies selected', () => {
		const def = intro()
		const selection = { items: [{ lane: 'dialog', index: 0 }], markers: [] }
		const after = duplicateSelection(def, selection)
		expect(after.def.lanes[1].items.map((item) => item.at)).toEqual([1, 3, 5])
		expect(after.selection.items).toEqual([{ lane: 'dialog', index: 1 }])
		expect(duplicateSelection(def, selection, 0.5).def.lanes[1].items.map((item) => item.at)).toEqual([1, 1.5, 5])
		const marker = duplicateSelection(def, { items: [], markers: [0] }, 1)
		expect(marker.def.markers.map((each) => each.name)).toEqual(['gate', 'gate-2'])
	})

	it('copies and pastes across lanes of a kind, onto a new lane when the cinematic has none of its kind', () => {
		const def = intro()
		const copied = copySelection(def, {
			items: [
				{ lane: 'dialog', index: 1 },
				{ lane: 'camera', index: 1 }
			],
			markers: [0]
		})
		expect(copied.items.map((each) => each.item.at)).toEqual([1, 2])
		expect(copied.markers[0].at).toBe(0)
		const pasted = paste(def, copied, 10, 'dialog-2')
		expect(pasted.def.lanes[2].items.map((item) => item.at)).toEqual([12])
		expect(pasted.def.lanes[0].items.map((item) => item.at)).toEqual([0, 4, 11])
		expect(pasted.def.markers.map((marker) => `${marker.name}@${marker.at}`)).toEqual(['gate@3', 'gate-2@10'])
		expect(pasted.selection.items).toHaveLength(2)
		// into a cinematic with no dialog lane: one is made
		const other = paste(newCinematic('other'), copied, 0)
		expect(other.def.lanes.map((lane) => lane.id)).toEqual(['camera', 'dialog'])
	})

	it('deletes what is selected but what is on a locked lane', () => {
		const def = intro()
		const all = selectAll(def)
		expect(deleteSelection(def, all).def.lanes.every((lane) => !lane.items.length)).toBe(true)
		const kept = deleteSelection(def, all, { locked: new Set(['camera']) })
		expect(kept.def.lanes[0].items).toHaveLength(2)
		expect(kept.def.markers).toEqual([])
	})

	it('splits the clips across the playhead: those selected, or every one with nothing selected', () => {
		const def = intro()
		const split = splitAt(def, NO_SELECTION, 2)
		expect(split.def.lanes[1].items.map((item) => [item.at, (item as { for?: number }).for])).toEqual([
			[1, 1],
			[2, 1],
			[5, 1]
		])
		expect(split.selection.items).toEqual([{ lane: 'dialog', index: 1 }])
		// at a clip's very start: nothing cut
		expect(splitAt(def, NO_SELECTION, 1).def.lanes[1].items).toHaveLength(2)
		expect(splitAt(def, { items: [{ lane: 'dialog', index: 1 }], markers: [] }, 2).def.lanes[1].items).toHaveLength(2)
	})

	it('markers: named one after another, renamed to a free name, moved', () => {
		let def = intro()
		def = addMarker(def, 1).def
		def = addMarker(def, 2, 'gate').def
		expect(def.markers.map((marker) => marker.name)).toEqual(['marker-2', 'gate-2', 'gate'])
		const renamed = setMarker(def, 0, { name: 'gate', at: 7 })
		expect(renamed.def.markers.map((marker) => `${marker.name}@${marker.at}`)).toEqual(['gate-2@2', 'gate@3', 'gate-3@7'])
		expect(renamed.selection.markers).toEqual([2])
	})

	it('lanes: added with a free id, renamed, muted, moved and taken away', () => {
		let def = intro()
		const added = addLane(def, 'melee.cheer')
		expect(added.lane).toBe('melee-cheer')
		def = setLane(added.def, 'dialog', { name: 'The commander', muted: true })
		expect(def.lanes[1]).toMatchObject({ name: 'The commander', muted: true })
		expect(setLane(def, 'dialog', { name: '', muted: false }).lanes[1]).not.toHaveProperty('muted')
		expect(moveLane(def, 'melee-cheer', 0).lanes.map((lane) => lane.id)).toEqual(['melee-cheer', 'camera', 'dialog', 'dialog-2'])
		expect(removeLane(def, 'camera').lanes).toHaveLength(3)
		// written and read back as it was
		expect(readCinematic(JSON.parse(writeCinematic(def)), { lanes: ['melee.cheer'] })).toEqual(def)
	})

	it('a box selects what it touches on the lanes it goes over; Shift adds and takes away', () => {
		const def = intro()
		const box = selectInBox(def, { from: 2.5, to: 4.5, lanes: ['camera', 'dialog'], markers: true })
		expect(box).toEqual({
			items: [
				{ lane: 'camera', index: 1 },
				{ lane: 'dialog', index: 0 }
			],
			markers: [0]
		})
		expect(toggleSelection(box, { items: [{ lane: 'camera', index: 1 }], markers: [] }).items).toEqual([{ lane: 'dialog', index: 0 }])
	})
})

describe('a new item of each lane', () => {
	it('is a key on the camera lane, a clip of a second elsewhere, and reads back on every built-in lane', () => {
		const pose = { x: 1, z: 2, distance: 30, yaw: 0, pitch: 0.9 }
		expect(
			defaultItem(
				lanes.find((lane) => lane.kind === 'camera'),
				2,
				{ pose }
			)
		).toEqual({ at: 2, value: pose })
		expect(
			defaultItem(
				lanes.find((lane) => lane.kind === 'dialog'),
				1,
				{ speaker: 'td.commander' }
			)
		).toEqual({
			at: 1,
			for: 1,
			speaker: 'td.commander',
			text: ''
		})
		const def = readCinematic({
			id: 'every',
			lanes: lanes.map((lane) => ({ id: lane.kind, kind: lane.kind, items: [defaultItem(lane, 0, { pose, speaker: 's' })] }))
		})
		expect(def.lanes).toHaveLength(lanes.length)
	})
})

describe('snapping, the ruler, what is in view', () => {
	it('snaps to the nearest start, end, marker or the playhead within 6 pixels; else a whole second; else a frame', () => {
		const def = intro()
		const targets = snapTargets(def, { playhead: 2.2, except: { items: [{ lane: 'dialog', index: 0 }], markers: [] } })
		// the dragged line's own edges (1 and 3) are not targets; the marker at 3 is
		expect(targets).toEqual([0, 0, 2.2, 3, 4, 5, 6])
		expect(snapTime(2.95, targets, 100)).toBe(3)
		expect(snapTime(2.25, targets, 100)).toBe(2.2)
		// 10 pixels from either: the nearest frame
		expect(snapTime(2.7, targets, 100)).toBe(Math.round(2.7 * 30) / 30)
		expect(snapTime(7.97, targets, 100)).toBe(8)
		expect(snapTime(2.95, targets, 100, { free: true })).toBe(2.95)
		expect(snapTime(-1, targets, 100)).toBe(0)
	})

	it('ticks no closer than 8 pixels, labelled no closer than 72, in seconds and frames', () => {
		const wide = rulerTicks(0, 10, 50)
		expect(wide.filter((tick) => tick.major).map((tick) => tick.label)).toEqual(['0s', '2s', '4s', '6s', '8s', '10s'])
		expect(wide[1].at).toBeCloseTo(5 / 30)
		const close = rulerTicks(1, 1.5, 1200)
		expect(close[1].at - close[0].at).toBeCloseTo(1 / 30)
		expect(close.filter((tick) => tick.major).map((tick) => tick.label)).toContain('1s 4f')
		expect(formatTime(65.5)).toBe('1:05 15f')
	})

	it('only what the view shows is drawn: a clip going into it counts', () => {
		const items = Array.from({ length: 200 }, (_, i) => ({ at: i * 0.5, for: 0.4 }))
		const shown = itemsInView(items, 10, 12)
		expect(shown.map((each) => each.index)).toEqual([20, 21, 22, 23, 24])
		const long = [{ at: 0, for: 20 }, ...items.slice(1)]
		expect(itemsInView(long, 10, 11)[0].index).toBe(0)
	})
})

describe('the cinematics as files', () => {
	it('lists, writes, renames and deletes cinematics/<id>.json through editor.files, a change until saved', async () => {
		const kept = new Map<string, string>()
		const store: EditorFiles = {
			read: async (path) => kept.get(path),
			write: async (path, text) => void kept.set(path, text),
			list: async (dir = '') => [...kept.keys()].filter((path) => path.startsWith(`${dir}/`)),
			remove: async (path) => void kept.delete(path)
		}
		const files = new EditorGameFiles(store, () => {})
		const cinematics = new CinematicFiles(files, () => lanes)
		await cinematics.write(intro())
		expect(await cinematics.list()).toEqual(['td.intro'])
		expect(kept.size).toBe(0)
		expect(await cinematics.read('td.intro')).toEqual(intro())
		expect(await cinematics.freeId('td.intro')).toBe('td.intro-2')
		const renamed = await cinematics.rename(intro(), 'td.overlook')
		expect(renamed.id).toBe('td.overlook')
		expect(await cinematics.list()).toEqual(['td.overlook'])
		await files.save()
		expect([...kept.keys()]).toEqual(['cinematics/td.overlook.json'])
		expect(kept.get('cinematics/td.overlook.json')).toBe(writeCinematic(renamed))
		await expect(cinematics.rename(renamed, 'td.overlook')).rejects.toThrow(/already/)
		await cinematics.remove('td.overlook')
		expect(await cinematics.list()).toEqual([])
	})
})

describe('time put in and taken out (ripple)', () => {
	const shot = () =>
		readCinematic({
			id: 'ripple',
			length: 8,
			lanes: [
				{
					id: 'say',
					kind: 'dialog',
					items: [
						{ at: 1, for: 1, speaker: 'a', text: 'one' },
						{ at: 3, for: 1, speaker: 'a', text: 'two' },
						{ at: 6, for: 1, speaker: 'a', text: 'three' }
					]
				},
				{ id: 'held', kind: 'dialog', items: [{ at: 4, for: 1, speaker: 'a', text: 'kept' }] }
			],
			markers: [{ at: 5, name: 'boss' }]
		})
	const ats = (def: ReturnType<typeof shot>, lane: string) => def.lanes.find((each) => each.id === lane)!.items.map((item) => item.at)

	it('puts time in at a moment: what is after it goes on, markers and the length too, locked lanes as they are', () => {
		const { def } = insertTime(shot(), 2.5, 2, { locked: new Set(['held']) })
		expect(ats(def, 'say')).toEqual([1, 5, 8])
		expect(ats(def, 'held')).toEqual([4])
		expect(def.markers[0].at).toBe(7)
		expect(def.length).toBe(10)
	})

	it('takes the time between two moments out: what starts in it is gone, what is after closes up', () => {
		const { def } = removeTime(shot(), 2.5, 5.5)
		expect(ats(def, 'say')).toEqual([1, 3])
		expect(ats(def, 'held')).toEqual([])
		expect(def.markers).toEqual([])
		expect(def.length).toBe(5)
		// a lane it changes nothing of is the very lane it was
		const before = shot()
		expect(removeTime(before, 7, 7.5).def.lanes[1]).toBe(before.lanes[1])
	})
})

describe("a lane's items do not lie over each other", () => {
	// effects at 1–3 and 5–6, and keys of the camera at 0 and 4
	const shot = () =>
		readCinematic({
			id: 'apart',
			lanes: [
				{
					id: 'camera',
					kind: 'camera',
					items: [
						{ at: 0, value: { view: 'gate' } },
						{ at: 4, value: { view: 'road' } }
					]
				},
				{
					id: 'fx',
					kind: 'fx',
					items: [
						{ at: 1, for: 2, fx: 'fire', where: { x: 0, z: 0 } },
						{ at: 5, for: 1, fx: 'smoke', where: { x: 0, z: 0 } }
					]
				},
				{ id: 'fx-2', kind: 'fx', items: [{ at: 0, for: 9, fx: 'rain', where: { x: 0, z: 0 } }] }
			],
			markers: []
		})
	const ats = (def: ReturnType<typeof shot>, lane: string) =>
		def.lanes.find((each) => each.id === lane)!.items.map((item) => [item.at, (item as { for?: number }).for])
	const fire = { items: [{ lane: 'fx', index: 0 }], markers: [] }

	it('moved onto another, goes up against it, before or after, whichever is nearer; dragged far enough, past it', () => {
		// 2.5 would run 3.5–5.5 into the smoke: it stops against it, 3–5
		expect(ats(moveSelection(shot(), fire, 2.5).def, 'fx')).toEqual([
			[3, 2],
			[5, 1]
		])
		// 4.5 is nearer after it: 6–8
		expect(ats(moveSelection(shot(), fire, 4.5).def, 'fx')).toEqual([
			[5, 1],
			[6, 2]
		])
		// a key onto another's frame: the frame before or after
		const key = moveSelection(shot(), { items: [{ lane: 'camera', index: 0 }], markers: [] }, 4.01)
		expect(key.def.lanes[0].items.map((item) => item.at)).toEqual([4, 4.033])
		// a row down onto a lane taken all along: it stays where it can be, past the rain
		const down = moveSelection(shot(), fire, 0, 1)
		expect(ats(down.def, 'fx-2')).toEqual([
			[0, 9],
			[9, 2]
		])
	})

	it('trimmed, stops at the clip before or after', () => {
		const def = shot()
		expect(ats(trimItem(def, { lane: 'fx', index: 0 }, 'end', 7).def, 'fx')[0]).toEqual([1, 4])
		expect(ats(trimItem(def, { lane: 'fx', index: 1 }, 'start', 0).def, 'fx')[1]).toEqual([3, 3])
	})

	it('added where another is, goes to the first free time after it, cut short to the gap there', () => {
		// at 2, inside the fire: from 3, a second (the gap is two)
		const added = addItem(shot(), 'fx', { at: 2, for: 1, fx: 'spark', where: { x: 0, z: 0 } })
		expect(ats(added.def, 'fx')).toEqual([
			[1, 2],
			[3, 1],
			[5, 1]
		])
		// 4 seconds from 3.5: as far as the smoke
		expect(ats(addItem(shot(), 'fx', { at: 3.5, for: 4, fx: 'spark', where: { x: 0, z: 0 } }).def, 'fx')[1]).toEqual([3.5, 1.5])
		// a key on another's frame: the next
		expect(addItem(shot(), 'camera', { at: 4, value: { view: 'x' } }).def.lanes[0].items.map((item) => item.at)).toEqual([0, 4, 4.033])
	})

	it('duplicated (Ctrl+D) where it is not free, later; pasted where it is not free, onto another lane of its kind or a new one', () => {
		// just after the fire is 3–5, free: then the smoke's copy goes after the smoke
		expect(ats(duplicateSelection(shot(), fire).def, 'fx').map(([at]) => at)).toEqual([1, 3, 5])
		const both = {
			items: [
				{ lane: 'fx', index: 0 },
				{ lane: 'fx', index: 1 }
			],
			markers: []
		}
		// the two (1–6) just after: from 6
		expect(ats(duplicateSelection(shot(), both).def, 'fx').map(([at]) => at)).toEqual([1, 5, 6, 10])
		const copied = copySelection(shot(), fire)
		// at 0.5, over the fire on its lane and the rain on the other: a lane of its own, under the one it came from
		const pasted = paste(shot(), copied, 0.5, 'fx')
		expect(pasted.def.lanes.map((lane) => lane.id)).toEqual(['camera', 'fx', 'fx-3', 'fx-2'])
		expect(ats(pasted.def, 'fx-3')).toEqual([[0.5, 2]])
		// at 3, free on its lane: there
		expect(ats(paste(shot(), copied, 3, 'fx').def, 'fx').map(([at]) => at)).toEqual([1, 3, 5])
	})

	it('set to a time or a length in the Inspector, kept free; two set to one time, one after the other', () => {
		expect(ats(setSelected(shot(), fire, 'for', 10).def, 'fx')[0]).toEqual([1, 4])
		const both = {
			items: [
				{ lane: 'fx', index: 0 },
				{ lane: 'fx', index: 1 }
			],
			markers: []
		}
		const together = setSelected(shot(), both, 'at', 2)
		expect(ats(together.def, 'fx')).toEqual([
			[2, 2],
			[4, 1]
		])
		expect(together.selection.items).toHaveLength(2)
	})

	it('time taken out shortens a clip that goes into it, so what comes back does not lie over it', () => {
		// out 2–4: the fire (1–3) ends at 2, the smoke comes back to 3
		expect(ats(removeTime(shot(), 2, 4).def, 'fx')).toEqual([
			[1, 1],
			[3, 1]
		])
		// the rain (0–9) across all of it is two seconds shorter
		expect(ats(removeTime(shot(), 2, 4).def, 'fx-2')).toEqual([[0, 7]])
	})

	it("lets lie over each other what its lane says may: a shake in a handheld stretch, two units, the screen's clips", () => {
		const def = readCinematic({
			id: 'layers',
			lanes: [
				{ id: 'camera', kind: 'camera', items: [{ at: 0, for: 6, handheld: 0.3 }] },
				{ id: 'units', kind: 'units', items: [{ at: 1, for: 2, unit: 'hero', clip: 'cheer' }] },
				{ id: 'screen', kind: 'screen', items: [{ at: 0, for: 10, letterbox: 2.39 }] }
			],
			markers: []
		})
		const at = (edit: { def: typeof def }, lane: number) => edit.def.lanes[lane].items.map((item) => item.at)
		// a shake inside the hand-held stretch stays where it is put; a second hand-held one goes after the first
		expect(at(addItem(def, 'camera', { at: 2, shake: 0.5 }), 0)).toEqual([0, 2])
		expect(at(addItem(def, 'camera', { at: 2, for: 1, handheld: 0.1 }), 0)).toEqual([0, 6])
		// another unit at the same time; the same unit after its clip
		expect(at(addItem(def, 'units', { at: 1, for: 1, unit: 'scout', clip: 'cheer' }), 1)).toEqual([1, 1])
		expect(at(addItem(def, 'units', { at: 1, for: 1, unit: 'hero', clip: 'wave' }), 1)).toEqual([1, 3])
		// a flash in the letterbox
		expect(at(addItem(def, 'screen', { at: 4, for: 0.3, flash: '#ffffff' }), 2)).toEqual([0, 4])
	})
})

describe('a rail made into keys', () => {
	const road = [
		{ x: 0, z: 0 },
		{ x: 20, z: 0 },
		{ x: 20, z: 20 }
	]
	const path = (name: string) => (name === 'road' ? road : undefined)
	const railed = (rail: Record<string, unknown>, after = true) =>
		readCinematic({
			id: 'rail',
			lanes: [
				{
					id: 'camera',
					kind: 'camera',
					items: [
						{ at: 0, value: { x: -10, z: 0, distance: 20, yaw: 0, pitch: 0.8 } },
						{ at: 1, value: { rail: 'road', distance: 15, pitch: 0.7, yaw: 'along', fov: 50, ...rail }, ease: 'inOutQuad', transition: 'dissolve' },
						...(after ? [{ at: 3, value: { x: 0, z: 0, distance: 20, yaw: 0, pitch: 0.8 }, ease: 'linear' }] : [])
					]
				}
			]
		})

	it('is keys from the rail’s time to a frame before the key after, the rail’s way of being reached on the first, selected', () => {
		const def = railed({ smooth: true })
		const edit = keysOfRail(def, { lane: 'camera', index: 1 }, { path })!
		const items = edit.def.lanes[0].items
		// the shot before, a straight, a bend, a straight (as long as the first: as long in time), and the key after
		expect(items.map((item) => item.at)).toEqual([0, 1, 1.543, 2.423, 2.966, 3])
		expect(items[1]).toMatchObject({ ease: 'inOutQuad', transition: 'dissolve', value: { x: 0, z: 0, distance: 15, pitch: 0.7, fov: 50 } })
		expect(items[3]).toMatchObject({ path: 'bezier', value: { x: 20, z: 10 } })
		expect(items[4].value).toMatchObject({ x: 20, z: 20 })
		expect(edit.selection.items.map((ref) => ref.index)).toEqual([1, 2, 3, 4])
		// as the rail ran: half way through it (at 2), near where the rail was then
		const there = cameraPoseAt(def.lanes[0].items, 2, () => undefined, { path })!
		const now = cameraPoseAt(items, 2, () => undefined)!
		expect(Math.hypot(there.x - now.x, there.z - now.z)).toBeLessThan(1)
		// it reads back as a file does
		expect(readCinematic(JSON.parse(writeCinematic(edit.def))).lanes[0].items).toHaveLength(6)
	})

	it('of a straight rail is a key at each of its points; of the last key, runs its own seconds; of no rail, nothing', () => {
		const straight = keysOfRail(railed({}), { lane: 'camera', index: 1 }, { path })!
		expect(straight.def.lanes[0].items.slice(1, 4).map((item) => [(item.value as { x: number }).x, (item.value as { z: number }).z])).toEqual([
			[0, 0],
			[20, 0],
			[20, 20]
		])
		const last = keysOfRail(railed({}, false), { lane: 'camera', index: 1 }, { path })!
		expect(last.def.lanes[0].items.at(-1)!.at).toBe(1 + LAST_RAIL_SECONDS)
		expect(keysOfRail(railed({}), { lane: 'camera', index: 0 }, { path })).toBeUndefined()
		expect(keysOfRail(railed({ rail: 'nowhere' }), { lane: 'camera', index: 1 }, { path })).toBeUndefined()
	})
})
