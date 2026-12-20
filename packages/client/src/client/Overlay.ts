import { FrameList } from './frameList'
import type { DrawOp } from './game/unitHud'
import { drawOp, imageOf } from './game/plateDraw'
import { type PlateGroups, PlateSlots } from './game/plateSlots'
import { PlateSprites } from './game/plateSprites'
import { PING_WHEEL_DEFAULTS, type PingWheelLook, type PingWheelState } from './game/pingWheel'

/**
 * Screen space rectangle, in CSS pixels relative to the canvas
 *
 * @beta
 */
export interface ScreenRect {
	/** Distance from the canvas's left edge, in CSS pixels */
	x: number
	/** Distance from the canvas's top edge, in CSS pixels */
	y: number
	/** Width of the rectangle, in CSS pixels */
	width: number
	/** Height of the rectangle, in CSS pixels */
	height: number
}

/**
 * Line in the view, in CSS pixels
 *
 * @beta
 */
export interface ScreenLine {
	/** The corners of the line in order, each in CSS pixels relative to the canvas */
	points: { x: number; y: number }[]
	/** CSS color the line is drawn in */
	color: string
	/** Marks the last point as a destination */
	destination: boolean
}

/**
 * Text that floats in the view, like the gold for a kill
 *
 * @beta
 */
export interface ScreenText {
	/** Distance of the text from the canvas's left edge, in CSS pixels */
	x: number
	/** Distance of the text from the canvas's top edge, in CSS pixels */
	y: number
	/** The words drawn */
	text: string
	/** CSS color of the text */
	color: string
	/** 0..1 */
	opacity: number
	/** Pixels high, for what is not the usual size: the name above a hero is smaller */
	size?: number
	/** Times its size, around where it stands: 1 when left out */
	scale?: number
	/** A CSS font of its own (`700 17px 'Alegreya Sans'`): the overlay's at `size` when left out */
	font?: string
	/** Its outline: black 3 pixels when left out, none for false */
	stroke?: { color?: string; width?: number } | false
	/** A box behind it */
	background?: { color: string; padding?: number; radius?: number }
	/** A picture before it: an address */
	icon?: string
	/** Drawn by the game instead: the context moved to where it stands, scaled, its opacity set */
	draw?: (ctx: CanvasRenderingContext2D) => void
}

const NO_TEXTS = new FrameList<ScreenText>()

/** The fonts of the texts, by size: made once, not every frame */
const fonts = new Map<number, string>()
const fontOf = (size: number) => {
	let font = fonts.get(size)
	if (!font) fonts.set(size, (font = `700 ${size}px 'Alegreya Sans', sans-serif`))
	return font
}

/**
 * 2D layer on top of the 3D view for things that should stay crisp and pixel sized: bars and the selection box.
 *
 * @beta
 */
export class Overlay {
	private readonly context: CanvasRenderingContext2D
	/** The plates' words and circles as pictures made once, copied each frame (`PlateSprites`); `plateSprites` false draws each as a path again */
	private readonly sprites = new PlateSprites()
	/** A unit's whole plate as one picture, while its shapes stay the same (`PlateSlots`): with `plateSprites` */
	private readonly slots = new PlateSlots(this.sprites)
	/** Whether the plates' words and circles, and whole plates that stay the same, are copied from pictures kept of them: yes; no draws each shape anew, as it was */
	plateSprites = true
	private width = 0
	private height = 0

	constructor(private readonly canvas: HTMLCanvasElement) {
		this.context = canvas.getContext('2d')!
	}

	/** Sizes the canvas to `width` by `height` CSS pixels, scaled to the device pixel ratio so the drawing stays sharp */
	resize(width: number, height: number): void {
		const ratio = window.devicePixelRatio || 1
		this.width = width
		this.height = height
		this.canvas.width = Math.round(width * ratio)
		this.canvas.height = Math.round(height * ratio)
		this.context.setTransform(ratio, 0, 0, ratio, 0, 0)
		this.ratio = ratio
	}

