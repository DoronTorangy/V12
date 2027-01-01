import { type CellRect, playTileset, type Vec2 } from '@v12-engine/engine'
import type { GameClientApi } from './clientApi'
import type { FogDrawn } from './FogRenderer'
import type { GameClient } from './GameClient'
import type { EntityView } from './GameState'
import type { RouteLine } from './debug/PathDebug'
import { groundPicture } from './mapPicture'
import { tileColors, layMapTiles } from './groundColors'
import { paintWither, type WitherDrawn } from './wither'
import { capturePointer } from './locks'
import { markPath } from './Overlay'

/** CSS colours made, by their numbers: a dot is drawn for every unit, every time the map is drawn */
const made = new Map<number, string>()
function css(color: readonly number[]): string {
	const channel = (value: number) => Math.min(255, Math.max(0, Math.round(value * 255)))
	const r = channel(color[0])
	const g = channel(color[1])
	const b = channel(color[2])
	const key = (r << 16) | (g << 8) | b
	let text = made.get(key)
	if (text === undefined) made.set(key, (text = `rgb(${r} ${g} ${b})`))
	return text
}

/** Under the dots where the ground is left out (`MinimapLook.terrain`) */
const NO_GROUND = '#0d1218'

/** The colours of the dots by side (`MinimapLook.allyColors`), as classic RTS games have them, where the game gives none */
const SIDE_COLORS = { own: '#3fd13a', ally: '#e8c22c', enemy: '#e2412f' }

/** Over what is beyond the map's bounds, and the line round them */
const BEYOND = 'rgba(6, 8, 10, 0.6)'
const BOUNDS_LINE = 'rgba(232, 214, 160, 0.55)'

/** What holds a resource, when the game says nothing about its color */
const RESOURCE = '#ffd23c'
const SELECTED = '#ffffff'
/** Seconds a ping on the map lasts */
const PING_TIME = 3
/** Milliseconds between two paintings of the land as it dies: it goes slowly */
const WITHER_EVERY = 500
/**
 * Where a map is on a square minimap `size` pixels a side: as big as its longer side lets it, the same scale both ways,
 * in the middle of the other (RV28: a map wider than deep is not squashed)
 *
 * @internal
 */
export function mapPlacement(size: number, width: number, depth: number): { scale: number; left: number; top: number } {
	const scale = size / Math.max(width, depth, 1)
	return { scale, left: (size - width * scale) / 2, top: (size - depth * scale) / 2 }
}

/**
 * Where the part of the map a minimap shows is on it, `size` pixels a side (`mapPlacement` of the part), and the part:
 * its corner and its size in cells. `toX`, `toY` put a point of the world on the minimap's canvas
 *
 * @internal
 */
export interface MinimapPlacement {
	scale: number
	left: number
	top: number
	/** The part shown, in cells: its corner nearest the origin and its size */
	x: number
	z: number
	width: number
	depth: number
	toX(x: number): number
	toY(z: number): number
}

/**
 * Where a part of a map is on a square minimap `size` pixels a side, as `mapPlacement` puts a whole map: the part play
 * happens in (`bounds`) where there is one, unless the whole is asked for
 *
 * @internal
 */
export function minimapPlacement(
	size: number,
	terrain: { width: number; depth: number; bounds?: { x: number; z: number; width: number; depth: number } },
	whole = false
): MinimapPlacement {
	const part = (!whole && terrain.bounds) || { x: 0, z: 0, width: terrain.width, depth: terrain.depth }
	const { scale, left, top } = mapPlacement(size, part.width, part.depth)
	return {
		scale,
		left,
		top,
		...part,
		toX: (x) => left + (x - part.x) * scale,
		toY: (z) => top + (part.z + part.depth - z) * scale
	}
}

/** The minimap's width and height when the game says nothing (`MinimapLook.size`), in the HUD's pixels */
export const MINIMAP_SIZE = 212

/** Pixels of the picture of the ground for each cell, when the game says nothing: enough for about 512 a side */
export const minimapResolution = (width: number, depth: number): number => Math.min(8, Math.max(1, Math.ceil(512 / Math.max(width, depth, 1))))

/**
 * How an entity shows on the minimap, decided in code (`MinimapLook.entity`): nothing for the usual dot
 *
 * @beta
 */
export interface MinimapDot {
	/** CSS colour */
	color?: string
	/** Map pixels across, at least */
	size?: number
	/** Not on the map at all: what hides, or what the game draws itself */
	hidden?: boolean
}

/**
 * What a layer of the minimap is given each time it draws: the size of the minimap in its pixels, the map's
 * transform (a point of the world on the minimap, and pixels a unit of the world), the client, and the time
 *
 * @beta
 */
