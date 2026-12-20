#!/usr/bin/env node
/**
 * One material a model, for the painted scenery (`public/models/nature`, made by `models.mjs`): a model of two
 * materials (a fir's bark and its branches, a bush's leaves and its stems) is two draws for every chunk of a map its
 * copies stand in, and on the Moot's slopes of 5,000 firs that was half the forest's draws. Their pictures are put in one
 * (the atlas), the coordinates moved into it, and the parts joined into one mesh of one material. A picture whose
 * coordinates tile (a bark wrapped round a trunk thirty times) is laid in a strip of the atlas as many times as they go
 * round: smaller than it was, which from the game's camera a trunk cannot show. Models that share their pictures (the
 * nine firs) are given one atlas, byte for byte, so the client holds and draws it once for all of them. Their levels
 * (`*.lod1.glb`, `*.lod2.glb`), drawn with the full model's materials by their names, are moved into the atlas the same.
 *
 *     node scripts/atlas.mjs            # every model of public/models/nature with more than one material
 *     node scripts/atlas.mjs fir_large_1 bush_2
 *
 * Run after `models.mjs`; a model done already (one material) is left alone, so it may be run again
 */
import { createHash } from 'node:crypto'
import { readdirSync } from 'node:fs'
import { dirname, join as joinPath } from 'node:path'
import { fileURLToPath } from 'node:url'
import { NodeIO, TextureInfo } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dequantize, join, prune, quantize } from '@gltf-transform/functions'
import sharp from 'sharp'

const project = joinPath(dirname(fileURLToPath(import.meta.url)), '..')
const folder = joinPath(project, 'public/models/nature')
/** Pixels between two pictures of the atlas, so that neither bleeds into the other as it is sampled smaller */
const GUTTER = 4
/** How tall the strip of a picture that tiles is */
const STRIP = 128
/** Coordinates this far past 0 and 1 still count as within the picture (a maker's rounding), clamped */
const SLACK = 0.02

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).setLogger({ debug() {}, info() {}, warn() {}, error: console.error })
const asked = process.argv.slice(2)
const models = readdirSync(folder)
	.filter((file) => file.endsWith('.glb') && !/\.lod\d+\.glb$/.test(file))
	.map((file) => file.slice(0, -4))
	.filter((name) => !asked.length || asked.includes(name))
const levelsOf = (name) => readdirSync(folder).filter((file) => new RegExp(`^${name}\\.lod\\d+\\.glb$`).test(file))

/** The range of a primitive's coordinates: the least and the most of u and of v */
function rangeOf(primitive) {
	const uv = primitive.getAttribute('TEXCOORD_0')
	const range = { u0: Infinity, v0: Infinity, u1: -Infinity, v1: -Infinity }
	const at = []
	for (let i = 0; i < uv.getCount(); i++) {
		uv.getElement(i, at)
		range.u0 = Math.min(range.u0, at[0])
		range.v0 = Math.min(range.v0, at[1])
		range.u1 = Math.max(range.u1, at[0])
		range.v1 = Math.max(range.v1, at[1])
	}
	return range
}

/**
 * What a model's files say of each of its materials, by name: the picture (the full model's), and the coordinates'
 * range over the full model and its levels together
 */
async function survey(name) {
	const files = [`${name}.glb`, ...levelsOf(name)]
	const materials = new Map()
	const docs = []
	for (const file of files) {
		const doc = await io.read(joinPath(folder, file))
		await doc.transform(dequantize())
		docs.push({ file, doc })
		for (const mesh of doc.getRoot().listMeshes())
			for (const primitive of mesh.listPrimitives()) {
				const material = primitive.getMaterial()
				if (!material || !primitive.getAttribute('TEXCOORD_0')) continue
				const range = rangeOf(primitive)
				let known = materials.get(material.getName())
				if (!known) materials.set(material.getName(), (known = { ...range, texture: undefined, source: undefined }))
				known.u0 = Math.min(known.u0, range.u0)
				known.v0 = Math.min(known.v0, range.v0)
				known.u1 = Math.max(known.u1, range.u1)
				known.v1 = Math.max(known.v1, range.v1)
				const texture = material.getBaseColorTexture()
				if (texture && !known.texture) {
					known.texture = texture
					known.source = material
				}
			}
	}
	return { name, docs, materials }
}

