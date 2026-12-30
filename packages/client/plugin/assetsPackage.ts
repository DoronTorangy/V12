/**
 * The art of `@v12-engine/assets` for a game, without copying it into the project: a plugin of the dev server and of a
 * build (`assetsPackage()`, from `@v12-engine/client/vite`).
 *
 * - In `vite dev`, the package's files are served where a game's shared files are (`/models/characters/knight.glb`,
 *   `/models/rts/barracks.glb`), behind the project's own `public/`: a file of the project at
 *   the same path is the one served. `sounds/sounds.json`, which says how many takes each shared sound has, is the
 *   project's and the package's together.
 * - In `vite build`, what the game uses is copied into the page's files (`copy: 'used'`, as far as its code and maps
 *   say it), or all of the groups taken (`copy: 'all'`), or what a function picks; with every sound of the groups
 *   taken, as the client plays some by their names itself.
 * - The editor's Content and Assets list the package's files with the project's shared ones, each with its group and
 *   whose it is.
 *
 * The package is found from the project (`node_modules/@v12-engine/assets`); a project without it has nothing served
 * and is told once.
 */
import { createReadStream, existsSync, statSync } from 'node:fs'
import { readdir, readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, extname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { Plugin, ResolvedConfig } from 'vite'

/**
 * Solid's modules, resolved to one copy in a project's bundle (`resolve.dedupe`): the client's and the project's are the same
 *
 * @internal
 */
export const SOLID_MODULES = ['solid-js', 'solid-js/web', 'solid-js/store']

/**
 * What the plugin is called among a config's plugins: the editor's plugin finds it by that
 *
 * @internal
 */
export const ASSETS_PLUGIN = 'v12-assets'

/**
 * What a game takes of `@v12-engine/assets`, and what its build copies (`assetsPackage`)
 *
 * @beta
 */
export interface AssetsPackageOptions {
	/** The groups a game takes, by id (`['forest', 'rts']`): all of the package's when left out */
	groups?: string[]
	/**
	 * What a build copies into the page's files: what the game's code and maps name (`used`, when left out), every
	 * file of the groups (`all`), or what a function says yes to
	 */
	copy?: 'used' | 'all' | ((file: PackageFile) => boolean)
	/** The folders searched for what the game uses, from the project's root: `src` and `public` when left out */
	search?: string[]
	/** The package's `manifest.json`, for a package found elsewhere: found from the project when left out */
	manifest?: string
	/**
	 * Folders laid out as `public/` is (`models/`, `textures/`, `sounds/`) that several games of a repository share, from
	 * the project's root: served behind the project's own `public/` and before the package's, the first folder's where two have a file,
	 * and copied whole into a build
	 */
	shared?: string[]
}

/**
 * A file of the package, as a game sees it: by the path it is served at, its group, its kind and whose it is
 *
 * @beta
 */
export interface PackageFile {
	/** Where it is served, as a game's shared file is: `models/characters/knight.glb` */
	path: string
	/** The group it is of, by id: `characters` */
	group: string
	/** What the group is called: `Characters` */
	groupName?: string
	/** What it is, as the client reads a game's files */
	kind: 'model' | 'sound' | 'music' | 'texture' | 'icon' | 'image'
	/** How big it is */
	bytes: number
	/** Who made it and its licence, as one line: `Kay Lousberg (www.kaylousberg.com), CC0-1.0` */
	credit?: string
	/** Where it is on the disk */
	file: string
	/** A model's clips and named parts, as the manifest tells them (what a look's names are checked against) */
	animations?: string[]
	/** The names of a model's named parts (meshes or nodes) as the manifest lists them, for checking a look's part names against */
	parts?: string[]
	/**
	 * The files a model's clips are in, by where each is served (`models/characters/rig_medium_clips.glb`): a rig's,
	 * which its characters share. Each is a file of the package of its own, taken with the model
	 */
	clips?: string[]
	/** A model's lighter levels (`npm run lod`), drawn from farther away: each a file of its own, served beside it */
	levels?: { path: string; file: string; bytes: number; ratio?: number; triangles?: number }[]
}

/**
 * What the plugin knows of the package, for the editor's plugin and for tests
 *
 * @beta
 */
export interface PackageFiles {
	/** Whether the package is there at all */
	found: boolean
	/** Every file of the groups the game takes */
	files: PackageFile[]
	/** How many takes each of the groups' sounds has, as `sounds.json` says it */
	sounds: Record<string, number>
	/** The names the index gives each file, as code says them: `characters.models.knight` for `models/characters/knight.glb` */
	names: Map<string, string[]>
}

interface Manifest {
	groups: Record<
		string,
		{
			name?: string
			credits: { author: string; licence: string }[]
			files: Record<
				string,
				{
					kind: PackageFile['kind']
					bytes: number
					credit: number
					levels?: { file: string; bytes: number; ratio?: number; triangles?: number }[]
					animations?: string[]
					parts?: string[]
					clips?: string[]
				}
			>
			sounds?: Record<string, number>
		}
	>
}

/** The kinds of the files served, by their extension */
const TYPES: Record<string, string> = {
	'.glb': 'model/gltf-binary',
	'.mp3': 'audio/mpeg',
	'.png': 'image/png',
	'.jpg': 'image/jpeg',
	'.jpeg': 'image/jpeg',
	'.webp': 'image/webp',
	'.svg': 'image/svg+xml',
	'.json': 'application/json'
}
/** The addresses of a game's shared files, which the package's are served at */
const SHARED = /^(models|sounds|textures|icons|images)\//
const SOUNDS_FILE = 'sounds/sounds.json'
/** What says the lighter levels of the shared models (`DetailLevel`), as the client reads it */
const LEVELS_FILE = 'models/levels.json'
/** A level of a model, made beside it: `pine_1.lod1.glb` */
const LEVEL_FILE = /\.lod(\d+)\.glb$/i
/** What is read for what a game uses */
const SOURCE = /\.(ts|tsx|js|jsx|mjs|json|html)$/
const camel = (text: string) => text.replace(/-(.)/g, (_, next: string) => next.toUpperCase())

/**
 * Where the package's manifest is, from a project's root: nothing where it is not installed
 *
 * @internal
 */
export function findManifest(root: string): string | undefined {
	try {
		return createRequire(join(root, 'package.json')).resolve('@v12-engine/assets/manifest.json')
	} catch {
		return undefined
	}
}

/**
 * The package's files a game takes, read from its manifest and its index
 *
 * @beta
 */
export async function packageFiles(root: string, options: AssetsPackageOptions = {}): Promise<PackageFiles> {
	const manifestFile = options.manifest ?? findManifest(root)
	const none: PackageFiles = { found: false, files: [], sounds: {}, names: new Map() }
	if (!manifestFile || !existsSync(manifestFile)) return none
	const folder = dirname(manifestFile)
	const manifest = JSON.parse(await readFile(manifestFile, 'utf8')) as Manifest
	const wanted = options.groups ? new Set(options.groups) : undefined
	const unknown = (options.groups ?? []).filter((id) => !manifest.groups[id])
	if (unknown.length)
		throw new Error(
			`@v12-engine/assets has no group ${unknown.map((id) => `"${id}"`).join(', ')}: its groups are ${Object.keys(manifest.groups).join(', ')}`
		)
	const index = existsSync(join(folder, 'index.js'))
		? ((await import(pathToFileURL(join(folder, 'index.js')).href)) as Record<string, Record<string, Record<string, string>>>)
		: {}
	const files: PackageFile[] = []
	const sounds: Record<string, number> = {}
	const names = new Map<string, string[]>()
	for (const [id, group] of Object.entries(manifest.groups)) {
		if (wanted && !wanted.has(id)) continue
		for (const [path, entry] of Object.entries(group.files)) {
			const credit = group.credits[entry.credit]
			files.push({
				path,
				group: id,
				...(group.name && { groupName: group.name }),
				kind: entry.kind,
				bytes: entry.bytes,
				...(credit && { credit: `${credit.author}, ${credit.licence}` }),
				file: join(folder, 'groups', id, path),
				...(entry.animations && { animations: entry.animations }),
				...(entry.parts && { parts: entry.parts }),
				...(entry.clips?.length && { clips: entry.clips }),
				...(entry.levels?.length && {
					levels: entry.levels.map((level) => ({
						path: level.file,
						file: join(folder, 'groups', id, level.file),
						bytes: level.bytes,
						...(level.ratio !== undefined && { ratio: level.ratio }),
						...(level.triangles !== undefined && { triangles: level.triangles })
					}))
				})
			})
		}
		for (const [name, takes] of Object.entries(group.sounds ?? {})) sounds[name] = Math.max(sounds[name] ?? 0, takes)
		// what code calls each file: `forest.models.commonTree1`, by the index
		const exported = index[camel(id)] ?? {}
		const folders: Record<string, string> = { models: 'models/', textures: 'textures/', icons: 'icons/', images: 'images/', music: 'sounds/music/' }
		for (const [kind, entries] of Object.entries(exported)) {
			if (!folders[kind]) continue
			for (const [key, value] of Object.entries(entries)) {
				const path = `${folders[kind]}${value}${kind === 'music' ? '.mp3' : ''}`
				names.set(path, [...(names.get(path) ?? []), `${camel(id)}.${kind}.${key}`])
			}
		}
	}
	return { found: true, files, sounds, names }
}

/** Every file under a folder that may say what a game uses, by its path on the disk */
async function sourcesIn(folder: string): Promise<string[]> {
	if (!existsSync(folder)) return []
	const out: string[] = []
	for (const entry of await readdir(folder, { withFileTypes: true })) {
		if (entry.name.startsWith('.') || entry.name === 'node_modules' || entry.name === 'dist') continue
		const path = join(folder, entry.name)
		if (entry.isDirectory()) out.push(...(await sourcesIn(path)))
		else if (SOURCE.test(entry.name)) out.push(path)
	}
	return out
}

/**
 * The files of the package a game uses, as far as its code and maps say: a model, a picture by its path in its folder
 * (`'characters/knight.glb'`), by the index's name for it (`characters.models.knight`), or by its file's name in quotes
 * (`'knight'`), as code that makes the path from a name has it (`` `units/${name}.glb` ``); a track by its name in
 * quotes (`'town'`, as a map's music says it). Every sound: the client plays some by their names itself (the
 * interface's clicks). Generous on purpose: a file copied that is not used costs its size, one not copied that is
 * used is a game that breaks
 *
 * @beta
 */
export async function usedFiles(
	root: string,
	files: readonly PackageFile[],
	names: PackageFiles['names'],
	search = ['src', 'public']
): Promise<PackageFile[]> {
	const texts: string[] = []
	for (const folder of search)
		for (const file of await sourcesIn(join(root, folder))) {
			const text = await readFile(file, 'utf8')
			// what a comment says of a file is not a use of it: block comments, and lines that are a comment
			texts.push(file.endsWith('.json') ? text : text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, ''))
		}
	const text = texts.join('\n')
	// a game with effects (the ready-made ones, or its own in fx.json) draws with the pictures of the fx group, which the
	// client's presets name, not the game: all of them, a third of a megabyte
	const effects = /\b(presetFx|PRESET_FX|layFx)\b/.test(text)
	const patterns = templatePaths(text)
	const used = files.filter((file) => {
		if (file.kind === 'sound') return true
		if (effects && file.path.startsWith(FX_PICTURES)) return true
		const inFolder = file.path.slice(file.path.indexOf('/') + 1)
		if (text.includes(inFolder)) return true
		const stem = inFolder.slice(inFolder.lastIndexOf('/') + 1, inFolder.lastIndexOf('.'))
		if (quoted(stem).test(text)) return true
		if (patterns.some((pattern) => pattern.test(file.path))) return true
		return (names.get(file.path) ?? []).some((name) => new RegExp(`\\b${name.replaceAll('.', '\\.')}\\b`).test(text))
	})
	// the files a used model's clips are in (a rig's, which no game names): taken with it
	const clips = new Set(used.flatMap((file) => file.clips ?? []))
	const kept = new Set(used)
	return files.filter((file) => kept.has(file) || clips.has(file.path))
}

