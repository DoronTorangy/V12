/**
 * Makes the lighter levels of models, drawn from farther away (the client's `DetailLevel`): for each GLB a file a level
 * beside it, `pine_1.lod1.glb`, `pine_1.lod2.glb`, each a part of its triangles. Each primitive is simplified on its own
 * (meshoptimizer's simplifier, deterministic), so a model of several materials keeps them; UVs, colours and normals are
 * kept, a skinned model keeps its joints and weights; the clips and the pictures are left out, as a level is drawn with
 * its full model's (its materials by their names).
 * Kit pieces that tile keep their borders (`--borders`) so their seams still meet.
 *
 *   node packages/assets/scripts/lod.mjs <a GLB, or a folder of them> [more…] [--ratios 0.4,0.15] [--error 0.01,0.03]
 *     [--flat-error 0.01,0.02] [--borders] [--check]
 *
 * `--check` writes nothing and says which models have no levels, or levels older than they are. Then `npm run index`
 * writes the manifest again, with each model's levels.
 */
import { existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { compactPrimitive, dequantize, prune, quantize, simplifyPrimitive, weldPrimitive } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer'
import { LEVEL_FILE } from './lib.mjs'

/** How far a flat-shaded part (a low-poly building) may stray, by level: its walls cave in past that */
export const FLAT_ERRORS = [0.01, 0.02]

/** How far a skinned model (a character) may stray, by level: its hair and its hat go first, and they are what it looks like */
export const SKINNED_ERRORS = [0.03, 0.06]

/**
 * How far a part that shines (a lit window, a lamp, a fire) may stray, and it is never joined across its seams: it is
 * what is seen of a model at night from far off, and a wrong piece of its picture shows there first
 */
export const SHINING_ERROR = 0.02

/** A model of fewer triangles than this has no levels: another file saves less than it costs */
export const SMALLEST = 300

/** A level is written when it keeps at most this part of the triangles of the one before it */
const USEFUL = 0.85

/** The levels made when nothing says: two, at 40% and 15% of the triangles */
export const RATIOS = [0.4, 0.15]
/** How far from the full model each level may stray, as a part of its size: none (1), the ratio decides */
export const ERRORS = [1, 1]

/** Whether a part shines of itself: its material gives light */
const shines = (primitive) => (primitive.getMaterial()?.getEmissiveFactor() ?? []).some((part) => part > 0)

/** The file of a model's level n (1 and up) */
export const levelFile = (file, n) => file.replace(/\.glb$/i, `.lod${n}.glb`)

/** How many triangles a document draws */
export function trianglesOf(document) {
	let count = 0
	for (const mesh of document.getRoot().listMeshes())
		for (const primitive of mesh.listPrimitives()) {
			if (primitive.getMode() !== 4) continue
			const indices = primitive.getIndices()
			count += (indices ? indices.getCount() : (primitive.getAttribute('POSITION')?.getCount() ?? 0)) / 3
		}
	return Math.round(count)
}

/** Its seams hold a part back when it keeps more than this many times the triangles asked for */
const HELD_BACK = 1.25
/** Or when it has strayed this far, as a part of its size, to get there: caved in rather than simplified */
const CAVED_IN = 0.1
/**
 * How much a corner joined across a seam minds its place on the picture (u, v) and the way it faces (x, y, z), beside
 * its place: the picture most, as a face stretched over two pieces of it is a dark smear, seen before a dent is
 */
const SEAM_WEIGHTS = [8, 8, 0.5, 0.5, 0.5]
/** A corner looks away from its face when the cosine between their normals is under this: more than about 70 degrees */
const LOOKS_AWAY = 0.35

/**
 * Simplifies a part that its seams hold back: a wall of bricks, a heap of planks, where most corners are several
 * vertices, one for each piece of the picture and each side of a hard edge, which the simplifier leaves alone. Corners
 * are then joined across the seams, those last that lie far apart on the picture or face another way. Whether it was
 * such a part: any other is left as it is
 */
function simplifyAcrossSeams(primitive, { ratio, error, borders }) {
	const uv = primitive.getAttribute('TEXCOORD_0')
	const normal = primitive.getAttribute('NORMAL')
	if (!uv || !normal) return false
	const indices = new Uint32Array(primitive.getIndices().getArray())
	const places = new Float32Array(primitive.getAttribute('POSITION').getArray())
	const wanted = Math.floor((indices.length / 3) * ratio) * 3
	/** @type {NonNullable<Parameters<typeof MeshoptSimplifier.simplify>[5]>} */
	const flags = borders ? ['LockBorder'] : []
	const [within, strayed] = MeshoptSimplifier.simplify(indices, places, 3, wanted, error, flags)
	if (within.length <= wanted * HELD_BACK && strayed < CAVED_IN) return false
	// what each corner is to keep: its place on the picture, and the way it faces
	const kept = new Float32Array(uv.getCount() * SEAM_WEIGHTS.length)
	for (let i = 0; i < uv.getCount(); i++) kept.set([...uv.getElement(i, []), ...normal.getElement(i, [])], i * SEAM_WEIGHTS.length)
	const [across] = MeshoptSimplifier.simplifyWithAttributes(indices, places, 3, kept, SEAM_WEIGHTS.length, SEAM_WEIGHTS, null, wanted, error, [
		...flags,
		'Permissive'
	])
	primitive.setIndices(primitive.getIndices().clone().setArray(across))
	compactPrimitive(primitive)
	if (!primitive.getMaterial()?.getDoubleSided()) faceRight(primitive)
	return true
}

/**
 * What a corner of a character minds as it is simplified, beside its place: its place on the picture (u, v), the way it
 * faces (x, y, z), and on its head its place once more, for a face is what is looked at. By its shape alone, wrinkles
 * and eyes slide over a face that has kept its outline
 */
const SKIN_WEIGHTS = [1.6, 1.6, 0.12, 0.12, 0.12, 1, 1, 1]
/** How much more all of that counts on a head: the most that still lets the model come down to the triangles asked for */
const HEADS = [14, 5, 2, 1]
/** The joints a face goes with, by how they are named */
const HEAD_JOINTS = /head|skull|face|jaw|lid|eye|brow/i

/** Simplifies a part of a character by its shape, its picture and its light together, its head the least */
function simplifySkin(primitive, joints, { ratio, error, borders }) {
	const uv = primitive.getAttribute('TEXCOORD_0')
	const normal = primitive.getAttribute('NORMAL')
	const position = primitive.getAttribute('POSITION')
	if (!uv || !normal || !primitive.getIndices()) return false
	const count = position.getCount()
	const places = new Float32Array(position.getArray())
	const indices = new Uint32Array(primitive.getIndices().getArray())
	// (places as parts of its size, as the simplifier has its errors)
	const size = MeshoptSimplifier.getScale(places, 3) || 1
	const heads = new Set(joints.flatMap((joint, i) => (HEAD_JOINTS.test(joint.getName()) ? [i] : [])))
	const bones = primitive.getAttribute('JOINTS_0')
	const weights = primitive.getAttribute('WEIGHTS_0')
	const onHead = Array.from({ length: count }, (_, i) => {
		const weight = weights?.getElement(i, []) ?? []
		return (bones?.getElement(i, []) ?? []).reduce((sum, bone, k) => sum + (heads.has(bone) ? weight[k] : 0), 0)
	})
	const wanted = Math.floor((indices.length / 3) * ratio) * 3
	const flags = /** @type {'LockBorder'[]} */ (borders ? ['LockBorder'] : [])
	const kept = new Float32Array(count * SKIN_WEIGHTS.length)
	let left = indices
	for (const much of HEADS) {
		for (let i = 0; i < count; i++) {
			const own = [...uv.getElement(i, []), ...normal.getElement(i, [])].map((value) => value * (1 + (much - 1) * onHead[i]))
			kept.set([...own, ...position.getElement(i, []).map((value) => (value / size) * much * onHead[i])], i * SKIN_WEIGHTS.length)
		}
		left = MeshoptSimplifier.simplifyWithAttributes(indices, places, 3, kept, SKIN_WEIGHTS.length, SKIN_WEIGHTS, null, wanted, error, flags)[0]
		if (left.length <= wanted * HELD_BACK) break
	}
	primitive.setIndices(primitive.getIndices().clone().setArray(left))
	compactPrimitive(primitive)
	return true
}

/**
 * Gives a corner that looks away from its face a vertex of its own, facing as the face does: joined across a hard edge
 * (a plank's, a brick's) it may have kept the other side's normal, and the face would be drawn black
 */
function faceRight(primitive) {
	const places = primitive.getAttribute('POSITION')
	const normals = primitive.getAttribute('NORMAL')
	const indices = [...primitive.getIndices().getArray()]
	/** The new corners: the vertex each was, and its normal */
	const turned = []
	for (let i = 0; i < indices.length; i += 3) {
		const [a, b, c] = [0, 1, 2].map((corner) => places.getElement(indices[i + corner], []))
		const face = normalOf(a, b, c)
		if (!face) continue
		for (let k = i; k < i + 3; k++) {
			const normal = normals.getElement(indices[k], [])
			if (normal[0] * face[0] + normal[1] * face[1] + normal[2] * face[2] >= LOOKS_AWAY) continue
			turned.push({ from: indices[k], normal: face })
			indices[k] = places.getCount() + turned.length - 1
		}
	}
	if (!turned.length) return
	for (const semantic of primitive.listSemantics()) {
		const attribute = primitive.getAttribute(semantic)
		const size = attribute.getElementSize()
		const before = attribute.getArray()
		const array = new before.constructor(before.length + turned.length * size)
		array.set(before)
		turned.forEach(({ from, normal }, n) =>
			array.set(semantic === 'NORMAL' ? normal : before.subarray(from * size, (from + 1) * size), before.length + n * size)
		)
		primitive.setAttribute(semantic, attribute.clone().setArray(array))
	}
	primitive.setIndices(primitive.getIndices().clone().setArray(new Uint32Array(indices)))
	// (the vertices no face has any more)
	compactPrimitive(primitive)
}

/** The way a face looks, or none for one with no area */
function normalOf(a, b, c) {
	const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
	const [vx, vy, vz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
	const cross = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]
	const length = Math.hypot(...cross)
	return length > 0 ? cross.map((part) => part / length) : undefined
}

/**
 * A level of a model: its document simplified to about `ratio` of its triangles, as far as `error` lets, its clips
 * left out, and its textures unless `textures` keeps them: the client draws a level with its full model's materials,
 * by their names. The document is changed: read it again for another level
 */
export async function makeLevel(document, { ratio, error, flatError = error, borders = false, textures = false }) {
	await MeshoptSimplifier.ready
	const root = document.getRoot()
	// the clips are its full model's: a level is drawn with them
	for (const animation of root.listAnimations()) {
		for (const sampler of animation.listSamplers()) sampler.dispose()
		for (const channel of animation.listChannels()) channel.dispose()
		animation.dispose()
	}
	// its pictures are its full model's, which a level is drawn with: its materials keep their names, not their textures
	if (!textures) for (const texture of root.listTextures()) texture.dispose()
	// a skinned one keeps its one skin: quantizing its places would make a skin for each of its meshes
	const skinned = root.listSkins().length > 0
	// (a model's own numbers a vertex, `_SURFACE` and the like, are what they were at the end, and as small)
	const small = new Map()
	// (and its normals no finer than they were: a byte each way is 4 bytes a vertex, more is 8)
	let fine = false
	for (const mesh of root.listMeshes())
		for (const primitive of mesh.listPrimitives()) {
			if (!(primitive.getAttribute('NORMAL')?.getArray() instanceof Int8Array)) fine = true
			for (const semantic of primitive.listSemantics().filter((each) => each.startsWith('_'))) {
				const attribute = primitive.getAttribute(semantic)
				if (!attribute.getNormalized()) small.set(semantic, attribute.getArray().constructor)
			}
		}
	// the simplifier works on floats: quantized positions are made numbers first
	await document.transform(dequantize())
	for (const mesh of root.listMeshes())
		for (const primitive of mesh.listPrimitives()) {
			if (primitive.getMode() !== 4) continue
			// a low-poly model shaded flat (a vertex for each corner of each face, no picture) is one surface only by where
			// its corners are: simplified so, then flat again
			const flat = isFlat(primitive)
			if (flat) primitive.setAttribute('NORMAL', null)
			weldPrimitive(primitive)
			// what is flat keeps its walls: what is shaded flat is no more than a few boxes, and caves in if let stray
			// (a character is held back by how far it may stray, not by its seams)
			const shining = !skinned && shines(primitive)
			const stray = Math.min(error, flat ? flatError : error, shining ? SHINING_ERROR : error)
			const joints = root.listSkins()[0]?.listJoints() ?? []
			const done = skinned && !flat && simplifySkin(primitive, joints, { ratio, error, borders })
			if (!done && (flat || skinned || shining || !simplifyAcrossSeams(primitive, { ratio, error, borders })))
				simplifyPrimitive(primitive, { simplifier: MeshoptSimplifier, ratio, error: stray, lockBorder: borders })
			// a part simplified to nothing (a window's pane) is not drawn at this distance
			if (!(primitive.getIndices()?.getCount() ?? primitive.getAttribute('POSITION')?.getCount() ?? 0)) {
				primitive.dispose()
				continue
			}
			if (flat) flatten(document, primitive)
		}
	await document.transform(
		prune({ keepAttributes: true, keepLeaves: true, keepSolidTextures: true }),
		// small again, as the full models are; a skinned one's places stay as they are, in its one skin's space
		quantize(skinned ? { pattern: /^(?!POSITION)/, quantizeNormal: 8, quantizeWeight: 8 } : fine ? {} : { quantizeNormal: 8 })
	)
	for (const mesh of root.listMeshes())
		for (const primitive of mesh.listPrimitives())
			for (const [semantic, kind] of small) {
				const attribute = primitive.getAttribute(semantic)
				if (!attribute || (attribute.getArray() instanceof kind && !attribute.getNormalized())) continue
				const values = Array.from({ length: attribute.getCount() }, (_, i) => attribute.getElement(i, [])).flat()
				attribute.setNormalized(false).setArray(kind === Float32Array ? kind.from(values) : kind.from(values, Math.round))
			}
	// what it is, for whoever reads it (the assets' index, the editor)
	const asset = root.getAsset()
	// (and not where its full model's clips are: a level plays its full model's, as they are there)
	const { clips: _clips, ...extras } = asset.extras ?? {}
	asset.extras = { ...extras, lod: { ratio, ...(textures && { textures }) } }
	return document
}

/** The groups whose models are never seen from far, so they get no levels when added: gear, weapons, items, clips */
export const NO_LEVELS = ['gear', 'weapons', 'weapon-bits', 'items', 'skeleton-gear', 'animations']

/** Reads and writes models with every extension they may use */
const reader = () => new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })

