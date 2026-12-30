/**
 * The ground painted with textures (`groundMaterial.ts`' GroundTilesPlugin, on the renderer): what the `ground` kind
 * reads. Each point of the ground is the tiles of the four cells around it, blended by how near it is to each and by
 * how high each picture stands there; the tiles, the water and the walls of cliffs are a texture of their own, a texel
 * a cell (`groundCells`), so that painting is a change to that texture, not to the mesh; the pictures are layers of
 * one array, the first the rock of cliff faces, then the tiles.
 *
 * The textures are the card's, made between frames (the renderer makes one in a promise): `fit` makes those of the
 * map's size, `setLayers` the arrays where the looks changed how many layers there are or how large. `version` goes up
 * whenever one was made again, and the materials (`material`) are then new ones: what was drawn with the old is
 * drawn again by the ground's view.
 */
import type { Terrain } from '@v12-engine/engine'
import type { DataTexture, Material, Renderer, Uniforms } from '@v12-engine/render'
import type { GroundBorders } from '#client/client/groundLooks'
import type { GroundLayout, GroundRing } from '#client/client/groundMaterial'
import { BLEND_DEPTH } from '#client/client/groundTextures'
import type { GroundPaints } from './paint'
import { GROUND, GROUND_AT, GROUND_BINDINGS, GROUND_RINGS_MAX } from './shaders'

/** How many cells a patch of the tint over the ground is across, where its look says none (`GroundTint.size`) */
const TINT_SIZE = 24
/** What the ground is multiplied by where the tint's noise is low, and high, where its look says none: drier and greener */
const TINT_LOW = [0.84, 0.82, 0.7]
const TINT_HIGH = [1.08, 1.12, 1.02]
/** How many cells one texture of the ground covers, across */
const TEXTURE_CELLS = 4
/** How far a border between two tiles wanders off the line between their cells, in cells */
const WANDER = 0.8
/** How steep a slope that is no cliff is where it begins to be drawn as a wall, and where it is one, in degrees */
const STEEP = [55, 70] as const
/**
 * A layer's repeat where the looks say nothing (`repeatTexel`): `TEXTURE_CELLS` across, not turned, blended `BLEND_DEPTH`
 * deep, the cliffs on it of the first layer's rock
 */
const REPEAT_TEXEL = [TEXTURE_CELLS * 8, 0, Math.round(BLEND_DEPTH * 255), 0]

/** What the fourth byte of a cell says (`markPlain`): the cells beside it are as it is; or all a wandering border reaches */
const ALIKE_BESIDE = 128
const ALIKE_AROUND = 255

/**
 * Marks the plain cells of some rows (the fourth byte of `bytes`): those with one tile, wet or dry alike and no wall, in
 * the cells beside them, and those with that for `reach` cells around, so that the shader need look for no border there
 */
export function markPlain(bytes: Uint8Array, width: number, depth: number, reach: number, z0 = 0, z1 = depth): void {
	for (let c = z0 * width; c < z1 * width; c++) bytes[c * 4 + 3] = 0
	markAlike(bytes, width, depth, 1, ALIKE_BESIDE, z0, z1)
	markAlike(bytes, width, depth, reach, ALIKE_AROUND, z0, z1)
}