export interface MinimapFrame {
	/** Its width and height, in the canvas's pixels */
	size: number
	/** A point of the world on the minimap, in the canvas's pixels */
	toMap: (x: number, z: number) => { x: number; y: number }
	/** Pixels of the minimap a unit of the world, across and down: for sizes in the world (a ring of a radius) */
	scale: { x: number; y: number }
	/** The client the minimap draws for, to read the game's state and the camera from */
	client: GameClientApi
	/** `performance.now()` as it draws: for what blinks or moves */
	now: number
}

/**
 * A layer of a game's own on the minimap (`MinimapLook.layers`, `client.hud.addMinimapLayer`): its dots, its zones,
 * its shapes, drawn in its place among the minimap's own without a change to them. In order, each where it says
 *
 * @beta
 */
export interface MinimapLayer {
	/** Its name, to find it again or take it away */
	id: string
	/**
	 * Where it is drawn: `ground` on the ground, under the dots and the fog (zones, lanes, a road); `units` with the
	 * dots, under the fog (what the fog hides as it hides units); `over` over the fog (what is known whatever is seen:
	 * an objective, a capture point). `over` when left out. Those over the fog are drawn every frame; those under it as
	 * often as the dots (`MinimapLook.dotsEvery`), and when the fog changes
	 */
	at?: 'ground' | 'units' | 'over'
	/** Draws it; the context's state is put back after */
	draw: (context: CanvasRenderingContext2D, frame: MinimapFrame) => void
}

/**
 * The game's say over the minimap (`GameView.hud.minimap`), and what it changes of it while the game runs
 * (`client.hud.setMinimap`)
 *
 * @beta
 */
export interface MinimapLook {
	/** Layers of the game's own, drawn in order, each in its place among the minimap's (`MinimapLayer`) @beta */
	layers?: readonly MinimapLayer[]
	/**
	 * Pixels of the picture of the ground for each cell of it: more is a sharper minimap, 1 is a pixel a cell. When
	 * left out, enough for a picture of about 512 pixels a side (8 on a map of 48 cells, 1 on one of 512)
	 */
	resolution?: number
	/** Whether the picture is smoothed as it is scaled onto the minimap. Yes when left out; no for a look of pixels */
	smooth?: boolean
	/**
	 * The minimap's width and height, in the HUD's pixels (of 1600 by 900): 212 when left out. What sits beside it
	 * (`HudPlaces.minimapWidth`) moves with it, unless the game placed that itself
	 */
	size?: number
	/** How each entity in view shows, decided as the dots are drawn (`dotsEvery`): a flag carrier, an objective that blinks */
	entity?: (entity: EntityView) => MinimapDot | undefined
	/** Whether the picture of the ground is drawn under the dots: yes when left out; no for the dots on a dark field @beta */
	terrain?: boolean
	/**
	 * The whole map, with what is beyond its bounds of play darkened and a line round them; only the bounds (`GameMap.bounds`)
	 * when left out, filling the minimap: the land past them is scenery, never played on @beta
	 */
	whole?: boolean
	/**
	 * The dots by side instead of by player: the player's own, their allies', their enemies' (as the classic RTS
	 * button has it: green, yellow, red), or in the colours the game gives. By player when left out. A dot the game colours
	 * (`entity`) keeps its colour @beta
	 */
	allyColors?: boolean | { own?: string; ally?: string; enemy?: string }
	/**
	 * Seconds between two drawings of the entities' dots: 0.1 (ten a second, as the genre's minimaps go) when left out,
	 * 0 for every frame. The view and the pings are drawn as they move whatever this says
	 */
	dotsEvery?: number
	/**
	 * Draws something of the game's own, over the fog and the dots: a lane, a zone, an objective. `toMap` puts a point
	 * of the world on the map's canvas, in its pixels
	 */
	draw?: (context: CanvasRenderingContext2D, toMap: (x: number, z: number) => { x: number; y: number }, client: GameClientApi) => void
}

/**
 * A ping on the minimap (`client.minimapPing`)
 *
 * @beta
 */
export interface MapPing {
	/** The ping's x position in cells */
	x: number
	/** The ping's z position in cells */
	z: number
	/** CSS colour of the ping */
	color: string
	/** When it was made, `performance.now()` */
	at: number
	/** Seconds it lasts: 3 when left out (a ping's own, `PingDef.seconds`) */
	seconds?: number
}

/** Whether the view's outline is where it was */
function sameCorners(a: readonly Vec2[], b: readonly Vec2[]): boolean {
	if (a.length !== b.length) return false
	for (let i = 0; i < a.length; i++) if (a[i].x !== b[i].x || a[i].z !== b[i].z) return false
	return true
}