/**
 * Writes the levels of a model beside it (`<model>.lod<n>.glb`), as `ratios`, `errors` and `borders` say; beside
 * another path, named by it, where `as` says one (a shared model's levels, made into a project's own `public/models`).
 * The files written, each with its triangles, and the full model's
 *
 * @param {string} file
 * @param {{ ratios?: number[], errors?: number[], flatErrors?: number[], borders?: boolean, as?: string }} [options]
 */
export async function writeLevels(file, { ratios = RATIOS, errors, flatErrors = FLAT_ERRORS, borders = false, as = file } = {}) {
	const io = reader()
	mkdirSync(dirname(as), { recursive: true })
	const whole = await io.read(file)
	const full = trianglesOf(whole)
	// a character keeps what it looks like: capped as said, or as a character is
	errors ??= whole.getRoot().listSkins().length ? SKINNED_ERRORS : ERRORS
	const levels = []
	let n = 0
	// too small to be worth more files: drawn as it is from any distance
	for (const [i, ratio] of (full < SMALLEST ? [] : ratios).entries()) {
		const document = await makeLevel(await io.read(file), {
			ratio,
			error: errors[i] ?? errors.at(-1),
			flatError: flatErrors[i] ?? flatErrors.at(-1),
			borders
		})
		const triangles = trianglesOf(document)
		if (!triangles) continue
		// one that saves little, or no more than the one before, is not worth a file
		if (triangles > full * USEFUL || (levels.length && triangles > levels.at(-1).triangles * USEFUL)) continue
		const path = levelFile(as, ++n)
		await io.write(path, document)
		levels.push({ file: path, triangles })
	}
	// what was made before, beyond what is made now, goes
	for (let gone = n + 1; existsSync(levelFile(as, gone)); gone++) rmSync(levelFile(as, gone))
	return { full, levels }
}

