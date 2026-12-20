import type { FrameList } from '../frameList'
import { drawOp } from './plateDraw'
import { type PlateSprites, typefacesNow } from './plateSprites'
import type { DrawOp } from './unitHud'

/*
 * A unit's plate as one picture: its bars, its name, the circles of its abilities are some twenty shapes, drawn again
 * every frame though they change as the game does (a tick, 30 a second) and the screen draws 240. In a fight the
 * overlay was a millisecond of the page's 4.2 a frame, a third of it these shapes (2026-11-10). Here a plate whose
 * shapes are the same two frames running is drawn once into a place of its own in a sheet, and copied from there
 * while they stay the same: one copy for the twenty. A plate that changes every frame (a cooldown's sweep going round)
 * is drawn as it was, and so is one with a picture or a drawing of the game's own in it
 */

/** The sheet's size, in pixels: some hundred and fifty plates of a hero's size */
const WIDTH = 2048
const HEIGHT = 1024
/** A place is as big as its plate to the next of these, in pixels: a plate a little bigger the next time stays in its place */
const STEP = 32
/** How many units may have a place before all are let go: a long game's dead */
const MOST = 1024
/** How many colours, words and fonts are told apart by number before the numbers start over */
const NAMES_MOST = 8192

/**
 * Which of a frame's shapes are which unit's plate (`UnitHudLayer.collect`): for each, the unit, the plate's top left
 * corner on the screen, and its shapes' places in the list (from `start` up to `end`). Only the plates drawn as they
 * are: not one faded, scaled or greyed
 *
 * @internal
 */
export class PlateGroups {
	count = 0
	readonly entity: number[] = []
	readonly x: number[] = []
	readonly y: number[] = []
	readonly start: number[] = []
	readonly end: number[] = []
	/** What each plate's shapes come to (`plateSignature`): undefined for one with a shape that is not kept as a picture */
	readonly sig: (number | undefined)[] = []
	/** The plates that brought no shapes: the same as the picture kept of them (`kept`) */
	readonly same: boolean[] = []

	clear(): void {
		this.count = 0
	}

	/** A unit's plate begins: its shapes are those added to the list from `start` on */
	begin(entity: number, x: number, y: number, start: number): void {
		const i = this.count
		this.entity[i] = entity
		this.x[i] = x
		this.y[i] = y
		this.start[i] = start
		this.end[i] = start
	}

	/** The plate begun last is whole: its shapes end before `end`, and come to `sig` */
	finish(end: number, sig: number | undefined): void {
		const i = this.count++
		this.end[i] = end
		this.sig[i] = sig
		this.same[i] = false
	}

	/**
	 * A unit's plate that is what its picture is (`sig`, and `PlateSlots.has` said so this frame): no shapes, its place
	 * among them `at`, its corner on the screen
	 */
	kept(entity: number, x: number, y: number, at: number, sig: number): void {
		const i = this.count++
		this.entity[i] = entity
		this.x[i] = x
		this.y[i] = y
		this.start[i] = this.end[i] = at
		this.sig[i] = sig
		this.same[i] = true
	}
}

/** What is kept of a unit's plate: what it was made of, and where its picture is */
interface Slot {
	/** What its shapes came to the last time they were drawn into its place, and the frame before (seen twice, it is drawn there) */
	sig: number
	pending: number
	valid: boolean
	/** Its place in the sheet and how big that is, in pixels; how much of it the picture takes */
	x: number
	y: number
	roomX: number
	roomY: number
	width: number
	height: number
	/** Where the picture's corner is from the plate's, in the context's units */
	offsetX: number
	offsetY: number
	pixel: number
	/** The sheet it is in: one started over since is another */
	sheet: number
}

/** How far a word reaches from the middle of its baseline, its outline included */
interface Extent {
	half: number
	up: number
	down: number
}

const mix = (hash: number, value: number): number => Math.imul(hash ^ (value | 0), 16777619)

/** Colours, words and fonts by number, for what a plate's shapes come to: the page's, and started over when they are many */
const names = new Map<string, number>()
/** How many times the numbers started over: what was worked out with the ones before is not what the same shapes come to now */
let namings = 0

