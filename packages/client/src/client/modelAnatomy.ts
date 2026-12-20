/*
 * What a model file is made of, read from the file itself (a GLB: its JSON and the pictures in it), with no engine: its
 * nodes and what each draws, the parts of each mesh (a primitive: a draw of its own, in one material) with their
 * vertices, triangles and what each vertex carries, its materials, textures, skeleton and animations, the extensions
 * it needs and what it costs to load and keep on the graphics card. The editor shows it for a model picked in Content
 * or the Assets panel (the Inspector's Model view); a game or a tool can read any file with it (`modelAnatomy`).
 */

/**
 * A primitive of a mesh: one draw, in one material
 *
 * @beta
 */
export interface PrimitiveFacts {
	/** Which it is of its mesh's */
	index: number
	/** The mesh Babylon makes of it, by name: what the stage outlines for it */
	drawnAs: string
	/** Vertices of the primitive */
	vertices: number
	/** Triangles of the primitive */
	triangles: number
	/** How its vertices make shapes: triangles almost always; strips, fans, lines or points */
	mode: 'triangles' | 'strip' | 'fan' | 'lines' | 'points'
	/** Indexed (the vertices shared between triangles) or not */
	indexed: boolean
	/** What each vertex carries: POSITION, NORMAL, TEXCOORD_0, JOINTS_0... */
	attributes: string[]
	/** The index of the file's material it is drawn with; none when it has none */
	material?: number
	/** Shapes it can be blended into (morph targets) */
	targets: number
	/** Bytes of its vertices and indices, as they go to the graphics card */
	vertexBytes: number
	/** Bytes of its indices on the graphics card */
	indexBytes: number
	/** Squeezed in the file (Draco), unpacked on loading */
	compressed: boolean
	/** Its corners, in its own place: before the nodes above it move it */
	min?: [number, number, number]
	/** The primitive's other corner of the box around it, in its own place */
	max?: [number, number, number]
}

/**
 * A node of the file: what it draws, and what hangs from it
 *
 * @beta
 */
export interface AnatomyNode {
	/** Its place among the file's nodes */
	index: number
	/** As the file names it, or `node` and its place where it does not */
	name: string
	/** A bone of a skeleton (moved by animations, drawing nothing), a mesh, or a node that only holds others */
	kind: 'mesh' | 'bone' | 'node'
	/** The mesh it draws, by its name and index, and its parts */
	mesh?: { index: number; name: string; primitives: PrimitiveFacts[] }
	/** The skeleton that bends it */
	skin?: number
	/** The nodes that hang from it */
	children: AnatomyNode[]
}

/**
 * A material of the file, as its maker set it: before the game's own replaces it
 *
 * @beta
 */
export interface MaterialFacts {
	/** Its place among the file's materials */
	index: number
	/** As the file names it */
	name: string
	/** Lit as metal and roughness say (PBR), or its colour alone (unlit) */
	kind: 'pbr' | 'unlit'
	/** Its colour, red, green, blue and alpha from 0 to 1, over its colour texture */
	color: [number, number, number, number]
	/** How much metal it is, and how rough, from 0 to 1 */
	metallic: number
	/** How rough the surface is, 0 smooth to 1 rough */
	roughness: number
	/** The light it gives of itself */
	emissive: [number, number, number]
	/** Solid, cut where its alpha is under `alphaCutoff`, or blended with what is behind it */
	alpha: 'opaque' | 'mask' | 'blend'
	/** The alpha value under which a `mask` material is cut away, 0..1 */
	alphaCutoff?: number
	/** Drawn from behind too */
	doubleSided: boolean
	/** The textures it reads, by what for */
	textures: { slot: 'color' | 'metal & roughness' | 'normal' | 'occlusion' | 'emissive' | string; texture: number }[]
	/** The glTF extensions it is written with (`KHR_materials_unlit`...) */
	extensions: string[]
}

/**
 * A texture of the file: its picture, how big it is in the file and on the graphics card, and who uses it
 *
 * @beta
 */
