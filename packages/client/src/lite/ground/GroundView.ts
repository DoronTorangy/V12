/**
 * The ground, drawn from a terrain on `@v12-engine/render`, and redrawn whenever the terrain changes: the client's
 * `TerrainView` (its public surface, member for member) without Babylon. One mesh for the whole map, a vertex a corner
 * of the grid; the walls of cliffs shaped finer than the grid a mesh a part of the map, with their rocks as batches of
 * copies; the water a mesh a part that has some (`water.ts`). All of it drawn by two kinds of material (`shaders.ts`).
 *
 * The renderer makes a texture in a promise, so what touches the card goes down one line of work (`run`): each step
 * after the ones asked before it, between frames. A change asked of the view is drawn a moment after it is asked, in
 * the order it was asked; what only reads (the colours, the rings) answers at once.
 *
 * The waterfalls are a view of their own it makes and tells (`waterfalls`: `lite/water`, drawn after the water).
 * Not here yet, and where each plugs in: the mist, the lamps' light and the prepass outputs (TODOs in `shaders.ts`).
 */
import { errorFields, type Logger, Rng, type Terrain } from '@v12-engine/engine'
import { type Batch, boxOf, type Geometry, type Renderer, sphereOf } from '@v12-engine/render'
import type { CellGroundColors } from '#client/client/cellLayerViews'
import { type CliffStyleDef, rockShape } from '#client/client/cliffStyles'
import {
	CLIFF_LOOKS_LAYER,
	type CliffRock,
	type CliffRocks,
	type CliffShape,
	type CliffSlots,
	cliffPieces,
	cliffRocks,
	cliffShapeOf,
	cliffShapeOver
} from '#client/client/groundCliffShape'
import { cliffTop } from '#client/client/groundCliffs'
import { DRY_HEIGHT, type GroundColoring, groundColorOf } from '#client/client/groundColors'
import type { GroundRing } from '#client/client/groundMaterial'
import type { GroundWorks } from '#client/client/groundWorks'
import { clientLog } from '#client/client/log'
import type { WaterLook } from '#client/client/maps/looks'
import type { Rgb } from '#client/client/render/kit'
import type { GroundRingsApi } from '#client/client/render/services'
import type { GroundLooks, GroundPatch } from '#client/client/groundLooks'
import type { ShoreField } from '#client/client/waterField'
import { BED, GroundBuffers, groundTriangles } from './buffers'
import { layLayers } from './layers'
import { paintedLooks, tilesIn } from './painted'
import { GroundPaints, type GroundPaintSurface } from './paint'
import { GROUND_FLOATS, GROUND_RINGS_MAX } from './shaders'
import { GroundTiles } from './tiles'
import { GroundWater } from './water'
import { WaterfallView } from '../water'

/** How many cells across a part of the map is whose walls of cliffs shaped are one mesh (`updateCliffs`) */
const CLIFF_CHUNK = 32
const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]

/** Something of the ground drawn: its geometry, which variant of the ground's kind draws it, where its copies are */
interface Drawn {
	geometry: Geometry
	flags: '' | 'cliff' | 'rock'
	matrices: Float32Array
	/** What a rock's copy carries: its `groundCliff` and its colour */
	extra?: Float32Array
	batch?: Batch
}

/**
 * The ground of a terrain on this renderer, redrawn as the terrain changes: the client's `TerrainView` member for
 * member, its cliffs, rocks, water and waterfalls
 *
 * @beta
 */
