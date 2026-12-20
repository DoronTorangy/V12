import type { DrawOp, Widget } from './unitHud'

/*
 * Plates drawn as elements of the page (`UnitHudDef.render: 'dom'`): the same widgets, laid out the same way, as the
 * canvas draws them, one element for the plate, one in it for each widget, one in that for each of its shapes. For a
 * game that styles its plates with CSS: each element says what it is (`vg-hud-bar`, `data-bar="health"`,
 * `data-part="ghost"`; a shape `vg-hud-s-rect`, `-text`, `-circle`, `-image`, `-sweep`, `-arc`, `-custom`) and a bar or a ring how full it is (`--fill`), and the shapes' looks are CSS custom properties
 * the stylesheet reads (`--color`, `--fraction`, `--width`), which a game's own rules may read otherwise. Kept from
 * frame to frame: a plate's elements are written to where what they show changed, and a plate let go is kept for the
 * next unit that needs one
 */

/** A widget of a plate as it was placed this frame: its box and which of the frame's ops are its own */
export interface PlacedWidget {
	widget: Exclude<Widget, false | null | undefined>
	x: number
	y: number
	width: number
	height: number
	/** Its ops: from `start` to before `end` */
	start: number
	end: number
	/** How full a bar or a ring is, 0..1 (NaN for the others) */
	fill: number
}

/** How a plate stands this frame: its top left, its foot (what it is scaled about), its size, opacity and filter */
export interface PlatePose {
	x: number
	y: number
	footX: number
	footY: number
	scale: number
	alpha: number
	/** A CSS filter over it (a remembered building's grey), or '' for none */
	filter: string
}

/** A shape of a widget, as an element, with what was last written into it */
interface PartNode {
	element: HTMLElement
	kind: DrawOp['kind']
	tag: string | undefined
	x: number
	y: number
	width: number
	height: number
	color: string
	text: string
	font: string
	fraction: number
	line: number
	border: string | undefined
	src: string
	round: boolean | undefined
}

/** A widget of a plate, as an element, with its shapes */
interface WidgetNode {
	element: HTMLElement
	kind: string
	bar: string
	x: number
	y: number
	width: number
	height: number
	fill: number
	parts: PartNode[]
}

/** A unit's plate as an element of the page, kept from frame to frame */
export interface DomPlate {
	readonly element: HTMLElement
	entity: number
	/** The frame it was last opened in */
	seen: number
	widgets: WidgetNode[]
	shown: boolean
	transform: string
	origin: string
	alpha: number
	filter: string
}

/** The stylesheet the plates' elements are drawn by, put in a page once: a game's own rules go over it */
export const PLATE_CSS = `
.vg-hud { position: absolute; left: 0; top: 0; pointer-events: none; }
.vg-hud-w { position: absolute; }
.vg-hud-w > * { position: absolute; box-sizing: border-box; }
.vg-hud-s-rect { background: var(--color); }
.vg-hud-s-circle { border-radius: 50%; background: var(--color); }
.vg-hud-s-text { white-space: nowrap; width: max-content; line-height: 1; color: var(--color); transform: translate(-50%, -80%);
	text-shadow: -1px -1px 0 rgba(0, 0, 0, 0.8), 1px -1px 0 rgba(0, 0, 0, 0.8), -1px 1px 0 rgba(0, 0, 0, 0.8), 1px 1px 0 rgba(0, 0, 0, 0.8); }
.vg-hud-s-image { background-size: cover; background-position: center; }
.vg-hud-s-sweep { border-radius: 50%; background: conic-gradient(var(--color) calc(var(--fraction) * 1turn), transparent 0); }
.vg-hud-s-arc { border-radius: 50%; background: conic-gradient(var(--color) calc(var(--fraction) * 1turn), transparent 0);
	-webkit-mask: radial-gradient(farthest-side, transparent calc(100% - var(--width) * 1px), #000 calc(100% - var(--width) * 1px));
	mask: radial-gradient(farthest-side, transparent calc(100% - var(--width) * 1px), #000 calc(100% - var(--width) * 1px)); }
`

const styled = new WeakSet<Document>()

/** Puts the plates' stylesheet in a page, the first time */
export function plateStyle(document: Document): void {
	if (styled.has(document)) return
	styled.add(document)
	const style = document.createElement('style')
	style.dataset.vgHud = ''
	style.textContent = PLATE_CSS
	document.head.prepend(style)
}

/** What a widget is, for its element's class */
const kindOf = (widget: PlacedWidget['widget']): string =>
	'bar' in widget
		? 'bar'
		: 'text' in widget
			? 'text'
			: 'badge' in widget
				? 'badge'
				: 'icon' in widget
					? 'icon'
					: 'abilities' in widget
						? 'abilities'
						: 'buffs' in widget
							? 'buffs'
							: 'portrait' in widget
								? 'portrait'
								: 'ring' in widget
									? 'ring'
									: 'draw' in widget
										? 'draw'
										: 'widget'

const px = (value: number) => `${value}px`

