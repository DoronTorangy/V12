/**
 * What the package's scripts share: what a group is, what its files are, and the manifest, the index and the credits
 * written from them. Nothing here is loaded by a game: a game reads `index.js` (paths, typed) and `manifest.json`.
 *
 * A group is a folder of `groups/` laid out as a game's folder is (`models/`, `sounds/`, `sounds/music/`,
 * `textures/`, `icons/`, `images/`), with a `group.json` that names it and says whose its files are:
 *
 * ```json
 * {
 *   "name": "Nature",
 *   "description": "Trees, rocks, hills and plants",
 *   "credits": [{ "files": ["models/nature/*"], "author": "Kay Lousberg", "work": "KayKit Medieval Hexagon Pack 1.0",
 *                 "licence": "CC0-1.0", "url": "https://github.com/KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0" }]
 * }
 * ```
 */
import { existsSync } from 'node:fs'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

/** The package's folder */
export const PACKAGE = join(import.meta.dirname, '..')

/**
 * The licences a file of the package may have: what a game can be published with, with nothing asked of it but a
 * credit for some. Anything else is not taken in
 */
export const LICENCES = {
	'CC0-1.0': { name: 'Creative Commons Zero 1.0 (public domain)', attribution: false },
	'CC-BY-4.0': { name: 'Creative Commons Attribution 4.0', attribution: true },
	'CC-BY-3.0': { name: 'Creative Commons Attribution 3.0', attribution: true },
	'OFL-1.1': { name: 'SIL Open Font License 1.1', attribution: true },
	MIT: { name: 'MIT', attribution: true }
}

/** Each kind of file, where in a group it goes and what it can be: as the client reads a game's folder */
export const KINDS = [
	{ kind: 'model', folder: 'models', extensions: ['.glb'] },
	// music before sounds: it is a folder of the sounds
	{ kind: 'music', folder: 'sounds/music', extensions: ['.mp3'] },
	{ kind: 'sound', folder: 'sounds', extensions: ['.mp3'] },
	{ kind: 'texture', folder: 'textures', extensions: ['.png', '.jpg', '.jpeg', '.webp'] },
	{ kind: 'icon', folder: 'icons', extensions: ['.png', '.jpg', '.jpeg', '.webp', '.svg'] },
	{ kind: 'image', folder: 'images', extensions: ['.png', '.jpg', '.jpeg', '.webp'] }
]

/** The files of a group that are about it, not of it */
const OWN = new Set(['group.json', 'CREDITS.md'])
/** A level of a model, made by `scripts/lod.mjs` beside it: `pine_1.lod1.glb` */
export const LEVEL_FILE = /\.lod(\d+)\.glb$/i

/** A group's id: what a game names it by, and the name of what the index exports for it */
export const GROUP_ID = /^[a-z][a-z0-9-]*$/
/** A part of a file's path: lower case, numbers, underscores; a dot before its kind */
const PART = /^[a-z0-9][a-z0-9_]*$/

/** The kind of a file by where it is in a group and what it is, or nothing */
export function kindOf(path) {
	const lower = path.toLowerCase()
	const found = KINDS.find((k) => lower.startsWith(`${k.folder}/`))
	if (!found || !found.extensions.some((extension) => lower.endsWith(extension))) return undefined
	// sounds are in `sounds/`, not further down, but for music
	if (found.kind === 'sound' && path.slice('sounds/'.length).includes('/')) return undefined
	return found.kind
}

/** The folder a kind goes in */
export const folderOf = (kind) => KINDS.find((k) => k.kind === kind).folder

/** The sound a file is a take of: `hit_2.mp3` is the second of `hit`, `hit.mp3` the one there is */
export function soundOf(file) {
	const stem = file.replace(/\.mp3$/i, '')
	const take = /^(.*)_(\d+)$/.exec(stem)
	return take ? { name: take[1], take: Number(take[2]) } : { name: stem, take: 0 }
}

/** Every file under a folder, by its path in it with `/` between */
async function filesIn(folder, under = '') {
	const out = []
	for (const entry of await readdir(join(folder, under), { withFileTypes: true })) {
		if (entry.name.startsWith('.')) continue
		const path = under ? `${under}/${entry.name}` : entry.name
		if (entry.isDirectory()) out.push(...(await filesIn(folder, path)))
		else if (entry.isFile()) out.push(path)
	}
	return out
}

