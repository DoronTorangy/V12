/**
 * Taking a file into a group of the package (`npm run add -w @v12-engine/assets`, `scripts/add.mjs`): checked, written
 * where its kind goes under a plain name, credited, and the manifest, the index and the credits written again. What
 * is wrong stops it, and nothing is left written; what is only not as the conventions say (README.md) is said, and
 * the file is taken as it is: a model is never changed but for what it does not use
 */
import { existsSync } from 'node:fs'
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { basename, extname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { folderOf, GROUP_ID, LICENCES, matches, PACKAGE, readGlb, readPicture, soundOf, writeIndex } from './lib.mjs'
import { NO_LEVELS, writeLevels } from './lod.mjs'

/** The kind a file is by its extension, when it is not said: a picture is a texture, an mp3 a sound */
const BY_EXTENSION = {
	'.glb': 'model',
	'.mp3': 'sound',
	'.png': 'texture',
	'.jpg': 'texture',
	'.jpeg': 'texture',
	'.webp': 'texture',
	'.svg': 'icon'
}
const EXTENSIONS = {
	model: ['.glb'],
	sound: ['.mp3'],
	music: ['.mp3'],
	texture: ['.png', '.jpg', '.jpeg', '.webp'],
	icon: ['.png', '.jpg', '.jpeg', '.webp', '.svg'],
	image: ['.png', '.jpg', '.jpeg', '.webp']
}

/** A name as the package writes them: lower case, numbers, underscores */
export const plainName = (name) =>
	name
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '_')
		.replace(/^_+|_+$/g, '') || 'file'

/** A model with what it does not use taken out (its duplicates, what nothing points at): nothing else of it changes */
async function pruned(bytes) {
	const { NodeIO } = await import('@gltf-transform/core')
	const { dedup, prune } = await import('@gltf-transform/functions')
	const { ALL_EXTENSIONS } = await import('@gltf-transform/extensions')
	// with the extensions it may use (WebP pictures, quantized vertices): read and written as they are
	const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
	const document = await io.readBinary(bytes)
	await document.transform(dedup(), prune())
	return io.writeBinary(document)
}

/**
 * Takes `file` into `group`. Options: `as` (its path in its kind's folder: `units/orc.glb`; `<group>/<its name>` for a
 * model or a picture, its name for a sound when not said), `kind` (`model`, `sound`, `music`, `texture`, `icon`,
 * `image`: by its extension when not said), `credit` (`{ author, work, licence, url, note }`, for a file no credit of
 * the group is about yet), `group` (`{ name, description }`, to make the group), `optimize` (a model's unused parts
 * taken out: yes when not said), `levels` (a model's lighter levels made beside it: yes but for the groups never seen
 * from far, `NO_LEVELS`), `replace` (a file there is at its path written over). Gives where it went, its name
 * in the index, and what is not as the conventions say
 */
