/**
 * The water (`TerrainView.ts`' water and `waterMaterial.ts`' WaterDepthPlugin, on the renderer): a mesh a part of the
 * map that has water, the surface against the height of the ground under it every pixel, so the shore is where the
 * water meets the bank and not the edge of a cell; its waves from the shore's field (`waterField.ts`).
 *
 * The ground's heights are a texture of floats, a texel a vertex (the client kept two bytes of each for the renderers
 * that read no float: a 256th of a cell a step, which is the most the shore moves by this). The field is a texture
 * of the same size, written only while waves are drawn.
 */
import type { Terrain } from '@v12-engine/engine'
import { type Batch, type DataTexture, type Geometry, type Material, type Renderer, sphereOf, type Uniforms } from '@v12-engine/render'
import { WATER_DEEP_COLOR, WATER_SHALLOW_COLOR } from '#client/client/groundColors'
import { groundTexture, opaque } from '#client/client/groundTextures'
import { WATER_WAVES, type WaterLook } from '#client/client/maps/looks'
import type { Rgb } from '#client/client/render/kit'
import type { GroundPatch } from '#client/client/groundLooks'
import { bakeShoreField, SHORE_BELOW, SHORE_REACH, type ShoreField } from '#client/client/waterField'
import type { WaveShading } from '#client/client/waterMaterial'
import { WATER, WATER_AT, WATER_BINDINGS, WATER_FLOATS } from './shaders'

/** How many cells across a part of the map is whose water is one mesh */
const WATER_CHUNK = 32
/** What the water looks like, when the map does not say (see `WaterLook`) */
const WATER_OPACITY = 0.78
const WATER_FLOW = 0.25
const WATER_SHORE = 0.4
/** How deep the water is where it has all of its deep colour, in world units */
const WATER_DEEP_AT = 1.4
/** How many cells the ripples of the water cover, across (the shader's too) */
const RIPPLE_CELLS = 6
/** What the water mirrors when there is no sky to speak of behind everything */
const DAY_SKY: Readonly<Rgb> = [0.62, 0.74, 0.86]
/** How many times the heights of the water are blurred for its normals, a cell each way each time */
const WATER_SMOOTHING = 2
const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]

/** A box of the terrain's vertices: its first corner, and how many across. What a list by vertex of a part is indexed by */
interface VertexBox {
	x0: number
	z0: number
	width: number
}

/**
 * The water of a part of the map, as its mesh was made: its corner and how many vertices across (`box`), which of its
 * vertices each of the terrain's there is (-1 where none), its positions and normals (kept, and changed in place)
 */
interface WaterChunk {
	geometry: Geometry
	batch: Batch | undefined
	box: VertexBox
	vertexOf: Int32Array
	positions: Float32Array
	normals: Float32Array
}

/** The waves as the shader takes them, from the look's (`WaterWaves`) over the client's (`WATER_WAVES`): none when off */
export function wavesOf(look: WaterLook): WaveShading | undefined {
	const waves = { ...WATER_WAVES, ...look.waves }
	if (!waves.on || !(waves.strength > 0)) return undefined
	return {
		strength: Math.min(waves.strength, 1),
		length: Math.max(waves.length, 0.5),
		speed: waves.speed,
		reach: Math.min(Math.max(waves.reach, 1), SHORE_REACH),
		foam: waves.foam
	}
}

/** Whether two lists hold the same numbers */
function same(a: ArrayLike<number>, b: ArrayLike<number>): boolean {
	if (a.length !== b.length) return false
	for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
	return true
}

export class GroundWater {
	private readonly uniforms: Uniforms
	private ripples: DataTexture | undefined
	/** The ground's heights, a texel a vertex */
	private heights: DataTexture | undefined
	/** The shore's field (`bakeShoreField`), its texture and its bytes: worked out only while waves are drawn */
	private field: ShoreField | undefined
	private fieldTexture: DataTexture | undefined
	private fieldBytes = new Uint8Array(0)
	/** The field is behind the ground: changed while the waves were not drawn */
	private fieldStale = true
	private wavesAllowed = true
	private waves: WaveShading | undefined
	/** How far the waves have come, in cells: kept under a whole number of their lengths, so that nothing jumps */
	private travelled = 0
	private look: WaterLook = {}
	/** The water layer as the water was last drawn from: a patch without water, then or now, leaves it alone */
	private drawn: Uint8Array | null = null
	private readonly chunks = new Map<number, WaterChunk>()
	private materials = new Map<string, Material>()
	/** Which material the parts are drawn with now: another where the waves came or went, or a texture was made again */
	private drawnWith = ''
	private version = 0
	/** The colour behind everything, which the water mirrors seen from low over it where it is not too dark to */
	backdrop: Readonly<Rgb> = [0, 0, 0]
	/** The sun's and the sky's light as the water's highlights take them: each light's own, times how strong it is */
	readonly light = { sun: [1.35, 1.35, 1.35] as Rgb, sky: [0.6, 0.6, 0.6] as Rgb }

