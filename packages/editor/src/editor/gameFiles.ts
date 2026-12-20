import type { KeptStorage } from '@v12-engine/client'
import { pageStorage } from '@v12-engine/client/common'
import { appBase } from '@v12-engine/client/common'
import { MapChanged } from './project'
import { onProjectFilesChanged } from './projectEvents'

/*
 * The game's own files, as its editor panels read and write them (`editor.files`): a game's `waves.json`, a table of
 * its own. What is the game's goes into the project, and into git; without a project (a built editor), into this
 * browser, as maps are. Both are stores of one interface (`EditorFiles`), and a game gives its own
 * (`EditorOptions.files`): an editor shipped to players writes that one store, and every panel works the same.
 *
 * What a panel writes is a change until the map is saved (Ctrl+S): it counts as not saved, and the page asks before it
 * is left. `write(path, data, { now: true })` writes at once.
 */

/**
 * Where a game's files are, for its editor (`editor.files`): the dev server's (the game's folder in the project), this
 * browser's (no project), or a game's own (`EditorOptions.files`). Paths are from the game's folder, with `/` between;
 * none leads out of it
 *
 * @beta
 */
export interface EditorFiles {
	/** What a file holds, as text: none for one that is not there */
	read(path: string): Promise<string | undefined>
	/** Writes a file (and the folders it is in). Rejects with `MapChanged` when it changed since it was read, unless `force` */
	write(path: string, text: string, options?: { force?: boolean }): Promise<void>
	/** The files in a folder and down, by their paths from the game's folder: none for a folder that is not there */
	list(dir?: string): Promise<string[]>
	/**
	 * Takes a file away (nothing for one that is not there). Rejects with `MapChanged` when it changed since it was
	 * read, unless `force`. A store without it keeps every file it was given: the editor cannot delete one there
	 */
	remove?(path: string, options?: { force?: boolean }): Promise<void>
	/** Told when a file changed other than through here (on disk, in another tab). Gives back what stops it */
	watch?(path: string, listener: () => void): () => void
}

/** A path of a game's file as it may be: letters, numbers, dashes, underscores and dots, between `/`; nothing hidden, nothing up */
const PART = /^[A-Za-z0-9_][A-Za-z0-9_.-]*$/

/**
 * A path of a game's file, made plain (`./waves.json` is `waves.json`): or why it may not be one, thrown. The dev
 * server checks the same
 *
 * @internal
 */