/**
 * Whether a primitive is shaded flat: no picture on it, and its corners where faces meet each a vertex of their own
 * (twice as many vertices as places, or more)
 */
function isFlat(primitive) {
	if (primitive.getAttribute('TEXCOORD_0') || !primitive.getAttribute('NORMAL')) return false
	const position = primitive.getAttribute('POSITION')
	const places = new Set()
	const at = []
	for (let i = 0; i < position.getCount(); i++)
		places.add(
			position
				.getElement(i, at)
				.map((value) => value.toFixed(5))
				.join(',')
		)
	return places.size * 2 <= position.getCount()
}

/** A primitive's faces each with their own corners and the normal of the face: shaded flat */
function flatten(document, primitive) {
	const indices = primitive.getIndices()
	const position = primitive.getAttribute('POSITION')
	const count = indices ? indices.getCount() : position.getCount()
	const index = (i) => (indices ? indices.getScalar(i) : i)
	const buffer = position.getBuffer()
	// every attribute but the normal, a copy for each corner
	for (const semantic of primitive.listSemantics()) {
		const attribute = primitive.getAttribute(semantic)
		const size = attribute.getElementSize()
		const array = new (attribute.getArray().constructor)(count * size)
		const element = []
		for (let i = 0; i < count; i++) array.set(attribute.getElement(index(i), element), i * size)
		primitive.setAttribute(
			semantic,
			document.createAccessor().setType(attribute.getType()).setArray(array).setBuffer(buffer).setNormalized(attribute.getNormalized())
		)
	}
	const corners = primitive.getAttribute('POSITION').getArray()
	const normals = new Float32Array(count * 3)
	for (let face = 0; face + 2 < count; face += 3) {
		const [a, b, c] = [face, face + 1, face + 2].map((i) => corners.subarray(i * 3, i * 3 + 3))
		const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
		const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
		const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
		const length = Math.hypot(n[0], n[1], n[2]) || 1
		for (let k = 0; k < 3; k++) normals.set([n[0] / length, n[1] / length, n[2] / length], (face + k) * 3)
	}
	primitive.setAttribute('NORMAL', document.createAccessor().setType('VEC3').setArray(normals).setBuffer(buffer))
	// indexed still, each corner its own: drawn and merged as every other part is
	const order = count > 65535 ? new Uint32Array(count) : new Uint16Array(count)
	for (let i = 0; i < count; i++) order[i] = i
	primitive.setIndices(document.createAccessor().setType('SCALAR').setArray(order).setBuffer(buffer))
}