/** Whether a path matches a credit's pattern: `*` is anything in a part of it, `**` any parts */
export function matches(pattern, path) {
	const source = pattern
		.split('**')
		.map((piece) =>
			piece
				.split('*')
				.map((text) => text.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
				.join('[^/]*')
		)
		.join('.*')
	return new RegExp(`^${source}$`).test(path)
}

// ---- reading files

/**
 * What a GLB says of itself, from its JSON alone: its animations, its named parts (a collection's, picked by
 * `ModelDef.node`), how big it is (the box of its meshes as its nodes place them, in its own units), and whether it
 * holds everything it needs (no file beside it)
 */
export function readGlb(bytes) {
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
	if (bytes.byteLength < 20 || view.getUint32(0, true) !== 0x46546c67) throw new Error('not a GLB (binary glTF) file')
	if (view.getUint32(4, true) !== 2) throw new Error(`glTF ${view.getUint32(4, true)}: only glTF 2 is read`)
	const length = view.getUint32(12, true)
	if (view.getUint32(16, true) !== 0x4e4f534a) throw new Error('its first chunk is not its JSON')
	const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + length)))
	const outside = [...(json.buffers ?? []), ...(json.images ?? [])].filter((item) => item.uri && !item.uri.startsWith('data:'))
	const nodes = json.nodes ?? []
	const meshes = json.meshes ?? []
	const accessors = json.accessors ?? []
	const box = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] }
	const scene = json.scenes?.[json.scene ?? 0]
	const visit = (index, parent) => {
		const node = nodes[index]
		const matrix = multiply(parent, nodeMatrix(node))
		if (node.mesh !== undefined)
			for (const primitive of meshes[node.mesh]?.primitives ?? []) {
				const position = accessors[primitive.attributes?.POSITION]
				if (!position?.min || !position?.max) continue
				// a quantized one (KHR_mesh_quantization) says its bounds in its integers: made numbers again
				const unit = position.normalized ? (NORMALIZED[position.componentType] ?? 1) : 1
				const [min, max] = [position.min, position.max].map((bound) => bound.map((value) => Math.max(value / unit, -1)))
				for (const corner of corners(min, max)) {
					const at = transform(matrix, corner)
					for (let i = 0; i < 3; i++) {
						box.min[i] = Math.min(box.min[i], at[i])
						box.max[i] = Math.max(box.max[i], at[i])
					}
				}
			}
		for (const child of node.children ?? []) visit(child, matrix)
	}
	for (const root of scene?.nodes ?? nodes.map((_, i) => i)) visit(root, IDENTITY)
	const round = (value) => Math.round(value * 1000) / 1000
	const found = Number.isFinite(box.min[0])
	// the parts a collection is picked by: the named nodes with a mesh, when there are several
	const parts = nodes.filter((node) => node.mesh !== undefined && node.name).map((node) => node.name)
	// what it draws, each mesh as often as a node shows it
	let triangles = 0
	for (const node of nodes)
		for (const primitive of meshes[node.mesh]?.primitives ?? [])
			if ((primitive.mode ?? 4) === 4) triangles += (accessors[primitive.indices ?? primitive.attributes?.POSITION]?.count ?? 0) / 3
	return {
		animations: (json.animations ?? []).map((animation, i) => animation.name ?? `animation_${i}`),
		parts: parts.length > 1 ? parts : [],
		size: found ? [0, 1, 2].map((i) => round(box.max[i] - box.min[i])) : [0, 0, 0],
		/** Where its feet are: the bottom of its box, 0 for a model that stands on its origin */
		bottom: found ? round(box.min[1]) : 0,
		triangles: Math.round(triangles),
		/** For a level of a model (`scripts/lod.mjs`): the part of its triangles it was made to keep */
		ratio: json.asset?.extras?.lod?.ratio,
		/** The files beside it its clips are in, in their order (`scripts/clips.mjs`): a rig's, shared by its characters */
		clips: Array.isArray(json.asset?.extras?.clips) ? json.asset.extras.clips.filter((file) => typeof file === 'string') : [],
		outside: outside.map((item) => item.uri)
	}
}

