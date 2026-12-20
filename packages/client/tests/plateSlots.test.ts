/**
 * A unit's plate as one picture (`PlateSlots`): its shapes drawn by the caller the first frame, into a place of its
 * own the second where they are the same, and copied from there while they stay the same, wherever the unit goes;
 * drawn anew as they change; a plate with a picture or a drawing of the game's own, or one that changes every frame,
 * left to the caller; each unit its own place. On a canvas that writes down what is asked of it
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FrameList } from '#client/client/frameList'
import { PlateGroups, plateSignature, PlateSlots } from '#client/client/game/plateSlots'
import { PlateSprites } from '#client/client/game/plateSprites'
import type { DrawOp } from '#client/client/game/unitHud'

/** A 2D context that writes down the calls that draw; a word is 6 pixels a letter, 8 up and 2 down */
function fakeContext(calls: string[]) {
	return {
		font: '',
		textAlign: '',
		textBaseline: '',
		lineJoin: '',
		lineCap: '',
		lineWidth: 0,
		strokeStyle: '',
		fillStyle: '',
		measureText: (text: string) => ({
			width: text.length * 6,
			actualBoundingBoxLeft: text.length * 3,
			actualBoundingBoxRight: text.length * 3,
			actualBoundingBoxAscent: 8,
			actualBoundingBoxDescent: 2
		}),
		save: () => {},
		restore: () => {},
		beginPath: () => {},
		rect: () => {},
		clip: () => {},
		closePath: () => {},
		moveTo: () => {},
		setTransform: () => {},
		clearRect: () => calls.push('clear'),
		arc: () => {},
		fill: () => calls.push('fill'),
		stroke: () => calls.push('stroke'),
		strokeText: (text: string) => calls.push(`strokeText ${text}`),
		fillText: (text: string) => calls.push(`fillText ${text}`),
		fillRect: (x: number, y: number, width: number, height: number) => calls.push(`fillRect ${x},${y} ${width}x${height}`),
		drawImage: (_image: unknown, sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number) =>
			calls.push(`drawImage ${sx},${sy} ${sw}x${sh} to ${dx},${dy} ${dw}x${dh}`)
	}
}

/** What was drawn into the sheets made by the test */
let sheetCalls: string[] = []

function withCanvas(): void {
	sheetCalls = []
	vi.stubGlobal(
		'OffscreenCanvas',
		class {
			width = 0
			height = 0
			getContext() {
				return fakeContext(sheetCalls)
			}
		}
	)
}

afterEach(() => vi.unstubAllGlobals())

/** A frame of one unit's plate at a corner: a bar's back and its fill, and a name over them */
function frame(entity: number, x: number, y: number, fill = 30, more: DrawOp[] = []) {
	const ops = new FrameList<DrawOp>()
	const groups = new PlateGroups()
	groups.begin(entity, x, y, ops.count)
	ops.add({ kind: 'rect', x, y: y + 12, width: 40, height: 6, color: '#000' })
	ops.add({ kind: 'rect', x: x + 1, y: y + 13, width: fill, height: 4, color: '#3f3' })
	ops.add({ kind: 'text', x: x + 20, y: y + 10, text: 'Footman', font: 'bold 10px X', color: '#fff' })
	for (const op of more) ops.add(op)
	groups.finish(ops.count, plateSignature(ops, 0, ops.count, x, y))
	return { ops, groups }
}