/** A file's extension at the end of a template's text: the paths a template can make */
const FILE_END = /\.(glb|gltf|png|jpe?g|webp|ktx2|env|dds|hdr|ogg|mp3|wav|m4a)$/i

/**
 * The paths a template in the code can make, as patterns over the package's paths: `` `forest/dead_tree_${n}.glb` `` is
 * every `models/forest/dead_tree_<anything>.glb`. Only a template whose file's name has text of its own (three letters
 * besides the extension): `` `forest/${name}.glb` `` says only a folder, every model in it, and its names are in quotes
 * elsewhere (the rule above)
 */
function templatePaths(text: string): RegExp[] {
	const out: RegExp[] = []
	for (const [, body] of text.matchAll(/`([^`\n]*\$\{[^`\n]*)`/g)) {
		if (!FILE_END.test(body)) continue
		const name = body.slice(body.lastIndexOf('/') + 1).replace(FILE_END, '')
		if (name.replace(/\$\{[^}]*\}/g, '').length < 3) continue
		const parts = body.split(/\$\{[^}]*\}/)
		const pattern = parts.map((part) => part.replace(/^\//, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*')
		out.push(new RegExp(`(^|/)${pattern}$`))
	}
	return out
}

/** Where the pictures of effects are, in the package: what a game with effects takes all of */
const FX_PICTURES = 'textures/fx/'

/** A name in quotes of any kind: `'knight'`, `"knight"`, `` `knight` `` */
const quoted = (name: string) => new RegExp(`['"\`]${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}['"\`]`)

/**
 * What `models/levels.json` says: each model's lighter levels, by its path in `models/`, each by its file and the part
 * of the triangles it keeps. The package's models (those of `files`), and those of each folder laid out as `public/` is
 * (`models/<model>.lod<n>.glb` beside its model), a later folder's where two have one
 *
 * @internal
 */
export async function levelsText(files: readonly PackageFile[], ...publicDirs: (string | undefined)[]): Promise<string> {
	const levels: Record<string, { src: string; ratio?: number }[]> = {}
	const inModels = (path: string) => path.slice('models/'.length)
	for (const file of files)
		if (file.levels?.length)
			levels[inModels(file.path)] = file.levels.map((level) => ({
				src: inModels(level.path),
				...(level.ratio !== undefined && { ratio: level.ratio })
			}))
	// (the last named is the project's own: it has the last word)
	for (const publicDir of publicDirs) {
		const own = publicDir ? join(publicDir, 'models') : undefined
		if (!own || !existsSync(own)) continue
		const found: Record<string, { src: string; ratio?: number; n: number }[]> = {}
		const walk = async (folder: string, under: string): Promise<void> => {
			for (const entry of await readdir(folder, { withFileTypes: true })) {
				const path = under ? `${under}/${entry.name}` : entry.name
				if (entry.isDirectory()) await walk(join(folder, entry.name), path)
				const level = LEVEL_FILE.exec(entry.name)
				if (!entry.isFile() || !level) continue
				const model = `${path.slice(0, path.length - level[0].length)}.glb`
				const ratio = ratioOf(await readFile(join(folder, entry.name)))
				;(found[model] ??= []).push({ src: path, n: Number(level[1]), ...(ratio !== undefined && { ratio }) })
			}
		}
		await walk(own, '')
		for (const [model, made] of Object.entries(found)) levels[model] = made.sort((a, b) => a.n - b.n).map(({ n: _, ...level }) => level)
	}
	return `${JSON.stringify(levels, null, '\t')}\n`
}

/** The part of its model's triangles a level keeps, as `npm run lod` wrote it in its file: nothing where it did not */
function ratioOf(bytes: Uint8Array): number | undefined {
	try {
		const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
		const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + view.getUint32(12, true)))) as {
			asset?: { extras?: { lod?: { ratio?: number } } }
		}
		return json.asset?.extras?.lod?.ratio
	} catch {
		return undefined
	}
}