export class GroundView {
	private buffers: GroundBuffers
	/** The tiles drawn with textures: what the ground's kind of material reads */
	private readonly tiles: GroundTiles
	/** The paints laid into the ground by the parts of the game's layers of cells (`groundPaint`) @internal */
	readonly paint: GroundPaintSurface
	private readonly paints: GroundPaints
	private readonly water: GroundWater
	/** The waterfalls: found where the water spills over, and those placed by hand (`waterfalls.setPlaced`) */
	readonly waterfalls: WaterfallView
	/** The ground's own mesh as it is drawn: none until its textures are there */
	private ground: Drawn | undefined
	/** Which textures the ground's batches were made to bind (`GroundTiles.drawnWith`): made again with others */
	private drawnWith = ''
	/** The circles laid on the ground as it is drawn, by name (`GroundRingsApi`): the first `GROUND_RINGS_MAX` drawn */
	readonly rings: GroundRingsApi = {
		set: (name, ring) => {
			const had = this.ringsByName.has(name)
			if (!ring) {
				if (!had) return false
				this.ringsByName.delete(name)
			} else {
				// a new one only where there is room for it
				if (!had && this.ringsByName.size >= GROUND_RINGS_MAX) return false
				this.ringsByName.set(name, ring)
			}
			this.tiles.setRings(this.ringsByName.values())
			return !!ring
		}
	}
	private readonly ringsByName = new Map<string, GroundRing>()
	/** Which of the pictures of the looks painted on walls each look's is, from 1, by its id (`GroundLooks.lookWalls`) */
	private lookWallOf = new Map<number, number>()
	/** The walls' cells as the shader reads them: their bits, and high which look's picture is painted there */
	private wallCells: Uint8Array<ArrayBuffer> | null = null
	/** The colour of each tile, by its index in the paint */
	private colors: readonly Rgb[] = []
	/** Goes up with every change of looks: textures that load late are dropped when they were for older looks */
	private looksVersion = 0
	/** How the walls of cliffs are shaped (`GroundLooks.cliffShape`): none, the grid's */
	private cliffShape: CliffShape | undefined
	/** The walls of cliffs as their meshes were last made (`cliffCells`) */
	private cliffWalls: Uint8Array | null = null
	/** The walls of cliffs shaped and their rocks, by the number of their part of the map (`CLIFF_CHUNK` cells across) */
	private readonly cliffParts = new Map<number, Drawn[]>()
	/** The shapes of rock the walls' rocks are copies of (`CliffShape.rocks`), made once for what makes them (`key`) */
	private readonly rockShapes = new Map<string, Geometry[]>()
	/** The game's own styles of cliffs (`GroundLooks.cliffStyles`) */
	private cliffStyles: Readonly<Record<string, CliffStyleDef>> | undefined
	/**
	 * The walls' own shapes (`GroundLooks.cliffLooks`), each over the ground's: the first the ground's, then one for each
	 * that is painted (by its value) and for each tile that has one (by its index). None where there are none
	 */
	private cliffSlots: { shapes: (CliffShape | undefined)[]; painted: Map<number, number>; tiles: number[] } | null = null
	/** How the game colours its unpainted ground, as its looks last said */
	private natural: GroundColoring | undefined
	private groundColorsOf?: { version: number; colors: CellGroundColors }
	/** The steps asked of the card, one after another */
	private line: Promise<void> = Promise.resolve()
	/** What runs once before the next frame is drawn (`LayerSurface.beforeFrame`) */
	private readonly beforeFrame = new Set<() => void>()
	private readonly offFrame: () => void
	private disposed = false
	/** The tiles whose textures are loaded, where not all of the looks' are (`GameView.ground.load`): more join as they are painted */
	private readonly loaded: Set<number> | undefined
	/** The looks as they were given, all of them */
	private looks: GroundLooks
	/** Every texture of the looks laid last, once drawn (`texturesReady`) */
	private layersReady: Promise<void> = Promise.resolve()
	/** Where it says what went wrong: the log of the game it is part of, once that has taken it */
	log: Logger = clientLog

