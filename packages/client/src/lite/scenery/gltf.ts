/**
 * A model's file read without Babylon: a binary glTF (`.glb`) into what scenery is drawn from: its triangles by
 * material, in the model's own place (every node's transform in its vertices), and what each material says that
 * reaches a pixel (its colour or its picture, how its alpha is used, its sides, its glow).
 *
 * Read as the client's `ModelLibrary` has Babylon's loader make them, where it shows:
 * - the model stands in a left-handed world: Babylon's loader turns a file half round and mirrors its depth, which
 *   is its x mirrored; the faces are then wound so they face where their normals do (`facesOut`);
 * - the parts of one material are one piece, whatever meshes they were (`models.ts` joins the pieces of one look);
 * - a material's colour is its base colour as written (the client hands the number to a standard material, in the
 *   screen's own space); with a picture the colour is white, as the client leaves it.
 *
 * What it reads: indexed and plain triangle lists, floats and quantized integers normalized or not
 * (`KHR_mesh_quantization`), strided views, pictures in the file's own buffer (`EXT_texture_webp`, PNG, JPEG).
 * The extensions of materials a standard look has no use for are passed by. A file that needs a decoder it has
 * not (Draco, meshopt, Basis) is refused by name: none of the games' or the shared art's models do (checked
 * 2026-11-21: 123 files of my-game, 1,770 of `packages/assets`: `KHR_mesh_quantization` and `EXT_texture_webp`
 * alone are required). Skeletons, clips, morphs and cameras are not read: scenery stands still, but for a gate that
 * opens (`swing.ts`), whose moving parts are kept apart (`parseGlb`'s `partOf`).
 */
import type { PictureSampling } from '@v12-engine/render'
import { SURFACE_FLOATS, surfacesOf } from './surfaces'
import { type ModelSway, swayOf } from './sway'

/** How a material uses its picture's alpha */
export type ModelAlpha = 'opaque' | 'cutout'

export interface ModelMaterial {
	name: string
	/** Its colour where it has no picture (with one, white) */
	colour: [number, number, number]
	/** What its file multiplies its picture by, where it has a picture and a colour that is not white: drawn by the scenery, and by a unit whose look says `fileColours` */
	pictureColour?: [number, number, number]
	/** Which of the file's pictures it is painted with */
	image?: number
	alpha: ModelAlpha
	alphaCutOff: number
	/** Both sides drawn, and both lit */
	doubleSided: boolean
	emissive: [number, number, number]
	/** Which of the file's pictures says where it shines (its emissive texture), where it has one and shines at all */
	emissiveImage?: number
	/** How its picture is sampled, as its file says (its texture's sampler): the renderer's own where it says nothing */
	sampling?: PictureSampling
	/** How the map's wind moves it, where its file says (`extras.sway`): the scenery's alone (`sway.ts`) */
	sway?: ModelSway
}

/** A glTF sampler as the renderer's sampling: its wraps, its filters, its mips; anisotropic as Babylon's loader leaves a texture (4) */
export function samplingOf(sampler: { magFilter?: number; minFilter?: number; wrapS?: number; wrapT?: number } | undefined): PictureSampling | undefined {
	if (!sampler) return undefined
	const wrap = (code: number | undefined): 'clamp' | 'mirror' | 'repeat' => (code === 33071 ? 'clamp' : code === 33648 ? 'mirror' : 'repeat')
	const min = sampler.minFilter
	return {
		wrapU: wrap(sampler.wrapS),
		wrapV: wrap(sampler.wrapT),
		magFilter: sampler.magFilter === 9728 ? 'nearest' : 'linear',
		// 9728 nearest, 9729 linear (no mips); 9984 nearest-nearest, 9985 linear-nearest, 9986 nearest-linear, 9987 linear-linear
		minFilter: min === 9728 || min === 9984 || min === 9986 ? 'nearest' : 'linear',
		mips: min === 9728 || min === 9729 ? 'none' : min === 9984 || min === 9985 ? 'nearest' : 'linear'
	}
}

/** The triangles of one material, in the model's own place */
export interface ModelPiece {
	material: ModelMaterial
	positions: Float32Array
	normals: Float32Array
	uvs?: Float32Array
	/** Three floats a vertex where a part of it has colours in its vertices (`COLOR_0`): white for a part with none, as
	 * the client's `alike` made them; what its material's colour is drawn times */
	colours?: Float32Array
	/** What of it is of which surface (`_SURFACE`, `surfaces.ts`): three floats a vertex, across and down the repeating picture and
	 * which of the file's names (`ModelFile.surfaces`), under 0 for none. Where its file says so alone */
	surfaces?: Float32Array
	/** The part of the model that moves on its own it is of, where they were asked to be kept apart: 0, or none, stands still */
	part?: number
	indices: Uint32Array
}

