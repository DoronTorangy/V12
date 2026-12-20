#!/usr/bin/env node
/**
 * The painted scenery (`book-two.md` §11, the detailed maps): models the owner downloaded (Sketchfab, CC-BY 4.0 each,
 * credited in `public/models/nature/CREDITS.md`), each pack cut into a model a file, as a map's doodad names them
 * (`nature/fir_large_1.glb`): set on its origin, a cell a metre, its triangles cut down to what a doodad of many on a
 * map can be, its pictures 512 or 1024 square at most and WebP; then its lighter levels beside it (the pack's own where
 * it has them, the fir trees', else `@v12-engine/assets`'s `lod.mjs`), which the client draws from farther away.
 *
 *     node scripts/models.mjs ~/Downloads/models
 *     node scripts/atlas.mjs                     # then: a model's materials made one (`atlas.mjs`)
 *
 * Two files of the download are left out, as their licence (Sketchfab Standard) does not let them be put in a
 * repository: `cacti.glb` and `mossy_rotten_log_vol.11_free_sample.glb`
 */
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, getBounds, metalRough, prune, quantize, simplify, textureCompress, weld } from '@gltf-transform/functions'
import { writeLevels } from '@v12-engine/assets/scripts/lod.mjs'
import { MeshoptSimplifier } from 'meshoptimizer'
import sharp from 'sharp'

const project = join(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(project, 'public/models/nature')

/**
 * What is made of each file: a model a part (`parts`: a node's name, or a test of it, and the model's name), or the whole
 * as one (`name`). `height` is how tall it is made, in metres (or `width`, how wide); `triangles` the most it keeps;
 * `picture` how many pixels across its pictures are at most. `levels` false: none made (the pack's own are taken)
 */
const FILES = [
	{ file: 'big_rock_1b.glb', name: 'big_rock', width: 5, triangles: 5000, picture: 512 },
	{
		file: 'dry_grass.glb',
		shapes: [5, 6, 7, 8, 9, 10, 11].map((n, i) => ({ node: `clump_dry_grass_${n}`, name: `dry_grass_${i + 1}` })),
		height: 0.75,
		picture: 512
	},
	{
		file: 'fantasyassets_-_vol3_trees_and_bushes.glb',
		parts: [
			{ node: 'Tree1_Baked', name: 'broadleaf_1', height: 8 },
			{ node: 'Tree2_Baked', name: 'broadleaf_2', height: 7 },
			{ node: 'Tree3_Baked', name: 'broadleaf_3', height: 7.5 },
			{ node: 'Bush1_Baked', name: 'bush_1', height: 1.4, triangles: 1500 },
			{ node: 'Bush2_Baked', name: 'bush_2', height: 1.2, triangles: 1500 },
			{ node: 'Bush3_Baked', name: 'bush_3', height: 1.6, triangles: 1500 }
		],
		triangles: 5000,
		picture: 512
	},
	{
		file: 'grass_patches_-_circle.glb',
		parts: [0, 1, 2, 3].map((n) => ({ mesh: n, name: `grass_patch_${n + 1}` })),
		width: 3,
		triangles: 2400,
		picture: 512
	},
	{ file: 'hi_poly_-_pileoflogs.glb', name: 'log_pile', width: 3.6, triangles: 6000, picture: 512 },
	{
		file: 'low_poly_trees_free.glb',
		shapes: [
			{ node: 'Tree_0', name: 'birch_1' },
			{ node: 'Tree-1_1', name: 'birch_2' },
			{ node: 'Tree-2_2', name: 'birch_3' }
		],
		height: 6,
		picture: 512
	},
	{
		file: 'realistic_fir_trees_pack_lods_gameready.glb',
		parts: ['Large', 'Medium', 'Small'].flatMap((size, s) =>
			[1, 2, 3].map((n) => ({
				node: `${size} tree_${n}`,
				// the pack's levels: its LOD1 the model (LOD0 is twice its triangles, more than a forest of them can draw), LOD2
				// its level; LOD3, a card, is left out (the client draws its own picture of it far away). The small firs' LOD2
				// keeps three quarters of LOD1, too little lighter to be the level the client asks for at a distance (it made one
				// in the page, which WebGPU refused): theirs are made as every other model's are (`writeLevels`)
				lods: (s === 2 ? [1] : [1, 2]).map((lod) => `Christmas tree${s * 3 + n === 1 ? '' : `_${s * 3 + n}`}_LOD${lod}`),
				name: `fir_${size.toLowerCase()}_${n}`,
				height: [10, 7, 4.5][s]
			}))
		),
		picture: 512,
		levels: false
	},
	{
		file: 'river_rock.glb',
		parts: ['RiverRock', 'RiverRock1', 'RiverRock2'].map((node, i) => ({ node, name: `river_rock_${i + 1}` })),
		width: 2.6,
		triangles: 3000,
		picture: 1024
	},
	{ file: 'rock.glb', name: 'boulder', width: 2.4, triangles: 1400, picture: 1024 },
	{ file: 'rock_17_free_rock_pack_vol.3.glb', name: 'flat_rock', width: 2.8, triangles: 4000, picture: 1024 },
	{
		file: 'ruined_rock_fence.glb',
		parts: [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => ({ node: `${n}_lp`, name: `fence_ruin_${n}` })),
		scale: 0.012,
		picture: 512
	},
	{ file: 'snow_mountain.glb', name: 'snow_mountain', triangles: 24000, picture: 1024, levels: false },
	{ file: 'stack_of_bricks_game_ready__2k_pbr.glb', name: 'brick_stack', height: 1.1, triangles: 3400, picture: 512 }
]

const from = process.argv[2]
if (!from) {
	console.error('usage: node scripts/models.mjs <the folder of the downloaded GLBs>')
	process.exit(1)
}
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).setLogger({ debug() {}, info() {}, warn() {}, error: console.error })
await MeshoptSimplifier.ready