const hashOf = (texture) => createHash('sha1').update(texture.getImage()).digest('hex')
/** Whether coordinates in this range lie within the picture, once: else they tile it */
const within = (range) => range.u0 >= -SLACK && range.v0 >= -SLACK && range.u1 <= 1 + SLACK && range.v1 <= 1 + SLACK

/**
 * The atlas of a set of pictures, as every model that shares the set has it: each picture a region, one under the other,
 * a picture that tiles (in any model of the set) laid as many times across and down as the farthest any of them goes
 */
async function makeAtlas(group) {
	const width = Math.max(...group.pictures.map((picture) => picture.size.width))
	const regions = []
	let y = 0
	for (const picture of group.pictures) {
		const height = picture.tiled ? STRIP : Math.round((picture.size.height * width) / picture.size.width)
		regions.push({ hash: picture.hash, x: 0, y, w: width, h: height, tiled: picture.tiled, uRep: picture.uRep, vRep: picture.vRep })
		y += height + GUTTER
	}
	const total = y - GUTTER
	const atlas = Buffer.alloc(width * total * 4)
	for (const [i, picture] of group.pictures.entries()) {
		const region = regions[i]
		if (!region.tiled) {
			const raw = await sharp(picture.image).resize(region.w, region.h).ensureAlpha().raw().toBuffer()
			for (let row = 0; row < region.h; row++)
				raw.copy(atlas, ((region.y + row) * width + region.x) * 4, row * region.w * 4, (row + 1) * region.w * 4)
			continue
		}
		// the picture as many times as its coordinates go round, each copy as big as the strip leaves it
		const tw = Math.max(1, Math.ceil(region.w / region.uRep))
		const th = Math.max(1, Math.ceil(region.h / region.vRep))
		const tile = await sharp(picture.image).resize(tw, th).ensureAlpha().raw().toBuffer()
		for (let row = 0; row < region.h; row++)
			for (let col = 0; col < region.w; col++) {
				const from = ((row % th) * tw + (col % tw)) * 4
				tile.copy(atlas, ((region.y + row) * width + region.x + col) * 4, from, from + 4)
			}
	}
	const image = await sharp(atlas, { raw: { width, height: total, channels: 4 } })
		.webp({ quality: 82 })
		.toBuffer()
	return { image, width, height: total, regions }
}

/** Moves a primitive's coordinates into its picture's region of the atlas */
function remap(primitive, region, uBase, vBase, atlas) {
	const uv = primitive.getAttribute('TEXCOORD_0')
	const at = []
	const clamp = (value) => Math.min(1, Math.max(0, value))
	const moved = new Float32Array(uv.getCount() * 2)
	for (let i = 0; i < uv.getCount(); i++) {
		uv.getElement(i, at)
		const u = region.tiled ? (at[0] - uBase) / region.uRep : at[0]
		const v = region.tiled ? (at[1] - vBase) / region.vRep : at[1]
		moved[i * 2] = (region.x + clamp(u) * region.w) / atlas.width
		moved[i * 2 + 1] = (region.y + clamp(v) * region.h) / atlas.height
	}
	const made = primitive.getGraph ? uv.clone() : uv
	made.setArray(moved).setNormalized(false)
	primitive.setAttribute('TEXCOORD_0', made)
}

