/**
 * Model files read and written in the page with glTF Transform, brought in only when it is needed: a `.gltf` with the
 * files it names (`scene.bin`, its pictures) made one GLB on its way in, a part of a model cut out as a model of its
 * own (the editor's Split dialog), and a glTF written whole, its buffers and pictures inside it, so that it is one
 * file as a GLB is
 */
import type { Document, Node, PlatformIO, Primitive, vec3 } from '@gltf-transform/core'
import type {
	cloneDocument as CloneDocument,
	getBounds as GetBounds,
	joinPrimitives as JoinPrimitives,
	prune as Prune,
	transformMesh as TransformMesh
} from '@gltf-transform/functions'

/**
 * A model written: as a GLB, or as a glTF with everything inside it (one file, as a GLB is)
 *
 * @beta
 */
export type ModelFormat = 'glb' | 'gltf'

/**
 * A model's file as taken in: its name as it will be kept, and its bytes
 *
 * @beta
 */
export interface ModelFileData {
	/** Its file name, with its extension: `tree.glb` */
	name: string
	/** The file's bytes */
	data: Uint8Array
	/**
	 * How it was stood as it came in (`standModel`): moved to its origin, made a hundredth of its size. Not there for one
	 * that was already where a game stands a model, or one that could not be read to be stood
	 */
	stood?: Stood
	/**
	 * It is an animation, not a model: clips and the bones they move, with no mesh (a Mixamo clip exported from Blender
	 * without its skin). Its `name` is made `<name>.anim.glb`, so it comes in as an animation file (`animations/`), which
	 * any model can play
	 */
	animation?: boolean
}

/**
 * How a model was stood where a game stands one (`standModel`), in its own units as it came
 *
 * @beta
 */
export interface Stood {
	/** How far the middle of its footprint was from its origin, and its lowest point from 0: x, y, z */
	off: [number, number, number]
	/** How big it was across, up and deep */
	size: [number, number, number]
	/** What it was sized by: 0.01 for one made in centimetres, 1 for one only moved */
	scale: number
}

/**
 * Whether a file is a model by its name: a GLB, or a glTF
 *
 * @internal
 */
export const isModelFile = (name: string): boolean => /\.(glb|gltf)$/i.test(name)
/** The bytes of a GLB begin with "glTF" */
const GLB_MAGIC = 0x46546c67

/** The tools, once: glTF Transform's reader and writer with every extension, and `prune` */
type Format = typeof import('@gltf-transform/core').Format
let tools:
	| Promise<{
			io: PlatformIO
			prune: typeof Prune
			joinPrimitives: typeof JoinPrimitives
			transformMesh: typeof TransformMesh
			cloneDocument: typeof CloneDocument
			getBounds: typeof GetBounds
			Format: Format
	  }>
	| undefined
const gltf = () =>
	(tools ??= (async () => {
		const [core, { ALL_EXTENSIONS }, { prune, joinPrimitives, transformMesh, cloneDocument, getBounds }, { MeshoptDecoder }] = await Promise.all([
			import('@gltf-transform/core'),
			import('@gltf-transform/extensions'),
			import('@gltf-transform/functions'),
			import('meshoptimizer')
		])
		await MeshoptDecoder.ready
		const io = new core.WebIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
		return { io, prune, joinPrimitives, transformMesh, cloneDocument, getBounds, Format: core.Format }
	})())

/**
 * The tools of glTF Transform, brought in as they are first needed: what else reads and writes models in the page uses them too
 *
 * @internal
 */
export const gltfTools = gltf

/** As much of a glTF's JSON as is read here: what it names beside it */
interface GltfJson {
	buffers?: { uri?: string }[]
	images?: { uri?: string; mimeType?: string }[]
}

/** The files a glTF names beside it: its buffers and pictures that are not inside it */
const named = (json: GltfJson): string[] =>
	[...(json.buffers ?? []), ...(json.images ?? [])].flatMap((each) => (each.uri && !each.uri.startsWith('data:') ? [each.uri] : []))

/** A file's name without the folders before it, as a URI of a glTF names a file beside it */
const baseOf = (uri: string) => {
	const plain = decodeURIComponent(uri.split('?')[0])
	return plain.slice(plain.lastIndexOf('/') + 1).toLowerCase()
}

/**
 * The models among files dropped or picked: each GLB as it is; each glTF with the files it names, found among them by
 * name, made one GLB (as `<name>.glb`). What a glTF took is not taken again on its own; a `.bin` or a picture a glTF
 * did not name is left, and a glTF missing what it names is said with what to drop with it. Each is stood where a game
 * stands a model on its way in (`standModel`: its middle at its origin, a hundredth of its size if it was made in
 * centimetres), which `stood` says, unless `stand` says no: a file read for its clips and bones as they are
 *
 * @internal
 */