/** The land as the world draws it now, for the minimap to draw it alike: nothing where a client has none of it */
interface MinimapLand {
	readonly fogDrawn?: FogDrawn
	readonly witherDrawn?: WitherDrawn
}

/** What the minimap uses of its client: what a game's `draw` is given, the pings on it and the view's corners */
type MinimapHost = GameClientApi & Pick<GameClient, 'mapPings' | 'viewCorners' | 'inputLocked'> & MinimapLand

/**
 * Overview of the whole map: terrain, fog, everything the player can see and the
 * part of the world the camera is looking at. Clicking it moves the camera, right-clicking sends units.
 */
export class Minimap {
	private readonly context: CanvasRenderingContext2D
	private terrain: HTMLCanvasElement
	/** The resolution the picture of the ground was drawn at: drawn again when the game asks for another */
	private resolution: number
	/** The parts of the ground reshaped since the picture was last painted (`World.reshapeGround`), in cells */
	private reshaped: CellRect[] = []
	private readonly fog: HTMLCanvasElement
	private readonly fogContext: CanvasRenderingContext2D
	private fogImage: ImageData
	private fogVersion = -1
	/** The fog with its shroud as last written (`FogDrawn.moved`), 0 where there was none */
	private shrouded = 0
	/** The ground as it lies on the minimap: scaled once, again only when the minimap's size or the part shown changes */
	private readonly ground: HTMLCanvasElement
	private readonly groundContext: CanvasRenderingContext2D
	/** The fog as it lies on the minimap: scaled again only when a cell of it changed */
	private readonly fogShown: HTMLCanvasElement
	private readonly fogShownContext: CanvasRenderingContext2D
	/** All that lies under the view: the ground, the dots, the fog, the camps. Put together when one of them changed */
	private readonly under: HTMLCanvasElement
	private readonly underContext: CanvasRenderingContext2D
	/** The land that has died, a pixel a cell, where the game has such: as last painted (`WitherDrawn.moved`), and when */
	private wither?: { picture: HTMLCanvasElement; image: ImageData; moved: number; at: number }
	/** What the pictures above were laid for: anything else lays them again */
	private laid = ''
	/** The camps still shown when last put together */
	private campsLaid = -1
	/** Whether the fog's picture is clear for a fog lifted: written once, not again until the fog comes back */
	private fogClear = false
	/** The entities' dots, drawn on their own every `dotsEvery` and laid over the ground each frame */
	private readonly dots: HTMLCanvasElement
	private readonly dotsContext: CanvasRenderingContext2D
	private dotsAt = -Infinity
	private size = 0
	/** How wide it is on the page, told as it changes: asked every frame, the browser lays the page out there and then */
	private wide?: number
	private dragging = false
	private readonly disposers: (() => void)[] = []
	/** The view's outline as last painted, and whether more than it was (what moves by itself): nothing changed, nothing is painted */
	private viewPainted: readonly Vec2[] = []
	private lively = false
	/** The point of the world the pointer is over on the map, while it is over it */
	hover: Vec2 | null = null

	constructor(
		private readonly client: MinimapHost,
		private readonly canvas: HTMLCanvasElement
	) {
		this.context = canvas.getContext('2d')!
		const { width, depth } = client.session.terrain

		this.resolution = this.resolutionAsked()
		this.terrain = this.drawTerrain(this.resolution)
		// a pixel a cell: its soft edge is the browser's smoothing as it is drawn over the map
		this.fog = document.createElement('canvas')
		this.fog.width = width
		this.fog.height = depth
		this.fogContext = this.fog.getContext('2d')!
		this.fogImage = this.fogContext.createImageData(width, depth)
		this.dots = document.createElement('canvas')
		this.dotsContext = this.dots.getContext('2d')!
		this.ground = document.createElement('canvas')
		this.groundContext = this.ground.getContext('2d')!
		this.fogShown = document.createElement('canvas')
		this.fogShownContext = this.fogShown.getContext('2d')!
		this.under = document.createElement('canvas')
		this.underContext = this.under.getContext('2d')!

		this.listen('pointerdown', (e) => this.onPointerDown(e))
		this.listen('pointerleave', () => (this.hover = null))
		this.listen('pointermove', (e) => {
			this.hover = this.toWorld(e)
			// the hands taken off while it was dragged: the view is the cinematic's now
			if (this.dragging && this.client.inputLocked) this.endDrag(e)
			if (this.dragging) this.client.camera.lookAt(this.toWorld(e))
		})
		this.listen('pointerup', (e) => this.endDrag(e))
		this.listen('pointercancel', (e) => this.endDrag(e))
		this.listen('contextmenu', (e) => e.preventDefault())
		if (typeof ResizeObserver !== 'undefined') {
			const sized = new ResizeObserver(() => (this.wide = canvas.clientWidth))
			sized.observe(canvas)
			this.disposers.push(() => sized.disconnect())
		}
	}