	constructor(
		private readonly renderer: Renderer,
		private readonly terrain: Terrain
	) {
		this.uniforms = renderer.uniforms(new Float32Array(WATER_FLOATS))
	}

	/** The textures made: the ripples once, those of the map's size where they are not that size */
	async fit(): Promise<void> {
		const { vertsX, vertsZ } = this.terrain
		if (!this.ripples) {
			this.ripples = await this.renderer.texture({ label: 'water ripples', width: 128, height: 128, format: 'rgba8unorm', mips: true })
			this.ripples.write(opaque(groundTexture('sand', [1, 1, 1], 23, 128)))
			this.ripples.mips()
		}
		if (this.heights?.width === vertsX && this.heights.height === vertsZ) return
		this.heights?.dispose()
		this.fieldTexture?.dispose()
		this.heights = await this.renderer.texture({ label: 'water ground', width: vertsX, height: vertsZ, format: 'r32float' })
		this.fieldTexture = await this.renderer.texture({ label: 'water field', width: vertsX, height: vertsZ, format: 'rgba8unorm' })
		this.fieldTexture.write(new Uint8Array(vertsX * vertsZ * 4))
		this.fieldStale = true
		this.version++
		this.materials.clear()
	}

	private get fits(): boolean {
		return !!this.heights && this.heights.width === this.terrain.vertsX && this.heights.height === this.terrain.vertsZ
	}

	/** Whether waves are drawn now: the look has them, and the quality allows them */
	get wavesOn(): boolean {
		return !!this.waves && this.waves.strength > 0 && this.wavesAllowed
	}

	/** The shore's field as it was last worked out: none while no waves are drawn */
	get shoreField(): ShoreField | undefined {
		return this.field
	}

	/** How many parts of the map have water drawn */
	get parts(): number {
		return this.chunks.size
	}

	private material(): Material {
		const flags = this.wavesOn ? 'waves' : ''
		let made = this.materials.get(flags)
		if (!made) {
			made = this.renderer.kindMaterial(WATER, {
				flags,
				bindings: WATER_BINDINGS,
				resources: {
					uniforms: this.uniforms.resource,
					waterPicture: this.ripples!.resource,
					waterGround: this.heights!.resource,
					waterField: this.fieldTexture!.resource
				},
				backFaceCulling: false,
				blend: true,
				// the first of what is seen through: the waterfalls and their foam over it, not under
				order: 0
			})
			this.materials.set(flags, made)
		}
		return made
	}

	/** The parts drawn with the material as it is now, where it is another than they were made with */
	private redraw(): void {
		const key = `${this.version} ${this.wavesOn}`
		if (key === this.drawnWith || !this.fits) return
		this.drawnWith = key
		for (const chunk of this.chunks.values()) {
			chunk.batch?.dispose()
			chunk.batch = this.renderer.batch(chunk.geometry, this.material(), new Float32Array(IDENTITY), 1)
		}
	}

	/** Draws the water as the map says it looks (see `WaterLook`): its shading; its mesh where the water's cells changed */
	setLook(look: WaterLook = {}): void {
		this.look = look
		const was = this.wavesOn
		this.waves = wavesOf(look)
		this.wavesChanged(was)
		// the mesh is the water's cells': made again only where they changed since it was, not for a shade
		if (!this.drawn || !same(this.drawn, this.terrain.water)) this.update()
	}

	/** Waves drawn where the quality allows them, or not (its effects above low) */
	setWaveDetail(allowed: boolean): void {
		const was = this.wavesOn
		this.wavesAllowed = allowed
		this.wavesChanged(was)
	}

	private wavesChanged(was: boolean): void {
		if (this.wavesOn === was) return
		if (this.wavesOn && (this.fieldStale || !this.field)) this.updateField()
		this.redraw()
	}