/** What a normalized integer of each glTF component type is divided by (BYTE, UNSIGNED_BYTE, SHORT, UNSIGNED_SHORT) */
const NORMALIZED = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 }

const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]

/** A node's matrix, column after column, from its own or its translation, rotation and scale */
function nodeMatrix(node) {
	if (node.matrix) return node.matrix
	const [tx, ty, tz] = node.translation ?? [0, 0, 0]
	const [x, y, z, w] = node.rotation ?? [0, 0, 0, 1]
	const [sx, sy, sz] = node.scale ?? [1, 1, 1]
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

function multiply(a, b) {
	const out = new Array(16)
	for (let column = 0; column < 4; column++)
		for (let row = 0; row < 4; row++) {
			let sum = 0
			for (let k = 0; k < 4; k++) sum += a[k * 4 + row] * b[column * 4 + k]
			out[column * 4 + row] = sum
		}
	return out
}

const transform = (m, [x, y, z]) => [
	m[0] * x + m[4] * y + m[8] * z + m[12],
	m[1] * x + m[5] * y + m[9] * z + m[13],
	m[2] * x + m[6] * y + m[10] * z + m[14]
]

const corners = (min, max) => {
	const out = []
	for (const x of [min[0], max[0]]) for (const y of [min[1], max[1]]) for (const z of [min[2], max[2]]) out.push([x, y, z])
	return out
}

/** How big a picture is, from its header: PNG, JPEG and WebP. Nothing for one it cannot tell (SVG) */
export function readPicture(bytes) {
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
	if (bytes[0] === 0x89 && bytes[1] === 0x50) return { width: view.getUint32(16), height: view.getUint32(20) }
	if (bytes[0] === 0xff && bytes[1] === 0xd8) {
		for (let at = 2; at + 9 < bytes.length;) {
			const marker = bytes[at + 1]
			const size = view.getUint16(at + 2)
			if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc)
				return { width: view.getUint16(at + 7), height: view.getUint16(at + 5) }
			at += 2 + size
		}
	}
	if (new TextDecoder().decode(bytes.subarray(8, 12)) === 'WEBP') {
		const chunk = new TextDecoder().decode(bytes.subarray(12, 16))
		if (chunk === 'VP8X') return { width: 1 + (view.getUint32(24, true) & 0xffffff), height: 1 + (view.getUint32(27, true) & 0xffffff) }
		if (chunk === 'VP8L') {
			const bits = view.getUint32(21, true)
			return { width: 1 + (bits & 0x3fff), height: 1 + ((bits >> 14) & 0x3fff) }
		}
		if (chunk === 'VP8 ') return { width: view.getUint16(26, true) & 0x3fff, height: view.getUint16(28, true) & 0x3fff }
	}
	return undefined
}

// ---- the groups, read and checked

/**
 * Every group of the package, read and checked: its files with what each is, and what is wrong (`problems`: the
 * package is not to be published with any) or only not as the conventions say (`notes`)
 */