	private listen<K extends keyof HTMLElementEventMap>(type: K, handler: (event: HTMLElementEventMap[K]) => void): void {
		this.canvas.addEventListener(type, handler)
		this.disposers.push(() => this.canvas.removeEventListener(type, handler))
	}

	/** What the game says of the minimap now: its view's, as changed while the game runs (`client.hud.setMinimap`) */
	private look(): MinimapLook {
		return this.client.hud.minimap()
	}

	/** The resolution the game asks for, whole pixels a cell, or the client's own for the map's size */
	private resolutionAsked(): number {
		const { width, depth } = this.client.session.terrain
		const asked = this.look().resolution
		return asked && asked >= 1 ? Math.round(asked) : minimapResolution(width, depth)
	}

	/**
	 * The picture of the ground, `resolution` pixels a cell: each pixel the colour of its cell, lit from the top left by
	 * the slope where it is, so that hills read as hills and, with more than a pixel a cell, their sides are smooth
	 */
	private drawTerrain(resolution: number): HTMLCanvasElement {
		const { width, depth } = this.client.session.terrain
		const canvas = document.createElement('canvas')
		canvas.width = width * resolution
		canvas.height = depth * resolution
		this.paintTerrain(canvas, resolution, { x: 0, z: 0, width, depth })
		return canvas
	}

	/** The part of the picture of the ground over these cells, as the ground is now */
	private paintTerrain(canvas: HTMLCanvasElement, resolution: number, area: CellRect): void {
		const { session } = this.client
		const { terrain } = session
		const colors = tileColors(
			session.registry,
			layMapTiles(this.client.view.ground?.tiles, session.environment),
			playTileset(session.registry.tileIds, session.environment)
		)
		// the ground as every picture of a map draws it, with relief: hills read as hills
		const picture = groundPicture(terrain, colors, {
			resolution,
			relief: true,
			area,
			ground: this.client.view.ground?.colors,
			water: session.environment?.water
		})
		const image = new ImageData(new Uint8ClampedArray(picture.pixels), picture.width, picture.height)
		// the far side of the map is at the top
		canvas.getContext('2d')!.putImageData(image, area.x * resolution, (terrain.depth - area.z - area.depth) * resolution)
	}

	/** This part of the ground was reshaped: painted again with the next drawing */
	groundChanged(area: CellRect): void {
		this.reshaped.push(area)
	}

	/** Paints the parts of the ground reshaped since again, a cell wider: the light on a cell is by the slope to the next */
	private repaintReshaped(): void {
		const { width, depth } = this.client.session.terrain
		for (const part of this.reshaped) {
			const [x, z] = [Math.max(part.x - 1, 0), Math.max(part.z - 1, 0)]
			const [right, far] = [Math.min(part.x + part.width + 1, width), Math.min(part.z + part.depth + 1, depth)]
			this.paintTerrain(this.terrain, this.resolution, { x, z, width: right - x, depth: far - z })
		}
		this.reshaped = []
		this.laid = ''
	}

	/**
	 * The fog's picture, a pixel a cell: drawn over the map with smoothing, each pixel of the map is between the four
	 * cells nearest it, so the edge of what is seen is soft, as it is on the ground. Looked at as the fog's version moves
	 * (a third of the ticks), written only where a cell changed; with the fog lifted, cleared once. Whether it changed
	 */
	private updateFog(due: boolean): boolean {
		const fog = this.client.session.fog()
		const drawn = fog.revealed ? undefined : this.client.fogDrawn
		if (drawn) return due && this.updateShroud(drawn, fog.width, fog.depth)
		if (this.shrouded) {
			// (without it from now on: all of it again)
			this.shrouded = 0
			this.fogVersion = -1
			this.fogImage.data.fill(0)
		}
		if (this.fogVersion === fog.version) return false
		this.fogVersion = fog.version
		if (fog.revealed && this.fogClear) return false
		const { width, depth, visible, explored } = fog
		if (this.fog.width !== width || this.fog.height !== depth) {
			this.fog.width = width
			this.fog.height = depth
			this.fogImage = this.fogContext.createImageData(width, depth)
		}
		const { data } = this.fogImage
		// as the rules keep what was seen (`FogSettings`): explored as black as never seen where nothing is kept, never seen as dim with a dim mask
		const rules = this.client.session.registry.settings.fog
		const exploredShade = rules?.explored === 'nothing' ? 255 : 140
		const unexploredShade = rules?.mask === 'dim' ? 140 : 255
		// the rows of the picture that changed, from the first to the last
		let first = depth
		let last = -1
		for (let z = 0; z < depth; z++) {
			const row = depth - 1 - z
			const pixels = row * width
			const cells = z * width
			for (let x = 0; x < width; x++) {
				const alpha = fog.revealed || visible[cells + x] ? 0 : explored[cells + x] ? exploredShade : unexploredShade
				const at = (pixels + x) * 4 + 3
				if (data[at] === alpha) continue
				data[at] = alpha
				if (row < first) first = row
				if (row > last) last = row
			}
		}
		this.fogClear = fog.revealed
		if (last < 0) return false
		this.fogContext.putImageData(this.fogImage, 0, 0, 0, first, width, last - first + 1)
		return true
	}