	/**
	 * Whether the picture kept of a unit's plate is of shapes that come to `sig` (`plateSignature`): the plate need then
	 * bring no shapes this frame (`UnitHudLayer.kept`, `PlateGroups.kept`). No while the plates are drawn shape by shape
	 *
	 * @internal
	 */
	readonly keepsPlate = (entity: number, sig: number): boolean => this.plateSprites && this.slots.has(entity, sig)

	/** Pixels of the canvas to a CSS pixel */
	private ratio = 1

	/** How wide a text is in a font, in CSS pixels: measured once for each */
	measure(font: string, text: string): number {
		const key = `${font}|${text}`
		let width = this.widths.get(key)
		if (width === undefined) {
			this.context.font = font
			width = this.context.measureText(text).width
			// words over units are few and come back: a bound all the same
			if (this.widths.size > 4096) this.widths.clear()
			this.widths.set(key, width)
		}
		return width
	}

	private readonly widths = new Map<string, number>()

	/** The context, for what draws on it besides: a system of plates of the game's own */
	get context2d(): CanvasRenderingContext2D {
		return this.context
	}

	/** Draws what the plates are made of, in order */
	private drawPlates(ops: FrameList<DrawOp>, groups?: PlateGroups): void {
		const c = this.context
		const sprites = this.plateSprites ? this.sprites : undefined
		this.sprites.pixel = this.ratio
		this.slots.pixel = this.ratio
		// the plates that are one unit's, in the list's order: each drawn from its picture where it has one
		const plates = sprites && groups ? groups.count : 0
		let plate = 0
		let filtered = false
		for (let i = 0; i < ops.count; i++) {
			if (plate < plates) {
				let copied = false
				while (plate < plates && groups!.start[plate] <= i) {
					// (one that brought no shapes is its picture, drawn here among the rest: nothing of the list is passed for it)
					if (groups!.start[plate] === i && this.slots.draw(c, ops, groups!, plate) && !groups!.same[plate]) {
						i = groups!.end[plate] - 1
						copied = true
					}
					plate++
					if (copied) break
				}
				if (copied) continue
			}
			const op = ops.items[i]
			switch (op.kind) {
				case 'plate': {
					// a plate faded or sized: scaled about its foot; greyed, where it is remembered
					const r = this.ratio * op.scale
					c.setTransform(r, 0, 0, r, this.ratio * op.x * (1 - op.scale), this.ratio * op.y * (1 - op.scale))
					c.globalAlpha = op.alpha
					this.sprites.pixel = r
					if (op.filter || filtered) {
						c.filter = op.filter || 'none'
						filtered = !!op.filter
					}
					break
				}
				case 'mark':
					markPath(c, op.side, op.x, op.y)
					c.fillStyle = MARK_FILL
					c.fill()
					c.lineWidth = 1.5
					c.strokeStyle = MARK_EDGE
					c.stroke()
					break
				default:
					drawOp(c, op, sprites)
			}
		}
		// the plates after the last shape: those that brought none
		for (; plate < plates; plate++) if (groups!.same[plate]) this.slots.draw(c, ops, groups!, plate)
		if (sprites) this.slots.end()
		// as it was, whatever the last plate was drawn at
		if (c.globalAlpha !== 1) c.globalAlpha = 1
		if (filtered) c.filter = 'none'
		c.setTransform(this.ratio, 0, 0, this.ratio, 0, 0)
	}