export async function modelFiles(
	files: readonly File[],
	options: { stand?: boolean } = {}
): Promise<{ models: ModelFileData[]; rest: File[]; problems: string[] }> {
	const models: ModelFileData[] = []
	const problems: string[] = []
	const used = new Set<File>()
	const byName = new Map(files.map((file) => [file.name.toLowerCase(), file] as const))
	for (const file of files) {
		if (!/\.gltf$/i.test(file.name)) continue
		used.add(file)
		let json: GltfJson
		try {
			json = JSON.parse(await file.text()) as GltfJson
		} catch {
			problems.push(`${file.name} is not a glTF: its JSON could not be read`)
			continue
		}
		const resources: Record<string, Uint8Array<ArrayBuffer>> = {}
		const missing: string[] = []
		for (const uri of named(json)) {
			const found = byName.get(baseOf(uri))
			if (!found) missing.push(uri)
			else {
				used.add(found)
				resources[uri] = new Uint8Array(await found.arrayBuffer())
			}
		}
		if (missing.length) {
			problems.push(`${file.name} names ${missing.join(', ')}: drop them with it, or bring it as a GLB`)
			continue
		}
		try {
			const { io } = await gltf()
			const document = await io.readJSON({ json: json as never, resources })
			models.push({ name: file.name.replace(/\.gltf$/i, '.glb'), data: await io.writeBinary(document) })
		} catch (error) {
			problems.push(`${file.name} could not be read as a glTF: ${error instanceof Error ? error.message : String(error)}`)
		}
	}
	for (const file of files) {
		if (used.has(file)) continue
		if (/\.glb$/i.test(file.name)) {
			models.push({ name: file.name, data: new Uint8Array(await file.arrayBuffer()) })
			used.add(file)
		}
	}
	if (options.stand === false) return { models, rest: files.filter((file) => !used.has(file)), problems }
	for (const model of models) {
		try {
			const { io } = await gltf()
			const document = await io.readBinary(model.data)
			// clips with no mesh: an animation, to be applied to a model, not a model to stand
			if (isAnimationOnly(document)) {
				model.animation = true
				model.name = animationFileName(model.name)
				continue
			}
			const stood = await standModel(document)
			if (!stood) continue
			model.data = await io.writeBinary(document)
			model.stood = stood
		} catch {
			// what glTF Transform cannot read (a Draco mesh, which it is given no decoder for): taken as it came
		}
	}
	return { models, rest: files.filter((file) => !used.has(file)), problems }
}

/**
 * Whether a model file is an animation alone: clips, and no mesh to draw (what Blender writes of an armature and its
 * actions, a Mixamo clip "without skin")
 *
 * @beta
 */
export function isAnimationOnly(document: Document): boolean {
	const root = document.getRoot()
	return root.listMeshes().length === 0 && root.listAnimations().length > 0
}

/** A file's name as an animation file's: `Untitled.glb` → `Untitled.anim.glb` (one that is already, as it is) */
const animationFileName = (name: string): string => (/\.anim\.glb$/i.test(name) ? name : `${name.replace(/\.(glb|gltf)$/i, '')}.anim.glb`)

/** How far off a model may stand, in its own units, and still be where it is: a hundredth of a cell (as `center.mjs` has it) */
const SLACK = 0.01
/**
 * A model this big across, up or deep is taken to be made in centimetres (an FBX's units, which many a download
 * keeps: a tree 577 tall). The biggest of the game's own are some 14
 */
const CENTIMETRES = 100

/**
 * Stands a model where a game stands one, as `center.mjs` of `@v12-engine/assets` stands the packs: the middle of what it
 * covers on the ground at its origin and its lowest point at 0, so a doodad of it stands where it is put, and one made
 * in centimetres a hundredth of its size, so it is as big as the game's own. Its root nodes are moved and sized, the
 * rest of it as it was; a root a clip moves or sizes, which would undo that as it plays, is held by a node of its own
 * that is. How it was stood, or nothing for one that was already as a game has it
 *
 * @beta
 */
