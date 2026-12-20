/**
 * What the page keeps in the browser, under one name in front of everything (`v12` when not said otherwise): the
 * renderer picked, the mix, the HUD's size and layout, the editor's maps and dock, the saves and the replays. Two apps
 * on one origin (a GitHub Pages site, localhost) each say their own (`storagePrefix` of `launch`, `startApp`,
 * `openEditor`: their runtime's `KeptStorage`), and keep apart, two on one page too. What has to stay apart within an
 * app, by game, has the game's id in its name besides
 */

type Area = 'local' | 'session'

/** The browser's storage, where there is one: a private window, a page made in a test, a browser that says no have none */
function area(where: Area): Storage | undefined {
	try {
		return where === 'local' ? globalThis.localStorage : globalThis.sessionStorage
	} catch {
		return undefined
	}
}

/**
 * What an app keeps in the browser, under its name (`prefix`): made by its runtime (`ClientRuntime.storage`), so that
 * two apps, on one origin or one page, each keep their own
 *
 * @beta
 */
export class KeptStorage {
	constructor(
		/** The name everything kept goes under: the app's own, like `my-game` */
		readonly prefix = 'v12'
	) {
		if (!/^[\w.-]+$/.test(prefix)) throw new Error(`A storage prefix is letters, digits, dots, dashes and underscores: "${prefix}" is not`)
	}

	/** The key a thing is kept under: `v12:mix` */
	key(name: string): string {
		return `${this.prefix}:${name}`
	}

	/** The name of a database of the app (IndexedDB): `v12`, or `v12-saves` for one of its own */
	database(name?: string): string {
		return name ? `${this.prefix}-${name}` : this.prefix
	}

	/**
	 * What is kept under a name, or null. `legacy` is the key it was kept under before it had the prefix: read when there
	 * is nothing under the new one, so that nothing kept is lost
	 */
	read(name: string, options: { legacy?: string; where?: Area } = {}): string | null {
		try {
			const storage = area(options.where ?? 'local')
			return storage?.getItem(this.key(name)) ?? (options.legacy !== undefined ? (storage?.getItem(options.legacy) ?? null) : null)
		} catch {
			return null
		}
	}

	/** Keeps something under a name; nothing is kept where the browser keeps nothing. `null` forgets it */
	keep(name: string, value: string | null, options: { where?: Area } = {}): void {
		try {
			const storage = area(options.where ?? 'local')
			if (value === null) storage?.removeItem(this.key(name))
			else storage?.setItem(this.key(name), value)
		} catch {
			// kept for this page only, then
		}
	}
}

/**
 * What is kept where nothing gave a runtime of its own: a test, a tool, a part made on its own. Under `v12`
 *
 * @beta
 */
export const pageStorage = new KeptStorage()