	/**
	 * @param looks of the tiles of the game, by their index in the paint (see `groundLooks`): their textures, and their colours
	 * @param works where the ground's textures made in code are made and kept: its app's (`ClientRuntime.ground`)
	 * @param load the tiles, by their index in the paint, whose textures are loaded beside the ones the terrain is painted with; every tile's when left out
	 */
	constructor(
		private readonly renderer: Renderer,
		private readonly terrain: Terrain,
		looks: GroundLooks = { colors: [], textures: [] },
		private readonly works: GroundWorks,
		load?: readonly number[]
	) {
		this.looks = looks
		this.loaded = load && tilesIn(terrain.tiles, 0, terrain.tiles.length, new Set(load))
		this.buffers = this.build()
		// (the paints' uniforms are part of the ground's block: one array, handed to both)
		const uniforms = new Float32Array(GROUND_FLOATS)
		this.paints = new GroundPaints(
			renderer,
			terrain,
			uniforms,
			(step) => this.run(step),
			(text) => this.log.warn('ground', text)
		)
		this.tiles = new GroundTiles(renderer, terrain, this.paints, uniforms)
		this.paints.changed = () => this.tiles.touch()
		// a paint laid may have made the masks' texture again: what binds the old one is drawn again
		this.paints.remade = () => this.redraw()
		this.paint = this.paints
		this.water = new GroundWater(renderer, terrain)
		this.run(async () => {
			await this.paints.make()
			await this.tiles.fit()
			await this.water.fit()
		})
		this.applyLooks(looks)
		this.update()
		this.offFrame = renderer.onFrame(() => {
			if (this.beforeFrame.size) {
				const waiting = [...this.beforeFrame]
				this.beforeFrame.clear()
				for (const each of waiting) each()
			}
			this.tiles.send()
		})
		// the falls found where the water spills over a cliff, and those placed by hand: two blended materials drawn
		// after the water (orders 1 and 2), their highlights lit as the water's
		this.waterfalls = new WaterfallView(renderer, terrain, { light: () => this.water.light })
	}

	/** Runs a step on the card after the ones asked before it; one that fails is said and the line goes on */
	private run(step: () => void | Promise<void>): void {
		this.line = this.line
			.then(() => (this.disposed ? undefined : step()))
			.catch((error) => this.log.error('ground', 'a step of drawing the ground failed', { error: errorFields(error) }))
	}

	/**
	 * Whether the ground darkens what is beyond the bounds of play itself (`GameMap.bounds`): yes, unless the fog of war
	 * draws it (the renderer's `world.beyond`)
	 */
	get darkensBeyond(): boolean {
		return this.tiles.darkensBeyond
	}
	set darkensBeyond(on: boolean) {
		this.tiles.darkensBeyond = on
	}

	/** The colour behind everything, which the water mirrors seen from low over it (the renderer's clear colour) */
	set backdrop(colour: Readonly<Rgb>) {
		this.water.backdrop = colour
	}

	/**
	 * The sun's and the sky's light as the water's highlights take them (Babylon's `light.specular` times its
	 * intensity: white times it unless a game says otherwise). The renderer's sun and sky carry their diffuse light alone
	 */
	get waterLight(): { sun: Rgb; sky: Rgb } {
		return this.water.light
	}

	/** The buffers the ground is worked out in, the size of the terrain */
	private build(): GroundBuffers {
		const { terrain } = this
		const vertexCount = terrain.vertsX * terrain.vertsZ
		const rng = new Rng(3)
		const shades = new Float32Array(vertexCount)
		const jitter = new Float32Array(vertexCount)
		for (let i = 0; i < vertexCount; i++) {
			jitter[i] = (rng.next() - 0.5) * 0.25
			shades[i] = 0.94 + rng.next() * 0.12
		}
		const buffers = new GroundBuffers(terrain, groundTriangles(terrain), shades, jitter)
		// the shader paints, over the ground's own colours
		buffers.paintInVertices = false
		buffers.shaped = !!this.cliffShape
		this.colorWith(buffers)
		return buffers
	}

	/** After the terrain became another size (`Terrain.replace`): the mesh is made again, and all of it drawn */
	rebuild(): void {
		this.run(async () => {
			this.buffers = this.build()
			this.dropGround()
			this.dropCliffs()
			await this.paints.make()
			await this.tiles.fit()
			await this.water.fit()
		})
		this.update()
	}

	/**
	 * The colours of the ground as it is drawn now (`CellGroundColors`): each tile's by its index in the paint, and the
	 * unpainted ground's by its slope and height. What grass takes the colour of the ground under it from
	 */
	groundColors(): CellGroundColors {
		if (this.groundColorsOf?.version !== this.looksVersion)
			this.groundColorsOf = { version: this.looksVersion, colors: { tiles: this.colors, natural: groundColorOf(this.natural) } }
		return this.groundColorsOf.colors
	}