	/** Every frame: the ripples flow, the waves come in, and the uniforms are sent */
	frame(dt: number): void {
		const out = this.uniforms.data
		const flow = (this.look.flow ?? WATER_FLOW) / RIPPLE_CELLS
		out[WATER_AT.look] = (out[WATER_AT.look] + flow * dt) % 1
		out[WATER_AT.look + 1] = (out[WATER_AT.look + 1] + flow * dt * 0.6) % 1
		out[WATER_AT.look + 2] = this.look.opacity ?? WATER_OPACITY
		const { waves, look, terrain } = this
		if (waves && this.wavesOn) this.travelled = (this.travelled + waves.speed * dt) % (waves.length * 64)
		if (!this.chunks.size) return
		const shallow = look.shallow ?? WATER_SHALLOW_COLOR
		const deep = look.deep ?? WATER_DEEP_COLOR
		const [r, g, b] = this.backdrop
		const sky = r * 0.3 + g * 0.6 + b * 0.1 > 0.15 ? this.backdrop : DAY_SKY
		out.set([terrain.vertsX, terrain.vertsZ, WATER_DEEP_AT, Math.max(look.shore ?? WATER_SHORE, 0.01)], WATER_AT.info)
		out.set([shallow[0], shallow[1], shallow[2], 1], WATER_AT.shallow)
		out.set([deep[0], deep[1], deep[2], 1], WATER_AT.deep)
		out.set([sky[0], sky[1], sky[2], 1], WATER_AT.sky)
		if (waves) {
			out.set([waves.strength, Math.max(waves.length, 0.25), this.travelled, Math.min(Math.max(waves.reach, 1), SHORE_REACH)], WATER_AT.waves)
			out.set([waves.foam[0], waves.foam[1], waves.foam[2], 1], WATER_AT.foam)
		}
		out.set([...this.light.sun, 1], WATER_AT.sunLight)
		out.set([...this.light.sky, 1], WATER_AT.skyLight)
		this.uniforms.write()
	}

	/** After the ground changed: the heights the water is measured against, again: of the rows of vertices `rows` says, or all */
	private updateHeights(rows?: { z0: number; z1: number; x0?: number; x1?: number }): void {
		const { vertsX, vertsZ, heights } = this.terrain
		const z0 = rows ? Math.max(rows.z0, 0) : 0
		const z1 = rows ? Math.min(rows.z1, vertsZ) : vertsZ
		if (z1 > z0) this.heights!.write(heights.subarray(z0 * vertsX, z1 * vertsX), { y: z0, height: z1 - z0 })
		this.updateField(rows)
	}

	/** The shore's field again, where the ground changed (`rows`, and its columns where it says) or all of it; later, when waves are not drawn now */
	private updateField(rows?: { z0: number; z1: number; x0?: number; x1?: number }): void {
		if (!this.wavesOn || !this.fits) {
			this.fieldStale = true
			return
		}
		const { vertsX, vertsZ } = this.terrain
		const whole = this.fieldStale || !this.field || this.field.vertsX !== vertsX || this.field.vertsZ !== vertsZ
		const baked = bakeShoreField(
			this.terrain,
			whole ? undefined : this.field,
			whole || !rows ? undefined : { x0: rows.x0 ?? 0, z0: rows.z0, x1: rows.x1 ?? vertsX, z1: rows.z1 }
		)
		this.field = baked.field
		this.fieldStale = false
		const { z0, z1 } = baked.area
		const bytes = this.fieldBytesOf(z0, z1)
		if (z1 > z0) this.fieldTexture!.write(bytes.subarray(z0 * vertsX * 4, z1 * vertsX * 4), { y: z0, height: z1 - z0 })
	}

	/** The field in the texture's bytes, of the rows `z0` up to `z1`: how far the shore is in red, the flow in green and blue */
	private fieldBytesOf(z0: number, z1: number): Uint8Array {
		const field = this.field!
		const count = field.vertsX * field.vertsZ
		if (this.fieldBytes.length !== count * 4) this.fieldBytes = new Uint8Array(count * 4)
		const bytes = this.fieldBytes
		const span = SHORE_REACH + SHORE_BELOW
		for (let v = z0 * field.vertsX; v < z1 * field.vertsX; v++) {
			bytes[v * 4] = Math.round(((field.distance[v] + SHORE_BELOW) / span) * 255)
			bytes[v * 4 + 1] = Math.round((field.flow[v * 2] * 0.5 + 0.5) * 255)
			bytes[v * 4 + 2] = Math.round((field.flow[v * 2 + 1] * 0.5 + 0.5) * 255)
			bytes[v * 4 + 3] = 255
		}
		return bytes
	}