export async function readGroups(root = PACKAGE) {
	const problems = []
	const notes = []
	const groups = {}
	const folder = join(root, 'groups')
	const ids = existsSync(folder)
		? (await readdir(folder, { withFileTypes: true })).filter((entry) => entry.isDirectory()).map((entry) => entry.name)
		: []
	/** Which group has a file, by the path it is served at: two groups cannot both have one */
	const owners = new Map()
	for (const id of ids.sort()) {
		const where = join(folder, id)
		if (!GROUP_ID.test(id)) problems.push(`groups/${id}: a group is called in lower case, letters, numbers and dashes`)
		let definition
		try {
			definition = JSON.parse(await readFile(join(where, 'group.json'), 'utf8'))
		} catch (error) {
			problems.push(
				`groups/${id}/group.json: ${existsSync(join(where, 'group.json')) ? error.message : 'there is none: a group says what it is and whose its files are'}`
			)
			continue
		}
		const credits = Array.isArray(definition.credits) ? definition.credits : []
		if (typeof definition.name !== 'string' || !definition.name) problems.push(`groups/${id}/group.json: no name`)
		credits.forEach((credit, i) => {
			const at = `groups/${id}/group.json, credit ${i + 1}`
			if (!Array.isArray(credit.files) || !credit.files.length) problems.push(`${at}: which files ("files")`)
			if (!credit.author) problems.push(`${at}: who made them ("author")`)
			if (!LICENCES[credit.licence])
				problems.push(`${at}: the licence "${credit.licence}" is not one a game can be published with (${Object.keys(LICENCES).join(', ')})`)
		})
		const files = {}
		const sounds = {}
		const music = []
		const used = new Set()
		/** The levels of models (`scripts/lod.mjs`), by the model they are of: put with it, not files of their own */
		const levels = new Map()
		for (const path of (await filesIn(where)).sort()) {
			if (OWN.has(path)) continue
			const level = LEVEL_FILE.exec(path)
			if (level) {
				const model = path.slice(0, level.index) + '.glb'
				const bytes = new Uint8Array(await readFile(join(where, path)))
				try {
					const glb = readGlb(bytes)
					const entry = {
						file: path,
						level: Number(level[1]),
						bytes: bytes.byteLength,
						triangles: glb.triangles,
						...(glb.ratio !== undefined && { ratio: glb.ratio })
					}
					levels.set(model, [...(levels.get(model) ?? []), entry])
				} catch (error) {
					problems.push(`groups/${id}/${path}: ${error.message}`)
				}
				continue
			}
			const at = `groups/${id}/${path}`
			const kind = kindOf(path)
			if (!kind) {
				problems.push(`${at}: not a kind of file a game reads where it is (${KINDS.map((k) => `${k.folder}/ ${k.extensions.join(' ')}`).join(', ')})`)
				continue
			}
			const parts = path.slice(0, path.lastIndexOf('.')).split('/')
			if (!parts.every((part) => PART.test(part))) notes.push(`${at}: a name is lower case, numbers and underscores`)
			const credit = credits.findIndex((each) => (each.files ?? []).some((pattern) => matches(pattern, path)))
			if (credit < 0) problems.push(`${at}: no credit says whose it is (group.json "credits")`)
			else used.add(credit)
			const owner = owners.get(path)
			if (owner) problems.push(`${at}: groups/${owner}/${path} is served at the same address`)
			owners.set(path, id)
			const bytes = new Uint8Array(await readFile(join(where, path)))
			const entry = { kind, bytes: bytes.byteLength, credit }
			if (kind === 'model') {
				try {
					const glb = readGlb(bytes)
					if (glb.outside.length) problems.push(`${at}: it needs files beside it (${glb.outside.join(', ')}): a GLB holds its textures inside`)
					if (glb.animations.length) entry.animations = glb.animations
					// its clips in files beside it: by their paths in the group (theirs are put with its own once all are read)
					if (glb.clips.length) entry.clips = glb.clips.map((file) => `${path.slice(0, path.lastIndexOf('/') + 1)}${file}`)
					if (glb.parts.length) entry.parts = glb.parts
					entry.size = glb.size
					entry.triangles = glb.triangles
					if (Math.abs(glb.bottom) > 0.05 * Math.max(glb.size[1], 0.01)) notes.push(`${at}: its feet are at ${glb.bottom}, not on its origin`)
				} catch (error) {
					problems.push(`${at}: ${error.message}`)
				}
			} else if (kind === 'texture' || kind === 'icon' || kind === 'image') {
				const picture = readPicture(bytes)
				if (picture) {
					entry.width = picture.width
					entry.height = picture.height
					const square = picture.width === picture.height && (picture.width & (picture.width - 1)) === 0
					if (kind === 'texture' && !square) notes.push(`${at}: ${picture.width}×${picture.height}: a texture repeats best square, a power of two`)
				}
			} else if (kind === 'sound') {
				const { name, take } = soundOf(path.slice('sounds/'.length))
				sounds[name] = Math.max(sounds[name] ?? 0, take || 1)
			} else if (kind === 'music') music.push(path.slice('sounds/music/'.length, -'.mp3'.length))
			files[path] = entry
		}
		for (const [model, made] of levels) {
			const entry = files[model]
			if (!entry) {
				problems.push(`groups/${id}/${made[0].file}: a level of ${model}, which is not there`)
				continue
			}
			entry.levels = made.sort((a, b) => a.level - b.level).map(({ level, ...rest }) => rest)
		}
		// a character whose clips are a rig's file beside it plays that file's, before any of its own
		for (const [path, entry] of Object.entries(files)) {
			if (!entry.clips) continue
			const missing = entry.clips.filter((clips) => files[clips]?.kind !== 'model')
			if (missing.length) problems.push(`groups/${id}/${path}: its clips are in ${missing.join(', ')}, which is not in the group`)
			const theirs = entry.clips.flatMap((clips) => files[clips]?.animations ?? [])
			if (theirs.length) entry.animations = [...theirs, ...(entry.animations ?? [])]
		}
		credits.forEach((credit, i) => {
			if (!used.has(i)) notes.push(`groups/${id}/group.json, credit ${i + 1}: no file of the group is its`)
		})
		if (!Object.keys(files).length) notes.push(`groups/${id}: no files`)
		groups[id] = {
			name: definition.name ?? id,
			description: definition.description ?? '',
			credits,
			files,
			...(Object.keys(sounds).length && { sounds }),
			...(music.length && { music })
		}
	}
	return { groups, problems, notes }
}