	/** Draws the tiles with other looks: another game's, or the tiles of another map. The whole ground is drawn again */
	setLooks(looks: GroundLooks): void {
		this.looks = looks
		this.applyLooks(looks)
		this.update()
	}

	/** Lays a colour over each cell of the ground, RGBA a cell, or takes it away */
	setOverlay(pixels: Uint8Array | null): void {
		this.run(() => this.tiles.setOverlay(pixels))
	}

	/** Draws lines between the cells of the ground, or not */
	setGrid(on: boolean): void {
		this.tiles.setGrid(on)
	}

	/** Draws the water as the map says it looks (see `WaterLook`): its shading; its mesh where the water's cells changed */
	setWater(look: WaterLook = {}): void {
		this.run(() => this.water.setLook(look))
		this.waterfalls.setLook(look.falls)
	}

	/** Every frame: the water flows */
	frame(dt: number): void {
		this.water.frame(dt)
		this.waterfalls.frame(dt)
	}

	/** Waves on the water where the quality allows them (its effects above low): the client says, as that changes */
	setWaveDetail(allowed: boolean): void {
		this.run(() => this.water.setWaveDetail(allowed))
	}

	/** Whether the water's waves are drawn now: the look has them and the quality allows them */
	get wavesDrawn(): boolean {
		return this.water.wavesOn
	}

	/** The shore's field the waves are drawn from (`bakeShoreField`), as it was last worked out: none while none are drawn @internal */
	get shoreField(): ShoreField | undefined {
		return this.water.shoreField
	}

	/** What is drawn now, counted: the parts of the walls of cliffs with their rocks' batches, and the parts of water */
	get drawn(): { ground: boolean; cliffs: number; water: number } {
		let cliffs = 0
		for (const parts of this.cliffParts.values()) cliffs += parts.length
		return { ground: !!this.ground?.batch, cliffs, water: this.water.parts }
	}

	/**
	 * Settles once every texture of the looks laid last is drawn: those made in a worker, and the files. What a loading
	 * screen can wait for, so the ground does not come in in its colours first
	 */
	get texturesReady(): Promise<void> {
		return this.layersReady.then(() => this.line)
	}

	/** The colours of unpainted ground, as the game's looks say (`GroundLooks.natural`), on the buffers they go into */
	private colorWith(buffers: GroundBuffers): void {
		const coloring = this.natural
		buffers.natural = groundColorOf(coloring)
		buffers.bed = (typeof coloring === 'object' && coloring.bed) || BED
		buffers.dryHeight = (typeof coloring === 'object' && coloring.dryHeight) || DRY_HEIGHT
	}

	/**
	 * The walls' shape and their own (`GroundLooks.cliffShape`, `cliffLooks`): where only some walls have a shape of their
	 * own, the rest are drawn shaped too, smooth
	 */
	private applyCliffLooks(looks: GroundLooks): void {
		const base = looks.cliffShape
		const own = looks.cliffLooks
		const tiles = own?.tiles ?? []
		const painted = Object.entries(own?.painted ?? {})
		const some = tiles.some((shape) => shape !== undefined) || painted.length > 0
		this.cliffShape = base ?? (some ? { roughness: 0 } : undefined)
		if (!some || !this.cliffShape) {
			this.cliffSlots = null
			return
		}
		const shapes: (CliffShape | undefined)[] = [this.cliffShape]
		const slots = { shapes, painted: new Map<number, number>(), tiles: tiles.map(() => 0) }
		// each over the game's and the map's shape as it is: not over the smooth one the walls with none are drawn with
		const over = (shape: CliffShape | false) => shapes.push(shape === false ? undefined : (cliffShapeOver(base, shape) ?? {})) - 1
		for (const [id, shape] of painted) slots.painted.set(Number(id), over(shape))
		tiles.forEach((shape, tile) => {
			if (shape !== undefined) slots.tiles[tile] = over(shape)
		})
		this.cliffSlots = slots
	}