function newPart(document: Document, kind: DrawOp['kind']): PartNode {
	const element = document.createElement(kind === 'custom' ? 'canvas' : 'div')
	element.className = `vg-hud-s vg-hud-s-${kind}`
	return {
		element,
		kind,
		tag: undefined,
		x: Number.NaN,
		y: Number.NaN,
		width: Number.NaN,
		height: Number.NaN,
		color: '',
		text: '',
		font: '',
		fraction: Number.NaN,
		line: Number.NaN,
		border: undefined,
		src: '',
		round: undefined
	}
}

/** Puts a shape where it is in its widget and gives it its size: written only where it changed */
function box(part: PartNode, x: number, y: number, width: number, height: number): void {
	const { style } = part.element
	if (part.x !== x) style.left = px((part.x = x))
	if (part.y !== y) style.top = px((part.y = y))
	if (part.width !== width) style.width = px((part.width = width))
	if (part.height !== height) style.height = px((part.height = height))
}

function color(part: PartNode, value: string): void {
	if (part.color !== value) part.element.style.setProperty('--color', (part.color = value))
}

/** Writes an op into the element of a shape, `x` and `y` the widget's top left */
function writePart(part: PartNode, op: DrawOp, x: number, y: number): void {
	const { element } = part
	switch (op.kind) {
		case 'rect':
			box(part, op.x - x, op.y - y, op.width, op.height)
			color(part, op.color)
			if (part.tag !== op.tag) {
				part.tag = op.tag
				if (op.tag) element.dataset.part = op.tag
				else delete element.dataset.part
			}
			break
		case 'text':
			if (part.x !== op.x - x) element.style.left = px((part.x = op.x - x))
			if (part.y !== op.y - y) element.style.top = px((part.y = op.y - y))
			if (part.font !== op.font) {
				// (the shorthand sets the line's height too: put back, for the words to stand on their line as on the canvas)
				element.style.font = part.font = op.font
				element.style.lineHeight = '1'
			}
			color(part, op.color)
			if (part.text !== op.text) element.textContent = part.text = op.text
			break
		case 'circle':
			box(part, op.x - op.radius - x, op.y - op.radius - y, op.radius * 2, op.radius * 2)
			color(part, op.color)
			if (part.border !== op.border) element.style.border = (part.border = op.border) ? `1.5px solid ${op.border}` : ''
			break
		case 'image':
			box(part, op.x - x, op.y - y, op.size, op.size)
			if (part.src !== op.src) element.style.backgroundImage = `url("${(part.src = op.src).replace(/"/g, '\\"')}")`
			if (part.round !== op.round) element.style.borderRadius = (part.round = op.round) ? '50%' : ''
			break
		case 'sweep':
			box(part, op.x - op.radius - x, op.y - op.radius - y, op.radius * 2, op.radius * 2)
			color(part, op.color)
			if (part.fraction !== op.fraction) element.style.setProperty('--fraction', String((part.fraction = op.fraction)))
			break
		case 'arc': {
			// the arc's radius is the middle of its line: the element is as big as its outer edge
			const outer = op.radius + op.width / 2
			box(part, op.x - outer - x, op.y - outer - y, outer * 2, outer * 2)
			color(part, op.color)
			if (part.fraction !== op.fraction) element.style.setProperty('--fraction', String((part.fraction = op.fraction)))
			if (part.line !== op.width) element.style.setProperty('--width', String((part.line = op.width)))
			break
		}
		case 'custom': {
			// the game's drawing on a canvas of its own, as big as its box, told the box where it is on the screen
			const { box: at } = op
			box(part, at.x - x, at.y - y, at.width, at.height)
			const canvas = element as HTMLCanvasElement
			const ratio = element.ownerDocument.defaultView?.devicePixelRatio || 1
			const width = Math.max(1, Math.round(at.width * ratio))
			const height = Math.max(1, Math.round(at.height * ratio))
			if (canvas.width !== width) canvas.width = width
			if (canvas.height !== height) canvas.height = height
			const context = canvas.getContext('2d')
			if (!context) break
			context.setTransform(1, 0, 0, 1, 0, 0)
			context.clearRect(0, 0, width, height)
			context.setTransform(ratio, 0, 0, ratio, -at.x * ratio, -at.y * ratio)
			op.draw(context, op.entity, at)
			break
		}
	}
}

/**
 * Writes a plate into its element: a widget's element for each widget placed (`widgets`, up to `count`), a shape's in
 * it for each of its ops, made the first time and filled in again after; what is no longer there taken out. Then the
 * plate's place, size, opacity and filter. Only what changed since the last frame is written
 */