// ---- what is written from them

/** The manifest of the package: every group, its credits and its files, what a game's tools and the client read */
export const manifestText = (groups) => `${JSON.stringify({ version: 1, groups }, null, '\t')}\n`

/**
 * The size of every model, by its path in `models/` (`rts/barracks.glb`), in its own units: across, up, deep. A game
 * that only needs sizes (to fit a model to a footprint) takes this, a ninth of the manifest's bytes
 */
export const sizesJsonText = (groups) => {
	const sizes = {}
	for (const group of Object.values(groups))
		for (const [path, file] of Object.entries(group.files))
			if (file.size && path.startsWith('models/')) sizes[path.slice('models/'.length)] = file.size
	return `${JSON.stringify(Object.fromEntries(Object.entries(sizes).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))))}\n`
}

/** A name in code for a file: its name without its folders, in camel case; with its folders where two have one name */
const camel = (text) => text.replace(/[^a-zA-Z0-9]+(.)?/g, (_, next = '') => next.toUpperCase()).replace(/^[A-Z]/, (first) => first.toLowerCase())
const identifier = (text) => (/^[0-9]/.test(text) ? `_${text}` : text)

/** What the index gives of a group: each kind's files by a name in code, as the client takes them (a model by its path in `models/`) */
export function namesOf(group) {
	const out = {}
	const add = (kind, key, value) => ((out[kind] ??= {})[key] = value)
	const byKind = {}
	for (const [path, entry] of Object.entries(group.files)) {
		if (entry.kind === 'sound') continue
		const inFolder = path.slice(folderOf(entry.kind).length + 1)
		;(byKind[entry.kind] ??= []).push(inFolder)
	}
	for (const [kind, paths] of Object.entries(byKind)) {
		const stem = (path) => path.slice(path.lastIndexOf('/') + 1, path.lastIndexOf('.'))
		const counts = new Map()
		for (const path of paths) counts.set(stem(path), (counts.get(stem(path)) ?? 0) + 1)
		const key = { model: 'models', texture: 'textures', icon: 'icons', image: 'images', music: 'music' }[kind]
		for (const path of paths) {
			const name = counts.get(stem(path)) > 1 ? path.slice(0, path.lastIndexOf('.')) : stem(path)
			add(key, identifier(camel(name)), kind === 'music' ? path.slice(0, -'.mp3'.length) : path)
		}
	}
	for (const name of Object.keys(group.sounds ?? {}).sort()) add('sounds', identifier(camel(name)), name)
	return out
}

const HEADER = '// Written by `npm run index -w @v12-engine/assets` from the groups: not by hand\n'

/** The index: each group's files by name, to put in a game's definitions (`src: nature.models.treeSingleA`) */
export function indexText(groups) {
	const lines = [HEADER]
	lines.push(`/** The groups of the package, by id: what each is */`)
	lines.push(
		`export const groups = ${JSON.stringify(Object.fromEntries(Object.entries(groups).map(([id, group]) => [id, { name: group.name, description: group.description }])), null, '\t')}\n`
	)
	for (const [id, group] of Object.entries(groups)) {
		lines.push(`/** ${group.name}${group.description ? `: ${group.description}` : ''} */`)
		lines.push(`export const ${identifier(camel(id))} = ${JSON.stringify(namesOf(group), null, '\t')}\n`)
	}
	return lines.join('\n')
}

