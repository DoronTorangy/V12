/*
 * The plates' words and circles as pictures made once: a frame of the sandbox drew 188 words (each its outline, then
 * itself) and 186 circles (each filled, then edged) on the overlay's canvas, of 44 different words and 14 different
 * circles, and the browser made each again as a path every frame: 0.3 ms of the page's thread and most of the 0.84 ms
 * its GPU thread spent on the plates (2026-11-10, a 240 Hz frame is 4.17 ms on each). Here each is drawn once into a
 * sheet of them, at the pixels it is shown at, and a frame copies it from there: one picture for all, which the browser
 * draws as a run of quads. What is seen once (a number counting) is drawn as it was; a sheet that is full starts over
 */

/** The sheet's side, in pixels: a few hundred words at a plate's sizes */
const SHEET = 1024
/** Room around a word for its outline (3 wide, round), in CSS pixels */
const WORD_PAD = 3
/** Room around a circle for its edge (1.5 wide) and its soft rim, in CSS pixels */
const CIRCLE_PAD = 2
/** Pixels left between two pictures of the sheet: one's rim is not sampled into its neighbour */
const GUTTER = 1
/** How finely the pixels a plate is shown at are told apart (a plate scaled by its distance): sixteenths */
const STEPS = 16
/** How many different things may be waiting to be seen a second time: over it, the list starts over */
const SEEN_MOST = 4096

/** How many times a typeface came since the page was opened: a word drawn before its own came was drawn in another */
let typefaces = 0
let listening = false
/**
 * How many times a typeface came since the page was opened: what was drawn or measured before the last of them was
 * drawn or measured in another
 *
 * @internal
 */
export const typefacesNow = (): number => typefaces

/** Counts the typefaces as they come, once a page: nothing of a sheet is held by it */
function listen(): void {
	if (listening || typeof document === 'undefined') return
	listening = true
	document.fonts?.addEventListener?.('loadingdone', () => typefaces++)
}

/** A picture of the sheet: where it is, and where the point it is drawn about is in it, in the sheet's pixels */
interface Sprite {
	x: number
	y: number
	width: number
	height: number
	/** The point it is placed by: the middle of a word's baseline, a circle's centre */
	anchorX: number
	anchorY: number
	/** The pixels to a CSS pixel it was made at */
	pixel: number
}

/** What draws a picture into the sheet, about (0, 0), in CSS pixels */
type Paint = (c: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D) => void

/** The context a picture is copied onto: the overlay's */
type Onto = Pick<CanvasRenderingContext2D, 'drawImage'>

/**
 * The plates' words and circles kept as pictures (see the module): asked to draw one, it copies the picture it has, makes
 * it where it was seen before, and says no (false) where the caller is to draw it itself: seen for the first time,
 * bigger than the sheet, or where there is no canvas to keep a sheet in
 *
 * @internal
 */
export class PlateSprites {
	/**
	 * The canvas's pixels to a unit of the context drawn onto, as it is now: the screen's ratio by the plate's scale
	 * (`Overlay.drawPlates` says it at each plate)
	 */
	pixel = 1
	private sheet: OffscreenCanvas | HTMLCanvasElement | undefined
	private context: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D | null = null
	private readonly sprites = new Map<string, Sprite | null>()
	private readonly seen = new Set<string>()
	/** Where the next picture goes: along a shelf, the shelves down the sheet */
	private shelfX = 0
	private shelfY = 0
	private shelfHeight = 0
	/** How many times the sheet started over: for its test */
	resets = 0
	/** The typefaces that had come as the pictures were made (`typefaces`) */
	private made = typefaces

	constructor() {
		listen()
	}

	/** Forgets every picture: each is made again as it is next drawn twice */
	clear(): void {
		this.sprites.clear()
		this.seen.clear()
		this.shelfX = this.shelfY = this.shelfHeight = 0
		this.context?.setTransform(1, 0, 0, 1, 0, 0)
		this.context?.clearRect(0, 0, SHEET, SHEET)
	}

	/** How many pictures the sheet holds: for its test */
	get count(): number {
		let count = 0
		for (const sprite of this.sprites.values()) if (sprite) count++
		return count
	}

	/** Words with their outline, centred on `x` with their baseline at `y`; false where the caller draws them */
	text(onto: Onto, text: string, font: string, color: string, x: number, y: number): boolean {
		const pixel = this.step()
		const key = `t${pixel}|${font}|${color}|${text}`
		let sprite = this.sprites.get(key)
		if (sprite === undefined) {
			if (!this.again(key)) return false
			const c = this.ready()
			if (!c) return false
			c.font = font
			c.textAlign = 'center'
			c.textBaseline = 'alphabetic'
			const measured = c.measureText(text)
			const half = Math.max(measured.actualBoundingBoxLeft ?? measured.width / 2, measured.actualBoundingBoxRight ?? measured.width / 2, 0) + WORD_PAD
			const up = (measured.actualBoundingBoxAscent ?? 0) + WORD_PAD
			const down = (measured.actualBoundingBoxDescent ?? 0) + WORD_PAD
			sprite = this.make(key, pixel, half, half, up, down, (to) => {
				to.font = font
				to.textAlign = 'center'
				to.textBaseline = 'alphabetic'
				to.lineJoin = 'round'
				to.lineWidth = 3
				to.strokeStyle = 'rgba(0, 0, 0, 0.8)'
				to.strokeText(text, 0, 0)
				to.fillStyle = color
				to.fillText(text, 0, 0)
			})
		}
		return this.copy(onto, sprite, x, y)
	}