/** Marks with `mark` the cells of some rows that are as every cell within `reach` of them */
function markAlike(bytes: Uint8Array, width: number, depth: number, reach: number, mark: number, z0: number, z1: number): void {
	/** What a cell is to its neighbours: its tile and whether it is wet; -1 with a wall, like no other */
	const kind = (c: number) => (bytes[c * 4 + 2] & 15 ? -1 : bytes[c * 4] * 2 + (bytes[c * 4 + 1] ? 1 : 0))
	/** Up to each cell of a row, how many are of its kind without a break */
	const across = new Int32Array(width)
	/** Up to this row, how many rows are of its kind without a break for `reach` cells to either side; and that kind */
	const rows = new Int32Array(width)
	const kinds = new Int32Array(width).fill(-2)
	const top = Math.max(z0 - reach, 0)
	for (let z = top; z < z1 + reach; z++) {
		// (beyond the last row it is as the last row is: the shader reads the nearest cell of the map)
		const row = Math.min(z, depth - 1) * width
		for (let x = 0; x < width; x++) across[x] = x && kind(row + x) === kind(row + x - 1) ? across[x - 1] + 1 : 1
		const middle = z - reach
		for (let x = 0; x < width; x++) {
			const mine = kind(row + x)
			const right = Math.min(x + reach, width - 1)
			const alike = mine >= 0 && across[right] > right - Math.max(x - reach, 0)
			rows[x] = alike ? (kinds[x] === mine ? rows[x] + 1 : 1) : 0
			kinds[x] = mine
			if (middle >= z0 && middle < z1 && rows[x] >= Math.min(2 * reach + 1, z - top + 1)) bytes[(middle * width + x) * 4 + 3] = mark
		}
	}
}

export class GroundTiles {
	/** The ground's block of uniforms: written in place, sent once a frame where it changed (`send`) */
	readonly uniforms: Uniforms
	private dirty = true
	/** The pictures of the ground, a layer each, and their normal maps where the ground is lit by them */
	private layers: DataTexture | undefined
	private normals: DataTexture | undefined
	/** A texel a cell: its tile, its water, its cliff's wall, and the bytes it was last written from */
	private cells: DataTexture | undefined
	private cellBytes = new Uint8Array(0)
	/** A colour a cell laid over the ground, with how much of it shows: what the editor shows of the rules */
	private overlay: DataTexture | undefined
	private overlayOn = false
	private pairs: DataTexture | undefined
	private repeats: DataTexture | undefined
	/** How deep the pictures' normals light the ground: 0 not at all (nor are they sampled) */
	private relief = 0
	private tint: { amount: number; size: number; low: readonly number[]; high: readonly number[] } | null = null
	/** How the borders between tiles run: as they always did where it says nothing */
	private borders: GroundBorders | undefined
	/** How steep a slope is where it begins to be drawn as a wall, and where it is one (`GroundLooks.steep`) */
	private steep: readonly [from: number, to: number] = STEEP
	private layerOf: Uint8Array | undefined
	private grid = false
	private ringCount = 0
	private firstLookLayer = 0
	private layout: GroundLayout = { ground: 0, groundDrawn: false }
	/** Whether the ground darkens what is beyond the bounds of play itself: not where the fog of war draws it */
	private beyond = true
	/** Goes up when a texture was made again: the materials made before bind the old one */
	version = 0
	private readonly materials = new Map<string, Material>()

	constructor(
		private readonly renderer: Renderer,
		private readonly terrain: Terrain,
		private readonly paints: GroundPaints,
		/** The floats of the ground's block, `GROUND_FLOATS` of them: the paints write theirs into the same */
		data: Float32Array
	) {
		this.uniforms = renderer.uniforms(data)
	}

	/** Whether there is something to draw the ground with: its layers are laid and the map's textures made */
	get ready(): boolean {
		return !!this.layers && !!this.cells
	}

	/** Whether the cells' texture is the terrain's size: not between a map of another size and `fit` */
	get fits(): boolean {
		return !!this.cells && this.cells.width === this.terrain.width && this.cells.height === this.terrain.depth
	}

	/** The textures of the map's size made, where they are not that size: the cells' and the overlay's */
	async fit(): Promise<void> {
		const { width, depth } = this.terrain
		if (this.fits) return
		this.cells?.dispose()
		this.overlay?.dispose()
		this.cells = await this.renderer.texture({ label: 'ground cells', width, height: depth, format: 'rgba8unorm' })
		this.cellBytes = new Uint8Array(width * depth * 4)
		this.cells.write(this.cellBytes)
		// an overlay of another size is of a map before: it goes until it is laid again
		this.overlay = await this.renderer.texture({ label: 'ground overlay', width, height: depth, format: 'rgba8unorm' })
		this.overlay.write(new Uint8Array(width * depth * 4))
		this.overlayOn = false
		this.remade()
	}