export interface ModelImage {
	bytes: Uint8Array
	mime: string
}

export interface ModelFile {
	pieces: ModelPiece[]
	images: ModelImage[]
	/** The box around all of it */
	min: [number, number, number]
	max: [number, number, number]
	triangles: number
	/** The surfaces it says it is made of, by their names (`asset.extras.surfaces`, `surfaces.ts`): what its pieces' `surfaces` count */
	surfaces?: readonly string[]
}

/** What a file may require and this reads (or has no need to) */
const KNOWN = new Set([
	'KHR_mesh_quantization',
	'EXT_texture_webp',
	'KHR_materials_specular',
	'KHR_materials_ior',
	'KHR_materials_emissive_strength',
	'KHR_materials_unlit',
	'KHR_texture_transform'
])

interface Accessor {
	bufferView?: number
	byteOffset?: number
	componentType: number
	normalized?: boolean
	count: number
	type: string
}
export interface Gltf {
	asset?: { extras?: unknown }
	extensionsRequired?: string[]
	scene?: number
	scenes?: { nodes?: number[] }[]
	nodes?: { children?: number[]; mesh?: number; matrix?: number[]; translation?: number[]; rotation?: number[]; scale?: number[] }[]
	meshes?: { primitives: { attributes: Record<string, number>; indices?: number; material?: number; mode?: number }[] }[]
	materials?: {
		name?: string
		alphaMode?: string
		alphaCutoff?: number
		doubleSided?: boolean
		emissiveFactor?: number[]
		emissiveTexture?: { index: number }
		pbrMetallicRoughness?: { baseColorFactor?: number[]; baseColorTexture?: { index: number } }
		extras?: unknown
	}[]
	textures?: { source?: number; sampler?: number; extensions?: { EXT_texture_webp?: { source: number } } }[]
	/** How each texture is sampled: glTF's codes (wrap 33071 clamp, 33648 mirrored, 10497 repeat; 9728 nearest, 9729 linear, 9984 to 9987 with mips) */
	samplers?: { magFilter?: number; minFilter?: number; wrapS?: number; wrapT?: number }[]
	images?: { bufferView?: number; mimeType?: string; uri?: string }[]
	accessors?: Accessor[]
	bufferViews?: { buffer: number; byteOffset?: number; byteLength: number; byteStride?: number }[]
}

const COMPONENTS: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }

/** A column-major matrix times another (glTF's own: a point a column) */
export function times(a: ArrayLike<number>, b: ArrayLike<number>): number[] {
	const out = new Array<number>(16)
	for (let column = 0; column < 4; column++)
		for (let row = 0; row < 4; row++) {
			let sum = 0
			for (let k = 0; k < 4; k++) sum += a[k * 4 + row] * b[column * 4 + k]
			out[column * 4 + row] = sum
		}
	return out
}

/** A node's own matrix: as written, or of its place, turn and size */
export function nodeMatrix(node: NonNullable<Gltf['nodes']>[number]): number[] {
	if (node.matrix) return node.matrix
	const [x, y, z, w] = node.rotation ?? [0, 0, 0, 1]
	const [sx, sy, sz] = node.scale ?? [1, 1, 1]
	const [tx, ty, tz] = node.translation ?? [0, 0, 0]
	return [
		(1 - 2 * (y * y + z * z)) * sx,
		2 * (x * y + z * w) * sx,
		2 * (x * z - y * w) * sx,
		0,
		2 * (x * y - z * w) * sy,
		(1 - 2 * (x * x + z * z)) * sy,
		2 * (y * z + x * w) * sy,
		0,
		2 * (x * z + y * w) * sz,
		2 * (y * z - x * w) * sz,
		(1 - 2 * (x * x + y * y)) * sz,
		0,
		tx,
		ty,
		tz,
		1
	]
}

