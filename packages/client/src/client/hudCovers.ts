/** A rectangle of the view, in shares of its width and height, from its top left: the renderer's `Cover` */
interface Cover {
	x: number
	y: number
	width: number
	height: number
}

/**
 * A part of the HUD nothing is seen through (`GameView.hud.covers`): what the world draws behind it is left out, which
 * spares the graphics card that much of every picture. Say only what is opaque from edge to edge: behind anything else
 * black would show
 *
 * @beta
 */
export interface HudCover {
	/** Which elements of the page, by a CSS selector: `[data-minimap]`, `[data-group-panel]` */
	part: string
	/**
	 * How far inside its edges nothing is seen through it, in the HUD's pixels: one number, or the top, right, bottom
	 * and left (0). Under 0 where the panel it lies on reaches further than it does
	 */
	inset?: number | readonly [number, number, number, number]
}

/** Seconds from one look at where the parts are to the next: one that is where it was the last time stands still there */
const LOOK = 0.25

/** What the covers read of the client */
export interface HudCoversHost {
	readonly root: ParentNode
	/** The view's place on the page */
	canvas(): { left: number; top: number; width: number; height: number }
	covers(): readonly HudCover[] | undefined
	scale(): number
	/** Whether the HUD is there whole: not hidden, no game over with it fading away */
	shown(): boolean
}

interface Seen {
	element: Element
	at: DOMRect
	/** In shares of the view; none until it has stood where it is from one look to the next */
	cover?: Cover
}

const same = (a: DOMRect, b: DOMRect) => a.left === b.left && a.top === b.top && a.width === b.width && a.height === b.height

/** Where the HUD's opaque parts lie over the view, looked at a few times a second; one taken off the page covers nothing from then on */
export class HudCovers {
	private seen: Seen[] = []
	private since = LOOK
	private covers: Cover[] = []
	private held = 0

	constructor(private readonly host: HudCoversHost) {}

	/** Nothing is left out until what this gives back is called: for a picture taken of the view itself */
	hold(): () => void {
		this.held++
		let on = true
		return () => {
			if (on) this.held--
			on = false
		}
	}

	/** What is covered this frame: the same list while nothing changes */
	frame(dt: number): readonly Cover[] {
		const asked = this.held || !this.host.shown() ? undefined : this.host.covers()
		if (!asked?.length) {
			this.seen = []
			this.since = LOOK
			if (this.covers.length) this.covers = []
			return this.covers
		}
		this.since += dt
		if (this.since >= LOOK) {
			this.since = 0
			this.look(asked)
		} else if (this.seen.some(({ element }) => !element.isConnected)) this.seen = this.seen.filter(({ element }) => element.isConnected)
		else return this.covers
		const now = this.seen.flatMap(({ cover }) => cover ?? [])
		if (now.length !== this.covers.length || now.some((each, at) => each !== this.covers[at])) this.covers = now
		return this.covers
	}

	private look(asked: readonly HudCover[]): void {
		const view = this.host.canvas()
		const scale = this.host.scale()
		const before = this.seen
		this.seen = []
		for (const { part, inset = 0 } of asked)
			for (const element of this.host.root.querySelectorAll(part)) {
				const at = element.getBoundingClientRect()
				const last = before.find((each) => each.element === element)
				if (!last || !same(last.at, at)) {
					this.seen.push({ element, at })
					continue
				}
				this.seen.push(last)
				if (last.cover) continue
				const [top, right, bottom, left] = (typeof inset === 'number' ? [inset, inset, inset, inset] : inset).map((each) => each * scale)
				const from = { x: Math.max(0, at.left + left - view.left), y: Math.max(0, at.top + top - view.top) }
				const to = { x: Math.min(view.width, at.right - right - view.left), y: Math.min(view.height, at.bottom - bottom - view.top) }
				if (to.x <= from.x || to.y <= from.y) continue
				last.cover = {
					x: from.x / view.width,
					y: from.y / view.height,
					width: (to.x - from.x) / view.width,
					height: (to.y - from.y) / view.height
				}
			}
	}
}