	/**
	 * The fog with its shroud, as the world draws it (`FogDrawn`): the same soft edges, opening and closing at the same
	 * pace, the same dark. As often as the dots; whether it changed
	 */
	private updateShroud(drawn: FogDrawn, width: number, depth: number): boolean {
		if (this.shrouded === drawn.moved || drawn.bytes.length !== width * depth) return false
		this.shrouded = drawn.moved
		this.fogClear = false
		if (this.fog.width !== width || this.fog.height !== depth) {
			this.fog.width = width
			this.fog.height = depth
			this.fogImage = this.fogContext.createImageData(width, depth)
		}
		const { data } = this.fogImage
		const { bytes, explored, unexplored } = drawn
		for (let z = 0, cell = 0; z < depth; z++) {
			let at = (depth - 1 - z) * width * 4
			for (let x = 0; x < width; x++, cell++, at += 4) {
				const bright = bytes[cell] / 255
				// how much of it was never seen, and what of the rest is not seen now
				const never = Math.min(Math.max((explored - bright) / Math.max(explored - unexplored, 0.01), 0), 1)
				const past = Math.min((1 - bright) / Math.max(1 - explored, 0.01), 1)
				data[at + 3] = Math.max(never, past * (1 - explored)) * 255
			}
		}
		this.fogContext.putImageData(this.fogImage, 0, 0)
		return true
	}

	// ---- input

	/** Point of the world under a pointer event: on the map, the bars beside a map longer one way than the other at its edge */
	private toWorld(e: PointerEvent): Vec2 {
		const bounds = this.canvas.getBoundingClientRect()
		const shown = this.placement(bounds.width)
		const x = Math.min(Math.max(shown.x + (e.clientX - bounds.left - shown.left) / shown.scale, shown.x), shown.x + shown.width)
		const z = Math.min(Math.max(shown.z + shown.depth - (e.clientY - bounds.top - shown.top) / shown.scale, shown.z), shown.z + shown.depth)
		return { x, z }
	}

	/** Where the part of the map shown is on the minimap, `size` pixels a side: its bounds, or all of it (`MinimapLook.whole`) */
	private placement(size: number): MinimapPlacement {
		return minimapPlacement(size, this.client.session.terrain, this.look().whole)
	}

	private onPointerDown(e: PointerEvent): void {
		const { controller, camera, keys } = this.client
		const point = this.toWorld(e)
		e.preventDefault()
		// the player's hands are off (`lockInput`: a cinematic, one that keeps the HUD or the minimap on the screen, a
		// tutorial): no order, no ping and no look from the minimap either, as from the map itself
		if (this.client.inputLocked) return
		// the buttons as on the map itself: each is an action, on the player's own button where they chose one
		if (keys.is('order', e)) {
			if (!controller.cancel()) controller.smart(point, undefined, e.shiftKey)
			return
		}
		// a ping for the allies
		if (keys.is('ping', e)) {
			this.client.pings.quick(point)
			return
		}
		if (!keys.is('select', e)) return
		if (controller.mode.kind === 'ability') {
			controller.confirmAbility(point, undefined, e.shiftKey)
			return
		}
		if (controller.mode.kind === 'target') {
			controller.confirmTarget(point, undefined, e.shiftKey)
			return
		}
		this.dragging = true
		capturePointer(this.canvas, e.pointerId)
		camera.lookAt(point)
	}

	private endDrag(e: PointerEvent): void {
		if (!this.dragging) return
		this.dragging = false
		if (this.canvas.hasPointerCapture(e.pointerId)) this.canvas.releasePointerCapture(e.pointerId)
	}

	// ---- drawing