	/**
	 * Which of the walls' own shapes each cell of wall of an area takes (`cliffSlots`): what is painted there, or its top
	 * tile's, or the ground's
	 */
	private slotsIn(area: { x0: number; z0: number; x1: number; z1: number }): CliffSlots | undefined {
		const slots = this.cliffSlots
		if (!slots) return undefined
		const { width, depth, tiles } = this.terrain
		const { walls } = this.buffers
		const painted = this.terrain.cells[CLIFF_LOOKS_LAYER]
		const x0 = Math.max(area.x0 - 3, 0)
		const z0 = Math.max(area.z0 - 3, 0)
		const across = Math.min(area.x1 + 3, width) - x0
		const known = new Int16Array(across * (Math.min(area.z1 + 3, depth) - z0)).fill(-1)
		const of = (c: number): number => {
			const cx = c % width
			const cz = Math.floor(c / width)
			const at = (cz - z0) * across + (cx - x0)
			if (known[at] >= 0) return known[at]
			let slot = 0
			const value = painted?.[c]
			if (value && slots.painted.has(value)) slot = slots.painted.get(value)!
			else if (slots.tiles.length) {
				const top = cliffTop(walls[c])
				const tx = Math.min(Math.max(cx + top.x, 0), width - 1)
				const tz = Math.min(Math.max(cz + top.z, 0), depth - 1)
				slot = slots.tiles[tiles[tz * width + tx]] ?? 0
			}
			return (known[at] = slot)
		}
		return { shapes: slots.shapes, of }
	}

	/** The looks taken: the colours and the walls' shapes at once, the layers of textures as they come (`layLayers`) */
	private applyLooks(looks: GroundLooks): void {
		const version = ++this.looksVersion
		this.natural = looks.natural
		this.applyCliffLooks(looks)
		this.cliffStyles = looks.cliffStyles
		this.buffers.shaped = !!this.cliffShape
		this.colorWith(this.buffers)
		this.colors = looks.colors
		this.tiles.setTint(looks.tint)
		this.tiles.setBorders(looks.borders)
		this.tiles.setSteep(looks.steep)
		const painted = this.loaded && paintedLooks(looks, this.loaded)
		this.tiles.setTiles(painted?.layerOf)
		const laid = layLayers(painted?.looks ?? looks, this.works, this.log, {
			setLayers: (pixels, count, layout, size, relief) =>
				this.run(async () => {
					if (version !== this.looksVersion) return
					await this.tiles.setLayers(pixels, count, layout, size, relief)
					this.redraw()
				}),
			setNormals: (normals, count, size) =>
				this.run(async () => {
					if (version !== this.looksVersion) return
					await this.tiles.setNormals(normals, count, size)
					this.redraw()
				}),
			current: () => version === this.looksVersion && !this.disposed,
			beforeFrame: (step) => {
				this.beforeFrame.add(step)
				return () => this.beforeFrame.delete(step)
			}
		})
		// which of the pictures each look painted on walls is, from 1, in the high bits of a wall's cell (`wallBytes`)
		this.lookWallOf = laid.lookWallOf
		this.tiles.setCliffLooks(laid.firstLook)
		this.layersReady = laid.ready
	}

	/**
	 * The walls' cells as the shader is handed them (`GroundTiles.updateCells`): `cliffCells`' four bits, and in the
	 * high four which look painted there has a picture of its own (`lookWallOf`). The walls themselves where none has
	 */
	private wallBytes(rows?: { z0: number; z1: number }): Uint8Array<ArrayBuffer> {
		const { walls } = this.buffers
		const painted = this.terrain.cells[CLIFF_LOOKS_LAYER]
		if (!this.lookWallOf.size || !painted) return walls
		const { width, depth } = this.terrain
		if (this.wallCells?.length !== walls.length) {
			this.wallCells = new Uint8Array(walls.length)
			rows = undefined
		}
		const cells = this.wallCells
		for (let cz = Math.max(rows?.z0 ?? 0, 0); cz < Math.min(rows?.z1 ?? depth, depth); cz++)
			for (let c = cz * width; c < (cz + 1) * width; c++) cells[c] = walls[c] | (((walls[c] && this.lookWallOf.get(painted[c])) || 0) << 4)
		return cells
	}