	/** Whether there is water in a patch now, or was when the water was last drawn */
	waterIn(patch: GroundPatch): boolean {
		const { width, depth, water } = this.terrain
		const before = this.drawn
		for (let cz = Math.max(Math.floor(patch.z) - 1, 0); cz < Math.min(Math.ceil(patch.z + patch.depth) + 1, depth); cz++) {
			for (let cx = Math.max(Math.floor(patch.x) - 1, 0); cx < Math.min(Math.ceil(patch.x + patch.width) + 1, width); cx++) {
				const c = cz * width + cx
				if (water[c] || before?.[c]) return true
			}
		}
		return false
	}

	/**
	 * The water's heights against the ground, and its meshes: made again in the parts of the map whose water's cells a
	 * change to `patch` changed (a step of a water brush: those it touched, not all of it), moved in place elsewhere round
	 * the patch (a stroke raised or lowered the ground under it), or all of them made again
	 */
	update(full = true, patch?: GroundPatch): void {
		if (!this.fits) return
		const { terrain } = this
		const { width, depth, water } = terrain
		// the heights the water is measured against, every pixel: where the ground is above it, there is none. Of the
		// patch's rows of vertices, where it is one
		this.updateHeights(
			!full && patch
				? { z0: Math.floor(patch.z), z1: Math.ceil(patch.z + patch.depth) + 1, x0: Math.floor(patch.x), x1: Math.ceil(patch.x + patch.width) + 1 }
				: undefined
		)
		this.redraw()
		const across = Math.ceil(width / WATER_CHUNK)
		if (full || !patch || this.drawn?.length !== water.length) {
			this.drawn = water.slice()
			this.drop()
			for (let kz = 0; kz * WATER_CHUNK < depth; kz++) for (let kx = 0; kx * WATER_CHUNK < width; kx++) this.makeChunk(kx, kz, across)
			return
		}
		// the cells whose water changed, in the patch and a cell round it
		const drawn = this.drawn
		let x0 = width
		let z0 = depth
		let x1 = -1
		let z1 = -1
		for (let cz = Math.max(Math.floor(patch.z) - 1, 0); cz < Math.min(Math.ceil(patch.z + patch.depth) + 1, depth); cz++)
			for (let cx = Math.max(Math.floor(patch.x) - 1, 0); cx < Math.min(Math.ceil(patch.x + patch.width) + 1, width); cx++) {
				const c = cz * width + cx
				if (water[c] === drawn[c]) continue
				drawn[c] = water[c]
				if (cx < x0) x0 = cx
				if (cx > x1) x1 = cx
				if (cz < z0) z0 = cz
				if (cz > z1) z1 = cz
			}
		const made = new Set<number>()
		if (x1 >= 0) {
			// the parts whose cells are drawn by those (a cell round each cell of water is): made again
			for (let kz = Math.floor(Math.max(z0 - 1, 0) / WATER_CHUNK); kz <= Math.floor(Math.min(z1 + 1, depth - 1) / WATER_CHUNK); kz++)
				for (let kx = Math.floor(Math.max(x0 - 1, 0) / WATER_CHUNK); kx <= Math.floor(Math.min(x1 + 1, width - 1) / WATER_CHUNK); kx++) {
					this.makeChunk(kx, kz, across)
					made.add(kz * across + kx)
				}
		}
		// the others round the patch: their heights and how they face, in place
		this.patch(patch, made)
	}