/** A colour, a word or a font as a number: the same for the same */
function nameOf(text: string): number {
	let number = names.get(text)
	if (number === undefined) {
		if (names.size >= NAMES_MOST) {
			names.clear()
			namings++
		}
		number = names.size + 1
		names.set(text, number)
	}
	return number
}

/**
 * What a plate's shapes come to, from the plate's corner: a number, the same for the same shapes in the same places,
 * wherever on the screen the plate is. Undefined for a plate with a shape that is not kept as a picture: a picture
 * (loaded or not), a drawing of the game's own, a mark, a fade
 *
 * @internal
 */
export function plateSignature(ops: FrameList<DrawOp>, start: number, end: number, originX: number, originY: number): number | undefined {
	let hash = mix(mix(2166136261, namings), end - start)
	for (let i = start; i < end; i++) {
		const op = ops.items[i]
		switch (op.kind) {
			case 'rect':
				hash = mix(mix(mix(mix(hash, 1), op.width * 4), op.height * 4), nameOf(op.color))
				break
			case 'text':
				hash = mix(mix(mix(mix(hash, 2), nameOf(op.text)), nameOf(op.font)), nameOf(op.color))
				break
			case 'circle':
				hash = mix(mix(mix(mix(hash, 3), op.radius * 4), nameOf(op.color)), op.border ? nameOf(op.border) : 0)
				break
			case 'sweep':
				hash = mix(mix(mix(mix(hash, 4), op.radius * 4), op.fraction * 4096), nameOf(op.color))
				break
			case 'arc':
				hash = mix(mix(mix(mix(mix(hash, 5), op.radius * 4), op.width * 4), op.fraction * 4096), nameOf(op.color))
				break
			default:
				return undefined
		}
		hash = mix(mix(hash, (op.x - originX) * 4), (op.y - originY) * 4)
	}
	return hash
}

/**
 * The plates of units kept as pictures (see the module): asked to draw a unit's plate, it copies the picture it has
 * (true), or says no (false) and the caller draws its shapes one by one: seen for the first time, changed since the
 * frame before, or made of what is not kept
 *
 * @internal
 */
export class PlateSlots {
	/** The canvas's pixels to a unit of the context drawn onto (`Overlay`: the screen's ratio) */
	pixel = 1
	/** Plates copied from their pictures, drawn into them, and drawn shape by shape, since made: for the stats and the tests */
	copied = 0
	made = 0
	direct = 0
	private sheet: OffscreenCanvas | HTMLCanvasElement | undefined
	private context: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D | null = null
	private readonly slots = new Map<number, Slot>()
	private sheetNumber = 0
	private shelfX = 0
	private shelfY = 0
	private shelfHeight = 0
	/** Whether the sheet has no room for a plate, or as many units as it keeps: started over once the frame is drawn (`end`) */
	private full = false
	private readonly extents = new Map<string, Map<string, Extent>>()
	private typefaces = typefacesNow()
	/** The box of the plate being drawn into its place, from its corner */
	private left = 0
	private top = 0
	private right = 0
	private bottom = 0

	constructor(private readonly sprites: PlateSprites) {}

	/**
	 * Whether the picture kept of a unit's plate is of shapes that come to `sig`, at the pixels drawn now: a plate with
	 * the same shapes need bring none this frame (`PlateGroups.kept`). True until the frame is drawn: the sheet starts
	 * over only after (`end`)
	 */
	has(entity: number, sig: number): boolean {
		const slot = this.slots.get(entity)
		return !!slot && slot.valid && slot.sig === sig && slot.pixel === this.pixel && slot.sheet === this.sheetNumber
	}