/** Every GLB in what is named, levels left out: files, and folders gone through */
export function models(paths) {
	return paths.flatMap((path) =>
		statSync(path).isDirectory()
			? models(readdirSync(path).map((name) => join(path, name)))
			: path.toLowerCase().endsWith('.glb') && !LEVEL_FILE.test(path)
				? [path]
				: []
	)
}

/** The numbers after a flag: `--ratios 0.4,0.15` */
const numbers = (args, flag) => {
	const at = args.indexOf(flag)
	return at >= 0 ? args[at + 1].split(',').map(Number) : undefined
}

if (import.meta.url === `file://${process.argv[1]}`) {
	const args = process.argv.slice(2)
	const check = args.includes('--check')
	const borders = args.includes('--borders')
	const ratios = numbers(args, '--ratios') ?? RATIOS
	const errors = numbers(args, '--error')
	const flatErrors = numbers(args, '--flat-error') ?? FLAT_ERRORS
	const paths = args.filter((arg, i) => !arg.startsWith('--') && !['--ratios', '--error', '--flat-error'].includes(args[i - 1]))
	// npm runs a workspace's script in its folder: a path is from where npm was run
	const files = models(paths.map((path) => resolve(process.env.INIT_CWD ?? process.cwd(), path)))
	if (!files.length || ratios.some((ratio) => !(ratio > 0 && ratio < 1))) {
		console.error('usage: node scripts/lod.mjs <a GLB, or a folder of them> [more…] [--ratios 0.4,0.15] [--error 0.01,0.03] [--borders] [--check]')
		process.exit(1)
	}
	let missing = 0
	for (const file of files) {
		const made = ratios.map((_, i) => levelFile(file, i + 1))
		if (check) {
			const stale = made.filter((level) => !existsSync(level) || statSync(level).mtimeMs < statSync(file).mtimeMs)
			if (stale.length) {
				missing++
				console.log(
					`${file}: ${stale.map((level) => basename(level)).join(', ')} ${stale.some((level) => existsSync(level)) ? 'older than it' : 'not made'}`
				)
			}
			continue
		}
		const { full, levels } = await writeLevels(file, { ratios, errors, flatErrors, borders })
		const said = levels.map(({ file: level, triangles }) => `${basename(level)} ${triangles} (${Math.round((triangles / Math.max(full, 1)) * 100)}%)`)
		console.log(`${file}: ${full} triangles → ${said.join(', ')}`)
	}
	if (check) {
		console.log(`${missing} of ${files.length} without their levels`)
		if (missing) process.exit(1)
	}
}