export function gameFilePath(path: string): string {
	const parts = path.replace(/^\.\//, '').split('/')
	if (!path || !parts.every((part) => PART.test(part) && part !== '..'))
		throw new Error(`"${path}" is not a file of the game: a path from its folder, of letters, numbers, dashes and dots`)
	return parts.join('/')
}

/** How often a file watched is asked after, in milliseconds, where the dev server cannot say it changed (it does, over its socket) */
const WATCH_EVERY = 1500

/**
 * The project's files, through the dev server (`/__editor/game-files`): the game's folder, nothing outside it. Each
 * file's version as it was read or written is sent back as it is written: one changed on disk since is not written
 * over (409, `MapChanged`)
 *
 * @beta
 */
export function projectFiles(game: string): EditorFiles {
	const versions = new Map<string, string | null>()
	const address = (params: Record<string, string>) => `${appBase()}__editor/game-files?${new URLSearchParams({ game, ...params })}`
	const ask = async <T>(url: string, init?: RequestInit): Promise<{ status: number; body: T }> => {
		let response: Response
		try {
			response = await fetch(url, init)
		} catch {
			throw new Error('The dev server does not answer: the project cannot be reached')
		}
		const body = (await response.json().catch(() => undefined)) as (T & { error?: string; version?: string | null }) | undefined
		if (response.status === 409) throw new MapChanged(body?.error ?? 'The file changed on disk', body?.version ?? null)
		if (!body || (!response.ok && response.status !== 404)) throw new Error(body?.error ?? `The dev server answered ${response.status}`)
		return { status: response.status, body }
	}
	const versionNow = async (path: string) => (await ask<{ version: string | null }>(address({ path: gameFilePath(path), version: '1' }))).body.version
	return {
		async read(path) {
			const { status, body } = await ask<{ text?: string; version?: string | null }>(address({ path: gameFilePath(path) }))
			versions.set(path, body.version ?? null)
			return status === 404 ? undefined : body.text
		},
		async write(path, text, options = {}) {
			const had = versions.get(path)
			const params: Record<string, string> = { path: gameFilePath(path) }
			if (had !== undefined) params.version = had ?? ''
			if (options.force) params.force = '1'
			const { body } = await ask<{ version: string }>(address(params), { method: 'PUT', headers: { 'content-type': 'text/plain' }, body: text })
			versions.set(path, body.version)
		},
		async remove(path, options = {}) {
			const had = versions.get(path)
			const params: Record<string, string> = { path: gameFilePath(path) }
			if (had !== undefined) params.version = had ?? ''
			if (options.force) params.force = '1'
			await ask(address(params), { method: 'DELETE' })
			versions.set(path, null)
		},
		async list(dir = '') {
			const { body } = await ask<{ files: string[] }>(address(dir ? { dir: gameFilePath(dir) } : { dir: '' }))
			return body.files ?? []
		},
		watch(path, listener) {
			// asked after when the dev server says a file changed and as the page is looked at again; only where the server cannot say, every so often
			let known = versions.get(path)
			let asking = false
			const check = async () => {
				if (asking || document.hidden) return
				asking = true
				try {
					const now = await versionNow(path)
					// (what this page wrote last is no change from elsewhere)
					const mine = versions.get(path)
					if (known !== undefined && now !== known && now !== mine) listener()
					known = now
				} catch {
					// the dev server gone for a moment: asked again next time
				} finally {
					asking = false
				}
			}
			void check()
			const pushed = onProjectFilesChanged(() => void check())
			const timer = pushed ? undefined : setInterval(check, WATCH_EVERY)
			window.addEventListener('focus', check)
			return () => {
				pushed?.()
				clearInterval(timer)
				window.removeEventListener('focus', check)
			}
		}
	}
}

/**
 * The game's files kept in this browser, where there is no project (a built editor): as maps are, under
 * `editor-files:<game>:<path>`, under the app's name (`storage`, its runtime's). Another tab writing one is heard
 *
 * @beta
 */
export function browserFiles(game: string, storage: KeptStorage = pageStorage): EditorFiles {
	const name = (path: string) => `editor-files:${game}:${gameFilePath(path)}`
	return {
		read: async (path) => storage.read(name(path)) ?? undefined,
		async write(path, text) {
			storage.keep(name(path), text)
		},
		async remove(path) {
			storage.keep(name(path), null)
		},
		async list(dir = '') {
			const start = storage.key(`editor-files:${game}:`)
			const under = dir ? `${gameFilePath(dir)}/` : ''
			const paths: string[] = []
			try {
				for (let i = 0; i < localStorage.length; i++) {
					const key = localStorage.key(i)
					if (key?.startsWith(start) && key.slice(start.length).startsWith(under)) paths.push(key.slice(start.length))
				}
			} catch {
				// no storage here: nothing kept
			}
			return paths.sort()
		},
		watch(path, listener) {
			const key = storage.key(name(path))
			const heard = (event: StorageEvent) => event.key === key && listener()
			window.addEventListener('storage', heard)
			return () => window.removeEventListener('storage', heard)
		}
	}
}

/**
 * The game's files as the editor has them (`editor.files`): a store (`EditorFiles`), and what was written to it that
 * is not saved yet. `read` sees a change first; Ctrl+S saves the changes with the map; `{ now: true }` writes at once
 *
 * @beta
 */
export class EditorGameFiles {
	/** What was written and is not saved yet, by path: `null` for a file taken away */
	private readonly changes = new Map<string, string | null>()
	private readonly watchers = new Map<string, Set<(text: string | undefined) => void>>()
	private readonly stops = new Map<string, () => void>()

	constructor(
		/** Where they are kept: the project's, this browser's, or the game's own */
		readonly store: EditorFiles,
		private readonly changed: () => void
	) {}

	/** What a file holds now, as text: its change not saved yet, or the store's. None for one that is not there */
	async read(path: string): Promise<string | undefined> {
		const plain = gameFilePath(path)
		return this.changes.has(plain) ? (this.changes.get(plain) ?? undefined) : this.store.read(plain)
	}
	/** A file read as JSON: none for one that is not there */
	async readJson<T = unknown>(path: string): Promise<T | undefined> {
		const text = await this.read(path)
		return text === undefined ? undefined : (JSON.parse(text) as T)
	}
	/**
	 * Writes a file: words as they are, anything else as JSON (with tabs, a line at the end). A change until the map is
	 * saved (Ctrl+S), or at once with `now`
	 */
	async write(path: string, data: unknown, options: { now?: boolean; force?: boolean } = {}): Promise<void> {
		const plain = gameFilePath(path)
		const text = typeof data === 'string' ? data : `${JSON.stringify(data, null, '\t')}\n`
		if (options.now) {
			await this.store.write(plain, text, { force: options.force })
			this.changes.delete(plain)
		} else this.changes.set(plain, text)
		this.tell(plain, text)
		this.changed()
	}
	/**
	 * Takes a file away: a change until the map is saved (Ctrl+S), as a write is, or at once with `now`. Throws where the
	 * store cannot take one away (`EditorFiles.remove`)
	 */
	async remove(path: string, options: { now?: boolean; force?: boolean } = {}): Promise<void> {
		const plain = gameFilePath(path)
		if (!this.store.remove) throw new Error(`The game's files are kept where the editor cannot delete one: ${plain} stays`)
		if (options.now) {
			await this.store.remove(plain, { force: options.force })
			this.changes.delete(plain)
		} else this.changes.set(plain, null)
		this.tell(plain, undefined)
		this.changed()
	}
	/** Whether a file can be taken away where the game's files are kept (`EditorFiles.remove`) */
	get removable(): boolean {
		return !!this.store.remove
	}
	/** The files in a folder and down: the store's, and those written and not saved yet, but those taken away */
	async list(dir = ''): Promise<string[]> {
		const under = dir ? `${gameFilePath(dir)}/` : ''
		const kept = await this.store.list(dir)
		const written = [...this.changes].filter(([path, text]) => text !== null && path.startsWith(under)).map(([path]) => path)
		return [...new Set([...kept, ...written])].filter((path) => this.changes.get(path) !== null).sort()
	}
	/** Told what a file holds each time it changes: written here, or elsewhere (on disk, another tab). Gives back what stops it */
	watch(path: string, listener: (text: string | undefined) => void): () => void {
		const plain = gameFilePath(path)
		let listeners = this.watchers.get(plain)
		if (!listeners) {
			listeners = new Set()
			this.watchers.set(plain, listeners)
			const stop = this.store.watch?.(plain, () => void this.store.read(plain).then((text) => !this.changes.has(plain) && this.tell(plain, text)))
			if (stop) this.stops.set(plain, stop)
		}
		listeners.add(listener)
		return () => {
			listeners.delete(listener)
			if (listeners.size) return
			this.watchers.delete(plain)
			this.stops.get(plain)?.()
			this.stops.delete(plain)
		}
	}
	/** The files written and not saved yet */
	unsaved(): string[] {
		return [...this.changes.keys()]
	}
	/** Saves what was written: what the map's Ctrl+S does too. What could not be is said, and kept as a change */
	async save(options: { force?: boolean } = {}): Promise<{ saved: string[]; failed: { path: string; error: Error }[] }> {
		const saved: string[] = []
		const failed: { path: string; error: Error }[] = []
		for (const [path, text] of [...this.changes]) {
			try {
				if (text === null) await this.store.remove!(path, options)
				else await this.store.write(path, text, options)
				// (written again meanwhile: that change is still to save)
				if (this.changes.get(path) === text) this.changes.delete(path)
				saved.push(path)
			} catch (error) {
				failed.push({ path, error: error instanceof Error ? error : new Error(String(error)) })
			}
		}
		if (saved.length) this.changed()
		return { saved, failed }
	}
	/** Forgets what was written to a file (or to every file) and not saved: it is the store's again */
	discard(path?: string): void {
		const paths = path === undefined ? [...this.changes.keys()] : [gameFilePath(path)]
		for (const each of paths) {
			if (!this.changes.delete(each)) continue
			void this.store.read(each).then((text) => this.tell(each, text))
		}
		this.changed()
	}
	/** Stops watching everything */
	dispose(): void {
		for (const stop of this.stops.values()) stop()
		this.stops.clear()
		this.watchers.clear()
	}

	private tell(path: string, text: string | undefined): void {
		for (const listener of [...(this.watchers.get(path) ?? [])]) listener(text)
		for (const listener of [...this.anyListeners]) listener(path, text)
	}

	private readonly anyListeners = new Set<(path: string, text: string | undefined) => void>()

	/**
	 * Told of every file that changes as it is told to those watching it: written or taken away here, or one watched
	 * changed elsewhere. What keeps a list of a folder (the cinematics) hears of a file made. Gives back what stops it
	 */
	onChange(listener: (path: string, text: string | undefined) => void): () => void {
		this.anyListeners.add(listener)
		return () => void this.anyListeners.delete(listener)
	}
}

/**
 * The store a game's files are in when the game says none: the project's while there is a dev server with the
 * editor's plugin, this browser's otherwise. Asked at each call, as whether there is a project is known a moment
 * after the editor opens
 *
 * @internal
 */
export function defaultFiles(game: string, hasProject: () => boolean, storage: KeptStorage = pageStorage): EditorFiles {
	const project = projectFiles(game)
	const browser = browserFiles(game, storage)
	const store = () => (hasProject() ? project : browser)
	return {
		read: (path) => store().read(path),
		write: (path, text, options) => store().write(path, text, options),
		list: (dir) => store().list(dir),
		remove: (path, options) => store().remove!(path, options),
		watch: (path, listener) => store().watch!(path, listener)
	}
}