export interface TextureFacts {
	/** Its place among the file's textures */
	index: number
	/** As the file names it, or its picture, or its picture's file */
	name: string
	/** The picture it shows: in the file, or a file next to it */
	image: number
	/** What kind of picture: `image/png`, `image/jpeg`, `image/webp`, `image/ktx2` */
	mime?: string
	/** Its size in pixels, read from the picture: not known for one in a file next to the model */
	width?: number
	/** The picture's height in pixels, read from the picture */
	height?: number
	/** In the file */
	bytes?: number
	/** On the graphics card, with its smaller copies (mipmaps): four bytes a pixel, unless it is squeezed (KTX2) */
	memory?: number
	/** The materials that use it */
	usedBy: number[]
	/** How it is read: smooth or blocky, repeated, mirrored or clamped */
	filter: string
	/** How it is wrapped outside 0..1: repeated, mirrored or clamped */
	wrap: string
}

/**
 * An animation of the file: how long, how many keys and tracks
 *
 * @beta
 */
export interface AnimationFacts {
	/** Its place among the file's animations */
	index: number
	/** As the file names it: what `ModelDef.animations` says it by */
	name: string
	/** How long it plays, at normal speed */
	seconds: number
	/** Keys of the longest track */
	frames: number
	/** Tracks: a node's place, turn, size or shapes */
	channels: number
	/** Nodes it moves */
	nodes: number
}

/**
 * A skeleton of the file
 *
 * @beta
 */
export interface SkinFacts {
	/** Its place among the file's skins */
	index: number
	/** As the file names it */
	name: string
	/** How many bones it has */
	bones: number
	/** The most bones a vertex follows: four for each set of joints */
	influences: number
}

/**
 * What a model file is made of (`modelAnatomy`)
 *
 * @beta
 */
export interface ModelAnatomy {
	/** The file itself: how big, which glTF, what made it, the extensions it uses and those it cannot be read without */
	file: {
		bytes: number
		version: string
		generator?: string
		extensionsUsed: string[]
		extensionsRequired: string[]
		/**
		 * The files beside it its clips are in, as its asset says (a rig's, which its characters share: `rig_medium_clips.glb`).
		 * Their clips are not in `animations`, which are the file's own
		 */
		clipsIn?: string[]
	}
	/** How much of each there is, all of it */
	totals: {
		nodes: number
		meshes: number
		/** Draws, as the file has them: a primitive is one */
		primitives: number
		vertices: number
		triangles: number
		materials: number
		textures: number
		bones: number
		animations: number
		morphTargets: number
		vertexBytes: number
		indexBytes: number
		/** On the graphics card, its textures with their mipmaps */
		textureMemory: number
	}
	/**
	 * Which way is up in the file, told from its shape: the skeleton's joints, or the bounds of what it draws, in the
	 * place its nodes put them (`upAxisOf`). `z` is a file made Z-up, that `ModelDef.up: 'z'` stands upright
	 */
	up: 'y' | 'z'
	/** The scene of the file: its top nodes, each with what hangs from it */
	tree: AnatomyNode[]
	/** Its materials, textures, animations and skeletons, in the order of the file */
	materials: MaterialFacts[]
	/** The textures of the file */
	textures: TextureFacts[]
	/** The animations of the file */
	animations: AnimationFacts[]
	/** The skeletons of the file */
	skins: SkinFacts[]
}

// ---- the glTF JSON, as much of it as is read here

interface GltfAccessor {
	bufferView?: number
	byteOffset?: number
	componentType: number
	count: number
	type: string
	min?: number[]
	max?: number[]
}
interface GltfPrimitive {
	attributes: Record<string, number>
	indices?: number
	material?: number
	mode?: number
	targets?: Record<string, number>[]
	extensions?: Record<string, unknown>
}
interface GltfTextureInfo {
	index: number
}
interface GltfMaterial {
	name?: string
	pbrMetallicRoughness?: {
		baseColorFactor?: number[]
		metallicFactor?: number
		roughnessFactor?: number
		baseColorTexture?: GltfTextureInfo
		metallicRoughnessTexture?: GltfTextureInfo
	}
	normalTexture?: GltfTextureInfo
	occlusionTexture?: GltfTextureInfo
	emissiveTexture?: GltfTextureInfo
	emissiveFactor?: number[]
	alphaMode?: string
	alphaCutoff?: number
	doubleSided?: boolean
	extensions?: Record<string, unknown>
}
interface GltfNode {
	name?: string
	mesh?: number
	skin?: number
	children?: number[]
	matrix?: number[]
	translation?: number[]
	rotation?: number[]
	scale?: number[]
}
interface Gltf {
	asset?: { version?: string; generator?: string; extras?: { clips?: unknown; up?: unknown; upAxis?: unknown } }
	extensionsUsed?: string[]
	extensionsRequired?: string[]
	accessors?: GltfAccessor[]
	bufferViews?: { buffer: number; byteOffset?: number; byteLength: number }[]
	nodes?: GltfNode[]
	meshes?: { name?: string; primitives: GltfPrimitive[] }[]
	materials?: GltfMaterial[]
	textures?: { name?: string; source?: number; sampler?: number; extensions?: Record<string, { source?: number }> }[]
	images?: { name?: string; uri?: string; mimeType?: string; bufferView?: number }[]
	samplers?: { magFilter?: number; minFilter?: number; wrapS?: number; wrapT?: number }[]
	skins?: { name?: string; joints: number[] }[]
	animations?: { name?: string; channels: { sampler: number; target: { node?: number; path: string } }[]; samplers: { input: number }[] }[]
	scenes?: { nodes?: number[] }[]
	scene?: number
}