/** Every node under one, and itself */
const subtree = (node) => [node, ...node.listChildren().flatMap(subtree)]

/** Keeps of a document the nodes `keep` says (and those above them), the rest taken out with what only they used */
function keepOnly(document, keep) {
	const root = document.getRoot()
	const kept = new Set()
	for (const node of root.listNodes()) {
		if (!keep(node)) continue
		for (const each of subtree(node)) kept.add(each)
		for (let up = node.getParentNode(); up; up = up.getParentNode()) kept.add(up)
	}
	if (!kept.size) throw new Error('nothing kept')
	for (const node of root.listNodes()) if (!kept.has(node)) node.dispose()
}

/** Scales a document's scenes where they are rooted, then sets it on its origin: the middle of its foot at 0 */
function place(document, scale) {
	for (const scene of document.getRoot().listScenes()) {
		for (const node of scene.listChildren()) {
			const [x, y, z] = node.getTranslation()
			const [sx, sy, sz] = node.getScale()
			node.setTranslation([x * scale, y * scale, z * scale]).setScale([sx * scale, sy * scale, sz * scale])
		}
		const { min, max } = getBounds(scene)
		for (const node of scene.listChildren()) {
			const [x, y, z] = node.getTranslation()
			node.setTranslation([x - (min[0] + max[0]) / 2, y - min[1], z - (min[2] + max[2]) / 2])
		}
	}
}

/** How many triangles it draws */
function trianglesOf(document) {
	let count = 0
	for (const mesh of document.getRoot().listMeshes())
		for (const primitive of mesh.listPrimitives()) count += (primitive.getIndices()?.getCount() ?? primitive.getAttribute('POSITION').getCount()) / 3
	return Math.round(count)
}

/** Its size as it stands: across (the wider of x and z) and up */
function sizeOf(document) {
	const { min, max } = getBounds(document.getRoot().listScenes()[0])
	return { width: Math.max(max[0] - min[0], max[2] - min[2]), height: max[1] - min[1] }
}