	/** Draws the plate `group` of `groups` from its picture, true; false where its shapes are the caller's to draw */
	draw(onto: Pick<CanvasRenderingContext2D, 'drawImage'>, ops: FrameList<DrawOp>, groups: PlateGroups, group: number): boolean {
		const entity = groups.entity[group]
		const originX = groups.x[group]
		const originY = groups.y[group]
		let slot = this.slots.get(entity)
		if (groups.same[group]) {
			// it brought no shapes, its picture being what they would be (`has`, asked this frame)
			if (slot?.valid) this.copy(onto, slot, originX, originY)
			return true
		}
		const start = groups.start[group]
		const end = groups.end[group]
		const sig = groups.sig[group]
		if (end <= start) return false
		if (sig === undefined) {
			if (slot) slot.valid = false
			this.direct++
			return false
		}
		const c = this.ready()
		if (!c) return false
		if (!slot) {
			this.direct++
			if (this.slots.size >= MOST) {
				this.full = true
				return false
			}
			slot = { sig: 0, pending: sig, valid: false, x: 0, y: 0, roomX: 0, roomY: 0, width: 0, height: 0, offsetX: 0, offsetY: 0, pixel: 0, sheet: -1 }
			this.slots.set(entity, slot)
			return false
		}
		if (!(slot.valid && slot.sig === sig && slot.pixel === this.pixel && slot.sheet === this.sheetNumber)) {
			// changed since it was drawn: drawn into its place once it is the same two frames running
			if (slot.pending !== sig) {
				slot.pending = sig
				slot.valid = false
				this.direct++
				return false
			}
			if (!this.paint(c, slot, ops, start, end, originX, originY, sig)) {
				slot.valid = false
				this.direct++
				return false
			}
			this.made++
		}
		this.copy(onto, slot, originX, originY)
		return true
	}

	/**
	 * The frame's plates are drawn: the sheet starts over where it had no room for one, or a typeface came since (the
	 * words drawn before it were drawn, and measured, in another). After the frame, not within it: a plate that brought
	 * no shapes for having its picture has it until then
	 */
	end(): void {
		if (this.typefaces !== typefacesNow()) {
			this.typefaces = typefacesNow()
			this.extents.clear()
			this.full = true
		}
		if (this.full) this.startOver()
	}

	/** Copies a plate's picture onto the canvas, its corner on the pixel nearest where the plate's is */
	private copy(onto: Pick<CanvasRenderingContext2D, 'drawImage'>, slot: Slot, originX: number, originY: number): void {
		const { pixel } = slot
		const x = Math.round((originX + slot.offsetX) * pixel) / pixel
		const y = Math.round((originY + slot.offsetY) * pixel) / pixel
		onto.drawImage(this.sheet!, slot.x, slot.y, slot.width, slot.height, x, y, slot.width / pixel, slot.height / pixel)
		this.copied++
	}

	/** The box a plate's shapes are drawn in, from the plate's corner, into `left`, `top`, `right` and `bottom` */
	private box(ops: FrameList<DrawOp>, start: number, end: number, originX: number, originY: number): void {
		let left = Infinity
		let top = Infinity
		let right = -Infinity
		let bottom = -Infinity
		for (let i = start; i < end; i++) {
			const op = ops.items[i]
			let reachX = 0
			let up = 0
			let down = 0
			switch (op.kind) {
				case 'rect': {
					const x = op.x - originX
					const y = op.y - originY
					if (x < left) left = x
					if (y < top) top = y
					if (x + op.width > right) right = x + op.width
					if (y + op.height > bottom) bottom = y + op.height
					continue
				}
				case 'text': {
					const extent = this.extent(op.font, op.text)
					reachX = extent.half
					up = extent.up
					down = extent.down
					break
				}
				case 'circle':
					reachX = up = down = op.radius + 2
					break
				case 'sweep':
					reachX = up = down = op.radius + 1
					break
				case 'arc':
					reachX = up = down = op.radius + op.width / 2 + 1
					break
				default:
					continue
			}
			const x = op.x - originX
			const y = op.y - originY
			if (x - reachX < left) left = x - reachX
			if (x + reachX > right) right = x + reachX
			if (y - up < top) top = y - up
			if (y + down > bottom) bottom = y + down
		}
		this.left = Math.floor(left)
		this.top = Math.floor(top)
		this.right = Math.ceil(right)
		this.bottom = Math.ceil(bottom)
	}

