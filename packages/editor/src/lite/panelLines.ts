/**
 * What a panel draws into the editor's view (`panel.draw`): lines in the world a few pixels wide, of a stream of its
 * own (`LineStream`). A panel says its lines once as it is made (`LitePanelScene`: `line`, `path`, `circle`), and
 * they are said again to the stream each frame while its drawing shows; made again, they are what it says then. What
 * is drawn so is unlit and never picked, hidden by what is nearer, or seen through everything (`onTop`).
 */
import type { LitePanelScene } from '#editor/editor/parts/panelScene'
import type { Renderer } from './client'
import { LineStream } from './lineStream'

/** How wide a panel's line is where it says nothing, in pixels */
const WIDTH = 2
/** How many points round a circle */
const ROUND = 32

/** One drawing's lines on the lite stage (`EditorLiteStage.panelLines`) */
export interface LitePanelLines {
	/** What the panel draws with: handed to its maker */
	readonly scene: LitePanelScene
	/** Shown, or hidden while its panel cannot be seen */
	show(shown: boolean): void
	/** Everything it said gone, to be said again (made anew) */
	clear(): void
	/** The segments it says each frame now: for the tests and the Metrics */
	readonly segments: number
	dispose(): void
}

export class LitePanelLineStream implements LitePanelLines {
	private readonly lines: LineStream
	/** Every segment said, as the stream's records: two ends, a width, a colour and how opaque */
	private said: number[] = []
	private shown = true
	private readonly stop: () => void
	readonly scene: LitePanelScene

	/** @param onFrame what runs something before each frame of the editor's, and gives back what stops it */
	constructor(
		renderer: Renderer,
		private readonly canvas: HTMLCanvasElement,
		onFrame: (run: () => void) => () => void,
		options: { name: string; onTop?: boolean }
	) {
		this.lines = new LineStream(renderer, { name: `panel ${options.name}`, capacity: 1024, onTop: options.onTop, order: options.onTop ? 94 : 91 })
		const say = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, width: number, colour: readonly number[], alpha: number) =>
			void this.said.push(ax, ay, az, bx, by, bz, width, colour[0] ?? 1, colour[1] ?? 1, colour[2] ?? 1, alpha)
		const path = (points: ArrayLike<number>, width = WIDTH, colour: readonly number[] = [1, 1, 1], alpha = 1, closed = false) => {
			const count = Math.floor(points.length / 3)
			for (let i = 0; i + 1 < count + (closed && count > 2 ? 1 : 0); i++) {
				const a = i * 3
				const b = ((i + 1) % count) * 3
				say(points[a], points[a + 1], points[a + 2], points[b], points[b + 1], points[b + 2], width, colour, alpha)
			}
		}
		this.scene = {
			lite: true,
			line: (a, b, colour = [1, 1, 1], options = {}) => say(a.x, a.y, a.z, b.x, b.y, b.z, options.width ?? WIDTH, colour, options.alpha ?? 1),
			path: (points, colour = [1, 1, 1], options = {}) =>
				path(
					points.flatMap((point) => [point.x, point.y, point.z]),
					options.width,
					colour,
					options.alpha,
					options.closed
				),
			circle: (middle, radius, colour = [1, 1, 1], options = {}) => {
				const points: number[] = []
				for (let i = 0; i < ROUND; i++) {
					const turn = (i / ROUND) * Math.PI * 2
					points.push(middle.x + Math.cos(turn) * radius, middle.y, middle.z + Math.sin(turn) * radius)
				}
				path(points, options.width, colour, options.alpha, true)
			}
		}
		this.stop = onFrame(() => this.frame())
	}

	get segments(): number {
		return this.shown ? this.said.length / 11 : 0
	}

	show(shown: boolean): void {
		this.shown = shown
	}

	clear(): void {
		this.said = []
	}

	private frame(): void {
		const { lines, said } = this
		lines.clear()
		if (this.shown)
			for (let i = 0; i < said.length; i += 11)
				lines.line(said[i], said[i + 1], said[i + 2], said[i + 3], said[i + 4], said[i + 5], said[i + 6], [said[i + 7], said[i + 8], said[i + 9]], said[i + 10])
		lines.flush(this.canvas.clientWidth || 1, this.canvas.clientHeight || 1)
	}

	dispose(): void {
		this.stop()
		this.lines.dispose()
	}
}