	/** A circle filled, with its edge where it has one, about (`x`, `y`); false where the caller draws it */
	circle(onto: Onto, radius: number, color: string, border: string | undefined, x: number, y: number): boolean {
		const pixel = this.step()
		const key = `c${pixel}|${radius}|${color}|${border ?? ''}`
		let sprite = this.sprites.get(key)
		if (sprite === undefined) {
			if (!this.again(key)) return false
			if (!this.ready()) return false
			const reach = radius + CIRCLE_PAD
			sprite = this.make(key, pixel, reach, reach, reach, reach, (to) => {
				to.beginPath()
				to.arc(0, 0, radius, 0, Math.PI * 2)
				to.fillStyle = color
				to.fill()
				if (border) {
					to.lineWidth = 1.5
					to.strokeStyle = border
					to.stroke()
				}
			})
		}
		return this.copy(onto, sprite, x, y)
	}

	/** The pixels to a unit now, to the nearest step: what a picture is made at and kept by */
	private step(): number {
		// a typeface came: the words made before it were drawn in another, and are made again
		if (this.made !== typefaces) {
			this.made = typefaces
			this.clear()
		}
		return Math.max(1, Math.round(this.pixel * STEPS)) / STEPS
	}

	/** Whether a thing was asked for before: the first time it is only written down */
	private again(key: string): boolean {
		if (this.seen.has(key)) return true
		if (this.seen.size >= SEEN_MOST) this.seen.clear()
		this.seen.add(key)
		return false
	}

	/** The sheet's context, made at the first picture: none where there is no canvas (a test without a page) */
	private ready(): OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D | null {
		if (this.context) return this.context
		if (this.sheet) return null
		try {
			this.sheet = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(SHEET, SHEET) : document.createElement('canvas')
			this.sheet.width = SHEET
			this.sheet.height = SHEET
			this.context = this.sheet.getContext('2d') as OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D | null
		} catch {
			this.context = null
		}
		return this.context
	}

	/**
	 * Draws a picture into the sheet: what `paint` draws about (0, 0) reaching `left`, `right`, `up` and `down` of it in
	 * CSS pixels, at `pixel` pixels to one. Null (and kept as that) for one bigger than the sheet
	 */
	private make(key: string, pixel: number, left: number, right: number, up: number, down: number, paint: Paint): Sprite | null {
		const c = this.context!
		// whole pixels each side of the point it is placed by: placed on a whole pixel, it is copied pixel for pixel
		const anchorX = Math.ceil(left * pixel)
		const anchorY = Math.ceil(up * pixel)
		const width = anchorX + Math.ceil(right * pixel)
		const height = anchorY + Math.ceil(down * pixel)
		if (width + GUTTER > SHEET || height + GUTTER > SHEET) {
			this.sprites.set(key, null)
			return null
		}
		if (this.shelfX + width + GUTTER > SHEET) {
			this.shelfX = 0
			this.shelfY += this.shelfHeight + GUTTER
			this.shelfHeight = 0
		}
		if (this.shelfY + height + GUTTER > SHEET) {
			// full: every picture again, as it is next drawn (this one now: it was seen twice)
			this.clear()
			this.resets++
		}
		const sprite: Sprite = { x: this.shelfX, y: this.shelfY, width, height, anchorX, anchorY, pixel }
		this.shelfX += width + GUTTER
		this.shelfHeight = Math.max(this.shelfHeight, height)
		c.save()
		c.beginPath()
		c.rect(sprite.x, sprite.y, width, height)
		c.clip()
		c.setTransform(pixel, 0, 0, pixel, sprite.x + anchorX, sprite.y + anchorY)
		paint(c)
		c.restore()
		this.sprites.set(key, sprite)
		return sprite
	}

	/** Copies a picture onto the canvas, the point it is placed by on the pixel nearest (`x`, `y`) */
	private copy(onto: Onto, sprite: Sprite | null, x: number, y: number): boolean {
		if (!sprite || !this.sheet) return false
		const pixel = sprite.pixel
		const left = Math.round(x * pixel - sprite.anchorX) / pixel
		const top = Math.round(y * pixel - sprite.anchorY) / pixel
		onto.drawImage(this.sheet, sprite.x, sprite.y, sprite.width, sprite.height, left, top, sprite.width / pixel, sprite.height / pixel)
		return true
	}
}