	/**
	 * Draws a plate's shapes into its place in the sheet, a place found for it where it has none big enough; false for
	 * one the sheet has no room for (it starts over after the frame, `end`), or bigger than the sheet
	 */
	private paint(
		c: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D,
		slot: Slot,
		ops: FrameList<DrawOp>,
		start: number,
		end: number,
		originX: number,
		originY: number,
		sig: number
	): boolean {
		const { pixel } = this
		this.box(ops, start, end, originX, originY)
		const width = Math.ceil((this.right - this.left) * pixel)
		const height = Math.ceil((this.bottom - this.top) * pixel)
		if (!(width > 0 && height > 0)) return false
		if (slot.sheet !== this.sheetNumber || slot.roomX < width || slot.roomY < height) {
			const roomX = Math.ceil(width / STEP) * STEP
			const roomY = Math.ceil(height / STEP) * STEP
			if (roomX > WIDTH || roomY > HEIGHT) return false
			let x = this.shelfX
			let y = this.shelfY
			let shelf = this.shelfHeight
			if (x + roomX > WIDTH) {
				x = 0
				y += shelf
				shelf = 0
			}
			if (y + roomY > HEIGHT) {
				this.full = true
				return false
			}
			slot.x = x
			slot.y = y
			slot.roomX = roomX
			slot.roomY = roomY
			slot.sheet = this.sheetNumber
			this.shelfX = x + roomX
			this.shelfY = y
			this.shelfHeight = Math.max(shelf, roomY)
		}
		slot.width = width
		slot.height = height
		slot.offsetX = this.left
		slot.offsetY = this.top
		slot.pixel = pixel
		slot.sig = slot.pending = sig
		slot.valid = true
		c.setTransform(1, 0, 0, 1, 0, 0)
		c.clearRect(slot.x, slot.y, slot.roomX, slot.roomY)
		c.save()
		c.beginPath()
		c.rect(slot.x, slot.y, width, height)
		c.clip()
		c.setTransform(pixel, 0, 0, pixel, slot.x - (originX + this.left) * pixel, slot.y - (originY + this.top) * pixel)
		// as the overlay's own context is while it draws the plates
		c.lineJoin = 'round'
		c.lineCap = 'round'
		c.textBaseline = 'alphabetic'
		const { sprites } = this
		const was = sprites.pixel
		sprites.pixel = pixel
		for (let i = start; i < end; i++) drawOp(c as unknown as CanvasRenderingContext2D, ops.items[i], sprites)
		sprites.pixel = was
		c.restore()
		return true
	}

	/** Every place let go, the sheet empty: each plate is drawn into a new one as it is next the same twice */
	private startOver(): void {
		this.slots.clear()
		this.sheetNumber++
		this.full = false
		this.shelfX = this.shelfY = this.shelfHeight = 0
		this.context?.setTransform(1, 0, 0, 1, 0, 0)
		this.context?.clearRect(0, 0, WIDTH, HEIGHT)
	}

	/** How far a word in a font reaches from the middle of its baseline, its outline's room included: measured once */
	private extent(font: string, text: string): Extent {
		let words = this.extents.get(font)
		if (!words) this.extents.set(font, (words = new Map()))
		let extent = words.get(text)
		if (!extent) {
			const c = this.context!
			c.font = font
			c.textAlign = 'center'
			c.textBaseline = 'alphabetic'
			const measured = c.measureText(text)
			extent = {
				half: Math.max(measured.actualBoundingBoxLeft ?? measured.width / 2, measured.actualBoundingBoxRight ?? measured.width / 2, 0) + 3,
				up: (measured.actualBoundingBoxAscent ?? 0) + 3,
				down: (measured.actualBoundingBoxDescent ?? 0) + 3
			}
			if (words.size > 4096) words.clear()
			words.set(text, extent)
		}
		return extent
	}

	/** The sheet's context, made at the first plate: none where there is no canvas (a test without a page) */
	private ready(): OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D | null {
		if (this.context) return this.context
		if (this.sheet) return null
		try {
			this.sheet = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(WIDTH, HEIGHT) : document.createElement('canvas')
			this.sheet.width = WIDTH
			this.sheet.height = HEIGHT
			this.context = this.sheet.getContext('2d') as OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D | null
		} catch {
			this.context = null
		}
		return this.context
	}
}