/** The normals of triangles that came without: each vertex the sum of its faces', as Babylon's `ComputeNormals` */
export function computeNormals(positions: Float32Array, indices: Uint32Array): Float32Array {
	const normals = new Float32Array(positions.length)
	for (let t = 0; t + 2 < indices.length; t += 3) {
		const a = indices[t] * 3
		const b = indices[t + 1] * 3
		const c = indices[t + 2] * 3
		const e1x = positions[b] - positions[a]
		const e1y = positions[b + 1] - positions[a + 1]
		const e1z = positions[b + 2] - positions[a + 2]
		const e2x = positions[c] - positions[a]
		const e2y = positions[c + 1] - positions[a + 1]
		const e2z = positions[c + 2] - positions[a + 2]
		const x = e1y * e2z - e1z * e2y
		const y = e1z * e2x - e1x * e2z
		const z = e1x * e2y - e1y * e2x
		for (const at of [a, b, c]) {
			normals[at] += x
			normals[at + 1] += y
			normals[at + 2] += z
		}
	}
	for (let i = 0; i < normals.length; i += 3) {
		const length = Math.hypot(normals[i], normals[i + 1], normals[i + 2]) || 1
		normals[i] /= length
		normals[i + 1] /= length
		normals[i + 2] /= length
	}
	return normals
}

/** A binary glTF opened: what it says, its numbers by accessor, its pictures and its materials (what `parseGlb` and the units' reader of skins both start from) */
export interface OpenedGlb {
	gltf: Gltf
	/** An accessor's numbers as floats (an integer said normalized, as its share of its range) or as they are */
	read(index: number, floats: boolean): Float32Array | Uint32Array
	images: ModelImage[]
	materials: ModelMaterial[]
	/** The material of a primitive that names none */
	blank: ModelMaterial
}

/**
 * A model's file as it was fetched, unpacked where it is gzipped (it begins `1f 8b`): a file of many clips is mostly
 * words, and is a quarter as big so. The browser unpacks it aside, off the thread that draws. Any other file as it is
 */