// what each model says of its materials, and the models by the set of pictures they share
const surveyed = []
for (const name of models) {
	const model = await survey(name)
	const drawn = [...model.materials.values()].filter((each) => each.texture)
	if (drawn.length < 2) {
		if (asked.length) console.log(`${name}: one material, left as it is`)
		continue
	}
	// a colour over the picture would have to be baked into the atlas: none of these packs' have one
	const tinted = drawn.filter((each) => each.source.getBaseColorFactor().some((c) => Math.abs(c - 1) > 0.01))
	if (tinted.length) {
		console.log(`${name}: left as it is, its material ${tinted[0].source.getName()} colours its picture`)
		continue
	}
	surveyed.push(model)
}
const groups = new Map()
for (const model of surveyed) {
	const hashes = [...model.materials.values()].filter((each) => each.texture).map((each) => hashOf(each.texture))
	const key = [...hashes].sort().join('+')
	let group = groups.get(key)
	if (!group) groups.set(key, (group = { models: [], pictures: new Map() }))
	group.models.push(model)
	for (const [materialName, each] of model.materials) {
		if (!each.texture) continue
		const hash = hashOf(each.texture)
		let picture = group.pictures.get(hash)
		if (!picture) group.pictures.set(hash, (picture = { hash, image: each.texture.getImage(), size: undefined, tiled: false, uRep: 1, vRep: 1 }))
		if (!within(each)) {
			picture.tiled = true
			// from the whole number below its least coordinate to the one above its most, in every model of the set
			picture.uRep = Math.max(picture.uRep, Math.ceil(each.u1 - Math.floor(each.u0)))
			picture.vRep = Math.max(picture.vRep, Math.ceil(each.v1 - Math.floor(each.v0)))
		}
		each.hash = hash
		each.materialName = materialName
	}
}

for (const group of groups.values()) {
	for (const picture of group.pictures.values()) {
		const meta = await sharp(picture.image).metadata()
		picture.size = { width: meta.width, height: meta.height }
	}
	group.pictures = [...group.pictures.values()].sort((a, b) => Number(a.tiled) - Number(b.tiled) || a.hash.localeCompare(b.hash))
	const atlas = await makeAtlas(group)
	const regionOf = Object.fromEntries(atlas.regions.map((region) => [region.hash, region]))
	for (const model of group.models) {
		const full = model.docs[0]
		const sources = [...model.materials.values()].filter((each) => each.texture).map((each) => each.source)
		for (const { file, doc } of model.docs) {
			const root = doc.getRoot()
			// the one material: cutting out where any of the model's did; the levels' without a picture, as before
			const material = doc
				.createMaterial(model.name)
				.setBaseColorFactor([1, 1, 1, 1])
				.setMetallicFactor(0)
				.setRoughnessFactor(0.92)
				.setDoubleSided(sources.some((each) => each.getDoubleSided()))
				.setAlphaMode(sources.some((each) => each.getAlphaMode() === 'MASK') ? 'MASK' : 'OPAQUE')
				.setAlphaCutoff(0.5)
			if (doc === full.doc) {
				const texture = doc.createTexture(model.name).setImage(new Uint8Array(atlas.image)).setMimeType('image/webp')
				material.setBaseColorTexture(texture)
				material.getBaseColorTextureInfo().setWrapS(TextureInfo.WrapMode.CLAMP_TO_EDGE).setWrapT(TextureInfo.WrapMode.CLAMP_TO_EDGE)
			}
			for (const mesh of root.listMeshes())
				for (const primitive of mesh.listPrimitives()) {
					const was = primitive.getMaterial()
					const known = was && model.materials.get(was.getName())
					if (!known?.hash) continue
					const region = regionOf[known.hash]
					remap(primitive, region, Math.floor(known.u0), Math.floor(known.v0), atlas)
					primitive.setMaterial(material)
				}
			for (const was of root.listMaterials()) if (was !== material) was.dispose()
			for (const texture of root.listTextures()) if (texture.listParents().every((parent) => parent.propertyType === 'Root')) texture.dispose()
			// the parts one mesh of one material, where each stood
			await doc.transform(join({ keepNamed: false }), prune({ keepAttributes: true }), quantize())
			await io.write(joinPath(folder, file), doc)
		}
		console.log(`${model.name}: ${sources.length} materials into one, ${atlas.width}×${atlas.height}, with ${levelsOf(model.name).length} levels`)
	}
}
if (!groups.size) console.log('nothing to do')