const COMPONENTS: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 }
const COMPONENT_BYTES: Record<number, number> = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }
const MODES: PrimitiveFacts['mode'][] = ['points', 'lines', 'lines', 'lines', 'triangles', 'strip', 'fan']

/** The JSON of a GLB and its binary chunk. A file that is not a GLB is read as glTF's JSON alone */
function chunks(file: ArrayBuffer): { json: Gltf; bin?: Uint8Array } {
	const view = new DataView(file)
	// "glTF", in little-endian
	if (file.byteLength < 12 || view.getUint32(0, true) !== 0x46546c67) return { json: JSON.parse(new TextDecoder().decode(file)) as Gltf }
	let json: Gltf | undefined
	let bin: Uint8Array | undefined
	for (let at = 12; at + 8 <= file.byteLength;) {
		const length = view.getUint32(at, true)
		const type = view.getUint32(at + 4, true)
		const data = new Uint8Array(file, at + 8, length)
		// "JSON", "BIN\0"
		if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(data)) as Gltf
		else if (type === 0x004e4942) bin = data
		at += 8 + length + ((4 - (length % 4)) % 4)
	}
	if (!json) throw new Error('a GLB without its JSON')
	return { json, bin }
}

/** A node's own matrix (column-major), from its `matrix` or its translation, rotation and scale */
function localMatrix(node: GltfNode): number[] {
	if (node.matrix?.length === 16) return node.matrix
	const [x, y, z, w] = node.rotation?.length === 4 ? node.rotation : [0, 0, 0, 1]
	const [sx, sy, sz] = node.scale?.length === 3 ? node.scale : [1, 1, 1]
	const [tx, ty, tz] = node.translation?.length === 3 ? node.translation : [0, 0, 0]
	return [
		(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
		2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
		2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0,
		tx, ty, tz, 1
	]
}
const multiply = (a: number[], b: number[]): number[] => {
	const out = new Array<number>(16).fill(0)
	for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) out[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]
	return out
}
const apply = (m: number[], [x, y, z]: number[]): [number, number, number] => [
	m[0] * x + m[4] * y + m[8] * z + m[12],
	m[1] * x + m[5] * y + m[9] * z + m[13],
	m[2] * x + m[6] * y + m[10] * z + m[14]
]

/**
 * Which way is up in a glTF file. glTF is Y-up, and a file made Z-up (a Blender export with +Y Up off, a CAD or GIS
 * tool's) lies on its back. It is told by the shape: the skeleton's joints where there are some, else the bounds of
 * what the file draws, each in the place the nodes put it. Z is up when the thing is taller along Z than along Y by a
 * third, and than it is wide; a maker's note (`asset.extras.up` or `upAxis`, 'z' or '+z') decides before the shape does.
 * A long low thing (a bridge, a horse) made Z-up cannot be told from one made Y-up: left as Y
 *
 * @internal
 */