export async function standModel(document: Document): Promise<Stood | undefined> {
	const { getBounds } = await gltf()
	const root = document.getRoot()
	const played = new Set(
		root
			.listAnimations()
			.flatMap((clip) => clip.listChannels())
			.filter((channel) => channel.getTargetPath() === 'translation' || channel.getTargetPath() === 'scale')
			.map((channel) => channel.getTargetNode())
	)
	let stood: Stood | undefined
	for (const scene of root.listScenes()) {
		// with every node's turn and scale on the way down: a Sketchfab file's Z up turned to Y up, its centimetres
		const { min, max } = getBounds(scene)
		if (!Number.isFinite(min[0])) continue
		const off: vec3 = [(min[0] + max[0]) / 2, min[1], (min[2] + max[2]) / 2]
		const size: vec3 = [max[0] - min[0], max[1] - min[1], max[2] - min[2]]
		const scale = Math.max(...size) >= CENTIMETRES ? 0.01 : 1
		if (scale === 1 && off.every((value) => Math.abs(value) < SLACK)) continue
		let roots = scene.listChildren()
		if (roots.some((node) => played.has(node))) {
			const holder = document.createNode(scene.getName() || 'model')
			for (const node of roots) {
				scene.removeChild(node)
				holder.addChild(node)
			}
			scene.addChild(holder)
			roots = [holder]
		}
		// the roots are in the scene's space: moved and sized, all of it is, the same scale every way turning with them
		for (const node of roots) {
			const [x, y, z] = node.getTranslation()
			node.setTranslation([(x - off[0]) * scale, (y - off[1]) * scale, (z - off[2]) * scale])
			if (scale !== 1) node.setScale(node.getScale().map((value) => value * scale) as vec3)
		}
		stood = { off, size, scale }
	}
	return stood
}

/**
 * What was done to models on their way in (`ModelFileData.stood`), to be said to who brought them: one line a model
 * that was stood
 *
 * @beta
 */
export function stoodSaid(models: readonly ModelFileData[]): string[] {
	const number = (value: number) => String(Math.round(value * 100) / 100)
	return models.flatMap(({ name, stood, animation }) => {
		if (animation) return [`${name}: an animation (clips, no mesh), brought in as an animation file. Open it to apply it to a model`]
		if (!stood) return []
		const said: string[] = []
		if (stood.off.some((value) => Math.abs(value) >= SLACK))
			said.push(`its middle put at its origin (it was ${stood.off.map(number).join(', ')} off)`)
		if (stood.scale !== 1) said.push(`made a hundredth of its size, being ${stood.size.map(number).join(' × ')}: it was made in centimetres`)
		return [`${name}: ${said.join(', and ')}`]
	})
}

/**
 * Reads a model file: a GLB by its bytes, or a glTF's JSON with everything inside it
 *
 * @beta
 */
export async function readModel(data: Uint8Array): Promise<Document> {
	const { io } = await gltf()
	const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
	if (data.byteLength >= 12 && view.getUint32(0, true) === GLB_MAGIC) return io.readBinary(data)
	const json = JSON.parse(new TextDecoder().decode(data)) as GltfJson
	const outside = named(json)
	if (outside.length) throw new Error(`It names files beside it (${outside.join(', ')}): bring it as a GLB, or whole`)
	return io.readJSON({ json: json as never, resources: {} })
}

/**
 * The nodes of a model, in the order of its file: the index the file gives a node is its place here
 *
 * @internal
 */
export const nodesOf = (document: Document) => document.getRoot().listNodes()

/**
 * How a piece is cut out: whether its parts are joined into one mesh (`join`: a primitive for each material, their
 * places baked into the vertices) rather than kept as the nodes they were
 *
 * @beta
 */
export interface CutOptions {
	merge?: boolean
}

/**
 * A part of a model cut out as a model of its own, or several parts as one: each node by its index in the file, with
 * everything under it, as it stands in the model (its parents' turn and scale baked into it), with nothing the rest
 * used (meshes, materials, pictures, bones, clips moving other nodes). One part stands at the origin by its own
 * pivot; several keep their places to each other, stood together with the middle of their footprint at the origin
 * and their lowest point on the ground. Written as `format` says
 *
 * @beta
 */