	private remade(): void {
		this.version++
		this.materials.clear()
		this.dirty = true
	}

	/**
	 * The material the ground is drawn with, of a variant of the kind: `` the grid's own mesh, `cliff` a wall shaped finer
	 * than the grid, `rock` the rocks on one. Drawn after everything else that hides
	 */
	material(flags: '' | 'cliff' | 'rock'): Material {
		const key = `${flags} ${this.paints.version}`
		let made = this.materials.get(key)
		if (!made) {
			made = this.renderer.kindMaterial(GROUND, {
				flags,
				bindings: GROUND_BINDINGS,
				resources: {
					uniforms: this.uniforms.resource,
					groundLayers: this.layers!.resource,
					// (the colours where there are no normals: never read then)
					groundNormals: (this.normals ?? this.layers!).resource,
					groundCells: this.cells!.resource,
					groundOverlay: this.overlay!.resource,
					groundPairs: this.pairs!.resource,
					groundRepeats: this.repeats!.resource,
					groundPaintMasks: this.paints.masks.resource,
					groundPaintPictures: this.paints.pictures.resource
				},
				order: 'last'
			})
			this.materials.set(key, made)
		}
		return made
	}

	/** What says which textures a material binds: another once any was made again, the paints' too */
	get drawnWith(): string {
		return `${this.version} ${this.paints.version}`
	}

	set darkensBeyond(on: boolean) {
		this.beyond = on
		this.dirty = true
	}
	get darkensBeyond(): boolean {
		return this.beyond
	}

	/**
	 * Where the pictures of the looks painted on walls begin among the layers: a wall's cell (`updateCells`' `walls`)
	 * says in its high four bits which of them it is, from 1, the next ones' layers after this one
	 */
	setCliffLooks(firstLayer: number): void {
		this.firstLookLayer = firstLayer
		this.dirty = true
	}

	/** Lays circles on the ground as it is drawn (`GroundRing`), the first `GROUND_RINGS_MAX` of them; none with [] */
	setRings(rings: Iterable<GroundRing>): void {
		// (written as they come, no array of them: a ring moves each frame, and all are written again with it)
		const out = this.uniforms.data
		let count = 0
		for (const ring of rings) {
			if (count >= GROUND_RINGS_MAX) break
			const at = GROUND_AT.rings + count * 4
			out[at] = ring.x
			out[at + 1] = ring.z
			out[at + 2] = ring.radius
			out[at + 3] = ring.width ?? 0.12
			const tint = GROUND_AT.rings + (GROUND_RINGS_MAX + count) * 4
			out[tint] = ring.color[0]
			out[tint + 1] = ring.color[1]
			out[tint + 2] = ring.color[2]
			out[tint + 3] = ring.alpha ?? 0.9
			count++
		}
		this.ringCount = count
		this.dirty = true
	}

	/**
	 * Lays a colour over each cell (RGBA a cell, row by row, the alpha how much shows), or takes it away with null:
	 * where one can walk, build, the levels of cliffs
	 */
	setOverlay(pixels: Uint8Array | null): void {
		const { width, depth } = this.terrain
		this.overlayOn = !!pixels && pixels.length === width * depth * 4 && this.fits
		if (this.overlayOn) this.overlay!.write(pixels!)
		this.dirty = true
	}

	/**
	 * Lays a tint over many cells (`GroundLooks.tint`): the ground multiplied by its low colour where a large, slow noise
	 * is low and by its high one where it is high, as much as `amount` says. None takes it away
	 */
	setTint(tint: { amount?: number; size?: number; low?: readonly number[]; high?: readonly number[] } | undefined): void {
		const amount = Math.min(Math.max(tint?.amount ?? 1, 0), 1)
		this.tint =
			tint && amount > 0 ? { amount, size: Math.max(tint.size ?? TINT_SIZE, 1), low: tint.low ?? TINT_LOW, high: tint.high ?? TINT_HIGH } : null
		this.dirty = true
	}

	/** How the borders between tiles run from now on */
	setBorders(borders: GroundBorders | undefined): void {
		const { reach } = this
		this.borders = borders
		this.dirty = true
		if (this.reach !== reach && this.fits) this.writeCells(0, this.terrain.depth)
	}

