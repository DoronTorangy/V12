/**
 * The plates' words and circles kept as pictures (`PlateSprites`): drawn by the caller the first time they are seen,
 * made into the sheet the second, and copied from it from then on, placed on a whole pixel; kept apart by what they are
 * and by the pixels they are shown at; the sheet started over when it is full; none where there is no canvas. On a
 * canvas that writes down what is asked of it
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { drawOp, type PlateContext } from '#client/client/game/plateDraw'
import { PlateSprites } from '#client/client/game/plateSprites'

/** A 2D context that writes down the calls that draw, and measures a word as 6 pixels a letter, 8 up and 2 down */
function fakeContext(calls: string[]) {
	return {
		font: '',
		textAlign: '',
		textBaseline: '',
		lineJoin: '',
		lineWidth: 0,
		strokeStyle: '',
		fillStyle: '',
		lineCap: '',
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
		setTransform: () => {},
		clearRect: () => calls.push('clear'),
		arc: () => {},
		fill: () => calls.push('fill'),
		stroke: () => calls.push('stroke'),
		strokeText: (text: string) => calls.push(`strokeText ${text}`),
		fillText: (text: string) => calls.push(`fillText ${text}`),
		fillRect: () => calls.push('fillRect'),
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

describe('the plates’ words and circles as pictures', () => {
	it('leaves the first sight of a thing to the caller, makes its picture at the second, and copies it from then on', () => {
		withCanvas()
		const sprites = new PlateSprites()
		const calls: string[] = []
		const onto = fakeContext(calls)
		expect(sprites.text(onto as never, 'Footman', 'bold 12px X', '#fff', 100, 50)).toBe(false)
		expect([sprites.count, sheetCalls]).toEqual([0, []])
		expect(sprites.text(onto as never, 'Footman', 'bold 12px X', '#fff', 100, 50)).toBe(true)
		// made once: its outline, then itself
		expect(sheetCalls).toEqual(['strokeText Footman', 'fillText Footman'])
		// 7 letters: 21 each side and 3 of room; 8 up, 2 down and 3 of room: the middle of its baseline at 24, 11
		expect(calls).toEqual(['drawImage 0,0 48x16 to 76,39 48x16'])
		expect(sprites.text(onto as never, 'Footman', 'bold 12px X', '#fff', 30.4, 20.6)).toBe(true)
		expect(sheetCalls).toHaveLength(2)
		// (placed on the whole pixel nearest)
		expect(calls[1]).toBe('drawImage 0,0 48x16 to 6,10 48x16')
		expect(sprites.count).toBe(1)
	})

	it('keeps apart what differs: the words, their font and colour, a circle’s size and edge, the pixels they are shown at', () => {
		withCanvas()
		const sprites = new PlateSprites()
		const onto = fakeContext([])
		const twice = (draw: () => boolean) => (draw(), draw())
		expect(twice(() => sprites.text(onto as never, 'A', 'bold 8px X', '#fff', 0, 0))).toBe(true)
		expect(twice(() => sprites.text(onto as never, 'A', 'bold 9px X', '#fff', 0, 0))).toBe(true)
		expect(twice(() => sprites.text(onto as never, 'A', 'bold 8px X', '#f00', 0, 0))).toBe(true)
		expect(twice(() => sprites.circle(onto as never, 6, '#000', '#fff', 0, 0))).toBe(true)
		expect(twice(() => sprites.circle(onto as never, 6, '#000', undefined, 0, 0))).toBe(true)
		expect(sprites.count).toBe(5)
		// a plate drawn bigger (its scale, the screen's ratio): pictures of its own, at its pixels
		sprites.pixel = 1.5
		const calls: string[] = []
		const scaled = fakeContext(calls)
		expect(twice(() => sprites.circle(scaled as never, 6, '#000', '#fff', 10, 10))).toBe(true)
		expect(sprites.count).toBe(6)
		// 8 of reach at 1.5 pixels to one: 12 pixels each side, shown as 16 units across; after the three words (13 each) and two circles (17 each)
		expect(calls).toEqual(['drawImage 73,0 24x24 to 2,2 16x16'])
		// (two scales a sixteenth apart or less are one)
		sprites.pixel = 1.52
		expect(sprites.circle(scaled as never, 6, '#000', '#fff', 10, 10)).toBe(true)
		expect(sprites.count).toBe(6)
	})

	it('starts the sheet over when it is full, and draws what is bigger than it as it was', () => {
		withCanvas()
		const sprites = new PlateSprites()
		const onto = fakeContext([])
		// a circle 201 pixels across with its room: 5 a shelf, 5 shelves a sheet of 1024
		for (let i = 0; i < 26; i++) {
			sprites.circle(onto as never, 98, `c${i}`, undefined, 0, 0)
			expect(sprites.circle(onto as never, 98, `c${i}`, undefined, 0, 0)).toBe(true)
		}
		expect([sprites.resets, sprites.count]).toEqual([1, 1])
		// one of the first is made again as it is drawn (twice)
		expect(sprites.circle(onto as never, 98, 'c0', undefined, 0, 0)).toBe(false)
		expect(sprites.circle(onto as never, 98, 'c0', undefined, 0, 0)).toBe(true)
		// bigger than the sheet: the caller's, every time
		expect(sprites.circle(onto as never, 600, '#000', undefined, 0, 0)).toBe(false)
		expect(sprites.circle(onto as never, 600, '#000', undefined, 0, 0)).toBe(false)
		expect(sprites.circle(onto as never, 600, '#000', undefined, 0, 0)).toBe(false)
	})

	it('has none where there is no canvas to keep them in: everything is the caller’s', () => {
		const sprites = new PlateSprites()
		const onto = fakeContext([])
		for (let i = 0; i < 3; i++) expect(sprites.text(onto as never, 'A', 'bold 8px X', '#fff', 0, 0)).toBe(false)
	})

	it('a plate’s shape is drawn from its picture where there is one, as a path where there is not', () => {
		withCanvas()
		const sprites = new PlateSprites()
		const calls: string[] = []
		const c = fakeContext(calls) as unknown as PlateContext
		const circle = { kind: 'circle', x: 20, y: 20, radius: 6, color: '#000', border: '#fff' } as const
		const words = { kind: 'text', x: 20, y: 24, text: 'O', font: 'bold 8px X', color: '#fff' } as const
		// the first frame as paths, the second from the pictures
		drawOp(c, circle, sprites)
		drawOp(c, words, sprites)
		expect(calls).toEqual(['fill', 'stroke', 'strokeText O', 'fillText O'])
		calls.length = 0
		drawOp(c, circle, sprites)
		drawOp(c, words, sprites)
		expect(calls.map((call) => call.split(' ')[0])).toEqual(['drawImage', 'drawImage'])
		// without the pictures (Babylon GUI's texture), paths as before
		calls.length = 0
		drawOp(c, circle)
		expect(calls).toEqual(['fill', 'stroke'])
	})
})