	/**
	 * The wheel of pings on the canvas (`PingWheelLook.render: 'canvas'`): the ring, each kind's circle in its colour
	 * with its picture or mark, the picked one grown and named in the middle, those on their cooldown dimmed
	 */
	drawWheel(state: PingWheelState, look: PingWheelLook): void {
		const c = this.context
		const radius = look.radius ?? PING_WHEEL_DEFAULTS.radius
		const size = look.itemSize ?? PING_WHEEL_DEFAULTS.itemSize
		const { x, y } = state.at
		c.save()
		c.beginPath()
		c.arc(x, y, radius + size, 0, Math.PI * 2)
		c.fillStyle = 'rgba(0, 0, 0, 0.35)'
		c.fill()
		c.lineWidth = 1
		c.strokeStyle = 'rgba(255, 255, 255, 0.15)'
		c.stroke()
		c.textAlign = 'center'
		c.textBaseline = 'middle'
		for (const item of state.items) {
			const hovered = item.def.id === state.hovered
			const r = (size / 2) * (hovered ? 1.3 : 1)
			const color = item.def.color ?? '#e0bd6f'
			c.globalAlpha = item.ready ? 1 : 0.4
			c.beginPath()
			c.arc(x + item.x, y + item.y, r, 0, Math.PI * 2)
			c.fillStyle = 'rgba(0, 0, 0, 0.7)'
			c.fill()
			c.lineWidth = 2
			c.strokeStyle = color
			if (hovered) {
				c.shadowColor = color
				c.shadowBlur = 14
			}
			c.stroke()
			c.shadowBlur = 0
			if (item.def.icon) {
				const image = this.image(item.def.icon)
				if (image.complete && image.naturalWidth) c.drawImage(image, x + item.x - r * 0.6, y + item.y - r * 0.6, r * 1.2, r * 1.2)
			} else {
				c.font = fontOf(Math.round(r * 0.9))
				c.fillStyle = color
				c.fillText(item.def.glyph ?? item.def.short ?? item.def.label.slice(0, 1), x + item.x, y + item.y)
			}
			if (look.labels === 'always') {
				c.font = fontOf(11)
				c.fillStyle = '#fff'
				c.fillText(item.def.label, x + item.x, y + item.y + r + 8)
			}
		}
		c.globalAlpha = 1
		const hovered = state.items.find((item) => item.def.id === state.hovered)
		if (hovered && look.labels !== 'never') {
			c.font = fontOf(14)
			c.lineWidth = 3
			c.strokeStyle = 'rgba(0, 0, 0, 0.8)'
			c.strokeText(hovered.def.label, x, y)
			c.fillStyle = '#fff'
			c.fillText(hovered.def.label, x, y)
		}
		c.restore()
	}

	/** The words over the world: each at its place, scaled around it, with its box, its picture and its outline */
	private drawTexts(texts: FrameList<ScreenText>): void {
		const c = this.context
		c.textAlign = 'center'
		c.textBaseline = 'alphabetic'
		for (let i = 0; i < texts.count; i++) {
			const text = texts.items[i]
			if (text.opacity <= 0) continue
			c.globalAlpha = Math.min(text.opacity, 1)
			const scale = text.scale ?? 1
			const plain = scale === 1 && !text.draw && !text.background && !text.icon
			if (plain) {
				this.drawWords(text, text.x, text.y)
				continue
			}
			c.save()
			c.translate(text.x, text.y)
			if (scale !== 1) c.scale(scale, scale)
			if (text.draw) text.draw(c)
			else {
				const size = text.size ?? 17
				const font = text.font ?? fontOf(size)
				const width = this.measure(font, text.text)
				const icon = text.icon ? size : 0
				const gap = icon ? size * 0.25 : 0
				const whole = width + icon + gap
				const left = -whole / 2
				if (text.background) {
					const pad = text.background.padding ?? 3
					c.fillStyle = text.background.color
					c.beginPath()
					c.roundRect(left - pad, -size * 0.85 - pad, whole + pad * 2, size + pad * 2, text.background.radius ?? 4)
					c.fill()
				}
				if (text.icon) {
					const image = this.image(text.icon)
					if (image.complete && image.naturalWidth) c.drawImage(image, left, -size * 0.85, size, size)
				}
				this.drawWords(text, left + icon + gap + width / 2, 0)
			}
			c.restore()
		}
		c.globalAlpha = 1
	}

