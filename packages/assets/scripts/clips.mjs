/**
 * The clips of a rig in one file, not in every character of it (RV56): KayKit's adventurers and skeletons each came with
 * the same 38 clips merged in (`scripts/packs.mjs`), 42% of a character's bytes, fetched again for every one a game
 * shows. Here the clips go into a file of their own beside them (`rig_medium_clips.glb`: the rig's nodes, no mesh), the
 * characters keep none, and each says in its asset's extras which files its clips are in, in their order:
 *
 * ```json
 * "asset": { "extras": { "clips": ["rig_medium_clips.glb", "rig_medium_skeleton_clips.glb"] } }
 * ```
 *
 * The client (`ModelLibrary`) loads those files with the character and plays their clips on its nodes by their names;
 * the manifest gives the character the clips of its files (`readGroups`). A clip is taken out of a character only where
 * it is the shared one key for key, channel for channel (a character of the rig with fewer bones, the medium mannequin,
 * has fewer of its channels): one that differs stays, and the file is not written.
 *
 *   node packages/assets/scripts/clips.mjs        the characters group, as SHARED says
 *
 * `scripts/packs.mjs` does the same once it has made the characters. Then `npm run index -w @v12-engine/assets`.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { NodeIO, PropertyType } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { cloneDocument, prune } from '@gltf-transform/functions'

const ADVENTURERS = ['knight', 'barbarian', 'mage', 'ranger', 'rogue', 'rogue_hooded']
const SKELETONS = ['skeleton_minion', 'skeleton_warrior', 'skeleton_rogue', 'skeleton_mage']

/**
 * The files of shared clips, each with the characters whose clips it takes and which clips (`clips`; the rest of
 * theirs when left out): KayKit's medium rig (its five sets a unit plays from), and the skeletons' own (its Special set). The large mannequin and the animation library's are alone on
 * their rigs, and keep their clips
 */
export const SHARED = [
	{ file: 'rig_medium_clips.glb', models: [...ADVENTURERS, ...SKELETONS, 'mannequin_medium'] },
	{ file: 'rig_medium_skeleton_clips.glb', models: SKELETONS, clips: /^Skeletons_/ }
]

const io = () => new NodeIO().registerExtensions(ALL_EXTENSIONS).setLogger({ debug() {}, info() {}, warn() {}, error: console.error })

/** A clip's channels, by the name of the node each moves and what of it */
function channelsOf(animation) {
	const out = new Map()
	for (const channel of animation.listChannels()) {
		const sampler = channel.getSampler()
		out.set(`${channel.getTargetNode()?.getName()}:${channel.getTargetPath()}`, {
			interpolation: sampler.getInterpolation(),
			input: sampler.getInput().getArray(),
			output: sampler.getOutput().getArray()
		})
	}
	return out
}

const sameArray = (a, b) => a.constructor === b.constructor && a.length === b.length && a.every((value, i) => Object.is(value, b[i]))

/** Whether a character's clip is the shared one on its nodes: every channel it has the shared one's, key for key */
function sameClip(own, shared) {
	for (const [key, channel] of own) {
		const other = shared.get(key)
		if (!other || other.interpolation !== channel.interpolation || !sameArray(other.input, channel.input) || !sameArray(other.output, channel.output))
			return false
	}
	return true
}

/** Takes a clip out of a document, its samplers and channels with it (what only they read is pruned after) */
function removeClip(animation) {
	for (const sampler of animation.listSamplers()) sampler.dispose()
	for (const channel of animation.listChannels()) channel.dispose()
	animation.dispose()
}

/** A rig's clips as a file of their own: a character's document cloned, with its nodes and those clips, and nothing it draws */
function clipsFile(source, names) {
	const document = cloneDocument(source)
	const root = document.getRoot()
	for (const animation of root.listAnimations()) if (!names.includes(animation.getName())) removeClip(animation)
	for (const node of root.listNodes()) node.setMesh(null).setSkin(null)
	for (const property of [...root.listMeshes(), ...root.listSkins(), ...root.listMaterials(), ...root.listTextures()]) property.dispose()
	// (what its pictures were in)
	for (const extension of root.listExtensionsUsed()) extension.dispose()
	const asset = root.getAsset()
	const { clips: _clips, ...extras } = /** @type {Record<string, unknown>} */ (asset.extras ?? {})
	asset.extras = extras
	return document
}