	/** How many cells away the tiles a point is blended of can be: as far as its border wanders, and the cell beside that */
	private get reach(): number {
		return 1 + Math.ceil((this.borders?.wander ?? WANDER) * 0.5 + (this.borders?.ragged ?? 0) * 0.75)
	}

	/** Which layer each tile of the paint has, where not every tile has one of its own index (`PaintedLooks.layerOf`) */
	setTiles(layerOf: Uint8Array | undefined): void {
		this.layerOf = layerOf
	}

	/** From how steep a slope is drawn as a wall from now on, in degrees */
	setSteep(steep: readonly [from: number, to: number] = STEEP): void {
		this.steep = steep
		this.dirty = true
	}

	/** Draws the lines between the cells, or not */
	setGrid(on: boolean): void {
		this.grid = on
		this.dirty = true
	}

	/**
	 * Hands the shader the rock of cliff faces, then the textures of the tiles by their index in the paint, each `size`
	 * pixels across (`GroundLooks.textureSize`), and their normals where the ground is lit by them. The smaller sizes
	 * the ground far away is drawn with are made on the card, a layer at a time
	 */
	async setLayers(
		pixels: Uint8Array,
		count: number,
		layout: GroundLayout,
		size: number,
		relief?: { normals: Uint8Array; depth: number }
	): Promise<void> {
		if (count <= 0) return
		this.relief = relief && relief.depth > 0 ? relief.depth : 0
		if (this.relief > 0) this.normals = await this.textureArray(this.normals, relief!.normals, count, size, 'ground normals')
		else if (this.normals) {
			this.normals.dispose()
			this.normals = undefined
			this.remade()
		}
		this.layout = layout
		// the borders of tiles drawn with a texture: a table of every tile by every tile (a texel where there are none)
		const table = layout.pairs ?? { pixels: new Uint8Array(4), size: 1 }
		if (this.pairs?.width !== table.size) {
			this.pairs?.dispose()
			this.pairs = await this.renderer.texture({ label: 'ground pairs', width: table.size, height: table.size, format: 'rgba8unorm' })
			this.remade()
		}
		this.pairs.write(table.pixels)
		// how each layer's picture lies on the ground: as every one does, where the looks say nothing
		const repeats = layout.repeats ?? Uint8Array.from({ length: count * 4 }, (_, i) => REPEAT_TEXEL[i % 4])
		if (this.repeats?.width !== count) {
			this.repeats?.dispose()
			this.repeats = await this.renderer.texture({ label: 'ground repeats', width: count, height: 1, format: 'rgba8unorm' })
			this.remade()
		}
		this.repeats.write(repeats)
		this.layers = await this.textureArray(this.layers, pixels, count, size, 'ground layers')
		this.dirty = true
	}

	/**
	 * Hands the shader the layers' normals again (`setLayers`' `relief`), as they were made after the layers were laid
	 * (in the ground worker): nothing where the ground is not lit by them
	 */
	async setNormals(normals: Uint8Array, count: number, size: number): Promise<void> {
		if (this.relief <= 0) return
		this.normals = await this.textureArray(this.normals, normals, count, size, 'ground normals')
	}

	/**
	 * An array of `count` textures `size` across, the one there is where it is of that shape, laid with `pixels` and their
	 * smaller sizes made by the card from the whole
	 */
	private async textureArray(
		existing: DataTexture | undefined,
		pixels: Uint8Array,
		count: number,
		size: number,
		label: string
	): Promise<DataTexture> {
		let array = existing
		if (!array || array.layers !== count || array.width !== size) {
			array?.dispose()
			array = await this.renderer.texture({ label, width: size, height: size, layers: count, format: 'rgba8unorm', mips: true })
			this.remade()
		}
		const layer = size * size * 4
		for (let i = 0; i < count; i++) array.write(pixels.subarray(i * layer, (i + 1) * layer), { layer: i })
		array.mips()
		return array
	}