	/**
	 * Paints what changed: the ground once and where it was reshaped, the fog when a cell of it changed, the dots every `dotsEvery`, each kept on
	 * a picture of its own and put together under the view when one of them changed. On a frame where that did not
	 * happen and the view stands the canvas is left as it is, unless something of the game's or a ping or a route is
	 * drawn over it. The game's layers on the ground or with the units are put together with the dots, as often as they are
	 */
	draw(routes: RouteLine[] = []): void {
		const { canvas, context: c, client } = this

		const size = Math.round((this.wide ?? canvas.clientWidth) * (window.devicePixelRatio || 1))
		if (size === 0) return
		if (size !== this.size) {
			this.size = size
			canvas.width = canvas.height = size
		}

		const look = this.look()
		// the picture of the ground again, where the game asked for another resolution since
		const resolution = this.resolutionAsked()
		if (resolution !== this.resolution) {
			this.resolution = resolution
			this.terrain = this.drawTerrain(resolution)
			this.reshaped = []
			this.laid = ''
		}
		if (this.reshaped.length) this.repaintReshaped()
		const shown = this.placement(size)
		const smoothed = look.smooth !== false
		const laid = `${size} ${resolution} ${look.terrain !== false} ${smoothed} ${shown.x} ${shown.z} ${shown.width} ${shown.depth}`
		const relaid = laid !== this.laid
		if (relaid) {
			this.laid = laid
			this.layGround(size, look, shown)
		}

		const now = performance.now()
		const every = (look.dotsEvery ?? 0.1) * 1000
		const dots = relaid || now - this.dotsAt >= every || this.dots.width !== size
		if (dots) {
			this.dotsAt = now
			this.drawDots(size, look)
		}
		const witherChanged = this.updateWither(now)
		const fogChanged = this.updateFog(dots)
		if (relaid || fogChanged) this.layFog(size, shown)

		let camps = 0
		for (const camp of client.session.camps()) if (!camp.cleared) camps++
		const { layers } = look
		const composed = relaid || dots || fogChanged || witherChanged || camps !== this.campsLaid
		if (composed) {
			this.campsLaid = camps
			this.compose(size, look, shown, now)
		}

		const corners = client.viewCorners()
		const over = (layers?.length ?? 0) > 0 || !!look.draw || client.mapPings.length > 0 || routes.length > 0
		// (`lively`: a frame more after what moved by itself ended, to take the last of it away)
		if (!composed && !over && !this.lively && sameCorners(corners, this.viewPainted)) return
		this.lively = over
		this.viewPainted = corners

		c.imageSmoothingEnabled = smoothed
		c.imageSmoothingQuality = 'high'
		c.drawImage(this.under, 0, 0)
		// what is drawn on it kept to the part shown: a ping or the view past the bounds is not drawn beside them
		const { scale, left, top, width, depth } = shown
		c.save()
		c.beginPath()
		c.rect(left, top, width * scale, depth * scale)
		c.clip()
		this.drawOver(size, look, routes, now, corners)
		c.restore()
	}

	/** The picture of dead land (`WitherLook.map`), painted again twice a second while the land dies. Whether it changed */
	private updateWither(now: number): boolean {
		const drawn = this.client.witherDrawn
		if (!drawn) return false
		const { width, depth } = this.client.session.terrain
		if (!this.wither) {
			const picture = document.createElement('canvas')
			picture.width = width
			picture.height = depth
			this.wither = { picture, image: new ImageData(width, depth), moved: 0, at: -Infinity }
		}
		const { wither } = this
		if (wither.moved === drawn.moved || now - wither.at < WITHER_EVERY) return false
		wither.moved = drawn.moved
		wither.at = now
		paintWither(drawn, width, depth, wither.image.data)
		wither.picture.getContext('2d')!.putImageData(wither.image, 0, 0)
		return true
	}

	/** The ground on its picture at the minimap's size, or a dark field where the game or the player left it out; dark beside a map longer one way (RV28) */
	private layGround(size: number, look: MinimapLook, shown: MinimapPlacement): void {
		const { ground, groundContext: c } = this
		ground.width = ground.height = size
		c.imageSmoothingEnabled = look.smooth !== false
		c.imageSmoothingQuality = 'high'
		if (look.terrain === false || shown.width !== shown.depth) {
			c.fillStyle = NO_GROUND
			c.fillRect(0, 0, size, size)
		}
		if (look.terrain !== false) this.part(c, this.terrain, shown)
	}