export async function unpacked(file: ArrayBuffer): Promise<ArrayBuffer> {
	const [first, second] = new Uint8Array(file, 0, Math.min(file.byteLength, 2))
	if (first !== 0x1f || second !== 0x8b) return file
	return new Response(new Blob([file]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}

/** Opens a binary glTF. Throws where it is none, or needs what is not read here */
export function openGlb(file: ArrayBuffer): OpenedGlb {
	const view = new DataView(file)
	if (view.byteLength < 20 || view.getUint32(0, true) !== 0x46546c67) throw new Error('not a binary glTF file')
	let json: Gltf | undefined
	let binary: Uint8Array | undefined
	for (let at = 12; at + 8 <= view.byteLength; ) {
		const length = view.getUint32(at, true)
		const type = view.getUint32(at + 4, true)
		const chunk = new Uint8Array(file, at + 8, length)
		if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(chunk)) as Gltf
		else if (type === 0x004e4942) binary = chunk
		at += 8 + length + ((4 - (length % 4)) % 4)
	}
	if (!json) throw new Error('a binary glTF file with nothing said in it')
	const gltf = json
	const unread = (gltf.extensionsRequired ?? []).filter((name) => !KNOWN.has(name))
	if (unread.length) throw new Error(`the file needs ${unread.join(', ')}, which the scenery's loader does not read`)

	const bytesOf = (index: number): Uint8Array => {
		const bufferView = gltf.bufferViews?.[index]
		if (!bufferView || bufferView.buffer !== 0 || !binary) throw new Error('a view of a buffer that is not in the file')
		return binary.subarray(bufferView.byteOffset ?? 0, (bufferView.byteOffset ?? 0) + bufferView.byteLength)
	}
	/** An accessor's numbers as floats (an integer said normalized, as its share of its range) or as they are */
	const read = (index: number, floats: boolean): Float32Array | Uint32Array => {
		const accessor = gltf.accessors?.[index]
		if (!accessor || accessor.bufferView === undefined) throw new Error('an accessor with no data')
		const size = COMPONENTS[accessor.type]
		const bytes = bytesOf(accessor.bufferView)
		const data = new DataView(bytes.buffer, bytes.byteOffset + (accessor.byteOffset ?? 0))
		const type = accessor.componentType
		const width = type === 5120 || type === 5121 ? 1 : type === 5122 || type === 5123 ? 2 : 4
		const stride = gltf.bufferViews![accessor.bufferView].byteStride || width * size
		const out = floats ? new Float32Array(accessor.count * size) : new Uint32Array(accessor.count * size)
		const scale = !accessor.normalized ? 1 : type === 5120 ? 1 / 127 : type === 5121 ? 1 / 255 : type === 5122 ? 1 / 32767 : type === 5123 ? 1 / 65535 : 1
		// numbers packed one after another: read as an array of their type, copied whole the browser's own way where they
		// are as they are, rather than one at a time (a character's clips, a few thousand keys each, in a few milliseconds
		// less of a frame)
		const at = bytes.byteOffset + (accessor.byteOffset ?? 0)
		if (stride === width * size && at % width === 0 && at + out.length * width <= bytes.buffer.byteLength) {
			const whole =
				type === 5126
					? new Float32Array(bytes.buffer, at, out.length)
					: type === 5125
						? new Uint32Array(bytes.buffer, at, out.length)
						: type === 5123
							? new Uint16Array(bytes.buffer, at, out.length)
							: type === 5122
								? new Int16Array(bytes.buffer, at, out.length)
								: type === 5121
									? new Uint8Array(bytes.buffer, at, out.length)
									: new Int8Array(bytes.buffer, at, out.length)
			if (!accessor.normalized) out.set(whole)
			else for (let i = 0; i < out.length; i++) out[i] = Math.max(whole[i] * scale, -1)
			return out
		}
		for (let i = 0; i < accessor.count; i++)
			for (let k = 0; k < size; k++) {
				const at = i * stride + k * width
				const value =
					type === 5126
						? data.getFloat32(at, true)
						: type === 5125
							? data.getUint32(at, true)
							: type === 5123
								? data.getUint16(at, true)
								: type === 5122
									? data.getInt16(at, true)
									: type === 5121
										? data.getUint8(at)
										: data.getInt8(at)
				out[i * size + k] = accessor.normalized ? Math.max(value * scale, -1) : value
			}
		return out
	}

	const images: ModelImage[] = (gltf.images ?? []).map((image) => {
		if (image.bufferView === undefined) throw new Error('a picture that is not in the file')
		return { bytes: bytesOf(image.bufferView), mime: image.mimeType ?? 'image/png' }
	})
	const materials: ModelMaterial[] = (gltf.materials ?? []).map((material, index) => {
		const pbr = material.pbrMetallicRoughness ?? {}
		const texture = pbr.baseColorTexture === undefined ? undefined : gltf.textures?.[pbr.baseColorTexture.index]
		const image = texture?.extensions?.EXT_texture_webp?.source ?? texture?.source
		const factor = pbr.baseColorFactor ?? [1, 1, 1, 1]
		const emissive: [number, number, number] = [material.emissiveFactor?.[0] ?? 0, material.emissiveFactor?.[1] ?? 0, material.emissiveFactor?.[2] ?? 0]
		// (its emissive picture only where its emissive colour is not black: the client's `ownMaterial` takes neither otherwise)
		const shining = material.emissiveTexture === undefined || !emissive.some((value) => value > 0) ? undefined : gltf.textures?.[material.emissiveTexture.index]
		// (a picture blended is cut out instead, as the client cuts out those that only cut: `cutOut`; one with no
		// picture is solid. TODO: what is truly see-through, blended after the rest)
		const cuts = material.alphaMode === 'MASK' || (material.alphaMode === 'BLEND' && image !== undefined)
		const sway = swayOf(material.extras)
		const sampling = image === undefined || texture?.sampler === undefined ? undefined : samplingOf(gltf.samplers?.[texture.sampler])
		return {
			...(sampling && { sampling }),
			...(sway && { sway }),
			name: material.name ?? `material ${index}`,
			colour: image === undefined ? [factor[0], factor[1], factor[2]] : [1, 1, 1],
			...(image !== undefined && factor.slice(0, 3).some((value) => value !== 1) && { pictureColour: [factor[0], factor[1], factor[2]] as [number, number, number] }),
			image,
			alpha: cuts && image !== undefined ? 'cutout' : 'opaque',
			alphaCutOff: cuts ? (material.alphaCutoff ?? 0.5) : 0,
			doubleSided: material.doubleSided ?? false,
			emissive,
			emissiveImage: shining?.extensions?.EXT_texture_webp?.source ?? shining?.source
		}
	})
	const blank: ModelMaterial = { name: 'none', colour: [1, 1, 1], alpha: 'opaque', alphaCutOff: 0, doubleSided: false, emissive: [0, 0, 0] }
	return { gltf, read, images, materials, blank }
}

/**
 * Reads a binary glTF, or one opened already. `partOf` says which part of the model each node's triangles are of: those
 * of different parts are different pieces. Throws where it is none, or needs what is not read here
 */
export function parseGlb(file: ArrayBuffer | OpenedGlb, partOf?: (node: number) => number): ModelFile {
	const { gltf, read, images, materials, blank } = file instanceof ArrayBuffer ? openGlb(file) : file
	const surfaces = surfacesOf(gltf.asset?.extras)

	// every primitive of every node of the scene, where its node puts it, gathered by material
	interface Gathered {
		material: ModelMaterial
		part: number
		positions: number[]
		normals: number[]
		uvs: number[]
		colours: number[]
		surfaces: number[]
		indices: number[]
		textured: boolean
		coloured: boolean
		surfaced: boolean
	}
	const gathered = new Map<string, Gathered>()
	// (Babylon's loader stands a file in its left-handed world by a root turned half round with its depth mirrored:
	// x mirrored, in all)
	const MIRROR = [-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
	const visit = (index: number, parent: number[]): void => {
		const node = gltf.nodes?.[index]
		if (!node) return
		const world = times(parent, nodeMatrix(node))
		for (const child of node.children ?? []) visit(child, world)
		if (node.mesh === undefined) return
		const m = world
		// how normals go: by the inverse of the matrix, transposed (its cofactors)
		const n = [
			m[5] * m[10] - m[6] * m[9],
			m[6] * m[8] - m[4] * m[10],
			m[4] * m[9] - m[5] * m[8],
			m[2] * m[9] - m[1] * m[10],
			m[0] * m[10] - m[2] * m[8],
			m[1] * m[8] - m[0] * m[9],
			m[1] * m[6] - m[2] * m[5],
			m[2] * m[4] - m[0] * m[6],
			m[0] * m[5] - m[1] * m[4]
		]
		const mirrored = m[0] * n[0] + m[1] * n[1] + m[2] * n[2] < 0
		for (const primitive of gltf.meshes?.[node.mesh]?.primitives ?? []) {
			if ((primitive.mode ?? 4) !== 4 || primitive.attributes.POSITION === undefined) continue
			const material = primitive.material === undefined ? blank : materials[primitive.material]
			const part = partOf?.(index) ?? 0
			const key = `${primitive.material ?? 'none'}|${part}`
			let into = gathered.get(key)
			if (!into)
				gathered.set(
					key,
					(into = { material, part, positions: [], normals: [], uvs: [], colours: [], surfaces: [], indices: [], textured: false, coloured: false, surfaced: false })
				)
			const positions = read(primitive.attributes.POSITION, true)
			const first = into.positions.length / 3
			const count = positions.length / 3
			const indices = primitive.indices === undefined ? Uint32Array.from({ length: count }, (_, i) => i) : (read(primitive.indices, false) as Uint32Array)
			const normals =
				primitive.attributes.NORMAL === undefined ? computeNormals(positions as Float32Array, indices) : read(primitive.attributes.NORMAL, true)
			const uvs = primitive.attributes.TEXCOORD_0 !== undefined ? read(primitive.attributes.TEXCOORD_0, true) : undefined
			// (a lighter level's file is made without its pictures and drawn with its full model's: its UVs are read whatever its material says)
			if (uvs && !into.textured) {
				into.textured = true
				while (into.uvs.length < first * 2) into.uvs.push(0)
			}
			// (the colours of its vertices, RGB or RGBA; the parts before it with none white)
			const colourAt = primitive.attributes.COLOR_0
			const colours = colourAt !== undefined ? read(colourAt, true) : undefined
			const across = colours ? COMPONENTS[gltf.accessors![colourAt!].type] : 0
			if (colours && !into.coloured) {
				into.coloured = true
				while (into.colours.length < first * 3) into.colours.push(1)
			}
			// (what of it is of which surface, across and down in widths of its picture; the parts before it of none)
			const surfaceAt = surfaces ? primitive.attributes._SURFACE : undefined
			const laid = surfaceAt !== undefined ? read(surfaceAt, true) : undefined
			const wide = laid ? COMPONENTS[gltf.accessors![surfaceAt!].type] : 0
			if (laid && !into.surfaced) {
				into.surfaced = true
				while (into.surfaces.length < first * SURFACE_FLOATS) into.surfaces.push(0, 0, -1)
			}
			for (let i = 0; i < count; i++) {
				const x = positions[i * 3]
				const y = positions[i * 3 + 1]
				const z = positions[i * 3 + 2]
				into.positions.push(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14])
				const nx = normals[i * 3]
				const ny = normals[i * 3 + 1]
				const nz = normals[i * 3 + 2]
				let ox = n[0] * nx + n[3] * ny + n[6] * nz
				let oy = n[1] * nx + n[4] * ny + n[7] * nz
				let oz = n[2] * nx + n[5] * ny + n[8] * nz
				// (the cofactors of a mirrored matrix turn a normal inside out)
				const length = (Math.hypot(ox, oy, oz) || 1) * (mirrored ? -1 : 1)
				ox /= length
				oy /= length
				oz /= length
				into.normals.push(ox, oy, oz)
				if (into.textured) into.uvs.push(uvs ? uvs[i * 2] : 0, uvs ? uvs[i * 2 + 1] : 0)
				if (into.coloured)
					if (colours) into.colours.push(colours[i * across], colours[i * across + 1], colours[i * across + 2])
					else into.colours.push(1, 1, 1)
				if (into.surfaced)
					if (laid) into.surfaces.push(laid[i * wide] / surfaces!.per, laid[i * wide + 1] / surfaces!.per, laid[i * wide + 2])
					else into.surfaces.push(0, 0, -1)
			}
			// (a mesh that stands mirrored has its faces wound the other way round once that is in its vertices)
			for (let t = 0; t + 2 < indices.length; t += 3)
				into.indices.push(first + indices[t], first + indices[mirrored ? t + 2 : t + 1], first + indices[mirrored ? t + 1 : t + 2])
		}
	}
	const scene = gltf.scenes?.[gltf.scene ?? 0]
	for (const root of scene?.nodes ?? (gltf.nodes ?? []).map((_, index) => index)) visit(root, MIRROR)

	const pieces: ModelPiece[] = [...gathered.values()]
		.filter((each) => each.indices.length)
		.map((each) => ({
			material: each.material,
			positions: Float32Array.from(each.positions),
			normals: Float32Array.from(each.normals),
			uvs: each.textured ? Float32Array.from(each.uvs) : undefined,
			...(each.coloured && { colours: Float32Array.from(each.colours) }),
			...(each.surfaced && { surfaces: Float32Array.from(each.surfaces) }),
			...(each.part && { part: each.part }),
			indices: Uint32Array.from(each.indices)
		}))
	// the faces wound to face where their normals do, all of the model alike (the client's `facesOut`), as the
	// renderer takes a front face: Babylon's way, (b - a) x (c - a) away from the normal in this left-handed world.
	// (The client's rule keeps the other winding: Babylon draws a glTF file under a mirror it keeps in the mesh's
	// matrix, whose negative determinant turns which side is culled; here the mirror is in the vertices. Wound the
	// client's way every face was a back face to the renderer: a one-sided model drawn inside out, a two-sided one lit
	// by the normal of its far side)
	let agree = 0
	for (const { positions, normals, indices } of pieces)
		for (let t = 0; t + 2 < indices.length; t += 3) {
			const a = indices[t] * 3
			const b = indices[t + 1] * 3
			const c = indices[t + 2] * 3
			const e1x = positions[b] - positions[a]
			const e1y = positions[b + 1] - positions[a + 1]
			const e1z = positions[b + 2] - positions[a + 2]
			const e2x = positions[c] - positions[a]
			const e2y = positions[c + 1] - positions[a + 1]
			const e2z = positions[c + 2] - positions[a + 2]
			agree += Math.sign((e1y * e2z - e1z * e2y) * normals[a] + (e1z * e2x - e1x * e2z) * normals[a + 1] + (e1x * e2y - e1y * e2x) * normals[a + 2])
		}
	if (agree > 0)
		for (const { indices } of pieces)
			for (let t = 0; t + 2 < indices.length; t += 3) {
				const second = indices[t + 1]
				indices[t + 1] = indices[t + 2]
				indices[t + 2] = second
			}
	const min: [number, number, number] = [Infinity, Infinity, Infinity]
	const max: [number, number, number] = [-Infinity, -Infinity, -Infinity]
	let triangles = 0
	for (const { positions, indices } of pieces) {
		triangles += indices.length / 3
		for (let i = 0; i < positions.length; i++) {
			const axis = i % 3
			if (positions[i] < min[axis]) min[axis] = positions[i]
			if (positions[i] > max[axis]) max[axis] = positions[i]
		}
	}
	if (!pieces.length) {
		min.fill(0)
		max.fill(0)
	}
	return { pieces, images, min, max, triangles, ...(surfaces && { surfaces: surfaces.names }) }
}
