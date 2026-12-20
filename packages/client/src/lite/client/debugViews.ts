/**
 * The debug views on the renderer of our own (the client's `DebugView`, `client/debug/DebugView.ts`, as far as they
 * are not Babylon's scene's): one at a time, or none. Each draws over the world with the line stream the editor draws
 * its handles with (`lite/kit/lineStream.ts`), or on a canvas of its own over the view, as the client's do:
 * - **the sun's reach** (`sun`): how much of the sun reaches each pixel, the renderer's own (`renderer.debug` 1);
 * - **the shadows' cascades** (`cascades`): which cascade each pixel reads, the nearest red, then green, then blue,
 *   shaded by the sun's reach (`renderer.debug` 2: every kind's `debugView`);
 * - **the wireframe** (`wireframe`): every triangle drawn as its three sides (`renderer.debug` 3: each kind's view
 *   shader in a pipeline of lines over its geometry's sides, packages/render `debugDraws.ts`; Babylon's
 *   `forceWireframe`);
 * - **the overdraw** (`overdraw`): how many times each pixel is drawn, through the depth, dark once and brighter with
 *   each, red, yellow, then white (`renderer.debug` 4: every draw adding a step, the client's `debugDraws.ts`; the sky
 *   left out);
 * - **the navmesh** (`navmesh`): the walkable ground as the pathfinding has it, its triangles' edges and its outline
 *   over the ground (`Navigation.debugGeometry`, the client's `NavDebug`), drawn again as it changes; only where the
 *   simulation runs in the page (refused by name elsewhere, as the client's);
 * - **the levels of detail** (`detail`): what is drawn at which level, a box round each unit and a ring under each
 *   doodad, full green, lighter yellow then orange, a picture blue (the client's `DetailOverlay`);
 * - **what a click takes** (`pick`): the very pick a click makes (an entity, a doodad, an item), by colour, asked
 *   square by square a few milliseconds a frame and painted over the view (`pickCells`, `pickColor`, the client's);
 * - **the fog's texture** (`fog`): the fog of war as it is now, in the middle of the view, north up (`fogPicture`).
 *
 * Not here: the ink (the line round a model) and a game's AI overlay (`GameView.hud.debug.ai`: made for Babylon's
 * scene) are not on this path yet.
 */
import type { MapDoodad } from '@v12-engine/engine'
import { DEBUG_OVERDRAW, DEBUG_WIREFRAME, type Renderer } from '@v12-engine/render'
import { fogPicture, pickCells, pickColor } from '#client/client/debug/debugPictures'
import type { NavSource } from '#client/client/debug/NavDebug'
import { boxEdges, LineStream } from '../kit/lineStream'

/**
 * A debug view on this renderer (`LiteDebugViews.show`)
 *
 * @beta
 */
export type LiteDebugViewKind = 'sun' | 'cascades' | 'wireframe' | 'overdraw' | 'navmesh' | 'detail' | 'pick' | 'fog'

/**
 * Every debug view on this renderer, as the debug panel lists them: the most used first
 *
 * @beta
 */
export const LITE_DEBUG_VIEWS: readonly { kind: LiteDebugViewKind; label: string; hint: string }[] = [
	{ kind: 'navmesh', label: 'Navmesh', hint: 'The walkable ground as the pathfinding has it, over the scene' },
	{ kind: 'detail', label: 'Detail levels', hint: 'What is drawn at which level of detail: full green, lighter yellow then orange, a picture blue' },
	{ kind: 'sun', label: 'Sun (how much of it reaches each pixel)', hint: 'How much of the sun reaches each pixel: the shadows as the renderer reads them' },
	{ kind: 'cascades', label: 'Shadow cascades', hint: 'What each part of the sun’s shadows covers: red the nearest, then green, then blue' },
	{ kind: 'wireframe', label: 'Wireframe', hint: 'Every mesh drawn as the lines of its triangles' },
	{
		kind: 'overdraw',
		label: 'Overdraw',
		hint: 'How many times each pixel is drawn, through everything: dark once, brighter with each: red, yellow, then white'
	},
	{ kind: 'pick', label: 'Pick ids', hint: 'What a click takes, by colour: each thing its own, the ground clear' },
	{ kind: 'fog', label: 'Fog texture', hint: 'The fog of war’s texture as it is now, in the middle of the view: north up' }
]