	/** The fog on its picture at the minimap's size: soft, whatever the ground is, as a pixel of it is a cell */
	private layFog(size: number, shown: MinimapPlacement): void {
		const { fogShown, fogShownContext: c } = this
		if (fogShown.width !== size) fogShown.width = fogShown.height = size
		else c.clearRect(0, 0, size, size)
		c.imageSmoothingEnabled = true
		c.imageSmoothingQuality = 'high'
		this.part(c, this.fog, shown)
	}

	/** Of a picture of the whole map (the ground's, the fog's), the part shown */
	private part(c: CanvasRenderingContext2D, picture: HTMLCanvasElement, shown: MinimapPlacement): void {
		const { scale, left, top, width, depth } = shown
		const per = picture.width / this.client.session.terrain.width
		const far = this.client.session.terrain.depth - shown.z - depth
		c.drawImage(picture, shown.x * per, far * per, width * per, depth * per, left, top, width * scale, depth * scale)
	}

	/** All that lies under the view, in its order: the ground, the game's on it, the dots, the game's with them, the fog, the bounds, the camps */
	private compose(size: number, look: MinimapLook, shown: MinimapPlacement, now: number): void {
		const { under, underContext: c } = this
		if (under.width !== size) under.width = under.height = size
		c.imageSmoothingEnabled = look.smooth !== false
		c.imageSmoothingQuality = 'high'
		c.drawImage(this.ground, 0, 0)
		if (this.wither && look.terrain !== false) this.part(c, this.wither.picture, shown)
		const frame = look.layers ? this.frameOf(size, now) : undefined
		this.drawLayers(c, look, 'ground', frame)
		// what is drawn on it kept to the part shown: a dot past the bounds is not drawn beside them
		const { scale, left, top, width, depth } = shown
		c.save()
		c.beginPath()
		c.rect(left, top, width * scale, depth * scale)
		c.clip()
		c.drawImage(this.dots, 0, 0)
		this.drawLayers(c, look, 'units', frame)
		c.drawImage(this.fogShown, 0, 0)
		if (look.whole) this.drawBounds(left, top, scale)
		this.drawCamps(size)
		c.restore()
	}

	/**
	 * The part of the map play happens in (`GameMap.bounds`), where it is not all of it: what is beyond darkened, as the
	 * ground is on the screen, and a thin line round the rest
	 */
	private drawBounds(left: number, top: number, scale: number): void {
		const { terrain } = this.client.session
		const { bounds, width, depth } = terrain
		if (!bounds) return
		const c = this.underContext
		const [x, y, w, h] = [left + bounds.x * scale, top + (depth - bounds.z - bounds.depth) * scale, bounds.width * scale, bounds.depth * scale]
		c.beginPath()
		c.rect(left, top, width * scale, depth * scale)
		c.rect(x, y, w, h)
		c.fillStyle = BEYOND
		c.fill('evenodd')
		c.lineWidth = 1
		c.strokeStyle = BOUNDS_LINE
		c.strokeRect(x, y, w, h)
	}

	/** What the game's layers are given this time: the size, the map's transform, the client, the time */
	private frameOf(size: number, now: number): MinimapFrame {
		const { scale, toX, toY } = this.placement(size)
		return { size, toMap: (x, z) => ({ x: toX(x), y: toY(z) }), scale: { x: scale, y: scale }, client: this.client, now }
	}

	/** The game's layers of one place, in their order, each with the context as it was before it */
	private drawLayers(c: CanvasRenderingContext2D, look: MinimapLook, at: NonNullable<MinimapLayer['at']>, frame: MinimapFrame | undefined): void {
		if (!look.layers || !frame) return
		for (const layer of look.layers) {
			if ((layer.at ?? 'over') !== at) continue
			c.save()
			layer.draw(c, frame)
			c.restore()
		}
	}

