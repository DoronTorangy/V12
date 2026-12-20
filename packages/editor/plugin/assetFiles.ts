/**
 * The editor's way to the asset files of the project, while developing: the dev server lists what a game's folder and
 * the shared folders hold, takes in files dropped on the editor's asset browser, and renames and deletes them. Each
 * time it writes the game's `assets.json` again from what is in its folder, so that it says what is there.
 *
 * Only in `vite dev`. It writes into a game's own folder under `public/games`, in the folders a kind of asset goes in,
 * files of the kinds the client reads, and nothing else anywhere: the shared folders are only listed.
 */
import { mkdir, readdir, readFile, rename, rm, rmdir, stat, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { join, relative as relativePath, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { Worker } from 'node:worker_threads'
import { layoutOf, type ProjectLayout } from './projectLayout.ts'
import { oneAtATime, writeWhole } from './diskWrites.ts'

/** A path from a folder, with / between its parts wherever it is read: what the editor and the tests are told, as git keeps it */
const relative = (from: string, to: string): string => relativePath(from, to).split(sep).join('/')

/** What there is of an asset: its path in the folder it is in, what it is, how big and how new */
export interface AssetFile {
	path: string
	kind: AssetKind
	size: number
	modified: number
	/** A file of `@v12-engine/assets`: its group, what that is called, and who made it under which licence */
	group?: string
	groupName?: string
	credit?: string
	/** A model of `@v12-engine/assets`: its clips and named parts, which a look's names are checked against */
	animations?: string[]
	parts?: string[]
	/** Where a file of `@v12-engine/assets` is on the disk: for its levels to be made from it. Not told to the editor */
	file?: string
	/** Words it is found by, as the game's `assets.json` has them (`tags`, by path) */
	tags?: string[]
}

export type AssetKind = 'model' | 'animation' | 'sound' | 'music' | 'texture' | 'icon' | 'image' | 'video'

export interface AssetAnswer {
	status: number
	body: unknown
}

/** What each kind is, where in a folder it goes, and the files it can be */
const KINDS: { kind: AssetKind; folder: string; extensions: string[] }[] = [
	// a clip saved as a thing of its own (`animations/<name>.anim.glb`): before the models, whose folder it is in and who play it
	{ kind: 'animation', folder: 'models', extensions: ['.anim.glb'] },
	{ kind: 'model', folder: 'models', extensions: ['.glb', '.gltf'] },
	// music before sounds: it is a folder of the sounds
	{ kind: 'music', folder: 'sounds/music', extensions: ['.mp3'] },
	{ kind: 'sound', folder: 'sounds', extensions: ['.mp3'] },
	{ kind: 'texture', folder: 'textures', extensions: ['.png', '.jpg', '.jpeg', '.webp'] },
	{ kind: 'icon', folder: 'icons', extensions: ['.png', '.jpg', '.jpeg', '.webp', '.svg'] },
	{ kind: 'image', folder: 'images', extensions: ['.png', '.jpg', '.jpeg', '.webp'] },
	// what a cinematic's video lane plays: as the browser plays it, nothing converted
	{ kind: 'video', folder: 'videos', extensions: ['.mp4', '.webm'] }
]

/** The shared folders, under `public`, for every game */
const SHARED = ['models', 'sounds', 'textures', 'icons', 'images', 'videos']
/** A game's folder: `games/<name>` under `public` */
const GAME_FOLDER = /^games\/[a-z0-9][a-z0-9_-]*$/i
/** A part of a path: letters, numbers, dashes, dots inside. Nothing that could lead out of the folder */
const PART = /^[a-z0-9_][a-z0-9_.-]*$/i
/** What is read for whatever uses an asset: the code and the maps */
const SOURCES = /\.(ts|tsx|json)$/

const refuse = (status: number, error: string): AssetAnswer => ({ status, body: { error } })

const exists = (path: string) =>
	stat(path).then(
		() => true,
		() => false
	)

/** The kind of an asset by where it is in a folder and what file it is, or nothing for what is not an asset */
export function kindOf(path: string): AssetKind | undefined {
	const lower = path.toLowerCase()
	const kind = KINDS.find((k) => lower.startsWith(`${k.folder}/`) && (k.kind !== 'animation' || lower.endsWith(k.extensions[0])))
	if (!kind || !kind.extensions.some((extension) => lower.endsWith(extension))) return undefined
	// sounds are in `sounds`, not further down, but for music
	if (kind.kind === 'sound' && path.slice('sounds/'.length).includes('/')) return undefined
	return kind.kind
}

/** Whether a path is one an asset can be written at: of a kind, every part plain */
export function writable(path: string): string | undefined {
	const parts = path.split('/')
	if (!parts.every((part) => PART.test(part) && part !== '..' && !part.startsWith('.'))) return 'A file name is letters, numbers, dashes and dots'
	if (!kindOf(path)) {
		const by = KINDS.map((k) => `${k.folder}/ (${k.extensions.join(' ')})`).join(', ')
		return `That is not a kind of asset the game reads. Models are GLB: convert the rest outside. The kinds: ${by}`
	}
}

/** Every file in a folder and down, by its path from it, with `/` between */
async function walk(folder: string, under = ''): Promise<{ path: string; size: number; modified: number }[]> {
	if (!(await exists(join(folder, under)))) return []
	const out: { path: string; size: number; modified: number }[] = []
	for (const entry of await readdir(join(folder, under), { withFileTypes: true })) {
		const path = under ? `${under}/${entry.name}` : entry.name
		if (entry.isDirectory()) out.push(...(await walk(folder, path)))
		else if (entry.isFile()) {
			const { size, mtimeMs } = await stat(join(folder, path))
			out.push({ path, size, modified: Math.round(mtimeMs) })
		}
	}
	return out
}

/** The assets of a folder under `public` */
async function assetsIn(publicDir: string, folder: string, only?: string[]): Promise<AssetFile[]> {
	const base = join(publicDir, folder)
	const files = await walk(base)
	const out: AssetFile[] = []
	for (const file of files) {
		if (only && !only.some((top) => file.path.startsWith(`${top}/`))) continue
		const kind = kindOf(file.path)
		if (kind) out.push({ ...file, kind })
	}
	return out.sort((a, b) => a.path.localeCompare(b.path))
}

/** The sound a file is a take of: `hit_2.mp3` is the second of `hit`, `hit.mp3` the one there is */
const soundOf = (file: string) => {
	const stem = file.slice(0, -'.mp3'.length)
	const take = /^(.*)_(\d+)$/.exec(stem)
	return take ? { name: take[1], take: Number(take[2]) } : { name: stem, take: 0 }
}

/**
 * What a game's folder holds, as `assets.json` says it (see `AssetManifest`): worked out from its files. What it
 * said that is not a list of files, it keeps
 */
export function manifestOf(files: AssetFile[], before: Record<string, unknown> = {}): Record<string, unknown> {
	const sounds: Record<string, number> = {}
	const list = (kind: AssetKind, folder: string) => files.filter((file) => file.kind === kind).map((file) => file.path.slice(folder.length + 1))
	for (const file of list('sound', 'sounds')) {
		const { name, take } = soundOf(file)
		sounds[name] = Math.max(sounds[name] ?? 0, take || 1)
	}
	const music = list('music', 'sounds/music').map((file) => file.slice(0, -'.mp3'.length))
	const manifest: Record<string, unknown> = { ...before }
	const set = (key: string, value: unknown[] | Record<string, number>) => {
		if (Array.isArray(value) ? value.length : Object.keys(value).length) manifest[key] = value
		else delete manifest[key]
	}
	set('sounds', sounds)
	// a model's lighter levels (`npm run lod`, `<model>.lod<n>.glb`) go with it, not as models of their own
	const level = /\.lod(\d+)\.glb$/i
	// (an animation file is served as a model's file is: `modelUrl`)
	const models = files.filter((file) => file.kind === 'model' || file.kind === 'animation').map((file) => file.path.slice('models/'.length))
	set(
		'models',
		models.filter((path) => !level.test(path))
	)
	const levels: Record<string, number> = {}
	for (const path of models) {
		const made = level.exec(path)
		if (!made) continue
		const model = `${path.slice(0, made.index)}.glb`
		levels[model] = Math.max(levels[model] ?? 0, Number(made[1]))
	}
	set('levels', levels)
	set('music', music)
	set('textures', list('texture', 'textures'))
	set('icons', list('icon', 'icons'))
	set('images', list('image', 'images'))
	set('videos', list('video', 'videos'))
	return manifest
}

/** The `assets.json` of a game's folder as it is, or nothing of one */
async function readManifest(base: string): Promise<Record<string, unknown>> {
	try {
		const read = JSON.parse(await readFile(join(base, 'assets.json'), 'utf8')) as unknown
		return read && typeof read === 'object' && !Array.isArray(read) ? (read as Record<string, unknown>) : {}
	} catch {
		// no assets.json yet, or none that reads: an empty one, which the next write makes whole
		return {}
	}
}

/** Writes the `assets.json` of a game's folder again from its files: read and written whole with no other save of it between (RV39) */
function writeManifest(base: string, publicDir: string, folder: string): Promise<Record<string, unknown>> {
	const file = join(base, 'assets.json')
	return oneAtATime(file, async () => {
		const before = (await exists(file)) ? (JSON.parse(await readFile(file, 'utf8')) as Record<string, unknown>) : {}
		const manifest = manifestOf(await assetsIn(publicDir, folder), before)
		await writeWhole(file, `${JSON.stringify(manifest, null, '\t')}\n`)
		return manifest
	})
}

/**
 * Where a sound dropped in goes: a sound of a name there is already is one more take of it, `name_2.mp3` after
 * `name_1.mp3`, and a lone `name.mp3` becomes `name_1.mp3` for it. Returns the path, and what is to be renamed first
 */
async function takeFor(base: string, path: string): Promise<{ path: string; renames: [string, string][] }> {
	const name = soundOf(path.slice('sounds/'.length)).name
	const files = (await exists(join(base, 'sounds'))) ? await readdir(join(base, 'sounds')) : []
	const takes = files.filter((file) => file.endsWith('.mp3') && soundOf(file).name === name).map((file) => soundOf(file).take)
	if (!takes.length) return { path, renames: [] }
	const renames: [string, string][] = takes.includes(0) ? [[`sounds/${name}.mp3`, `sounds/${name}_1.mp3`]] : []
	const next = Math.max(...takes.map((take) => take || 1)) + 1
	return { path: `sounds/${name}_${next}.mp3`, renames }
}

/**
 * What a model dropped in comes out as: its duplicates and what it does not use taken out, its animations even. A
 * glTF stays a glTF, one file with everything inside it as it came; one naming files beside it is not taken (the
 * editor makes such a one a GLB with them). Done in a worker thread: a big model takes seconds of the CPU, and the dev
 * server (the page's hot reload, the other requests) is not to wait for it
 */
async function optimizedModel(body: Uint8Array, path: string): Promise<Uint8Array> {
	const gltf = /\.gltf$/i.test(path)
	// a glTF naming files beside it is refused here, with what it names, before a thread is made for it
	if (gltf) wholeGltf(body)
	const require = createRequire(import.meta.url)
	const modules = Object.fromEntries(
		['@gltf-transform/core', '@gltf-transform/functions', '@gltf-transform/extensions'].map((name) => [name, require.resolve(name)])
	)
	const worker = new Worker(MODEL_WORKER, { eval: true, workerData: { body, path, gltf, modules } })
	return new Promise<Uint8Array>((resolve, reject) => {
		worker.once('message', (message: { data?: Uint8Array; error?: string }) =>
			message.error === undefined ? resolve(message.data!) : reject(new Error(message.error))
		)
		worker.once('error', reject)
		worker.once('exit', (code) => reject(new Error(`the model worker stopped (${code})`)))
	}).finally(() => void worker.terminate())
}

/**
 * The worker's code (CommonJS, so that it needs no file beside it: the plugin runs as the project's config loads it).
 * The packages it uses are found by the plugin and given as paths
 */
const MODEL_WORKER = `
const { parentPort, workerData } = require('node:worker_threads')
;(async () => {
	const { body, path, gltf, modules } = workerData
	const { NodeIO, Format } = require(modules['@gltf-transform/core'])
	const { dedup, prune, resample } = require(modules['@gltf-transform/functions'])
	const { ALL_EXTENSIONS } = require(modules['@gltf-transform/extensions'])
	// with the extensions it may use (WebP pictures, quantized vertices, the packs of @v12-engine/assets have both)
	const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
	const document = gltf ? await io.readJSON({ json: JSON.parse(new TextDecoder().decode(body)), resources: {} }) : await io.readBinary(body)
	await document.transform(dedup(), prune(), resample())
	if (!gltf) return io.writeBinary(document)
	const { json, resources } = await io.writeJSON(document, { format: Format.GLTF, basename: path.slice(path.lastIndexOf('/') + 1, -'.gltf'.length) })
	const embed = (each, mime) => {
		const data = each.uri === undefined ? undefined : resources[each.uri]
		if (data) each.uri = 'data:' + (each.mimeType ?? mime) + ';base64,' + Buffer.from(data).toString('base64')
	}
	for (const buffer of json.buffers ?? []) embed(buffer, 'application/octet-stream')
	for (const image of json.images ?? []) embed(image, 'image/png')
	return new TextEncoder().encode(JSON.stringify(json))
})().then(
	(data) => parentPort.postMessage({ data }),
	(error) => parentPort.postMessage({ error: error instanceof Error ? error.message : String(error) })
)
`

/** A glTF's JSON, read: one with everything inside it. One naming files beside it is refused, with what it names */
function wholeGltf(body: Uint8Array): { json: never; resources: Record<string, Uint8Array<ArrayBuffer>> } {
	const json = JSON.parse(new TextDecoder().decode(body)) as { buffers?: { uri?: string }[]; images?: { uri?: string }[] }
	const outside = [...(json.buffers ?? []), ...(json.images ?? [])].flatMap((each) => (each.uri && !each.uri.startsWith('data:') ? [each.uri] : []))
	if (outside.length) throw new Error(`a glTF naming files beside it (${outside.join(', ')}) is brought in as a GLB, or whole`)
	return { json: json as never, resources: {} }
}

/**
 * What makes the levels of a model (`npm run lod`): the script of `@v12-engine/assets`, found from the project. The levels
 * go beside the model, or beside `as`, named by it, where one is said
 */
export interface LevelMaker {
	writeLevels(file: string, options?: { ratios?: number[]; as?: string }): Promise<{ full: number; levels: { file: string; triangles: number }[] }>
}

/** The script of `@v12-engine/assets` that makes the levels of models, from the project: nothing where it cannot be had */
export async function levelMaker(root: string): Promise<LevelMaker | undefined> {
	try {
		const script = createRequire(join(root, 'package.json')).resolve('@v12-engine/assets/scripts/lod.mjs')
		return (await import(pathToFileURL(script).href)) as LevelMaker
	} catch {
		// @v12-engine/assets is not installed in the project: no levels are made, and NO_TOOLS says what to install
		return undefined
	}
}

/**
 * How a picture is made smaller (`compress`): written again as the file it is (a PNG stays a PNG, so that what says its
 * path still finds it), no wider or taller than `most`
 */
export interface PicturePlan {
	format: 'png' | 'jpeg' | 'webp'
	most: number
}

/** The widest and tallest a picture of each kind is left by `compress`: a ground's texture, an icon of the HUD, a picture */
const PICTURE_MOST: Record<'texture' | 'icon' | 'image', number> = { texture: 2048, icon: 256, image: 2048 }

/**
 * What compressing a file of a game's folder is (`POST compress`): a model made smaller as it is on the way in (its
 * duplicates and what it does not use taken out, its animations even), a picture written again smaller, at most as
 * large as its kind is drawn; or why it cannot be (a sound, an SVG)
 */
export function compressPlan(path: string): { model: true } | { picture: PicturePlan } | { refused: string } {
	const kind = kindOf(path)
	if (!kind) return { refused: `${path} is not a kind of asset the game reads` }
	if (kind === 'model') return { model: true }
	if (kind === 'animation') return { refused: `${path}: an animation file keeps its bones as they are: it is not made smaller here` }
	if (kind === 'sound' || kind === 'music') return { refused: `${path}: a sound is not made smaller here, an MP3 is as small as it was made` }
	if (kind === 'video') return { refused: `${path}: a video is not made smaller here: make it smaller where it was made` }
	const lower = path.toLowerCase()
	if (lower.endsWith('.svg')) return { refused: `${path}: an SVG is drawn at any size, and is small already` }
	const format = lower.endsWith('.png') ? 'png' : lower.endsWith('.webp') ? 'webp' : 'jpeg'
	return { picture: { format, most: PICTURE_MOST[kind] } }
}

/** What makes a picture smaller (`compress`): sharp, found from the project or beside the editor */
export interface PictureEncoder {
	encode(body: Uint8Array, plan: PicturePlan): Promise<Uint8Array>
}

/** As much of sharp as is used here */
type Sharp = (body: Uint8Array) => SharpImage
interface SharpImage {
	resize(options: { width: number; height: number; fit: 'inside'; withoutEnlargement: true }): SharpImage
	png(options: object): SharpImage
	jpeg(options: object): SharpImage
	webp(options: object): SharpImage
	toBuffer(): Promise<Uint8Array>
}

/** Sharp, from the project or from beside the editor, as what makes pictures smaller: nothing where it cannot be had */
export async function pictureEncoder(root: string): Promise<PictureEncoder | undefined> {
	for (const from of [join(root, 'package.json'), fileURLToPath(import.meta.url)]) {
		let sharp: Sharp
		try {
			const loaded = (await import(pathToFileURL(createRequire(from).resolve('sharp')).href)) as { default?: Sharp }
			sharp = loaded.default ?? (loaded as unknown as Sharp)
		} catch {
			// not there: the next place, then none, and NO_ENCODER says what to install
			continue
		}
		return {
			encode: async (body, plan) => {
				const fitted = sharp(body).resize({ width: plan.most, height: plan.most, fit: 'inside', withoutEnlargement: true })
				const written =
					plan.format === 'png'
						? fitted.png({ compressionLevel: 9, adaptiveFiltering: true, effort: 10 })
						: plan.format === 'webp'
							? fitted.webp({ quality: 85, effort: 6 })
							: fitted.jpeg({ quality: 85, mozjpeg: true })
				return new Uint8Array(await written.toBuffer())
			}
		}
	}
	return undefined
}

/** Said where pictures cannot be made smaller: what to install */
const NO_ENCODER = 'Making pictures smaller takes sharp: npm install -D sharp'

/** A model's levels made beside it (`<model>.lod<n>.glb`) */
const LEVEL = /\.lod(\d+)\.glb$/i
/** Said where the levels cannot be made: what to install */
const NO_TOOLS =
	'Making levels takes the tools of @v12-engine/assets: npm install -D @v12-engine/assets @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer'
/** The part of its triangles each level keeps, as asked (`ratios=0.4,0.15`): nothing for none asked */
const ratiosOf = (url: URL): number[] | undefined =>
	url.searchParams
		.get('ratios')
		?.split(',')
		.map(Number)
		.filter((ratio) => ratio > 0 && ratio < 1)

/** Takes away the folders a file was in that are empty without it, up to the game's folder */
async function clearEmpty(base: string, file: string): Promise<void> {
	for (let folder = join(file, '..'); folder.startsWith(base + sep); folder = join(folder, '..')) {
		if ((await readdir(folder)).length) return
		await rmdir(folder)
	}
}

/** The files of the code and the maps that say an asset's name: what uses it, as far as can be told */
async function usesOf(layout: ProjectLayout, path: string): Promise<string[]> {
	const { root, code } = layout
	const kind = kindOf(path)!
	const folder = KINDS.find((k) => k.kind === kind)!.folder
	const inFolder = path.slice(folder.length + 1)
	// what code says: a model by its path, a sound or a track by its name, a picture by its path
	const said = kind === 'sound' ? soundOf(inFolder).name : kind === 'music' ? inFolder.slice(0, -'.mp3'.length) : inFolder
	const files = await walk(code)
	const uses: string[] = []
	for (const file of files) {
		if (!SOURCES.test(file.path)) continue
		const text = await readFile(join(code, file.path), 'utf8')
		if (text.includes(`'${said}'`) || text.includes(`"${said}"`) || text.includes(`\`${said}\``)) uses.push(relative(root, join(code, file.path)))
	}
	return uses
}

/**
 * What answering an asset request takes besides the request itself (`answerAssets`)
 */
export interface AssetOptions {
	/** The request's body: the file sent */
	body?: Uint8Array
	/** Told of each file written, made or taken away, by its full path: the dev server serves a new one at once then */
	touched?: (file: string, how: 'add' | 'change' | 'unlink') => void
	/** The files of `@v12-engine/assets` the project takes (`assetsPackage`), shared as `public`'s are: listed after them */
	packaged?: () => Promise<AssetFile[]>
	/** What makes a model's levels, from the project: the script of `@v12-engine/assets` where it is installed */
	maker?: (root: string) => Promise<LevelMaker | undefined>
	/** What makes a picture smaller (`compress`), from the project: sharp where it is installed */
	encoder?: (root: string) => Promise<PictureEncoder | undefined>
}

/** What an asset endpoint is asked: the request read once (`answerAssets`) */
interface AssetAsked extends Required<AssetOptions> {
	layout: ProjectLayout
	root: string
	publicDir: string
	method: string
	url: URL
	/** A parameter of the request: empty when it is not given */
	param(name: string): string
	/** The game's folder of assets (`games/td`), empty for the shared ones; and where it is on disk */
	folder: string
	base: string
}

type AssetEndpoint = (asked: AssetAsked) => Promise<AssetAnswer>

/** One thing the editor asks of the assets: what answers each method it has */
type AssetRoute = { [method in 'GET' | 'PUT' | 'POST' | 'DELETE']?: AssetEndpoint }

const isAssetAnswer = (value: unknown): value is AssetAnswer => typeof value === 'object' && value !== null && 'status' in value

/** A file of the game's own assets the request names (`path`), or why there is none: `there` when it must be on disk */
async function ownFile(asked: AssetAsked, there: boolean): Promise<{ path: string; file: string } | AssetAnswer> {
	if (!asked.folder) return refuse(400, 'Which game? It needs a folder of its own for its assets (GameView.files.assets)')
	const path = asked.param('path')
	const wrong = writable(path)
	if (wrong) return refuse(400, wrong)
	const file = join(asked.base, ...path.split('/'))
	if (!file.startsWith(asked.base + sep)) return refuse(400, 'That is not in the folder of the game')
	if (there && !(await exists(file))) return refuse(404, `There is no ${path} in ${asked.folder}`)
	return { path, file }
}

/**
 * Changes what the game's `assets.json` says (`change`, given what it says now), and writes it whole: the dev server
 * told. With no other save of it between (`writeManifest`'s too), so two at once keep both (RV39)
 */
function changeAssetsJson(
	asked: AssetAsked,
	change: (manifest: Record<string, unknown>) => Promise<Record<string, unknown>>
): Promise<Record<string, unknown>> {
	const file = join(asked.base, 'assets.json')
	return oneAtATime(file, async () => {
		const manifest = await change(await readManifest(asked.base))
		await mkdir(asked.base, { recursive: true })
		await writeWhole(file, `${JSON.stringify(manifest, null, '\t')}\n`)
		asked.touched(file, 'change')
		return manifest
	})
}

/** The tags of the game's own files sent, by path: words, trimmed, in lower case, once each; or why they are none */
function tagsOf(body: Uint8Array): Record<string, string[]> | AssetAnswer {
	let given: unknown
	try {
		given = JSON.parse(new TextDecoder().decode(body))
	} catch {
		return refuse(400, 'The tags are not JSON')
	}
	if (!given || typeof given !== 'object' || Array.isArray(given)) return refuse(400, 'The tags are by path: { "models/x.glb": ["gate", "wall"] }')
	const tags: Record<string, string[]> = {}
	for (const [path, words] of Object.entries(given as Record<string, unknown>)) {
		if (!Array.isArray(words)) return refuse(400, `The tags of ${path} are not a list`)
		const clean = [
			...new Set(
				words
					.filter((w): w is string => typeof w === 'string')
					.map((w) => w.trim().toLowerCase())
					.filter(Boolean)
			)
		]
		if (clean.length) tags[path] = clean
	}
	return tags
}

/** A model's levels made beside it (`as`, for a shared model: beside where it is served), as the maker says; told to the dev server */
async function makeLevels(
	asked: AssetAsked,
	source: string,
	as?: string
): Promise<{ full: number; levels: { file: string; triangles: number }[] } | AssetAnswer> {
	const make = await asked.maker(asked.root)
	if (!make) return refuse(501, NO_TOOLS)
	const beside = as ?? source
	const before = new Set(await levelsBeside(beside))
	const ratios = ratiosOf(asked.url)
	const made = await make.writeLevels(source, { ...(ratios?.length && { ratios }), ...(as && { as }) })
	for (const level of made.levels) asked.touched(level.file, before.has(level.file.slice(level.file.lastIndexOf(sep) + 1)) ? 'change' : 'add')
	return made
}

/** The levels made beside a model, by their file names: none where its folder is not there */
async function levelsBeside(model: string): Promise<string[]> {
	const stem = model.slice(model.lastIndexOf(sep) + 1, -'.glb'.length)
	const folder = join(model, '..')
	return (await exists(folder)) ? (await readdir(folder)).filter((name) => name.startsWith(`${stem}.lod`) && LEVEL.test(name)) : []
}

/** Takes away the levels made beside a model, the dev server told */
async function dropLevels(asked: AssetAsked, model: string): Promise<void> {
	for (const name of await levelsBeside(model)) {
		await rm(join(model, '..', name))
		asked.touched(join(model, '..', name), 'unlink')
	}
}

/** A shared model's lighter levels: where they are made, of what (the project's own model there, or `@v12-engine/assets`'s), or why they cannot be */
async function sharedModel(asked: AssetAsked): Promise<{ own: string; source: string } | AssetAnswer> {
	const path = asked.param('path')
	const wrong = writable(path)
	if (wrong) return refuse(400, wrong)
	if (kindOf(path) !== 'model' || LEVEL.test(path) || !/\.glb$/i.test(path)) return refuse(400, 'Levels are made of a GLB model (models/….glb)')
	const own = join(asked.publicDir, ...path.split('/'))
	if (!own.startsWith(asked.publicDir + sep)) return refuse(400, 'That is not in the project')
	const source = (await exists(own)) ? own : (await asked.packaged()).find((file) => file.path === path)?.file
	if (!source) return refuse(404, `There is no shared ${path}: not under public, and not of @v12-engine/assets`)
	return { own, source }
}

/** A game's own model to make levels of, or why it cannot be one */
async function ownModel(asked: AssetAsked): Promise<{ path: string; file: string } | AssetAnswer> {
	const model = await ownFile(asked, true)
	if (isAssetAnswer(model)) return model
	if (kindOf(model.path) !== 'model' || !/\.glb$/i.test(model.path) || LEVEL.test(model.path))
		return refuse(400, 'Levels are made of a GLB model (models/….glb)')
	return model
}

/** What the editor asks of the assets, by name and method (`answerAssets`) */
const ASSET_ROUTES: Record<string, AssetRoute> = {
	/** `GET assets?folder=games/td`: `{ own, shared }`, the game's own (with their tags and credits) and the shared ones, `@v12-engine/assets`'s after `public`'s */
	assets: {
		GET: async ({ publicDir, folder, base, packaged }) => {
			const own = folder ? await assetsIn(publicDir, folder) : []
			// what the game's assets.json says of its own files: tags by path, and credits by path or by a folder's prefix
			if (folder) {
				const manifest = await readManifest(base)
				const tags = (manifest.tags ?? {}) as Record<string, string[]>
				const credits = (manifest.credits ?? {}) as Record<string, string>
				for (const file of own) {
					if (Array.isArray(tags[file.path]) && tags[file.path].length)
						file.tags = tags[file.path].filter((tag): tag is string => typeof tag === 'string')
					const credit = credits[file.path] ?? Object.entries(credits).find(([prefix]) => prefix.endsWith('/') && file.path.startsWith(prefix))?.[1]
					if (typeof credit === 'string') file.credit = credit
				}
			}
			const shared = await assetsIn(publicDir, '', SHARED)
			// the project's own file at a path is the one served there
			const there = new Set(shared.map((file) => file.path))
			const fromPackage = (await packaged()).filter((file) => !there.has(file.path)).map(({ file: _, ...listed }) => listed)
			return { status: 200, body: { own, shared: [...shared, ...fromPackage] } }
		}
	},

	/**
	 * `PUT asset?folder=games/td&path=models/units/lich.glb`, with the file as the body: writes it, and `assets.json`. A
	 * model is made smaller on the way in; a sound by a name there is is one more take of it. `DELETE` takes it away
	 */
	asset: {
		PUT: async (asked) => {
			const own = await ownFile(asked, false)
			if (isAssetAnswer(own)) return own
			const { base, body, touched } = asked
			let target = own.path
			if (kindOf(own.path) === 'sound') {
				const take = await takeFor(base, own.path)
				for (const [from, to] of take.renames) {
					await rename(join(base, from), join(base, to))
					touched(join(base, from), 'unlink')
					touched(join(base, to), 'add')
				}
				target = take.path
			}
			let data = body
			if (kindOf(own.path) === 'model') {
				try {
					data = await optimizedModel(body, own.path)
				} catch (error) {
					return refuse(400, `That is not a model: ${error instanceof Error ? error.message : error}`)
				}
			}
			const to = join(base, ...target.split('/'))
			await mkdir(join(to, '..'), { recursive: true })
			const there = await exists(to)
			await writeFile(to, data)
			touched(to, there ? 'change' : 'add')
			const manifest = await writeManifest(base, asked.publicDir, asked.folder)
			return { status: 200, body: { path: target, file: relative(asked.root, to), size: data.length, before: body.length, manifest } }
		},
		DELETE: async (asked) => {
			const own = await ownFile(asked, true)
			if (isAssetAnswer(own)) return own
			await rm(own.file)
			asked.touched(own.file, 'unlink')
			await clearEmpty(asked.base, own.file)
			return { status: 200, body: { manifest: await writeManifest(asked.base, asked.publicDir, asked.folder) } }
		}
	},

	/**
	 * `POST compress?folder=games/td&path=models/units/lich.glb`: makes a file of the game's own smaller where it is
	 * (`compressPlan`): a model as it is made on the way in, a picture written again, no larger than its kind is drawn.
	 * Written only where it came out smaller: `{ path, before, size }`, its bytes before and now (the same where it was
	 * as small already), and what the folder holds where it was written
	 */
	compress: {
		POST: async (asked) => {
			const own = await ownFile(asked, true)
			if (isAssetAnswer(own)) return own
			const plan = compressPlan(own.path)
			if ('refused' in plan) return refuse(400, plan.refused)
			const body = new Uint8Array(await readFile(own.file))
			let data: Uint8Array
			if ('model' in plan) {
				try {
					data = await optimizedModel(body, own.path)
				} catch (error) {
					return refuse(400, `${own.path} did not read as a model: ${error instanceof Error ? error.message : error}`)
				}
			} else {
				const encoder = await asked.encoder(asked.root)
				if (!encoder) return refuse(501, NO_ENCODER)
				try {
					data = await encoder.encode(body, plan.picture)
				} catch (error) {
					return refuse(400, `${own.path} did not read as a picture: ${error instanceof Error ? error.message : error}`)
				}
			}
			if (data.length >= body.length) return { status: 200, body: { path: own.path, before: body.length, size: body.length } }
			await writeFile(own.file, data)
			asked.touched(own.file, 'change')
			const manifest = await writeManifest(asked.base, asked.publicDir, asked.folder)
			return { status: 200, body: { path: own.path, before: body.length, size: data.length, manifest } }
		}
	},

	/**
	 * `GET uses?folder=games/td&path=…`: `{ uses }`, the files of the code and maps that say its name. With no folder,
	 * of a shared file (the project's own under `public`, or `@v12-engine/assets`'s): the code names those too
	 */
	uses: {
		GET: async (asked) => {
			if (!asked.folder) {
				const path = asked.param('path')
				const wrong = writable(path)
				return wrong ? refuse(400, wrong) : { status: 200, body: { uses: await usesOf(asked.layout, path) } }
			}
			const own = await ownFile(asked, true)
			return isAssetAnswer(own) ? own : { status: 200, body: { uses: await usesOf(asked.layout, own.path) } }
		}
	},

	/** `POST rename?folder=games/td&path=…&to=…`: moved within its kind's folder, `{ path, uses }` (what said the old name) */
	rename: {
		POST: async (asked) => {
			const own = await ownFile(asked, true)
			if (isAssetAnswer(own)) return own
			const to = asked.param('to')
			const wrongTo = writable(to)
			if (wrongTo) return refuse(400, wrongTo)
			if (kindOf(to) !== kindOf(own.path)) return refuse(400, 'An asset stays the kind it is: in its folder, of its files')
			const target = join(asked.base, ...to.split('/'))
			if (await exists(target)) return refuse(409, `There is a ${to} already`)
			const uses = await usesOf(asked.layout, own.path)
			await mkdir(join(target, '..'), { recursive: true })
			await rename(own.file, target)
			asked.touched(own.file, 'unlink')
			await clearEmpty(asked.base, own.file)
			asked.touched(target, 'add')
			return { status: 200, body: { path: to, uses, manifest: await writeManifest(asked.base, asked.publicDir, asked.folder) } }
		}
	},

	/** `PUT tags?folder=games/td`, with tags by path: written as the `tags` of `assets.json`, all of them */
	tags: {
		PUT: async (asked) => {
			if (!asked.folder) return refuse(400, "Tags are kept with a game's own files: say which game (folder=games/<name>)")
			const tags = tagsOf(asked.body)
			if (isAssetAnswer(tags)) return tags
			const manifest = await changeAssetsJson(asked, async (manifest) => {
				if (Object.keys(tags).length) manifest.tags = tags
				else delete manifest.tags
				return manifest
			})
			return { status: 200, body: { manifest } }
		}
	},

	/** `PUT categories?folder=games/td`, with the categories as JSON (`{ "my-weapons": { "name", "files" } }`): written as the `categories` of `assets.json` */
	categories: {
		PUT: async (asked) => {
			if (!asked.folder) return refuse(400, 'Which game? It needs a folder of its own for its assets (GameView.files.assets)')
			let categories: unknown
			try {
				categories = JSON.parse(new TextDecoder().decode(asked.body))
			} catch {
				return refuse(400, 'The categories are JSON: { "my-weapons": { "name": "My weapons", "files": ["models/blades/*"] } }')
			}
			const wrong = categoriesProblem(categories)
			if (wrong) return refuse(400, wrong)
			const manifest = await changeAssetsJson(asked, async (before) => {
				const manifest = manifestOf(await assetsIn(asked.publicDir, asked.folder!), { ...before, categories })
				if (!Object.keys(categories as object).length) delete manifest.categories
				return manifest
			})
			return { status: 200, body: { manifest } }
		}
	},

	/**
	 * `POST levels?folder=games/td&path=models/units/lich.glb`: makes the model's lighter levels beside it (`npm run lod`),
	 * and `DELETE levels?…` takes them away. Without a folder, for a shared model (`path=models/characters/knight.glb`, the
	 * project's own under `public` or one of `@v12-engine/assets`): its levels are made into the project's own
	 * `public/models`, beside where it is served, which `models/levels.json` then says (`assetsPackage`)
	 */
	levels: {
		POST: async (asked) => {
			if (!asked.folder) {
				const shared = await sharedModel(asked)
				if (isAssetAnswer(shared)) return shared
				const made = await makeLevels(asked, shared.source, shared.own)
				if (isAssetAnswer(made)) return made
				if (!made.levels.length) await clearEmpty(asked.publicDir, shared.own)
				const levels = made.levels.map((level) => ({ path: relative(asked.publicDir, level.file).split(sep).join('/'), triangles: level.triangles }))
				return { status: 200, body: { full: made.full, levels } }
			}
			const own = await ownModel(asked)
			if (isAssetAnswer(own)) return own
			const made = await makeLevels(asked, own.file)
			if (isAssetAnswer(made)) return made
			const levels = made.levels.map((level) => ({ path: relative(asked.base, level.file).split(sep).join('/'), triangles: level.triangles }))
			return { status: 200, body: { full: made.full, levels, manifest: await writeManifest(asked.base, asked.publicDir, asked.folder) } }
		},
		DELETE: async (asked) => {
			if (!asked.folder) {
				const shared = await sharedModel(asked)
				if (isAssetAnswer(shared)) return shared
				await dropLevels(asked, shared.own)
				await clearEmpty(asked.publicDir, shared.own)
				return { status: 200, body: { levels: [] } }
			}
			const own = await ownModel(asked)
			if (isAssetAnswer(own)) return own
			await dropLevels(asked, own.file)
			return { status: 200, body: { manifest: await writeManifest(asked.base, asked.publicDir, asked.folder) } }
		}
	}
}

/**
 * Answers what the editor asks about assets, for a project at `root` (or laid out as `ProjectLayout` says). `request`
 * is what comes after `/__editor/`: the assets of a game's folder and the shared ones (`assets`), a file of the game's
 * own written, taken away, made smaller, renamed and looked for in the code (`asset`, `compress`, `rename`, `uses`), what `assets.json` says of
 * them (`tags`, `categories`) and a model's lighter levels (`levels`), each as its entry in the routes of this file
 * says; `folder=games/td` names the game. What it takes besides the request is in `options` (`AssetOptions`)
 */
export async function answerAssets(
	project: string | ProjectLayout,
	method: string,
	request: string,
	options: AssetOptions = {}
): Promise<AssetAnswer> {
	const url = new URL(request, 'http://editor')
	const what = url.pathname.slice(1)
	const layout = layoutOf(project)
	const folder = url.searchParams.get('folder') ?? ''
	if (folder && !GAME_FOLDER.test(folder)) return refuse(400, 'A game keeps its assets in a folder of its own, games/<name>')
	const route = Object.hasOwn(ASSET_ROUTES, what) ? ASSET_ROUTES[what] : undefined
	if (!route) return refuse(404, `The editor has no assets' ${what}`)
	const endpoint = (['GET', 'PUT', 'POST', 'DELETE'] as const).includes(method as 'GET') ? route[method as 'GET'] : undefined
	if (!endpoint) return refuse(405, `The editor cannot ${method} ${what}`)
	return endpoint({
		layout,
		root: layout.root,
		publicDir: layout.public,
		method,
		url,
		param: (name) => url.searchParams.get(name) ?? '',
		folder,
		base: join(layout.public, folder),
		body: options.body ?? new Uint8Array(),
		touched: options.touched ?? (() => {}),
		packaged: options.packaged ?? (async () => []),
		maker: options.maker ?? levelMaker,
		encoder: options.encoder ?? pictureEncoder
	})
}

/** What is wrong with categories as `assets.json` keeps them, or nothing */
function categoriesProblem(categories: unknown): string | undefined {
	if (!categories || typeof categories !== 'object' || Array.isArray(categories)) return 'The categories are an object, by id'
	for (const [id, category] of Object.entries(categories)) {
		if (!/^[a-z0-9][a-z0-9_-]*$/.test(id)) return `"${id}" cannot be a category's id: lower case, numbers, - and _`
		if (!category || typeof category !== 'object' || Array.isArray(category)) return `The category ${id} is an object`
		const { name, description, files } = category as Record<string, unknown>
		if (name !== undefined && typeof name !== 'string') return `The name of ${id} is words`
		if (description !== undefined && typeof description !== 'string') return `The description of ${id} is words`
		if (files !== undefined && !(Array.isArray(files) && files.every((file) => typeof file === 'string')))
			return `The files of ${id} are a list of paths`
	}
	return undefined
}

/** Whether a request is about assets, for the plugin to send it here */
export const isAssetRequest = (request: string): boolean => /^(assets|asset|compress|uses|rename|categories|tags|levels)(\?|$)/.test(request)