/** What the debug views reach of the client on this renderer */
export interface LiteDebugViewsHost {
	readonly renderer: Renderer
	/** The canvas the world is drawn on: the views' canvases go over it */
	readonly canvas?: HTMLCanvasElement
	/** The navigation to draw, as it is now: none where the simulation is elsewhere (a server), and no navmesh view then */
	readonly nav?: () => NavSource
	/** What a click at a point of the view takes, by a key of its own: nothing for the ground */
	pick?(x: number, y: number): string | number | undefined
	/** The fog of war's texture as it is now: a byte a cell, row by row */
	fog?(): { readonly bytes: Uint8Array; readonly width: number; readonly depth: number } | undefined
	/** What is drawn at which level now: each unit's box in the world, each doodad's foot and size (`detail`) */
	levels?(visit: LevelVisit): void
}

/** One thing drawn at a level: a box in the world, or a foot on the ground and how far it reaches; `picture` at a picture's level */
export type LevelVisit = (thing: { min: readonly number[]; max: readonly number[] } | { x: number; y: number; z: number; reach: number }, level: number, picture: boolean) => void

/** The colour of a level: full green, the next yellow, the rest orange, a picture blue (the client's `DetailOverlay`) */
export function levelColour(level: number, picture: boolean): readonly [number, number, number] {
	if (picture) return [0.25, 0.55, 1]
	return level <= 0 ? [0.2, 0.9, 0.3] : level === 1 ? [1, 0.9, 0.2] : [1, 0.5, 0.1]
}

/** What draws a debug view while it is shown */
interface ViewDraw {
	frame?(): void
	dispose(): void
}

/** How far over the ground the navmesh is drawn, so the ground does not hide it */
const NAV_LIFT = 0.12
/** The squares a click is asked for, coarse first, then finer, and how many milliseconds a frame */
const PICK_CELLS = [32, 16, 8]
const PICK_BUDGET = 3
/** How wide the fog's picture is at the most, and the frames between two copies of it */
const FOG_PICTURE = 256
const FOG_EVERY = 10

export class LiteDebugViews {
	private kind: LiteDebugViewKind | null = null
	private draw: ViewDraw | undefined

	constructor(private readonly host: LiteDebugViewsHost) {}

	/** The views that can be shown here: the navmesh only where the simulation runs in this page */
	get views(): readonly { kind: LiteDebugViewKind; label: string; hint: string }[] {
		return LITE_DEBUG_VIEWS.filter((view) => this.can(view.kind))
	}

	/** The view shown, or null */
	get shown(): LiteDebugViewKind | null {
		return this.kind
	}

	/** Whether a view can be shown here */
	can(kind: string): boolean {
		const { host } = this
		switch (kind) {
			case 'sun':
			case 'cascades':
			case 'wireframe':
			case 'overdraw':
				return true
			case 'navmesh':
				return !!host.nav
			case 'detail':
				return !!host.levels
			case 'pick':
				return !!host.pick && !!host.canvas
			case 'fog':
				return !!host.fog && !!host.canvas
			default:
				return false
		}
	}

	/** Shows a view, or none: the one before taken away. A view that cannot be shown here is refused by name, nothing shown */
	async show(kind: string | null): Promise<void> {
		if (kind !== null && !this.can(kind)) {
			this.hide()
			throw new Error(
				kind === 'navmesh'
					? 'the navmesh view needs the simulation in this page: it is elsewhere (a server)'
					: `the ${kind} debug view is not on this renderer (its own pass, or Babylon's scene's)`
			)
		}
		this.hide()
		if (kind === null) return
		this.kind = kind as LiteDebugViewKind
		this.draw = this.make(this.kind)
	}

	/** Every frame, before the picture: what the view draws, said again */
	frame(): void {
		this.draw?.frame?.()
	}