	/**
	 * After the paint or the levels changed: the shader reads the terrain's tiles again, its water and its cliffs' walls
	 * (`cliffCells`, with the look painted on each in its high bits). Of the rows of cells `rows` says (a step of a
	 * brush), or all of them
	 */
	updateCells(walls: Uint8Array, rows?: { z0: number; z1: number }): void {
		if (!this.fits) return
		const { width, depth, tiles, water } = this.terrain
		const z0 = rows ? Math.max(rows.z0, 0) : 0
		const z1 = rows ? Math.min(rows.z1, depth) : depth
		if (z1 <= z0) return
		const { cellBytes: bytes, layerOf } = this
		for (let c = z0 * width; c < z1 * width; c++) {
			bytes[c * 4] = layerOf ? layerOf[tiles[c]] : tiles[c]
			bytes[c * 4 + 1] = water[c]
			bytes[c * 4 + 2] = walls[c]
		}
		this.writeCells(z0, z1)
	}

	/** Sends rows of cells to the card, and those around whose plain cells (`markPlain`) they change */
	private writeCells(from: number, to: number): void {
		const { width, depth } = this.terrain
		const z0 = Math.max(from - this.reach, 0)
		const z1 = Math.min(to + this.reach, depth)
		markPlain(this.cellBytes, width, depth, this.reach, z0, z1)
		this.cells!.write(this.cellBytes.subarray(z0 * width * 4, z1 * width * 4), { y: z0, height: z1 - z0 })
	}

	/** The uniforms said to have changed (the paints write theirs into the same block) */
	touch(): void {
		this.dirty = true
	}

	/** Before a frame: the uniforms as they are now, sent where anything changed */
	send(): void {
		if (!this.dirty) return
		this.dirty = false
		const { terrain, layout, tint } = this
		const out = this.uniforms.data
		// the size of the map in cells, how many cells a texture covers, how far a border wanders
		out.set([terrain.width, terrain.depth, TEXTURE_CELLS, this.borders?.wander ?? WANDER], GROUND_AT.info)
		// the part of the map play happens in: beyond it is darker
		const bounds = (this.beyond && terrain.bounds) || { x: -1e6, z: -1e6, width: 2e6, depth: 2e6 }
		out.set([bounds.x, bounds.z, bounds.x + bounds.width, bounds.z + bounds.depth], GROUND_AT.bounds)
		// what the editor lays over the ground: the colours of the cells, and the grid; how deep the pictures' normals light it
		out.set([this.overlayOn ? 1 : 0, this.grid ? 1 : 0, this.normals ? this.relief : 0, this.ringCount], GROUND_AT.shown)
		// the layer of the unpainted ground, whether it is drawn as it is, whether borders are drawn with a texture, and
		// water's place in their table: the last
		out.set([layout.ground, layout.groundDrawn ? 1 : 0, layout.pairs ? 1 : 0, (layout.pairs?.size ?? 1) - 1], GROUND_AT.layout)
		// the tint over many cells: how much of it, how many cells a patch of it is across, its low and high colours
		out.set([tint?.amount ?? 0, tint ? 1 / tint.size : 0, this.borders?.ragged ?? 0, this.borders?.round ? 1 : 0], GROUND_AT.tint)
		out.set([tint?.low[0] ?? 1, tint?.low[1] ?? 1, tint?.low[2] ?? 1, 0], GROUND_AT.tintLow)
		out.set([tint?.high[0] ?? 1, tint?.high[1] ?? 1, tint?.high[2] ?? 1, 0], GROUND_AT.tintHigh)
		// the first layer of the pictures of the looks painted on the walls, and from which angle a slope is a wall
		const [from, to] = this.steep.map((angle) => (angle * Math.PI) / 180)
		out.set([this.firstLookLayer, from, Math.max(to, from + 0.001), 0], GROUND_AT.cliffLooks)
		this.uniforms.write()
	}

	dispose(): void {
		for (const texture of [this.layers, this.normals, this.cells, this.overlay, this.pairs, this.repeats]) texture?.dispose()
		this.uniforms.dispose()
		this.materials.clear()
	}
}