	/**
	 * Redraws the ground and the water from the terrain as it is now: all of it, or what a change to the cells of
	 * `patch` can have changed (see `GroundBuffers`)
	 */
	update(patch?: GroundPatch): void {
		this.run(() => this.updateNow(patch))
	}

	/** Whether tiles are painted there whose textures are not loaded: they are from now on, and the ground is drawn after them */
	private loadsMore(patch?: GroundPatch): boolean {
		if (!this.loaded) return false
		const { tiles, width, depth } = this.terrain
		const before = this.loaded.size
		const from = patch ? Math.max(Math.floor(patch.z) - 1, 0) * width : 0
		tilesIn(tiles, from, patch ? Math.min(Math.ceil(patch.z + patch.depth) + 1, depth) * width : tiles.length, this.loaded)
		if (this.loaded.size === before) return false
		this.applyLooks(this.looks)
		return true
	}

	private updateNow(patch?: GroundPatch): void | Promise<void> {
		// the terrain became another size and the mesh was not made again yet (the editor lays a map's looks before its
		// view has the ground made again)
		if (this.buffers.walls.length !== this.terrain.width * this.terrain.depth) {
			this.buffers = this.build()
			this.dropGround()
			this.dropCliffs()
			return this.paints
				.make()
				.then(() => this.tiles.fit())
				.then(() => this.water.fit())
				.then(() => this.updateNow())
		}
		if (this.loadsMore(patch)) return this.run(() => this.updateNow(patch))
		const { buffers, terrain } = this
		// (a patch asked before the ground was first drawn whole is drawn whole)
		const full = buffers.update(this.colors, this.ground ? patch : undefined)
		if (full) patch = undefined
		// the rows of cells whose paint, water or walls a change to the patch can have changed (`cliffCells`: a cell round it)
		const rows = patch && { z0: Math.floor(patch.z) - 1, z1: Math.ceil(patch.z + patch.depth) + 1 }
		this.tiles.updateCells(this.wallBytes(rows), rows)
		if (!this.ground) {
			const geometry = this.renderer.geometry({
				positions: buffers.positions,
				indices: buffers.indices,
				normals: buffers.normals,
				streams: { colour: buffers.colors }
			})
			this.ground = { geometry, flags: '', matrices: new Float32Array(IDENTITY) }
		} else {
			const { geometry } = this.ground
			// the triangles that changed: the walls' left out or put back where they are shaped or were
			const { from, to } = buffers.indexRows
			const row = terrain.width * 6
			if (to > from) geometry.writeIndices(buffers.indices.subarray(from * row, to * row), from * row)
			// the rows of vertices the patch changed (all of them was 10 MB a step of a brush on a map of 512)
			const first = full ? 0 : buffers.rows.from * terrain.vertsX
			const last = full ? terrain.vertsX * terrain.vertsZ : (buffers.rows.to + 1) * terrain.vertsX
			geometry.writePositions(buffers.positions.subarray(first * 3, last * 3), first)
			geometry.writeStream('normal', buffers.normals.subarray(first * 3, last * 3), first)
			geometry.writeStream('colour', buffers.colors.subarray(first * 4, last * 4), first)
		}
		// the ground is as high and as low as it was, but for a whole update: its bounds then
		if (full) {
			const sphere = sphereOf(buffers.positions)
			// (its box too: one geometry for the whole map, whose sphere's box takes in the camera, and every cascade with it)
			this.ground.geometry.bounds(sphere.centre, sphere.radius, boxOf(buffers.positions))
			this.ground.batch?.touch()
		}
		this.updateCliffs(full ? undefined : patch)
		this.redraw()
		if (full || this.water.waterIn(patch!)) this.water.update(full, patch)
		this.waterfalls.groundChanged(full ? undefined : patch)
	}