export function upAxisOf(json: object): 'y' | 'z' {
	const gltf = json as Gltf
	const said = String(gltf.asset?.extras?.up ?? gltf.asset?.extras?.upAxis ?? '').toLowerCase()
	if (/^[+]?z/.test(said)) return 'z'
	if (/^[+]?y/.test(said)) return 'y'
	const nodes = gltf.nodes ?? []
	const world: (number[] | undefined)[] = []
	const walk = (index: number, parent: number[], depth: number) => {
		if (depth > 64 || !nodes[index]) return
		const matrix = multiply(parent, localMatrix(nodes[index]))
		world[index] = matrix
		for (const child of nodes[index].children ?? []) walk(child, matrix, depth + 1)
	}
	const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
	const below = new Set(nodes.flatMap((node) => node.children ?? []))
	const tops = gltf.scenes?.[gltf.scene ?? 0]?.nodes ?? nodes.map((_, index) => index).filter((index) => !below.has(index))
	for (const top of tops) walk(top, identity, 0)
	let points: number[][] = []
	for (const joint of (gltf.skins ?? []).flatMap((skin) => skin.joints)) {
		const matrix = world[joint]
		if (matrix) points.push([matrix[12], matrix[13], matrix[14]])
	}
	// a rig of a few joints is no shape to tell by: the bounds of the drawing say it
	if (points.length < 3) {
		points = []
		nodes.forEach((node, index) => {
			const matrix = world[index]
			if (node.mesh === undefined || !matrix) return
			for (const primitive of gltf.meshes?.[node.mesh]?.primitives ?? []) {
				const box = gltf.accessors?.[primitive.attributes.POSITION]
				if (box?.min?.length !== 3 || box.max?.length !== 3) continue
				for (const x of [box.min[0], box.max[0]])
					for (const y of [box.min[1], box.max[1]]) for (const z of [box.min[2], box.max[2]]) points.push(apply(matrix, [x, y, z]))
			}
		})
	}
	if (!points.length) return 'y'
	const span = (axis: number) => Math.max(...points.map((p) => p[axis])) - Math.min(...points.map((p) => p[axis]))
	return span(2) > span(1) * 1.33 && span(2) > span(0) ? 'z' : 'y'
}

/**
 * How big a picture is, from its first bytes: PNG, JPEG, WebP or KTX2. Nothing for what is not one of those
 *
 * @internal
 */
export function pictureSize(bytes: Uint8Array): { width: number; height: number } | undefined {
	const at = (i: number) => bytes[i] ?? 0
	const u16be = (i: number) => (at(i) << 8) | at(i + 1)
	const u32be = (i: number) => ((at(i) << 24) | (at(i + 1) << 16) | (at(i + 2) << 8) | at(i + 3)) >>> 0
	const u32le = (i: number) => (at(i) | (at(i + 1) << 8) | (at(i + 2) << 16) | (at(i + 3) << 24)) >>> 0
	const text = (i: number, n: number) => String.fromCharCode(...bytes.subarray(i, i + n))
	if (at(0) === 0x89 && text(1, 3) === 'PNG') return { width: u32be(16), height: u32be(20) }
	if (at(0) === 0xff && at(1) === 0xd8) {
		// the frame's header, past the others
		for (let i = 2; i + 9 < bytes.length;) {
			if (at(i) !== 0xff) return undefined
			const marker = at(i + 1)
			if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc)
				return { width: u16be(i + 7), height: u16be(i + 5) }
			i += 2 + u16be(i + 2)
		}
		return undefined
	}
	if (text(0, 4) === 'RIFF' && text(8, 4) === 'WEBP') {
		const kind = text(12, 4)
		if (kind === 'VP8 ') return { width: (at(26) | (at(27) << 8)) & 0x3fff, height: (at(28) | (at(29) << 8)) & 0x3fff }
		if (kind === 'VP8L') {
			const bits = u32le(21)
			return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 }
		}
		if (kind === 'VP8X') return { width: 1 + (at(24) | (at(25) << 8) | (at(26) << 16)), height: 1 + (at(27) | (at(28) << 8) | (at(29) << 16)) }
		return undefined
	}
	if (text(1, 6) === 'KTX 20') return { width: u32le(20), height: u32le(24) }
	return undefined
}

const FILTERS: Record<number, string> = { 9728: 'blocky', 9729: 'smooth', 9984: 'blocky', 9985: 'smooth', 9986: 'blocky', 9987: 'smooth' }
const WRAPS: Record<number, string> = { 33071: 'clamped', 33648: 'mirrored', 10497: 'repeated' }

/**
 * What a model file is made of: a GLB (or glTF's JSON alone), as its bytes
 *
 * @beta
 */