	/** Makes the mesh of the water of a part of the map again (`WATER_CHUNK` cells across): none where it has no water */
	private makeChunk(kx: number, kz: number, across: number): void {
		const { terrain } = this
		const { width, depth, water, waterHeights, vertsX } = terrain
		const key = kz * across + kx
		this.dropChunk(key)
		const cx0 = kx * WATER_CHUNK
		const cz0 = kz * WATER_CHUNK
		const cx1 = Math.min(cx0 + WATER_CHUNK, width)
		const cz1 = Math.min(cz0 + WATER_CHUNK, depth)
		// the cells of water and those round them: where the water meets the bank is worked out by the shader, and it can
		// be a little past the cell the water is in
		const wet = (cx: number, cz: number) => {
			for (let z = Math.max(cz - 1, 0); z <= Math.min(cz + 1, depth - 1); z++)
				for (let x = Math.max(cx - 1, 0); x <= Math.min(cx + 1, width - 1); x++) if (water[z * width + x]) return true
			return false
		}
		const box: VertexBox = { x0: cx0, z0: cz0, width: cx1 - cx0 + 1 }
		const vertexOf = new Int32Array(box.width * (cz1 - cz0 + 1)).fill(-1)
		const positions: number[] = []
		const indices: number[] = []
		// one vertex for each corner, shared by the cells around it: the surface lit as one, not cell by cell (and as the
		// part next to it at their edge: the same heights and normals, from the terrain's)
		const corner = (ix: number, iz: number) => {
			const local = (iz - box.z0) * box.width + ix - box.x0
			if (vertexOf[local] < 0) {
				vertexOf[local] = positions.length / 3
				positions.push(ix, waterHeights[iz * vertsX + ix], iz)
			}
			return vertexOf[local]
		}
		for (let cz = cz0; cz < cz1; cz++) {
			for (let cx = cx0; cx < cx1; cx++) {
				if (!wet(cx, cz)) continue
				const a = corner(cx, cz)
				const b = corner(cx + 1, cz)
				const c = corner(cx, cz + 1)
				const d = corner(cx + 1, cz + 1)
				// clockwise seen from above: the ground's own winding
				indices.push(a, b, c, b, d, c)
			}
		}
		if (!indices.length) return
		// the very arrays a stroke changes in place after (`patch`)
		const floats = new Float32Array(positions)
		const normals = waterNormals(terrain, vertexOf, floats.length / 3, undefined, box)
		const geometry = this.renderer.geometry({ positions: floats, normals, indices: new Uint32Array(indices) })
		const batch = this.renderer.batch(geometry, this.material(), new Float32Array(IDENTITY), 1)
		this.chunks.set(key, { geometry, batch, box, vertexOf, positions: floats, normals })
	}

	/** The water's heights and normals where a patch of the ground changed, in place: in its parts but those just made (`made`) */
	private patch(patch: GroundPatch, made: ReadonlySet<number>): void {
		const { terrain } = this
		const { vertsX, vertsZ, waterHeights } = terrain
		const region = {
			x0: Math.max(Math.floor(patch.x) - 1, 0),
			z0: Math.max(Math.floor(patch.z) - 1, 0),
			x1: Math.min(Math.ceil(patch.x + patch.width) + 1, vertsX - 1),
			z1: Math.min(Math.ceil(patch.z + patch.depth) + 1, vertsZ - 1)
		}
		// how it faces is from its heights blurred two cells each way: that far round the patch
		const lit = {
			x0: Math.max(region.x0 - 2, 0),
			z0: Math.max(region.z0 - 2, 0),
			x1: Math.min(region.x1 + 2, vertsX - 1),
			z1: Math.min(region.z1 + 2, vertsZ - 1)
		}
		for (const [key, chunk] of this.chunks) {
			if (made.has(key)) continue
			const { box, vertexOf, positions, normals, geometry } = chunk
			const bx1 = box.x0 + box.width - 1
			const bz1 = box.z0 + vertexOf.length / box.width - 1
			// the part of the lit box this part of the map has
			const own = { x0: Math.max(lit.x0, box.x0), z0: Math.max(lit.z0, box.z0), x1: Math.min(lit.x1, bx1), z1: Math.min(lit.z1, bz1) }
			if (own.x0 > own.x1 || own.z0 > own.z1) continue
			const at = (ix: number, iz: number) => vertexOf[(iz - box.z0) * box.width + ix - box.x0]
			let moved = false
			for (let iz = Math.max(region.z0, box.z0); iz <= Math.min(region.z1, bz1); iz++)
				for (let ix = Math.max(region.x0, box.x0); ix <= Math.min(region.x1, bx1); ix++) {
					const i = at(ix, iz)
					if (i < 0) continue
					positions[i * 3 + 1] = waterHeights[iz * vertsX + ix]
					moved = true
				}
			// how its vertices face, from the heights round them (those of the next part's that moved too)
			waterNormals(terrain, vertexOf, positions.length / 3, { normals, ...own }, box)
			// the vertices that moved or face another way, from the first to the last (made cell row by cell row, they are
			// near each other): handed to the card, not all of them
			let first = Infinity
			let last = -1
			for (let iz = own.z0; iz <= own.z1; iz++)
				for (let ix = own.x0; ix <= own.x1; ix++) {
					const i = at(ix, iz)
					if (i < 0) continue
					if (i < first) first = i
					if (i > last) last = i
				}
			if (last < 0) continue
			if (moved) geometry.writePositions(positions.subarray(first * 3, (last + 1) * 3), first)
			geometry.writeStream('normal', normals.subarray(first * 3, (last + 1) * 3), first)
			if (moved) {
				const sphere = sphereOf(positions)
				geometry.bounds(sphere.centre, sphere.radius)
				chunk.batch?.touch()
			}
		}
	}