	/** The entities' dots, on their own canvas: structures first, so units standing next to them stay visible */
	private drawDots(size: number, look: MinimapLook): void {
		const { client, dots, dotsContext: c } = this
		const { state } = client
		if (dots.width !== size) dots.width = dots.height = size
		else c.clearRect(0, 0, size, size)
		const { scale, toX: px, toY: pz } = this.placement(size)
		const selected = new Set(client.controller.selection)
		const unitSize = Math.max(size / 64, 3)
		// by side, where the game or the player asks (`allyColors`)
		const sides = look.allyColors ? { ...SIDE_COLORS, ...(look.allyColors === true ? {} : look.allyColors) } : undefined
		// structures first, so units standing next to them stay visible
		for (const structures of [true, false]) {
			for (const entity of state.entities.values()) {
				if (entity.hidden || entity.isStructure !== structures) continue
				const dot = look?.entity?.(entity)
				if (dot?.hidden) continue
				const own = state.isMine(entity)
				c.fillStyle =
					own && selected.has(entity.id)
						? SELECTED
						: (dot?.color ??
							(entity.isResource
								? (this.client.view.hud?.resources?.[entity.def.resource?.id ?? '']?.color ?? RESOURCE)
								: sides
									? own
										? sides.own
										: state.player(entity.owner).relation === 'ally'
											? sides.ally
											: state.player(entity.owner).relation === 'enemy'
												? sides.enemy
												: css(state.player(entity.owner).color)
									: css(state.player(entity.owner).color)))
				const least = Math.max(dot?.size ?? 0, unitSize)
				// by side, where the player asks for it (`sideMarks`): the shape says whose, not the colour
				const relation = client.sideMarks && !entity.isResource ? state.player(entity.owner).relation : 'neutral'
				if (relation !== 'neutral') {
					markPath(c, relation, px(entity.pos.x), pz(entity.pos.z), structures ? least * 0.9 : least * 0.7)
					c.fill()
					c.lineWidth = 1
					c.strokeStyle = 'rgba(0, 0, 0, 0.8)'
					c.stroke()
				} else if (structures) {
					const { hw, hd } = entity.rect
					const w = Math.max(hw * 2 * scale, least)
					const d = Math.max(hd * 2 * scale, least)
					c.fillRect(px(entity.pos.x) - w / 2, pz(entity.pos.z) - d / 2, w, d)
				} else {
					c.fillRect(px(entity.pos.x) - least / 2, pz(entity.pos.z) - least / 2, least, least)
				}
			}
		}
	}

	/** The camps: part of the map, they show through the fog (not through its shroud), until they are known to be empty */
	private drawCamps(size: number): void {
		const { client, underContext: c } = this
		const { toX: px, toY: pz } = this.placement(size)
		// (a shroud hides what was never seen, the camps too)
		const fog = client.fogDrawn && client.session.fog()
		for (const camp of client.session.camps()) {
			if (camp.cleared || (fog && !fog.explored[Math.floor(camp.z) * fog.width + Math.floor(camp.x)])) continue
			c.beginPath()
			c.arc(px(camp.x), pz(camp.z), Math.max(size / 55, 3), 0, Math.PI * 2)
			c.fillStyle = camp.level <= 3 ? '#57d94f' : camp.level <= 7 ? '#f0a531' : '#e2412f'
			c.fill()
			c.lineWidth = 1
			c.strokeStyle = '#000'
			c.stroke()
		}
	}

	/** What is drawn over all that as it moves: the game's own, the pings, routes, the view */
	private drawOver(size: number, look: MinimapLook, routes: RouteLine[], now: number, corners: readonly Vec2[]): void {
		const { client, context: c } = this
		const { toX: px, toY: pz } = this.placement(size)

		// what the game draws of its own: its layers over the fog, then what it draws in one go
		this.drawLayers(c, look, 'over', look.layers ? this.frameOf(size, now) : undefined)
		if (look?.draw) {
			c.save()
			look.draw(c, (x, z) => ({ x: px(x), y: pz(z) }), client)
			c.restore()
		}

		// pings: rings that grow and fade
		const { mapPings } = client
		for (let i = mapPings.length - 1; i >= 0; i--) {
			const ping = mapPings[i]
			const t = (now - ping.at) / 1000 / (ping.seconds ?? PING_TIME)
			if (t >= 1) {
				mapPings.splice(i, 1)
				continue
			}
			c.beginPath()
			c.arc(px(ping.x), pz(ping.z), size / 40 + ((t * 3) % 1) * (size / 14), 0, Math.PI * 2)
			c.globalAlpha = 1 - t
			c.lineWidth = Math.max(size / 120, 2)
			c.strokeStyle = ping.color
			c.stroke()
			c.globalAlpha = 1
		}

		c.lineWidth = Math.max(size / 140, 1.5)
		c.lineJoin = 'round'
		for (const route of routes) {
			c.beginPath()
			route.points.forEach((point, i) => (i === 0 ? c.moveTo(px(point.x), pz(point.z)) : c.lineTo(px(point.x), pz(point.z))))
			c.strokeStyle = route.color
			c.stroke()
		}

		c.beginPath()
		corners.forEach((corner, i) => (i === 0 ? c.moveTo(px(corner.x), pz(corner.z)) : c.lineTo(px(corner.x), pz(corner.z))))
		c.closePath()
		c.lineWidth = Math.max(size / 170, 1)
		c.strokeStyle = 'rgba(255, 255, 255, 0.9)'
		c.stroke()
	}

	dispose(): void {
		for (const dispose of this.disposers) dispose()
	}
}