	/** Words with their outline, centred on a point */
	private drawWords(text: ScreenText, x: number, y: number): void {
		const c = this.context
		c.font = text.font ?? fontOf(text.size ?? 17)
		if (text.stroke !== false) {
			c.lineWidth = text.stroke?.width ?? 3
			c.strokeStyle = text.stroke?.color ?? 'rgba(0, 0, 0, 0.8)'
			c.strokeText(text.text, x, y)
		}
		c.fillStyle = text.color
		c.fillText(text.text, x, y)
	}

	/** A picture by its address: loaded once, drawn once it is */
	private image(src: string): HTMLImageElement {
		return imageOf(src)
	}

	/**
	 * Clears the canvas and draws one frame: the HUD's `ops`, the drag `selectionBox` (null for none), the order `lines` and the floating `texts`
	 *
	 * @internal
	 */
	draw(
		ops: FrameList<DrawOp>,
		selectionBox: ScreenRect | null,
		lines: readonly ScreenLine[] = [],
		texts: FrameList<ScreenText> = NO_TEXTS,
		/** Which of `ops` are which unit's plate (`UnitHudLayer.groups`): each drawn as one picture while it stays the same @internal */
		groups?: PlateGroups
	): void {
		const c = this.context
		c.clearRect(0, 0, this.width, this.height)

		c.lineJoin = 'round'
		c.lineCap = 'round'
		// dark pass first, so the lines read on grass as well as on rock
		for (const pass of ['outline', 'line'] as const) {
			for (const line of lines) {
				if (line.points.length < 2) continue
				c.beginPath()
				line.points.forEach((point, i) => (i === 0 ? c.moveTo(point.x, point.y) : c.lineTo(point.x, point.y)))
				c.strokeStyle = pass === 'outline' ? 'rgba(0, 0, 0, 0.55)' : line.color
				c.lineWidth = pass === 'outline' ? 5 : 2.5
				c.stroke()
				if (!line.destination) continue
				const end = line.points[line.points.length - 1]
				c.beginPath()
				c.arc(end.x, end.y, pass === 'outline' ? 6.5 : 4.5, 0, Math.PI * 2)
				c.fillStyle = pass === 'outline' ? 'rgba(0, 0, 0, 0.55)' : line.color
				c.fill()
			}
		}

		this.drawPlates(ops, groups)

		this.drawTexts(texts)

		if (selectionBox) {
			c.fillStyle = 'rgba(80, 255, 110, 0.08)'
			c.strokeStyle = 'rgba(90, 255, 120, 0.9)'
			c.lineWidth = 1
			c.fillRect(selectionBox.x, selectionBox.y, selectionBox.width, selectionBox.height)
			c.strokeRect(selectionBox.x + 0.5, selectionBox.y + 0.5, selectionBox.width, selectionBox.height)
		}
	}
}

/** The marks by side are white with a dark edge, told apart by their shape alone: colour is no part of them */
const MARK_FILL = 'rgba(255, 255, 255, 0.85)'
const MARK_EDGE = 'rgba(0, 0, 0, 0.85)'
/** Half the size of a mark, in CSS pixels */
const MARK = 5

/**
 * The shape of a mark by side, around a point: a circle for the player's own, a square for an ally's, a triangle
 * standing on its point for an enemy's. The minimap draws the same
 */
export function markPath(c: CanvasRenderingContext2D, side: 'self' | 'ally' | 'enemy', x: number, y: number, size = MARK): void {
	c.beginPath()
	if (side === 'self') c.arc(x, y, size, 0, Math.PI * 2)
	else if (side === 'ally') c.rect(x - size * 0.85, y - size * 0.85, size * 1.7, size * 1.7)
	else {
		c.moveTo(x - size * 1.1, y - size * 0.8)
		c.lineTo(x + size * 1.1, y - size * 0.8)
		c.lineTo(x, y + size * 1.1)
		c.closePath()
	}
}