/**
 * Puts the clips the characters of a folder share into the files `shared` names, and takes them out of the characters,
 * each then naming its files in `asset.extras.clips`. Gives what was done, by file: its bytes before and after
 */
export async function shareClips(folder, shared = SHARED) {
	const reader = io()
	const documents = new Map()
	const read = async (name) => {
		if (!documents.has(name)) documents.set(name, await reader.read(join(folder, `${name}.glb`)))
		return documents.get(name)
	}
	const before = new Map()
	for (const { models } of shared) for (const name of models) before.set(name, readFileSync(join(folder, `${name}.glb`)).byteLength)
	/** Each character's files of clips, in the order its clips were in */
	const filesOf = new Map()
	const taken = new Map()
	const written = []
	for (const { file, models, clips } of shared) {
		const wants = (name) => (clips ? clips.test(name) : !shared.some((other) => other.clips?.test(name)))
		// the clips of the file: those of its characters it wants, each from the character that moves the most of it
		const best = new Map()
		for (const name of models) {
			for (const animation of (await read(name)).getRoot().listAnimations()) {
				if (!wants(animation.getName())) continue
				const count = animation.listChannels().length
				if ((best.get(animation.getName())?.count ?? -1) < count) best.set(animation.getName(), { name, count })
			}
		}
		// done already: the characters have none of its clips
		if (!best.size) continue
		const sources = new Set([...best.values()].map((each) => each.name))
		if (sources.size !== 1) throw new Error(`${file}: its clips are the most whole in ${[...sources].join(', ')}: one character is to have them all`)
		const [from] = sources
		const source = await read(from)
		const names = source
			.getRoot()
			.listAnimations()
			.map((animation) => animation.getName())
			.filter((name) => best.has(name))
		const reference = new Map(
			source
				.getRoot()
				.listAnimations()
				.filter((animation) => best.has(animation.getName()))
				.map((animation) => [animation.getName(), channelsOf(animation)])
		)
		const made = clipsFile(source, names)
		// every character's that is the shared one, taken out: one that is not keeps its own, and the file is not made
		for (const name of models) {
			const root = (await read(name)).getRoot()
			const own = root.listAnimations().filter((animation) => wants(animation.getName()))
			if (!own.length) continue
			for (const animation of own)
				if (!sameClip(channelsOf(animation), reference.get(animation.getName())))
					throw new Error(`${name}.glb: its ${animation.getName()} is not the one of ${from}.glb: its clips are left where they are`)
			taken.set(name, [...(taken.get(name) ?? []), ...own])
			filesOf.set(name, [
				...(filesOf.get(name) ?? []),
				{ file, first: root.listAnimations().indexOf(own[0]), names: own.map((each) => each.getName()) }
			])
		}
		await made.transform(prune({ keepLeaves: true }))
		const glb = await reader.writeBinary(made)
		writeFileSync(join(folder, file), glb)
		written.push({ file, bytes: glb.byteLength, clips: names.length })
	}
	for (const [name, files] of filesOf) {
		const document = await read(name)
		const root = document.getRoot()
		// the clips in the order they were in: the files in the order of their first clip, each in its own order
		const order = root.listAnimations().map((animation) => animation.getName())
		files.sort((a, b) => a.first - b.first)
		const after = [
			...files.flatMap((each) => each.names),
			...order.filter((clip) => !taken.get(name).some((animation) => animation.getName() === clip))
		]
		if (after.join() !== order.join()) throw new Error(`${name}.glb: its clips would play in another order (${order.join(', ')})`)
		for (const animation of taken.get(name)) removeClip(animation)
		// what only the clips read, and nothing else: the rest of the file is as it was
		await document.transform(prune({ propertyTypes: [PropertyType.ACCESSOR], keepLeaves: true }))
		const asset = root.getAsset()
		asset.extras = { ...(asset.extras ?? {}), clips: files.map((each) => each.file) }
		const glb = await reader.writeBinary(document)
		writeFileSync(join(folder, `${name}.glb`), glb)
		written.push({ file: `${name}.glb`, before: before.get(name), bytes: glb.byteLength })
	}
	return written
}

if (import.meta.url === `file://${process.argv[1]}`) {
	const folder = join(import.meta.dirname, '../groups/characters/models/characters')
	for (const { file, before, bytes, clips } of await shareClips(folder))
		console.log(`${file}: ${before === undefined ? `${clips} clips, ` : `${before} → `}${bytes} bytes`)
}
