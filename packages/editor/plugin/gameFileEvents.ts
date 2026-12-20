/**
 * Tells the editors of the page that a file of the project changed on disk, over the dev server's own socket (the one
 * hot reload uses): the page asks after the files it watches when told, and does not ask every moment
 */
import { relative, sep } from 'node:path'
import { isWriting } from './diskWrites.ts'

/** The event the page listens for (`src/editor/projectEvents.ts` names the same): `{ file }`, from the project's root */
export const GAME_FILES_EVENT = 'v12:game-files'

/**
 * The event the page listens for to load models and textures anew (`packages/client/src/client/hot.ts` names the same):
 * `{ models, textures }`, each file by its path in its folder (`models/` or `textures/`), as `ModelDef.src` says it
 */
export const ASSET_FILES_EVENT = 'v12:asset-files'

/** The module every page of the dev server loads to hear of models and textures saved (`assetEventsScript` is its code) */
export const ASSET_EVENTS_MODULE = 'virtual:v12-asset-events'

/**
 * What a page of the dev server runs to hear of models and textures saved (`transformIndexHtml`): the client's `hotFiles`
 * given what the plugin says, the client fetched as the first save comes. Not imported ahead: a static import here is the
 * whole client on every page's first load, a start screen's too, which fetches none of the game until it opens
 */
export function assetEventsScript(client = '@v12-engine/client'): string {
	return `import.meta.hot?.on(${JSON.stringify(ASSET_FILES_EVENT)}, (changed) => void import(${JSON.stringify(client)}).then(({ hotFiles }) => hotFiles(changed)))\n`
}

/** What of the dev server is used: its file watcher, and the socket to the pages */
export interface FileEventsServer {
	watcher: { on(event: string, listener: (file: string) => void): unknown }
	ws: { send(payload: { type: 'custom'; event: string; data: unknown }): void }
}

/**
 * A model or texture of the project's public folders (`public/models/`, `public/<game>/textures/`), by its path in its
 * folder: what a game says (`ModelDef.src`, a look's `texture`). Nothing for any other file. `from`: the path from the root
 */
export function assetFileOf(from: string): { kind: 'models' | 'textures'; path: string } | undefined {
	const found = /(?:^|\/)public\/(?:.+?\/)?(models|textures)\/(.+\.(?:glb|gltf|png|jpe?g|webp|ktx2?|dds|avif))$/i.exec(from)
	return found ? { kind: found[1] as 'models' | 'textures', path: found[2] } : undefined
}

/** Waited after a change for others to join it, in milliseconds: a save that writes several files is one message */
const SETTLE = 50

/**
 * Sends the page an event when a file of the project is added, changed or taken away. What is in `node_modules`,
 * `.git` and the build is not (it is not a game's file). Returns what stops it
 */
export function announceFileChanges(server: FileEventsServer, root: string): () => void {
	let timer: ReturnType<typeof setTimeout> | undefined
	let last = ''
	/** The models and textures saved in this wait, to be loaded anew: a file taken away is no file to load */
	const assets = { models: new Set<string>(), textures: new Set<string>() }
	const changed = (file: string, event: string) => {
		const from = relative(root, file)
		if (from.startsWith('..') || from.split(sep).some((part) => part === 'node_modules' || part === '.git' || part === 'dist')) return
		// (a file written on the way to its place is not one: the file it becomes is, RV39)
		if (isWriting(file)) return
		last = from.split(sep).join('/')
		const asset = event === 'unlink' ? undefined : assetFileOf(last)
		if (asset) assets[asset.kind].add(asset.path)
		timer ??= setTimeout(() => {
			timer = undefined
			server.ws.send({ type: 'custom', event: GAME_FILES_EVENT, data: { file: last } })
			if (!assets.models.size && !assets.textures.size) return
			const data = { models: [...assets.models], textures: [...assets.textures] }
			assets.models.clear()
			assets.textures.clear()
			server.ws.send({ type: 'custom', event: ASSET_FILES_EVENT, data })
		}, SETTLE)
	}
	for (const event of ['add', 'change', 'unlink']) server.watcher.on(event, (file: string) => changed(file, event))
	return () => clearTimeout(timer)
}