export function modelAnatomy(file: ArrayBuffer): ModelAnatomy {
	const { json, bin } = chunks(file)
	const accessors = json.accessors ?? []
	const bytesOf = (index: number | undefined) => {
		const accessor = index === undefined ? undefined : accessors[index]
		return accessor ? accessor.count * (COMPONENTS[accessor.type] ?? 1) * (COMPONENT_BYTES[accessor.componentType] ?? 4) : 0
	}
	const nodes = json.nodes ?? []
	const bones = new Set((json.skins ?? []).flatMap((skin) => skin.joints))

	const primitivesOf = (nodeIndex: number, meshIndex: number): PrimitiveFacts[] => {
		const mesh = json.meshes?.[meshIndex]
		if (!mesh) return []
		// the loader's names: the node's for one primitive, the node's and the primitive's for several
		const name = nodes[nodeIndex]?.name || `node${nodeIndex}`
		return mesh.primitives.map((primitive, index) => {
			const position = accessors[primitive.attributes.POSITION]
			const vertices = position?.count ?? 0
			const mode = MODES[primitive.mode ?? 4] ?? 'triangles'
			const drawn = primitive.indices !== undefined ? (accessors[primitive.indices]?.count ?? 0) : vertices
			const triangles = mode === 'triangles' ? Math.floor(drawn / 3) : mode === 'strip' || mode === 'fan' ? Math.max(0, drawn - 2) : 0
			return {
				index,
				drawnAs: mesh.primitives.length === 1 ? name : `${name}_primitive${index}`,
				vertices,
				triangles,
				mode,
				indexed: primitive.indices !== undefined,
				attributes: Object.keys(primitive.attributes),
				material: primitive.material,
				targets: primitive.targets?.length ?? 0,
				vertexBytes: Object.values(primitive.attributes).reduce((sum, accessor) => sum + bytesOf(accessor), 0),
				indexBytes: bytesOf(primitive.indices),
				compressed: !!primitive.extensions?.KHR_draco_mesh_compression,
				min: position?.min?.length === 3 ? (position.min as [number, number, number]) : undefined,
				max: position?.max?.length === 3 ? (position.max as [number, number, number]) : undefined
			}
		})
	}

	const nodeOf = (index: number, seen: Set<number>): AnatomyNode => {
		seen.add(index)
		const node = nodes[index] ?? {}
		const mesh = node.mesh
		return {
			index,
			name: node.name || `node${index}`,
			kind: mesh !== undefined ? 'mesh' : bones.has(index) ? 'bone' : 'node',
			mesh: mesh !== undefined ? { index: mesh, name: json.meshes?.[mesh]?.name ?? `mesh${mesh}`, primitives: primitivesOf(index, mesh) } : undefined,
			skin: node.skin,
			children: (node.children ?? []).filter((child) => !seen.has(child)).map((child) => nodeOf(child, seen))
		}
	}
	const seen = new Set<number>()
	const scene = json.scenes?.[json.scene ?? 0]
	// the scene's top nodes; without a scene, every node nothing hangs from
	const children = new Set(nodes.flatMap((node) => node.children ?? []))
	const tops = scene?.nodes ?? nodes.map((_, index) => index).filter((index) => !children.has(index))
	const tree = tops.map((index) => nodeOf(index, seen))

	const materials: MaterialFacts[] = (json.materials ?? []).map((material, index) => {
		const pbr = material.pbrMetallicRoughness ?? {}
		const slots: [MaterialFacts['textures'][number]['slot'], GltfTextureInfo | undefined][] = [
			['color', pbr.baseColorTexture],
			['metal & roughness', pbr.metallicRoughnessTexture],
			['normal', material.normalTexture],
			['occlusion', material.occlusionTexture],
			['emissive', material.emissiveTexture]
		]
		const color = pbr.baseColorFactor ?? [1, 1, 1, 1]
		const emissive = material.emissiveFactor ?? [0, 0, 0]
		return {
			index,
			name: material.name ?? `material${index}`,
			kind: material.extensions?.KHR_materials_unlit ? 'unlit' : 'pbr',
			color: [color[0], color[1], color[2], color[3]] as MaterialFacts['color'],
			metallic: pbr.metallicFactor ?? 1,
			roughness: pbr.roughnessFactor ?? 1,
			emissive: [emissive[0], emissive[1], emissive[2]] as MaterialFacts['emissive'],
			alpha: material.alphaMode === 'BLEND' ? 'blend' : material.alphaMode === 'MASK' ? 'mask' : 'opaque',
			alphaCutoff: material.alphaMode === 'MASK' ? (material.alphaCutoff ?? 0.5) : undefined,
			doubleSided: !!material.doubleSided,
			textures: slots.flatMap(([slot, info]) => (info ? [{ slot, texture: info.index }] : [])),
			extensions: Object.keys(material.extensions ?? {})
		}
	})

	const textures: TextureFacts[] = (json.textures ?? []).map((texture, index) => {
		// a squeezed picture (KTX2, WebP) is named by its extension
		const image = texture.source ?? Object.values(texture.extensions ?? {}).find((extension) => extension.source !== undefined)?.source ?? -1
		const picture = json.images?.[image]
		const view = picture?.bufferView !== undefined ? json.bufferViews?.[picture.bufferView] : undefined
		const bytes = view && bin ? bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength) : undefined
		const size = bytes && pictureSize(bytes)
		const ktx = picture?.mimeType === 'image/ktx2'
		const sampler = texture.sampler !== undefined ? json.samplers?.[texture.sampler] : undefined
		return {
			index,
			name: texture.name ?? picture?.name ?? picture?.uri ?? `texture${index}`,
			image,
			mime: picture?.mimeType,
			width: size?.width,
			height: size?.height,
			bytes: view?.byteLength,
			// squeezed on the card as in the file; every other picture is unpacked to four bytes a pixel, a third more for its mipmaps
			memory: ktx ? view?.byteLength : size ? Math.round((size.width * size.height * 4 * 4) / 3) : undefined,
			usedBy: materials.filter((material) => material.textures.some((slot) => slot.texture === index)).map((material) => material.index),
			filter: FILTERS[sampler?.magFilter ?? 9729] ?? 'smooth',
			wrap: WRAPS[sampler?.wrapS ?? 10497] ?? 'repeated'
		}
	})

	const animations: AnimationFacts[] = (json.animations ?? []).map((animation, index) => {
		const inputs = animation.samplers.map((sampler) => accessors[sampler.input])
		return {
			index,
			name: animation.name ?? `animation${index}`,
			seconds: Math.max(0, ...inputs.map((input) => input?.max?.[0] ?? 0)),
			frames: Math.max(0, ...inputs.map((input) => input?.count ?? 0)),
			channels: animation.channels.length,
			nodes: new Set(animation.channels.map((channel) => channel.target.node)).size
		}
	})

	const allPrimitives = (json.meshes ?? []).flatMap((mesh) => mesh.primitives)
	const skins: SkinFacts[] = (json.skins ?? []).map((skin, index) => {
		// the sets of joints of the primitives this skin bends
		const meshes = new Set(nodes.filter((node) => node.skin === index && node.mesh !== undefined).map((node) => node.mesh!))
		const sets = Math.max(
			0,
			...[...meshes]
				.flatMap((mesh) => json.meshes?.[mesh]?.primitives ?? [])
				.map((p) => Object.keys(p.attributes).filter((a) => a.startsWith('JOINTS_')).length)
		)
		return { index, name: skin.name ?? `skin${index}`, bones: skin.joints.length, influences: sets * 4 }
	})

	// what is drawn, as many times as a node draws it
	const drawn = (list: AnatomyNode[]): PrimitiveFacts[] => list.flatMap((node) => [...(node.mesh?.primitives ?? []), ...drawn(node.children)])
	const primitives = drawn(tree)
	return {
		file: {
			bytes: file.byteLength,
			version: json.asset?.version ?? '?',
			generator: json.asset?.generator,
			extensionsUsed: json.extensionsUsed ?? [],
			extensionsRequired: json.extensionsRequired ?? [],
			...(Array.isArray(json.asset?.extras?.clips) && {
				clipsIn: json.asset.extras.clips.filter((clip): clip is string => typeof clip === 'string')
			})
		},
		up: upAxisOf(json),
		totals: {
			nodes: nodes.length,
			meshes: json.meshes?.length ?? 0,
			primitives: primitives.length,
			vertices: primitives.reduce((sum, p) => sum + p.vertices, 0),
			triangles: primitives.reduce((sum, p) => sum + p.triangles, 0),
			materials: materials.length,
			textures: textures.length,
			bones: bones.size,
			animations: animations.length,
			morphTargets: allPrimitives.reduce((sum, p) => sum + (p.targets?.length ?? 0), 0),
			vertexBytes: primitives.reduce((sum, p) => sum + p.vertexBytes, 0),
			indexBytes: primitives.reduce((sum, p) => sum + p.indexBytes, 0),
			textureMemory: textures.reduce((sum, t) => sum + (t.memory ?? 0), 0)
		},
		tree,
		materials,
		textures,
		animations,
		skins
	}
}