describe('a unit’s plate as one picture', () => {
	it('is the caller’s the first frame, drawn into its place the second, and copied from there wherever the unit goes', () => {
		withCanvas()
		const slots = new PlateSlots(new PlateSprites())
		const calls: string[] = []
		const onto = fakeContext(calls)
		let { ops, groups } = frame(7, 100, 50)
		expect(slots.draw(onto as never, ops, groups, 0)).toBe(false)
		expect(sheetCalls).toEqual([])
		expect(slots.draw(onto as never, ops, groups, 0)).toBe(true)
		// its shapes once, into its place (the name as words: seen for the first time by the words' own pictures)
		expect(sheetCalls).toEqual(['clear', 'fillRect 100,62 40x6', 'fillRect 101,63 30x4', 'strokeText Footman', 'fillText Footman'])
		// the name reaches 24 either side of its middle and 11 up, the bar 18 down: from 4 left of the corner and 1 over it
		expect(calls).toEqual(['drawImage 0,0 48x19 to 96,49 48x19'])
		// the unit walked: the same picture, there
		;({ ops, groups } = frame(7, 300, 220))
		expect(slots.draw(onto as never, ops, groups, 0)).toBe(true)
		expect(sheetCalls).toHaveLength(5)
		expect(calls[1]).toBe('drawImage 0,0 48x19 to 296,219 48x19')
		expect([slots.direct, slots.made, slots.copied]).toEqual([1, 1, 2])
	})

	it('is drawn anew once what it is made of changed and stayed so, in the place it had', () => {
		withCanvas()
		const slots = new PlateSlots(new PlateSprites())
		const calls: string[] = []
		const onto = fakeContext(calls)
		const twice = (made: ReturnType<typeof frame>) => [slots.draw(onto as never, made.ops, made.groups, 0), slots.draw(onto as never, made.ops, made.groups, 0)]
		expect(twice(frame(7, 100, 50))).toEqual([false, true])
		// hurt: the fill shorter. The first frame of it is the caller's, the second its picture again
		expect(twice(frame(7, 100, 50, 12))).toEqual([false, true])
		expect(calls.at(-1)).toBe('drawImage 0,0 48x19 to 96,49 48x19')
		// one that changes every frame (a cooldown going round) is the caller's each time
		for (const fraction of [0.1, 0.2, 0.3]) {
			const sweep: DrawOp = { kind: 'sweep', x: 110, y: 80, radius: 6, fraction, color: '#000' }
			const made = frame(7, 100, 50, 12, [sweep])
			expect(slots.draw(onto as never, made.ops, made.groups, 0)).toBe(false)
		}
	})

	it('leaves a plate with a picture, or with a drawing of the game’s own, to the caller', () => {
		withCanvas()
		const slots = new PlateSlots(new PlateSprites())
		const onto = fakeContext([])
		const image = frame(7, 100, 50, 30, [{ kind: 'image', x: 100, y: 40, size: 16, src: 'a.png' }])
		for (let i = 0; i < 3; i++) expect(slots.draw(onto as never, image.ops, image.groups, 0)).toBe(false)
		expect(sheetCalls).toEqual([])
	})

	it('gives each unit a place of its own, and has none where there is no canvas', () => {
		withCanvas()
		const slots = new PlateSlots(new PlateSprites())
		const calls: string[] = []
		const onto = fakeContext(calls)
		for (const entity of [1, 2]) {
			const made = frame(entity, 10 * entity, 10)
			slots.draw(onto as never, made.ops, made.groups, 0)
			expect(slots.draw(onto as never, made.ops, made.groups, 0)).toBe(true)
		}
		// (a place is as wide as its plate to the next 32 pixels: the second starts at 64)
		expect(calls.map((call) => call.split(' ')[1])).toEqual(['0,0', '64,0'])
		vi.unstubAllGlobals()
		const none = new PlateSlots(new PlateSprites())
		const made = frame(1, 10, 10)
		for (let i = 0; i < 3; i++) expect(none.draw(onto as never, made.ops, made.groups, 0)).toBe(false)
	})

	it('says whether it has the picture of a plate, and draws one that brought no shapes from it', () => {
		withCanvas()
		const slots = new PlateSlots(new PlateSprites())
		const calls: string[] = []
		const onto = fakeContext(calls)
		const made = frame(7, 100, 50)
		const sig = made.groups.sig[0]!
		expect(slots.has(7, sig)).toBe(false)
		slots.draw(onto as never, made.ops, made.groups, 0)
		expect(slots.has(7, sig)).toBe(false)
		slots.draw(onto as never, made.ops, made.groups, 0)
		expect([slots.has(7, sig), slots.has(7, sig + 1), slots.has(8, sig)]).toEqual([true, false, false])
		// the next frame it brings none: the same picture, where the unit is now
		const none = new PlateGroups()
		none.kept(7, 140, 90, 0, sig)
		calls.length = 0
		expect(slots.draw(onto as never, new FrameList<DrawOp>(), none, 0)).toBe(true)
		expect(calls).toEqual(['drawImage 0,0 48x19 to 136,89 48x19'])
		// shown at other pixels (the window moved to another screen): not the picture it has
		slots.pixel = 2
		expect(slots.has(7, sig)).toBe(false)
	})

	it('comes to the same for the same shapes wherever the plate is, and to another for any other', () => {
		const at = (x: number, y: number, fill = 30) => frame(1, x, y, fill).groups.sig[0]
		expect(at(10, 10)).toBe(at(300, 77))
		expect(at(10, 10)).not.toBe(at(10, 10, 29))
		expect(frame(1, 10, 10, 30, [{ kind: 'image', x: 0, y: 0, size: 8, src: 'a.png' }]).groups.sig[0]).toBeUndefined()
	})

	it('starts the sheet over only once the frame is drawn, where it had no room for a plate', () => {
		withCanvas()
		const slots = new PlateSlots(new PlateSprites())
		const onto = fakeContext([])
		// a plate 600 by 300 pixels: three a shelf, three shelves a sheet of 2048 by 1024
		const big = (entity: number) => frame(entity, 0, 0, 30, [{ kind: 'rect', x: 0, y: 0, width: 600, height: 300, color: '#111' }])
		const sigs: number[] = []
		for (let entity = 1; entity <= 9; entity++) {
			const made = big(entity)
			sigs.push(made.groups.sig[0]!)
			slots.draw(onto as never, made.ops, made.groups, 0)
			expect(slots.draw(onto as never, made.ops, made.groups, 0)).toBe(true)
		}
		// the tenth has no room: the caller's this frame, the others' pictures still theirs until the frame is drawn
		const tenth = big(10)
		slots.draw(onto as never, tenth.ops, tenth.groups, 0)
		expect(slots.draw(onto as never, tenth.ops, tenth.groups, 0)).toBe(false)
		expect(slots.has(1, sigs[0])).toBe(true)
		slots.end()
		expect(slots.has(1, sigs[0])).toBe(false)
		// and each is drawn into the new sheet as it comes the same twice
		slots.draw(onto as never, tenth.ops, tenth.groups, 0)
		expect(slots.draw(onto as never, tenth.ops, tenth.groups, 0)).toBe(true)
	})

	it('knows which shapes are which unit’s plate', () => {
		const groups = new PlateGroups()
		groups.begin(4, 10, 20, 0)
		groups.finish(3, 111)
		groups.begin(9, 50, 60, 3)
		groups.finish(8, undefined)
		// one that is what its picture is: no shapes, its place among them
		groups.kept(5, 70, 80, 8, 222)
		expect([groups.count, groups.start[2], groups.end[2], groups.sig.slice(0, 3), groups.same.slice(0, 3)]).toEqual([3, 8, 8, [111, undefined, 222], [false, false, true]])
		groups.count = 2
		expect([groups.count, groups.entity.slice(0, 2), groups.start.slice(0, 2), groups.end.slice(0, 2)]).toEqual([2, [4, 9], [0, 3], [3, 8]])
		groups.clear()
		expect(groups.count).toBe(0)
	})
})