	dispose(): void {
		this.hide()
	}

	private hide(): void {
		this.draw?.dispose()
		this.draw = undefined
		this.kind = null
	}

	private make(kind: LiteDebugViewKind): ViewDraw {
		const { host } = this
		switch (kind) {
			case 'sun':
				host.renderer.debug = 1
				return { dispose: () => void (host.renderer.debug = 0) }
			case 'cascades':
				host.renderer.debug = 2
				return { dispose: () => void (host.renderer.debug = 0) }
			case 'wireframe':
				host.renderer.debug = DEBUG_WIREFRAME
				return { dispose: () => void (host.renderer.debug = 0) }
			case 'overdraw':
				host.renderer.debug = DEBUG_OVERDRAW
				return { dispose: () => void (host.renderer.debug = 0) }
			case 'navmesh':
				return this.navmesh(host.nav!)
			case 'detail':
				return this.detail(host.levels!)
			case 'pick':
				return this.pickIds(host.pick!.bind(host), host.canvas!)
			case 'fog':
				return this.fogTexture(host.fog!.bind(host), host.canvas!)
		}
	}

	private lines(name: string, capacity: number): { lines: LineStream; flush(): void } {
		const lines = new LineStream(this.host.renderer, { name: `debug ${name}`, capacity, order: 92 })
		const canvas = this.host.canvas
		return { lines, flush: () => lines.flush(canvas?.clientWidth || 1, canvas?.clientHeight || 1) }
	}

	/** The navmesh's triangles' edges and its outline, over the ground: worked out again as it changes */
	private navmesh(nav: () => NavSource): ViewDraw {
		let version = -1
		let segments = new Float32Array(0)
		let edges = new Float32Array(0)
		let made: { lines: LineStream; flush(): void } | undefined
		let room = 0
		return {
			frame: () => {
				const source = nav()
				if (source.version !== version) {
					version = source.version
					const { triangles, lines } = source.debugGeometry()
					// each triangle's three sides (shared sides said twice: faint, they read the same)
					const sides: number[] = []
					for (let i = 0; i + 8 < triangles.length; i += 9)
						for (const [a, b] of [
							[0, 3],
							[3, 6],
							[6, 0]
						])
							sides.push(triangles[i + a], triangles[i + a + 1] + NAV_LIFT, triangles[i + a + 2], triangles[i + b], triangles[i + b + 1] + NAV_LIFT, triangles[i + b + 2])
					segments = Float32Array.from(sides)
					edges = Float32Array.from(lines)
					for (let i = 1; i < edges.length; i += 3) edges[i] += NAV_LIFT * 1.5
					const capacity = segments.length / 6 + edges.length / 6 + 16
					if (!made || capacity > room) {
						made?.lines.dispose()
						room = Math.max(1024, Math.ceil(capacity * 1.25))
						made = this.lines('navmesh', room)
					}
				}
				if (!made) return
				made.lines.clear()
				made.lines.segments(segments, 1, [0.1, 0.55, 1], 0.45)
				made.lines.segments(edges, 2.5, [0.05, 0.25, 0.6], 1)
				made.flush()
			},
			dispose: () => made?.lines.dispose()
		}
	}

	/** A box round each unit and a ring under each doodad, in the colour of the level it is drawn at */
	private detail(levels: (visit: LevelVisit) => void): ViewDraw {
		const made = this.lines('levels', 8192)
		const ring: number[] = []
		return {
			frame: () => {
				const { lines } = made
				lines.clear()
				levels((thing, level, picture) => {
					const colour = levelColour(level, picture)
					if ('min' in thing) {
						lines.segments(boxEdges(thing.min, thing.max), 1.5, colour)
						return
					}
					ring.length = 0
					for (let i = 0; i < 12; i++) {
						const turn = (i / 12) * Math.PI * 2
						ring.push(thing.x + Math.cos(turn) * thing.reach, thing.y + 0.1, thing.z + Math.sin(turn) * thing.reach)
					}
					lines.path(ring, 1.5, colour, 1, true)
				})
				made.flush()
			},
			dispose: () => made.lines.dispose()
		}
	}