	/** A batch for each thing of the ground that has none, and for all of them again where a texture they bind was made again */
	private redraw(): void {
		if (!this.tiles.ready || !this.tiles.fits) return
		const key = this.tiles.drawnWith
		const all = key !== this.drawnWith
		this.drawnWith = key
		const draw = (drawn: Drawn) => {
			if (drawn.batch && !all) return
			drawn.batch?.dispose()
			drawn.batch = this.renderer.batch(drawn.geometry, this.tiles.material(drawn.flags), drawn.matrices, drawn.matrices.length / 16, {
				extra: drawn.extra
			})
		}
		if (this.ground) draw(this.ground)
		for (const parts of this.cliffParts.values()) parts.forEach(draw)
	}

	/**
	 * The walls of cliffs shaped (`GroundLooks.cliffShape`), made again in the parts of the map a change to `patch` can
	 * have changed (its walls a cell round it, and the normals of the walls a cell further), or all of them; none where
	 * they are not shaped
	 */
	private updateCliffs(patch?: GroundPatch): void {
		const shape = this.cliffShape
		if (!shape) {
			this.dropCliffs()
			this.cliffWalls = null
			return
		}
		const { width, depth } = this.terrain
		const across = Math.ceil(width / CLIFF_CHUNK)
		const x0 = patch ? Math.max(Math.floor(patch.x) - 2, 0) : 0
		const z0 = patch ? Math.max(Math.floor(patch.z) - 2, 0) : 0
		const x1 = patch ? Math.min(Math.ceil(patch.x + patch.width) + 2, width) : width
		const z1 = patch ? Math.min(Math.ceil(patch.z + patch.depth) + 2, depth) : depth
		// a step of a brush where there is no wall, nor was as they were last made (paint on open ground): nothing to make
		const { walls } = this.buffers
		if (patch && this.cliffWalls?.length === walls.length) {
			let near = false
			for (let cz = z0; cz < z1 && !near; cz++)
				for (let cx = x0; cx < x1 && !near; cx++) near = walls[cz * width + cx] > 0 || this.cliffWalls[cz * width + cx] > 0
			if (!near) return
		}
		this.cliffWalls = walls.slice()
		for (let kz = Math.floor(z0 / CLIFF_CHUNK); kz * CLIFF_CHUNK < z1; kz++) {
			for (let kx = Math.floor(x0 / CLIFF_CHUNK); kx * CLIFF_CHUNK < x1; kx++) {
				const key = kz * across + kx
				this.dropCliffPart(key)
				const area = { x0: kx * CLIFF_CHUNK, z0: kz * CLIFF_CHUNK, x1: (kx + 1) * CLIFF_CHUNK, z1: (kz + 1) * CLIFF_CHUNK }
				const slots = this.slotsIn(area)
				const pieces = cliffPieces(this.terrain, this.buffers.walls, this.buffers.colors, area, shape, this.buffers.flipped, this.cliffStyles, slots)
				if (!pieces.indices.length) continue
				// drawn by the ground's kind, which reads the walls' own numbers a vertex (`groundCliff`)
				const parts: Drawn[] = [
					{
						geometry: this.renderer.geometry({
							positions: pieces.positions,
							indices: pieces.indices,
							normals: pieces.normals,
							streams: { colour: pieces.colors, groundCliff: pieces.cliff }
						}),
						flags: 'cliff',
						matrices: new Float32Array(IDENTITY)
					}
				]
				const overWall = (x: number, z: number) => {
					const cx = Math.floor(x)
					const cz = Math.floor(z)
					return cx >= 0 && cz >= 0 && cx < width && cz < depth && this.buffers.walls[cz * width + cx] > 0
				}
				// the rocks of each shape that has some, on the cells that take it
				const { detail } = cliffShapeOf(shape)
				;(slots?.shapes ?? [shape]).forEach((each, slot) => {
					if (!each?.rocks) return
					const { seed } = cliffShapeOf(each)
					const laid = cliffRocks(pieces, detail, each.rocks, seed, slots && ((cell) => slots.of(cell) === slot), overWall)
					if (laid.length) parts.push(...this.layRocks(this.rocksOf(each.rocks, seed), laid))
				})
				this.cliffParts.set(key, parts)
			}
		}
	}