/** One model of a file: the part `part` says of it (all of it where it says nothing), made as `spec` says */
async function make(spec, part, path) {
	const document = await io.read(join(from, spec.file))
	if (part?.node) keepOnly(document, (node) => node.getName() === part.node)
	if (part?.mesh !== undefined) {
		const meshes = document
			.getRoot()
			.listNodes()
			.filter((node) => node.getMesh())
		keepOnly(document, (node) => node === meshes[part.mesh])
	}
	if (part?.lod !== undefined) keepOnly(document, (node) => node.getName() === part.lod)
	const want = { ...spec, ...part }
	const { width, height } = sizeOf(document)
	const scale = want.scale ?? (want.height ? want.height / height : want.width ? want.width / width : 1)
	place(document, scale)
	// no vertex colours: the packs' are masks for their makers' shaders, and one input more than WebGPU has room for.
	// Nor normal maps: with the client's own inputs (the fog, the mist, a copy's colour, the fade between levels) a normal
	// map's tangents are more than the 16 a fragment shader has on WebGPU, and the pipeline is refused (the screen white).
	// Nor the pictures of how rough, how shaded and how bright each point is: from the height of an RTS's camera the
	// colour is what is seen, and the rest is twice its size again on the page
	for (const mesh of document.getRoot().listMeshes()) for (const primitive of mesh.listPrimitives()) primitive.setAttribute('COLOR_0', null)
	// (the fantasy trees' colours are a specular-glossiness material's: made metal and rough first, which Babylon reads)
	await document.transform(metalRough())
	for (const material of document.getRoot().listMaterials()) {
		for (const extension of material.listExtensions()) extension.dispose()
		// leaves and blades cut out by their alpha, not blended: blended, they are drawn in the wrong order through each other
		if (material.getAlphaMode() === 'BLEND') material.setAlphaMode('MASK').setAlphaCutoff(0.5)
		material
			.setNormalTexture(null)
			.setMetallicRoughnessTexture(null)
			.setOcclusionTexture(null)
			.setEmissiveTexture(null)
			.setMetallicFactor(0)
			.setRoughnessFactor(0.92)
	}
	await document.transform(dedup(), prune(), weld())
	const before = trianglesOf(document)
	if (want.triangles && before > want.triangles)
		await document.transform(simplify({ simplifier: MeshoptSimplifier, ratio: want.triangles / before, error: 0.02 }))
	// the pictures nothing draws with now: the other trees' of a pack, the slots taken away
	const used = new Set(
		document
			.getRoot()
			.listMeshes()
			.flatMap((mesh) => mesh.listPrimitives())
			.map((primitive) => primitive.getMaterial()?.getBaseColorTexture())
	)
	for (const texture of document.getRoot().listTextures()) if (!used.has(texture)) texture.dispose()
	await document.transform(
		prune(),
		quantize(),
		textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [want.picture, want.picture], quality: 82 })
	)
	const asset = document.getRoot().getAsset()
	asset.extras = { ...asset.extras, ...(part?.lod !== undefined && part.ratio !== undefined && { lod: { ratio: part.ratio } }) }
	writeFileSync(path, await io.writeBinary(document))
	return { triangles: trianglesOf(document), size: sizeOf(document), bytes: (await io.writeBinary(document)).byteLength }
}

// what was made before goes, the credits stay
mkdirSync(out, { recursive: true })
for (const file of readdirSync(out)) if (file.endsWith('.glb')) rmSync(join(out, file))
let total = 0
for (const spec of FILES) {
	for (const part of spec.parts ?? [{ name: spec.name }]) {
		const path = join(out, `${part.name}.glb`)
		const made = await make(spec, part.lods ? { ...part, node: undefined, lod: part.lods[0] } : part, path)
		total += made.bytes
		const levels = []
		if (part.lods?.length > 1) {
			// the pack's own levels: the same scale as its full model, and its pictures left out (drawn with the full one's)
			for (const [n, lod] of part.lods.slice(1).entries()) {
				const level = join(out, `${part.name}.lod${n + 1}.glb`)
				const document = await io.read(join(from, spec.file))
				keepOnly(document, (node) => node.getName() === lod)
				const { height } = sizeOf(document)
				place(document, part.height / height)
				for (const texture of document.getRoot().listTextures()) texture.dispose()
				// nothing its full model has not: the pack's tangents, colours and second pictures' coordinates are inputs more
				// than a shader has room for on WebGPU (above), and its full model's materials have no normal map to use them
				for (const mesh of document.getRoot().listMeshes())
					for (const primitive of mesh.listPrimitives())
						for (const semantic of ['TANGENT', 'COLOR_0', 'TEXCOORD_1']) primitive.setAttribute(semantic, null)
				await document.transform(prune({ keepAttributes: true, keepSolidTextures: true }), quantize())
				const ratio = Math.round((trianglesOf(document) / made.triangles) * 100) / 100
				document.getRoot().getAsset().extras = { lod: { ratio } }
				const bytes = await io.writeBinary(document)
				writeFileSync(level, bytes)
				total += bytes.byteLength
				levels.push(trianglesOf(document))
			}
		} else if (spec.levels !== false || part.lods?.length === 1) {
			const written = await writeLevels(path)
			for (const level of written.levels) levels.push(level.triangles)
		}
		console.log(
			`${part.name}: ${made.triangles} triangles ${made.size.width.toFixed(1)}×${made.size.height.toFixed(1)} m, ${(made.bytes / 1024).toFixed(0)} KB` +
				(levels.length ? `, levels ${levels.join(', ')}` : '')
		)
	}
}
const files = readdirSync(out).filter((file) => file.endsWith('.glb'))
console.log(`${files.length} files, ${(total / 1024 / 1024).toFixed(1)} MB without the levels made by lod.mjs`)