export function plateToDom(plate: DomPlate, ops: readonly DrawOp[], widgets: readonly PlacedWidget[], count: number, pose: PlatePose): void {
	const { element } = plate
	const document = element.ownerDocument
	let shown = 0
	for (let i = 0; i < count; i++) {
		const placed = widgets[i]
		// the game's own elements and controls have none of their own here
		if (placed.end === placed.start && ('dom' in placed.widget || 'gui' in placed.widget)) continue
		const kind = kindOf(placed.widget)
		let node = plate.widgets[shown]
		if (!node || node.kind !== kind) {
			const made = document.createElement('div')
			made.className = `vg-hud-w vg-hud-${kind}`
			if (node) node.element.replaceWith(made)
			else element.append(made)
			node = { element: made, kind, bar: '', x: Number.NaN, y: Number.NaN, width: Number.NaN, height: Number.NaN, fill: Number.NaN, parts: [] }
			plate.widgets[shown] = node
		}
		shown++
		const { style } = node.element
		const x = placed.x - pose.x
		const y = placed.y - pose.y
		if (node.x !== x) style.left = px((node.x = x))
		if (node.y !== y) style.top = px((node.y = y))
		if (node.width !== placed.width) style.width = px((node.width = placed.width))
		if (node.height !== placed.height) style.height = px((node.height = placed.height))
		const { widget } = placed
		if ('bar' in widget) {
			const bar = typeof widget.bar === 'string' ? widget.bar : 'custom'
			if (node.bar !== bar) node.element.dataset.bar = node.bar = bar
		}
		if (!Number.isNaN(placed.fill) && node.fill !== placed.fill) style.setProperty('--fill', String((node.fill = placed.fill)))
		// its shapes
		const { parts } = node
		let used = 0
		for (let o = placed.start; o < placed.end; o++) {
			const op = ops[o]
			if (op.kind === 'plate' || op.kind === 'mark') continue
			let part = parts[used]
			if (!part || part.kind !== op.kind) {
				const made = newPart(document, op.kind)
				if (part) part.element.replaceWith(made.element)
				else node.element.append(made.element)
				parts[used] = part = made
			}
			used++
			writePart(part, op, placed.x, placed.y)
		}
		for (let p = used; p < parts.length; p++) parts[p].element.remove()
		parts.length = used
	}
	for (let w = shown; w < plate.widgets.length; w++) plate.widgets[w].element.remove()
	plate.widgets.length = shown
	// the plate: where it is, scaled about its foot, faded, greyed
	const { style } = element
	if (!plate.shown) {
		style.display = ''
		plate.shown = true
	}
	const transform = pose.scale === 1 ? `translate(${pose.x}px, ${pose.y}px)` : `translate(${pose.x}px, ${pose.y}px) scale(${pose.scale})`
	if (plate.transform !== transform) style.transform = plate.transform = transform
	if (pose.scale !== 1) {
		const origin = `${pose.footX - pose.x}px ${pose.footY - pose.y}px`
		if (plate.origin !== origin) style.transformOrigin = plate.origin = origin
	}
	if (plate.alpha !== pose.alpha) style.opacity = (plate.alpha = pose.alpha) === 1 ? '' : String(pose.alpha)
	if (plate.filter !== pose.filter) style.filter = plate.filter = pose.filter
}

/**
 * The plates drawn as elements, one for each unit that has one this frame: made the first time, kept while the unit
 * shows its plate, hidden and kept for another unit when it stops
 */
export class DomPlates {
	private readonly plates = new Map<number, DomPlate>()
	private readonly free: DomPlate[] = []
	private frame = 0

	constructor(private readonly layer: HTMLElement) {}

	/** A new frame: the plates not opened in it are let go at its `end` */
	begin(): void {
		this.frame++
	}

	/** A unit's plate element: its own of the last frame, or one let go by another, or a new one */
	open(entity: number): DomPlate {
		let plate = this.plates.get(entity)
		if (!plate) {
			plate = this.free.pop()
			if (!plate) {
				const document = this.layer.ownerDocument
				plateStyle(document)
				const element = document.createElement('div')
				element.className = 'vg-hud'
				this.layer.append(element)
				plate = { element, entity, seen: 0, widgets: [], shown: true, transform: '', origin: '', alpha: 1, filter: '' }
			}
			plate.entity = entity
			plate.element.dataset.entity = String(entity)
			this.plates.set(entity, plate)
		}
		plate.seen = this.frame
		return plate
	}

	/** Lets go of the plates not opened this frame: hidden, kept for another unit */
	end(): void {
		for (const [entity, plate] of this.plates) {
			if (plate.seen === this.frame) continue
			this.plates.delete(entity)
			if (plate.shown) {
				plate.element.style.display = 'none'
				plate.shown = false
			}
			this.free.push(plate)
		}
	}

	/** The plate element of a unit drawn as one this frame, for tests and tools */
	of(entity: number): HTMLElement | undefined {
		return this.plates.get(entity)?.element
	}

	/** How many plates are drawn, and how many wait to be used again: for the bench */
	get counts(): { shown: number; free: number } {
		return { shown: this.plates.size, free: this.free.length }
	}

	dispose(): void {
		for (const plate of this.plates.values()) plate.element.remove()
		for (const plate of this.free) plate.element.remove()
		this.plates.clear()
		this.free.length = 0
	}
}