export async function addFile(file, groupId, options = {}, root = PACKAGE) {
	if (!GROUP_ID.test(groupId)) throw new Error(`"${groupId}": a group is called in lower case, letters, numbers and dashes`)
	if (!existsSync(file)) throw new Error(`There is no ${file}`)
	const extension = extname(file).toLowerCase()
	const kind = options.kind ?? BY_EXTENSION[extension]
	if (!kind || !EXTENSIONS[kind]) throw new Error(`${basename(file)}: not a kind of file a game reads (${Object.keys(BY_EXTENSION).join(' ')})`)
	if (!EXTENSIONS[kind].includes(extension)) throw new Error(`${basename(file)}: a ${kind} is ${EXTENSIONS[kind].join(' or ')}`)
	const folder = join(root, 'groups', groupId)
	const definitionFile = join(folder, 'group.json')
	const before = existsSync(definitionFile) ? await readFile(definitionFile, 'utf8') : undefined
	if (!before && !options.group?.name) throw new Error(`There is no group "${groupId}": give it a name to make it (--group-name)`)
	const definition = before ? JSON.parse(before) : { name: options.group.name, description: options.group.description ?? '', credits: [] }

	// where it goes: a plain name, in its kind's folder
	const stem = plainName(basename(file, extname(file)))
	let inFolder = options.as
		? options.as
				.split('/')
				.map((part, i, parts) => (i === parts.length - 1 ? `${plainName(part.replace(/\.[^.]+$/, ''))}${extension}` : plainName(part)))
				.join('/')
		: kind === 'sound' || kind === 'music'
			? `${stem}${extension}`
			: `${groupId}/${stem}${extension}`
	const notes = []
	if (options.as && inFolder !== options.as) notes.push(`its path is ${inFolder}: names are lower case, numbers and underscores`)
	else if (!options.as && stem !== basename(file, extname(file))) notes.push(`its name is ${stem}: names are lower case, numbers and underscores`)
	// a sound by a name there is is one more take of it, and a lone one there is becomes its first: renamed once all is checked
	let renamed
	if (kind === 'sound') ({ inFolder, renamed } = await takeOf(join(folder, 'sounds'), inFolder, options.replace))
	// the credit that named the lone one names its first take
	if (renamed)
		for (const credit of definition.credits)
			credit.files = (credit.files ?? []).map((pattern) => (pattern === `sounds/${renamed[0]}` ? `sounds/${renamed[1]}` : pattern))
	if (kind === 'sound' && inFolder.includes('/')) throw new Error('A sound is in sounds/ itself, not further down: a name, not a path')
	const path = `${folderOf(kind)}/${inFolder}`
	const target = join(folder, path)
	if (existsSync(target) && !options.replace) throw new Error(`groups/${groupId}/${path} is there already: --replace writes over it`)

	// what it is, checked
	let bytes = new Uint8Array(await readFile(file))
	if (kind === 'model') {
		const glb = readGlb(bytes)
		if (glb.outside.length)
			throw new Error(`${basename(file)} needs files beside it (${glb.outside.join(', ')}): export it as a GLB with its textures inside`)
		if (options.optimize !== false) bytes = await pruned(bytes)
		const { size, bottom, animations } = readGlb(bytes)
		if (Math.abs(bottom) > 0.05 * Math.max(size[1], 0.01))
			notes.push(`its feet are at ${bottom}: a model stands on its origin (move it so in Blender, then apply)`)
		if (size[1] > 50 || Math.max(...size) > 100) notes.push(`it is ${size.join(' × ')} of its units: a cell is 1, is it in centimetres?`)
		if (Math.max(...size) < 0.05) notes.push(`it is ${size.join(' × ')} of its units: a cell is 1`)
		const unnamed = animations.filter((name) => /^animation_\d+$|^Armature\|/.test(name))
		if (unnamed.length)
			notes.push(`animations named by the exporter (${unnamed.slice(0, 3).join(', ')}): name them as a game says them (idle, walk, attack, die)`)
	} else if (kind === 'texture' || kind === 'icon' || kind === 'image') {
		const picture = readPicture(bytes)
		if (!picture && extension !== '.svg') throw new Error(`${basename(file)}: not a picture that can be read`)
		if (kind === 'texture' && picture) {
			const square = picture.width === picture.height && (picture.width & (picture.width - 1)) === 0
			if (!square) notes.push(`${picture.width}×${picture.height}: a texture repeats best square, a power of two (256, 512)`)
			if (picture.width > 1024) notes.push(`${picture.width} wide: the client draws a ground at 256, more is only bytes`)
		}
	} else if (bytes.byteLength > 2 * 1024 * 1024 && kind === 'sound')
		notes.push(`${(bytes.byteLength / 1024 / 1024).toFixed(1)} MB: a sound is short, mono, 64 kbit/s or so`)

	// whose it is: a credit of the group that is about it, the one it was given, or one of the same work
	const covered = definition.credits.some((credit) => (credit.files ?? []).some((pattern) => matches(pattern, path)))
	if (!covered) {
		const credit = options.credit
		if (!credit?.author || !credit?.licence)
			throw new Error(`No credit of groups/${groupId} is about ${path}: who made it (--author) and its licence (--licence)`)
		if (!LICENCES[credit.licence])
			throw new Error(`"${credit.licence}" is not a licence a game can be published with: ${Object.keys(LICENCES).join(', ')}`)
		const same = definition.credits.find(
			(each) =>
				each.author === credit.author &&
				each.licence === credit.licence &&
				(each.work ?? '') === (credit.work ?? '') &&
				(each.url ?? '') === (credit.url ?? '')
		)
		if (same) same.files.push(path)
		else
			definition.credits.push(
				Object.fromEntries(
					Object.entries({
						files: [path],
						author: credit.author,
						work: credit.work,
						licence: credit.licence,
						url: credit.url,
						note: credit.note
					}).filter(([, value]) => value !== undefined)
				)
			)
	}

	// written, and the index with it; all of it taken back where something is wrong
	const replaced = existsSync(target) ? await readFile(target) : undefined
	if (renamed) await rename(join(folder, 'sounds', renamed[0]), join(folder, 'sounds', renamed[1]))
	await mkdir(join(target, '..'), { recursive: true })
	await writeFile(target, bytes)
	// its lighter levels beside it, for what is seen from far (`scripts/lod.mjs`)
	const levels =
		kind === 'model' && (options.levels ?? !NO_LEVELS.includes(groupId)) ? (await writeLevels(target)).levels.map((level) => level.file) : []
	await writeFile(definitionFile, `${JSON.stringify(definition, null, '\t')}\n`)
	const { problems, notes: groupNotes } = await writeIndex(root)
	const ours = problems.filter((problem) => problem.startsWith(`groups/${groupId}/`))
	if (problems.length) {
		if (replaced) await writeFile(target, replaced)
		else await rm(target)
		for (const level of levels) await rm(level, { force: true })
		if (renamed) await rename(join(folder, 'sounds', renamed[1]), join(folder, 'sounds', renamed[0]))
		if (before) await writeFile(definitionFile, before)
		else await rm(folder, { recursive: true, force: true })
		throw new Error(`Not taken: ${(ours.length ? ours : problems).join('; ')}`)
	}
	const manifest = JSON.parse(await readFile(join(root, 'manifest.json'), 'utf8'))
	const index = await import(`${pathToFileURL(join(root, 'index.js')).href}?${Date.now()}`)
	const camel = (text) => text.replace(/-(.)/g, (_, next) => next.toUpperCase())
	const kinds = { model: 'models', texture: 'textures', icon: 'icons', image: 'images', music: 'music', sound: 'sounds' }
	const value = kind === 'sound' ? soundOf(inFolder).name : kind === 'music' ? inFolder.replace(/\.mp3$/, '') : inFolder
	const name = Object.entries(index[camel(groupId)]?.[kinds[kind]] ?? {}).find(([, each]) => each === value)?.[0]
	return {
		path: `groups/${groupId}/${path}`,
		kind,
		bytes: bytes.byteLength,
		before: (await readFile(file)).byteLength,
		name: name && `${camel(groupId)}.${kinds[kind]}.${name}`,
		entry: manifest.groups[groupId].files[path],
		notes: [...notes, ...groupNotes.filter((note) => note.startsWith(`groups/${groupId}/${path}`) && !note.includes('its feet'))]
	}
}

/**
 * The take a sound is: `chop.mp3` where there is a `chop_1.mp3`… is the next take, and a lone `chop.mp3` there is
 * becomes `chop_1.mp3` for it (`renamed`: a sound with several takes is played one of them at a time)
 *
 * @returns {Promise<{ inFolder: string, renamed?: string[] }>}
 */
async function takeOf(sounds, inFolder, replace) {
	const { name, take } = soundOf(inFolder)
	if (take || replace) return { inFolder }
	const there = existsSync(sounds) ? (await readdir(sounds)).filter((file) => file.endsWith('.mp3') && soundOf(file).name === name) : []
	if (!there.length) return { inFolder }
	const takes = there.map((file) => soundOf(file).take)
	return {
		inFolder: `${name}_${Math.max(...takes.map((each) => each || 1)) + 1}.mp3`,
		...(takes.includes(0) && { renamed: [`${name}.mp3`, `${name}_1.mp3`] })
	}
}