/** The sounds of the package and of each folder's `sounds/sounds.json` together: a later folder's where two have one */
async function mergedSounds(sounds: Record<string, number>, ...publicDirs: string[]): Promise<string> {
	const all = { ...sounds }
	for (const publicDir of publicDirs) {
		const own = join(publicDir, SOUNDS_FILE)
		if (existsSync(own)) Object.assign(all, JSON.parse(await readFile(own, 'utf8')) as Record<string, number>)
	}
	return `${JSON.stringify(all, null, '\t')}\n`
}

/** Every file under a folder, by its path from there */
async function filesUnder(folder: string, under = ''): Promise<string[]> {
	const out: string[] = []
	for (const entry of await readdir(join(folder, under), { withFileTypes: true })) {
		if (entry.name.startsWith('.')) continue
		const path = under ? `${under}/${entry.name}` : entry.name
		if (entry.isDirectory()) out.push(...(await filesUnder(folder, path)))
		else out.push(path)
	}
	return out
}

/**
 * Serves `@v12-engine/assets` to a game while it is developed, and copies what it uses into a build. See the top of
 * this file, and `AssetsPackageOptions`
 *
 * @public
 */
export function assetsPackage(options: AssetsPackageOptions = {}): Plugin & { api: { files(): Promise<PackageFiles> } } {
	let config: ResolvedConfig | undefined
	let loaded: Promise<PackageFiles> | undefined
	let byPath: Map<string, PackageFile> | undefined
	// a package not found is looked for again at the next ask, not kept: a server that started while an install was
	// linking it (none there for a moment) serves it once it is there, with no new server
	const files = () =>
		(loaded ??= packageFiles(config?.root ?? process.cwd(), options).then((found) => {
			if (!found.found) loaded = undefined
			return found
		}))
	/** The folders several games share (`shared`), where they are on the disk: the first one's file is taken where two have it */
	const shared = () => (options.shared ?? []).map((folder) => resolve(config?.root ?? process.cwd(), folder)).filter((folder) => existsSync(folder))
	return {
		name: ASSETS_PLUGIN,
		api: { files },
		// one Solid in the project's bundle: the client's HUD and a component of the project's own read the same
		// signals only on one copy (a second runs its own graph, and a signal of the one never moves the other). The
		// client depends on Solid; a project that adds `solid-js` of its own gets npm's one copy for a compatible range,
		// and this stops a bundler from resolving two paths to two copies where the ranges meet otherwise
		config() {
			return { resolve: { dedupe: SOLID_MODULES } }
		},
		configResolved(resolved) {
			config = resolved
		},
		configureServer(server) {
			let told = false
			// the package changed under the server (models added, a group made again: its manifest written anew): its files
			// are read again, with no new server
			const manifestFile = options.manifest ?? findManifest(server.config.root)
			if (manifestFile) {
				server.watcher.add(manifestFile)
				server.watcher.on('change', (file) => {
					if (resolve(file) !== resolve(manifestFile)) return
					loaded = undefined
					byPath = undefined
					server.config.logger.info('[v12-assets] @v12-engine/assets changed: its files are read again')
				})
			}
			server.middlewares.use((req, res, next) => {
				if ((req.method !== 'GET' && req.method !== 'HEAD') || !req.url) return next()
				const base = server.config.base
				let path: string
				try {
					path = decodeURIComponent(req.url.split('?')[0])
				} catch {
					return next()
				}
				if (!path.startsWith(base)) return next()
				path = path.slice(base.length)
				if (!SHARED.test(path) || path.includes('..')) return next()
				const publicDir = server.config.publicDir
				if (path !== SOUNDS_FILE && path !== LEVELS_FILE && !(publicDir && existsSync(join(publicDir, path)))) {
					const file = shared()
						.map((folder) => join(folder, path))
						.find((each) => statSync(each, { throwIfNoEntry: false })?.isFile())
					if (file) {
						res.setHeader('Content-Type', TYPES[extname(path).toLowerCase()] ?? 'application/octet-stream')
						res.setHeader('Content-Length', String(statSync(file).size))
						res.setHeader('Cache-Control', 'no-cache')
						if (req.method === 'HEAD') return res.end()
						return void createReadStream(file).on('error', next).pipe(res)
					}
				}
				files().then(
					async (known) => {
						if (!known.found) {
							if (!told) server.config.logger.warn('[v12-assets] @v12-engine/assets is not installed: npm install @v12-engine/assets')
							told = true
							return next()
						}
						if (path === SOUNDS_FILE || path === LEVELS_FILE) {
							const folders = [...shared().reverse(), publicDir]
							const body = path === SOUNDS_FILE ? await mergedSounds(known.sounds, ...folders) : await levelsText(known.files, ...folders)
							res.setHeader('Content-Type', TYPES['.json'])
							res.setHeader('Cache-Control', 'no-cache')
							return res.end(body)
						}
						// the project's own file at the same path is the one served
						if (publicDir && existsSync(join(publicDir, path))) return next()
						// a model's levels are served as it is
						byPath ??= new Map(
							known.files.flatMap((each) => [
								[each.path, each] as const,
								...(each.levels ?? []).map((level) => [level.path, { ...each, path: level.path, file: level.file, bytes: level.bytes }] as const)
							])
						)
						const file = byPath.get(path)
						if (!file) return next()
						res.setHeader('Content-Type', TYPES[extname(path).toLowerCase()] ?? 'application/octet-stream')
						res.setHeader('Content-Length', String(file.bytes))
						res.setHeader('Cache-Control', 'no-cache')
						if (req.method === 'HEAD') return res.end()
						createReadStream(file.file).on('error', next).pipe(res)
					},
					(error: unknown) => next(error)
				)
			})
		},
		async generateBundle() {
			// the page's files: a server's build (--ssr) is code alone
			if (!config || config.build.ssr || this.environment?.config.consumer === 'server') return
			const known = await files()
			if (!known.found) {
				config.logger.warn('[v12-assets] @v12-engine/assets is not installed: nothing of it is in the build')
				return
			}
			const copy = options.copy ?? 'used'
			const picked =
				copy === 'all'
					? known.files
					: copy === 'used'
						? await usedFiles(config.root, known.files, known.names, options.search)
						: known.files.filter((file) => copy(file))
			const publicDir = config.publicDir
			const folders = shared()
			// what is taken already: the project's own is copied from its public/, and a shared folder's is before the package's
			const has = (folder: string | undefined, path: string) => !!folder && existsSync(join(folder, path))
			let bytes = 0
			let count = 0
			for (const file of picked) {
				if (has(publicDir, file.path) || folders.some((folder) => has(folder, file.path))) continue
				this.emitFile({ type: 'asset', fileName: file.path, source: await readFile(file.file) })
				bytes += file.bytes
				count++
				// its levels with it
				for (const level of file.levels ?? []) {
					this.emitFile({ type: 'asset', fileName: level.path, source: await readFile(level.file) })
					bytes += level.bytes
				}
			}
			for (const [i, folder] of folders.entries())
				for (const path of await filesUnder(folder)) {
					if (path === SOUNDS_FILE || path === LEVELS_FILE || has(publicDir, path) || folders.slice(0, i).some((before) => has(before, path)))
						continue
					this.emitFile({ type: 'asset', fileName: path, source: await readFile(join(folder, path)) })
				}
			const merged = [...folders].reverse()
			this.emitFile({ type: 'asset', fileName: LEVELS_FILE, source: await levelsText(picked, ...merged, publicDir) })
			// written when there are none too (`{}`): the client asks for it, and a page that answers 404 looks broken
			this.emitFile({ type: 'asset', fileName: SOUNDS_FILE, source: await mergedSounds(known.sounds, ...merged, publicDir) })
			const total = known.files.reduce((sum, file) => sum + file.bytes + (file.levels ?? []).reduce((more, level) => more + level.bytes, 0), 0)
			const mb = (value: number) => `${(value / 1024 / 1024).toFixed(1)} MB`
			config.logger.info(`[v12-assets] ${count} files of @v12-engine/assets, ${mb(bytes)} (of ${known.files.length}, ${mb(total)}, in its groups)`)
		}
	}
}