	/** What a click takes, by colour, asked square by square a few milliseconds a frame, painted over the view */
	private pickIds(pick: (x: number, y: number) => string | number | undefined, view: HTMLCanvasElement): ViewDraw {
		const canvas = canvasOver(view, 'pick')
		const context = canvas.getContext('2d')
		if (!context) return { dispose: () => canvas.remove() }
		canvas.style.opacity = '0.6'
		const camera = this.host.renderer.camera
		let level = 0
		let cells: { x: number; y: number }[] = []
		let next = 0
		let seen = ''
		let width = 0
		let height = 0
		return {
			frame: () => {
				// (where the camera is, to a hundredth: what it does not move by in a still frame is no change)
				const where = [...camera.position, ...camera.target].map((value) => Math.round(value * 100)).join()
				if (view.clientWidth !== width || view.clientHeight !== height || where !== seen) {
					seen = where
					width = view.clientWidth
					height = view.clientHeight
					if (canvas.width !== width || canvas.height !== height) {
						canvas.width = width
						canvas.height = height
					}
					// the coarse pass again: the view changed
					level = 0
					next = 0
					cells = pickCells(width, height, PICK_CELLS[0])
				}
				const cell = PICK_CELLS[level]
				const until = performance.now() + PICK_BUDGET
				while (next < cells.length && performance.now() < until) {
					const { x, y } = cells[next++]
					const colour = pickColor(pick(x + cell / 2, y + cell / 2))
					context.clearRect(x, y, cell, cell)
					if (colour) {
						context.fillStyle = colour
						context.fillRect(x, y, cell, cell)
					}
				}
				if (next < cells.length) return
				// the finest over and over: things move
				level = Math.min(level + 1, PICK_CELLS.length - 1)
				next = 0
				cells = pickCells(width, height, PICK_CELLS[level])
			},
			dispose: () => canvas.remove()
		}
	}

	/** The fog's texture as it is now, in the middle of the view */
	private fogTexture(fog: () => { readonly bytes: Uint8Array; readonly width: number; readonly depth: number } | undefined, view: HTMLCanvasElement): ViewDraw {
		const field = fog()
		const canvas = canvasOver(view, 'fog')
		const context = canvas.getContext('2d')
		if (!field || !context) return { dispose: () => canvas.remove() }
		canvas.width = field.width
		canvas.height = field.depth
		const scale = FOG_PICTURE / Math.max(field.width, field.depth)
		canvas.style.width = `${Math.round(field.width * scale)}px`
		canvas.style.height = `${Math.round(field.depth * scale)}px`
		canvas.style.left = `${view.offsetLeft + view.clientWidth / 2}px`
		canvas.style.top = `${view.offsetTop + view.clientHeight / 2}px`
		canvas.style.transform = 'translate(-50%, -50%)'
		canvas.style.imageRendering = 'pixelated'
		canvas.style.border = '1px solid #fff8'
		const picture = context.createImageData(field.width, field.depth)
		let frames = 0
		return {
			frame: () => {
				if (frames++ % FOG_EVERY) return
				const now = fog()
				if (!now) return
				fogPicture(now.bytes, now.width, now.depth, picture.data)
				context.putImageData(picture, 0, 0)
			},
			dispose: () => canvas.remove()
		}
	}
}

/** A canvas of its own over the view, letting the pointer through: over the world, under what the page has after it */
function canvasOver(view: HTMLCanvasElement, role: string): HTMLCanvasElement {
	const canvas = document.createElement('canvas')
	canvas.dataset.debugView = role
	canvas.style.cssText = `position:absolute;left:${view.offsetLeft}px;top:${view.offsetTop}px;pointer-events:none`
	view.after(canvas)
	return canvas
}

/** A doodad's foot and reach as the levels' view draws it */
export function doodadFoot(doodad: MapDoodad, y: number, size: number): { x: number; y: number; z: number; reach: number } {
	return { x: doodad.x, y, z: doodad.z, reach: Math.max(0.3, size / 2) }
}