	private dropChunk(key: number): void {
		const chunk = this.chunks.get(key)
		if (!chunk) return
		chunk.batch?.dispose()
		chunk.geometry.dispose()
		this.chunks.delete(key)
	}

	/** Lets go of the water's meshes */
	private drop(): void {
		for (const key of [...this.chunks.keys()]) this.dropChunk(key)
	}

	dispose(): void {
		this.drop()
		for (const texture of [this.ripples, this.heights, this.fieldTexture]) texture?.dispose()
		this.uniforms.dispose()
	}
}

/**
 * Which way the water faces at each of its vertices: from its heights blurred a little, so that water over raised or
 * uneven ground catches the light as one surface, not as a grid of flat cells. Only the light: the water stays as high
 * as it is. `vertexOf` is the water's vertex at each vertex of the terrain, -1 where there is none
 */
export function waterNormals(
	terrain: Terrain,
	vertexOf: Int32Array,
	count: number,
	into?: { normals: Float32Array; x0: number; z0: number; x1: number; z1: number },
	box: VertexBox = { x0: 0, z0: 0, width: terrain.vertsX }
): Float32Array {
	const { vertsX, vertsZ, waterHeights } = terrain
	const region = into ?? { x0: box.x0, z0: box.z0, x1: box.x0 + box.width - 1, z1: box.z0 + vertexOf.length / box.width - 1 }
	// the heights blurred in a box round the region, as far out as the blur reaches it: the same as all of them blurred
	const margin = WATER_SMOOTHING + 1
	const bx0 = Math.max(region.x0 - margin, 0)
	const bz0 = Math.max(region.z0 - margin, 0)
	const bx1 = Math.min(region.x1 + margin, vertsX - 1)
	const bz1 = Math.min(region.z1 + margin, vertsZ - 1)
	const bw = bx1 - bx0 + 1
	const bd = bz1 - bz0 + 1
	let heights = new Float32Array(bw * bd)
	for (let iz = 0; iz < bd; iz++) for (let ix = 0; ix < bw; ix++) heights[iz * bw + ix] = waterHeights[(iz + bz0) * vertsX + ix + bx0]
	for (let pass = 0; pass < WATER_SMOOTHING; pass++) {
		const blurred = new Float32Array(heights.length)
		for (let iz = 0; iz < bd; iz++) {
			for (let ix = 0; ix < bw; ix++) {
				let sum = 0
				let n = 0
				for (let z = Math.max(iz - 1, 0); z <= Math.min(iz + 1, bd - 1); z++)
					for (let x = Math.max(ix - 1, 0); x <= Math.min(ix + 1, bw - 1); x++) {
						sum += heights[z * bw + x]
						n++
					}
				blurred[iz * bw + ix] = sum / n
			}
		}
		heights = blurred
	}
	const normals = into?.normals ?? new Float32Array(count * 3)
	const at = (ix: number, iz: number) => heights[(Math.min(Math.max(iz, bz0), bz1) - bz0) * bw + Math.min(Math.max(ix, bx0), bx1) - bx0]
	for (let iz = region.z0; iz <= region.z1; iz++) {
		for (let ix = region.x0; ix <= region.x1; ix++) {
			const i = vertexOf[(iz - box.z0) * box.width + ix - box.x0]
			if (i < 0) continue
			const nx = -(at(ix + 1, iz) - at(ix - 1, iz)) / 2
			const nz = -(at(ix, iz + 1) - at(ix, iz - 1)) / 2
			const length = Math.hypot(nx, 1, nz)
			normals[i * 3] = nx / length
			normals[i * 3 + 1] = 1 / length
			normals[i * 3 + 2] = nz / length
		}
	}
	return normals
}