	/** The shapes of rock for what makes them, made once */
	private rocksOf(rocks: CliffRocks, seed: number): Geometry[] {
		const variants = Math.min(Math.max(Math.round(rocks.variants ?? 4), 1), 8)
		const lumpiness = rocks.lumpiness ?? 0.35
		const key = `${variants}:${lumpiness}:${seed}`
		let shapes = this.rockShapes.get(key)
		if (!shapes) {
			shapes = Array.from({ length: variants }, (_, i) => this.renderer.geometry(rockShape(seed * 97 + i, lumpiness)))
			this.rockShapes.set(key, shapes)
		}
		return shapes
	}

	/**
	 * The rocks of a part of the walls drawn: a batch of copies for each shape that has some, by the ground's kind, each
	 * copy painted as the wall it is on is (its `groundCliff`: half way up its cell's wall) in the ground's colour there
	 */
	private layRocks(shapes: Geometry[], rocks: CliffRock[]): Drawn[] {
		const made: Drawn[] = []
		const { width } = this.terrain
		shapes.forEach((geometry, variant) => {
			const mine = rocks.filter((rock) => rock.variant === variant)
			if (!mine.length) return
			const matrices = new Float32Array(mine.length * 16)
			const extra = new Float32Array(mine.length * 8)
			mine.forEach((rock, i) => {
				rockMatrix(rock, matrices, i * 16)
				extra.set([0.5, (rock.cell % width) + 0.5, Math.floor(rock.cell / width) + 0.5, 0], i * 8)
				extra.set(rock.color, i * 8 + 4)
			})
			made.push({ geometry, flags: 'rock', matrices, extra })
		})
		return made
	}

	private dropCliffPart(key: number): void {
		for (const part of this.cliffParts.get(key) ?? []) {
			part.batch?.dispose()
			// (a rock's shape is every part's: kept)
			if (part.flags === 'cliff') part.geometry.dispose()
		}
		this.cliffParts.delete(key)
	}

	/** Lets go of the walls shaped and their rocks */
	private dropCliffs(): void {
		for (const key of [...this.cliffParts.keys()]) this.dropCliffPart(key)
	}

	private dropGround(): void {
		this.ground?.batch?.dispose()
		this.ground?.geometry.dispose()
		this.ground = undefined
	}

	/** Takes the ground, its water and its paints out of what is drawn and frees them */
	dispose(): void {
		this.disposed = true
		this.offFrame()
		this.dropCliffs()
		for (const shapes of this.rockShapes.values()) for (const shape of shapes) shape.dispose()
		this.rockShapes.clear()
		this.dropGround()
		this.water.dispose()
		this.waterfalls.dispose()
		this.paints.dispose()
		this.tiles.dispose()
	}
}

/**
 * A rock's matrix, 16 floats at `at`: as big as it is, turned about the up and tipped over, at its middle (Babylon's
 * `Quaternion.RotationYawPitchRoll(yaw, tilt, 0)` composed with its size and its place)
 */
function rockMatrix(rock: CliffRock, out: Float32Array, at: number): void {
	const sinYaw = Math.sin(rock.yaw / 2)
	const cosYaw = Math.cos(rock.yaw / 2)
	const sinPitch = Math.sin(rock.tilt / 2)
	const cosPitch = Math.cos(rock.tilt / 2)
	const x = cosYaw * sinPitch
	const y = sinYaw * cosPitch
	const z = -sinYaw * sinPitch
	const w = cosYaw * cosPitch
	const s = rock.size
	out[at] = (1 - 2 * (y * y + z * z)) * s
	out[at + 1] = 2 * (x * y + w * z) * s
	out[at + 2] = 2 * (x * z - w * y) * s
	out[at + 3] = 0
	out[at + 4] = 2 * (x * y - w * z) * s
	out[at + 5] = (1 - 2 * (x * x + z * z)) * s
	out[at + 6] = 2 * (y * z + w * x) * s
	out[at + 7] = 0
	out[at + 8] = 2 * (x * z + w * y) * s
	out[at + 9] = 2 * (y * z - w * x) * s
	out[at + 10] = (1 - 2 * (x * x + y * y)) * s
	out[at + 11] = 0
	out[at + 12] = rock.x
	out[at + 13] = rock.y
	out[at + 14] = rock.z
	out[at + 15] = 1
}