/** The index's types: each name a string of what it is, so that a name that is not there is an error */
export function typesText(groups) {
	const lines = [HEADER]
	lines.push('/** A group of the package: what it is called and what it holds */')
	lines.push('export interface AssetGroup {\n\tname: string\n\tdescription: string\n}\n')
	lines.push(`/** The groups of the package, by id */`)
	lines.push(
		`export declare const groups: Readonly<Record<${
			Object.keys(groups)
				.map((id) => JSON.stringify(id))
				.join(' | ') || 'never'
		}, AssetGroup>>\n`
	)
	for (const [id, group] of Object.entries(groups)) {
		const names = namesOf(group)
		const body = Object.entries(names)
			.map(
				([kind, entries]) =>
					`\treadonly ${kind}: {\n${Object.entries(entries)
						.map(([key, value]) => `\t\treadonly ${key}: ${JSON.stringify(value)}`)
						.join('\n')}\n\t}`
			)
			.join('\n')
		lines.push(`/** ${group.name}${group.description ? `: ${group.description}` : ''} */`)
		lines.push(`export declare const ${identifier(camel(id))}: {\n${body}\n}\n`)
	}
	return lines.join('\n')
}

/** A group's credits, to read: who made what, under which licence, and where it is from */
export function creditsText(id, group) {
	const lines = [`# ${group.name}`, '', '<!-- Written by `npm run index -w @v12-engine/assets` from group.json: not by hand -->', '']
	if (group.description) lines.push(group.description, '')
	for (const [i, credit] of group.credits.entries()) {
		const licence = LICENCES[credit.licence]
		const files = Object.entries(group.files)
			.filter(([, entry]) => entry.credit === i)
			.map(([path]) => path)
		lines.push(`## ${credit.work ?? credit.author}`, '')
		lines.push(`- By: ${credit.author}`)
		if (credit.url) lines.push(`- From: ${credit.url}`)
		lines.push(
			`- Licence: ${licence?.name ?? credit.licence} (${credit.licence})${licence?.attribution ? ': credit them where your game names who made it' : ''}`
		)
		if (credit.note) lines.push(`- ${credit.note}`)
		lines.push(`- Files (${files.length}): ${files.map((path) => `\`${path}\``).join(', ')}`, '')
	}
	return `${lines.join('\n').trimEnd()}\n`
}

/** Every file the package writes from its groups, by its path in the package, and what it holds */
export function writtenFiles(groups) {
	const out = new Map([
		['manifest.json', manifestText(groups)],
		['sizes.json', sizesJsonText(groups)],
		['index.js', indexText(groups)],
		['index.d.ts', typesText(groups)]
	])
	for (const [id, group] of Object.entries(groups)) out.set(`groups/${id}/CREDITS.md`, creditsText(id, group))
	return out
}

/**
 * Writes the manifest, the index and the credits again from the groups (`check`: writes nothing, and says what is
 * not as the groups make it). Gives what is wrong, what is only not as the conventions say, and what changed
 */
export async function writeIndex(root = PACKAGE, { check = false } = {}) {
	const { groups, problems, notes } = await readGroups(root)
	const stale = []
	if (!problems.length)
		for (const [path, text] of writtenFiles(groups)) {
			const file = join(root, path)
			// (as git keeps them: a checkout with CRLF endings is the same text)
			const now = existsSync(file) ? (await readFile(file, 'utf8')).replaceAll('\r\n', '\n') : undefined
			if (now === text) continue
			stale.push(path)
			if (!check) await writeFile(file, text)
		}
	return { groups, problems, notes, stale }
}

/** How big a group is, and the whole package, in bytes: its models' levels with them */
export function sizesOf(groups) {
	const sizes = Object.fromEntries(
		Object.entries(groups).map(([id, group]) => [
			id,
			Object.values(group.files).reduce((sum, file) => sum + file.bytes + (file.levels ?? []).reduce((more, level) => more + level.bytes, 0), 0)
		])
	)
	return { sizes, total: Object.values(sizes).reduce((sum, size) => sum + size, 0) }
}

/** A group's files on the disk, for a script that needs them whole */
export const groupFolder = (id, root = PACKAGE) => join(root, 'groups', id)