export async function cutOut(
	document: Document,
	nodeIndex: number | readonly number[],
	format: ModelFormat,
	name: string,
	options: CutOptions = {}
): Promise<Uint8Array> {
	const { io, prune, joinPrimitives, transformMesh, cloneDocument, Format } = await gltf()
	const copy = cloneDocument(document)
	const root = copy.getRoot()
	const all = nodesOf(copy)
	const indexes = [...new Set(typeof nodeIndex === 'number' ? [nodeIndex] : nodeIndex)]
	const nodes = indexes.map((index) => {
		const node = all[index]
		if (!node) throw new Error(`There is no node ${index} in it`)
		return node
	})
	if (!nodes.length) throw new Error('Nothing picked to cut out')
	// where each stands in the model, read before any is moved
	const worlds = nodes.map((node) => node.getWorldMatrix())
	const offset = nodes.length === 1 ? [worlds[0][12], worlds[0][13], worlds[0][14]] : footing(nodes)
	for (const node of nodes) node.getParentNode()?.removeChild(node)
	const [scene, ...others] = root.listScenes()
	for (const other of others) other.dispose()
	const kept = scene ?? copy.createScene()
	for (const child of kept.listChildren()) kept.removeChild(child)
	kept.setName(name)
	nodes.forEach((node, i) => {
		const world = worlds[i]
		world[12] -= offset[0]
		world[13] -= offset[1]
		world[14] -= offset[2]
		node.setMatrix(world)
		kept.addChild(node)
	})
	root.setDefaultScene(kept)
	await copy.transform(prune())
	if (options.merge && nodes.length > 1) {
		// one mesh of every primitive under the nodes, each node's place baked into its vertices, those that share a
		// material joined into one primitive; the nodes gone, one in their place
		const mesh = copy.createMesh(name)
		const walk = (node: Node) => {
			const own = node.getMesh()
			if (own) {
				const baked = own.clone()
				transformMesh(baked, node.getWorldMatrix())
				for (const primitive of baked.listPrimitives()) mesh.addPrimitive(primitive)
				baked.dispose()
			}
			node.listChildren().forEach(walk)
		}
		nodes.forEach(walk)
		const byMaterial = new Map<unknown, Primitive[]>()
		for (const primitive of mesh.listPrimitives()) {
			const list = byMaterial.get(primitive.getMaterial()) ?? []
			list.push(primitive)
			byMaterial.set(primitive.getMaterial(), list)
		}
		for (const list of byMaterial.values()) {
			if (list.length < 2) continue
			try {
				const joined = joinPrimitives(list)
				for (const primitive of list) {
					mesh.removePrimitive(primitive)
					primitive.dispose()
				}
				mesh.addPrimitive(joined)
			} catch {
				// not alike enough to be one (their vertices carry different things): left as they are, on the one mesh
			}
		}
		for (const node of nodes) node.dispose()
		kept.addChild(copy.createNode(name).setMesh(mesh))
		await copy.transform(prune())
	}
	return format === 'glb' ? io.writeBinary(copy) : wholeGltf(io, copy, name, Format)
}

/** Where a group of nodes stands: the middle of what they cover across and deep, and their lowest point, as the model has them */
function footing(nodes: readonly Node[]): number[] {
	const min = [Infinity, Infinity, Infinity]
	const max = [-Infinity, -Infinity, -Infinity]
	const corner = (world: number[], x: number, y: number, z: number) => {
		const px = world[0] * x + world[4] * y + world[8] * z + world[12]
		const py = world[1] * x + world[5] * y + world[9] * z + world[13]
		const pz = world[2] * x + world[6] * y + world[10] * z + world[14]
		for (const [i, v] of [px, py, pz].entries()) {
			min[i] = Math.min(min[i], v)
			max[i] = Math.max(max[i], v)
		}
	}
	const walk = (node: Node) => {
		const world = node.getWorldMatrix()
		for (const primitive of node.getMesh()?.listPrimitives() ?? []) {
			const position = primitive.getAttribute('POSITION')
			if (!position) continue
			const lo = position.getMin([])
			const hi = position.getMax([])
			for (const x of [lo[0], hi[0]]) for (const y of [lo[1], hi[1]]) for (const z of [lo[2], hi[2]]) corner(world, x, y, z)
		}
		node.listChildren().forEach(walk)
	}
	nodes.forEach(walk)
	if (!Number.isFinite(min[0])) return [0, 0, 0]
	return [(min[0] + max[0]) / 2, min[1], (min[2] + max[2]) / 2]
}

/** A glTF as one file: its buffers and pictures inside it as data URIs, so that it goes where a GLB goes */
async function wholeGltf(io: PlatformIO, document: Document, basename: string, Format: Format): Promise<Uint8Array> {
	const { json, resources } = await io.writeJSON(document, { format: Format.GLTF, basename })
	const embed = (each: { uri?: string; mimeType?: string }, mime: string) => {
		const data = each.uri === undefined ? undefined : resources[each.uri]
		if (data) each.uri = `data:${each.mimeType ?? mime};base64,${base64(data)}`
	}
	for (const buffer of json.buffers ?? []) embed(buffer, 'application/octet-stream')
	for (const image of json.images ?? []) embed(image, 'image/png')
	return new TextEncoder().encode(JSON.stringify(json))
}

/** Bytes as base64, a piece at a time: a whole buffer as one string of characters would be too long a call */
function base64(data: Uint8Array): string {
	let text = ''
	for (let i = 0; i < data.length; i += 0x8000) text += String.fromCharCode(...data.subarray(i, i + 0x8000))
	return btoa(text)
}

/**
 * A name for a file from a node's: letters, numbers, dashes and dots, as a path of an asset has them
 *
 * @internal
 */
export const fileNameOf = (name: string): string =>
	name
		.toLowerCase()
		.replace(/[^a-z0-9_.-]+/g, '-')
		.replace(/^[-.]+|[-.]+$/g, '') || 'part'
