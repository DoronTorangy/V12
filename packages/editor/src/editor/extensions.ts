import { errorFields } from '@v12-engine/engine'
import type { ActionDef, GameActions } from '@v12-engine/client'
import { clientLog } from '@v12-engine/client/common'
import type { EditorClient } from './EditorClient'
import type { EditorIcon } from './icons'
import type { InspectorSectionDef } from './inspector'
import type { MapKindDef } from './kinds'
import type { MapAreaDef } from './MapEditor'
import type { EditorLayoutPreset } from './layout'
import type { EditorMenu } from './menus'
import type { EditorThemeDef } from './options'
import type { EditorPanelDef } from './panels'
import type { SearchSource } from './search'
import type { GameToolDef } from './tools'
import type { AnyLane } from '@v12-engine/client'

/*
 * An extension of the editor (editor-panels F1): one thing a game, an npm package or a mod's editor part ships, that
 * brings panels, tools, actions, menus, search, Inspector sections, kinds of thing, icons, themes, layouts and lanes of
 * cinematics together,
 * and takes all of them away together. Each goes into the editor's registry of its kind (`editor.panels`,
 * `editor.tools`...), which has add and remove in code as well; the extension is what holds them as one.
 */

/**
 * An extension of the editor (`defineEditorExtension`): any of what `EditorOptions` declares, as one thing that comes
 * and goes together, and something to do once it is all there (`setup`). Declared in `EditorOptions.extensions` (an
 * editor scene's `extensions`), or added in code (`editor.extensions.add`)
 *
 * @beta
 */
export interface EditorExtension {
	/** What it is known by: one of each id, the later in the place of the earlier (said in the Console) */
	id: string
	/** What its list calls it: its id when left out */
	name?: string
	/** Panels it adds to the editor, which are taken away with it */
	panels?: EditorPanelDef[]
	/** Tools it adds for the game's kinds of thing, taken away with it */
	tools?: GameToolDef[]
	/** Actions of its own (`add`, asked before the editor's), the editor's it leaves out (`hide`) and changes (`change`), until it goes */
	actions?: GameActions<EditorClient>
	/** Menus of its own, or lines at the end of one of the editor's (one of the same id) */
	menus?: EditorMenu[]
	/** Search sources it adds to Ctrl+K, taken away with it */
	search?: SearchSource[]
	/** Sections it adds to the Inspector, taken away with it */
	inspector?: InspectorSectionDef[]
	/** Kinds of thing of the game's own it adds to the map editor, taken away with it */
	kinds?: MapKindDef[]
	/** Areas of the map editor of its own (`MapAreaDef`), found by their ids (`editor.doc.area(id)`) */
	areas?: MapAreaDef[]
	/** Icons by name, its own or in the place of the editor's until it goes */
	icons?: Record<string, EditorIcon>
	/** Colour themes it adds to the editor, taken away with it */
	themes?: EditorThemeDef[]
	/** Layouts of its own, in Window › Layouts */
	layouts?: EditorLayoutPreset[]
	/**
	 * Lanes of cinematics of its own (`defineLane`), drawn and edited by the Cinematic panel as the client's are, with
	 * their fields in the Inspector and their items in the scene; the game plays them through `GameView.cinematics.lanes`
	 */
	lanes?: AnyLane[]
	/**
	 * Something to do once everything of it is in the editor: listen to the bus, open a panel. Gives back what undoes
	 * it, called before anything of the extension is taken away. One that throws is said in the Console, and the rest
	 * of the extension stays
	 */
	setup?: (editor: EditorClient) => (() => void) | void
}

/**
 * An extension of the editor, said once: what it brings (`EditorExtension`), to declare in `EditorOptions.extensions`
 * or add with `editor.extensions.add`. The same object back, typed: its new versions, as its module is saved, come
 * through the page's `ExtensionRegistry` (the dev server's plugin has the module hand them on, `hotExtensions`)
 *
 * @public
 */
export function defineEditorExtension(extension: EditorExtension): EditorExtension {
	return extension
}

/**
 * The extensions of the page's editors and their versions (editor-panels F2): what an editor added (`seen`), the
 * newest of each id, and the editors to tell of a new one (`version`), which put it in the place of the one before,
 * their layout, the panels' state and the shared values kept. An editor opened after a new version, with the one before
 * in its options, takes the newest (`current`). The page's (`pageExtensions`) is every editor's; a test makes its own
 * (`new EditorExtensions(editor, registry)`)
 *
 * @beta
 */
export class ExtensionRegistry {
	/** The newest version of each id */
	private readonly newest = new Map<string, EditorExtension>()
	/** The versions a later one of their id came after */
	private readonly older = new WeakSet<EditorExtension>()
	private readonly editors = new Set<EditorExtensions>()

	/** An editor's extensions, told of new versions until they are let go of (`forget`) */
	listen(editors: EditorExtensions): void {
		this.editors.add(editors)
	}

	/** An editor's extensions let go of: told of no more versions */
	forget(editors: EditorExtensions): void {
		this.editors.delete(editors)
	}

	/** The newest version of an extension: itself unless a later one of its id came */
	current(extension: EditorExtension): EditorExtension {
		return this.older.has(extension) ? (this.newest.get(extension.id) ?? extension) : extension
	}

	/** An extension an editor added: the first of its id is its newest, until another comes (`version`) */
	seen(extension: EditorExtension): void {
		if (!this.newest.has(extension.id)) this.newest.set(extension.id, extension)
	}

	/** A new version of an extension: the editors with the one before take it in its place */
	version(next: EditorExtension): void {
		const before = this.newest.get(next.id)
		this.newest.set(next.id, next)
		if (!before || before === next) return
		this.older.add(before)
		for (const editors of this.editors) if (editors.get(next.id) === before) editors.add(next, { version: true })
	}

	/**
	 * A module of extensions run again as it was saved (hot reload): what it exports of an id the editors know is a new
	 * version of it (`version`)
	 */
	module(exports: Readonly<Record<string, unknown>>): void {
		for (const value of Object.values(exports)) {
			const id = (value as { id?: unknown } | null)?.id
			if (typeof value === 'object' && typeof id === 'string' && this.newest.has(id)) this.version(value as EditorExtension)
		}
	}
}

/**
 * The page's extensions and their versions: what every editor of the page has unless given another, and what a saved
 * module of extensions hands its new versions to (`hotExtensions`)
 *
 * @internal
 */
export const pageExtensions = new ExtensionRegistry()

/**
 * What a module that defines extensions of the editor calls with itself as it is saved (the dev server's plugin writes
 * the call in: `import.meta.hot.accept`): its extensions' new versions, into the page's editors
 *
 * @beta
 */
export function hotExtensions(exports: Readonly<Record<string, unknown>> | undefined): void {
	if (exports) pageExtensions.module(exports)
}

/** What an extension put into the editor, and what takes it out: by what it is, for one put in the place of another of its kind and id */
interface Put {
	/** `panel:td.waves`: what is put in the place of the one before, as a new version comes, and not taken out first */
	key?: string
	back: () => void
}

/** Says an extension's failure in the Console */
function failed(extension: EditorExtension, what: string, error: unknown): void {
	clientLog.error('editor', `the extension ${extension.id} failed ${what}: ${errorFields(error).message}`, {
		extension: extension.id,
		error: errorFields(error)
	})
}

/**
 * The extensions of an editor (`editor.extensions`): `add(extension)` puts everything of it into the editor and gives
 * back what takes all of it away again, `remove(id)` does that by its id; `list()`, `get(id)`, `has(id)`
 *
 * @beta
 */
export class EditorExtensions {
	private readonly live = new Map<string, { extension: EditorExtension; takeAway: (keep?: Set<string>) => void }>()
	private readonly changedListeners = new Set<() => void>()

	constructor(
		private readonly editor: EditorClient,
		/** Where the versions of extensions come from: the page's when left out */
		private readonly registry: ExtensionRegistry = pageExtensions
	) {
		registry.listen(this)
	}

	/**
	 * Puts an extension into the editor: its panels, tools, actions, menus, search, Inspector sections, kinds, icons,
	 * themes and layouts, then its `setup`. One of the same id is taken away first, and the Console says so. Gives back
	 * what takes it away
	 */
	add(extension: EditorExtension, options: { version?: boolean } = {}): () => void {
		// the last version of one defined again since (an editor opened after its module was saved)
		extension = this.registry.current(extension)
		this.registry.seen(extension)
		// one of its id there already: what the new one has too is put in its place where it is (a panel stays open, its
		// layout and its state as they were), the rest taken out
		const there = this.live.get(extension.id)
		if (there) {
			if (options.version) clientLog.info('editor', `a new version of the extension ${extension.id}`, { extension: extension.id })
			else
				clientLog.warn('editor', `the extension ${extension.id} was there already: the one added later is in its place`, { extension: extension.id })
			there.takeAway(keysOf(extension))
		}
		const put: Put[] = []
		const step = (what: string, key: string | undefined, run: () => (() => void) | void) => {
			try {
				const back = run()
				if (back) put.push({ key, back })
			} catch (error) {
				failed(extension, what, error)
			}
		}
		const { editor } = this
		for (const icon of Object.entries(extension.icons ?? {})) step(`to give the icon ${icon[0]}`, undefined, () => giveIcon(editor, ...icon))
		for (const kind of extension.kinds ?? []) step(`to add the kind ${kind.id}`, `kind:${kind.id}`, () => editor.kinds.add(kind))
		for (const area of extension.areas ?? []) step(`to add the area ${area.id}`, `area:${area.id}`, () => editor.addMapArea(area))
		for (const tool of extension.tools ?? []) step(`to add the tool ${tool.id}`, `tool:${tool.id}`, () => editor.tools.add(tool))
		for (const panel of extension.panels ?? []) step(`to add the panel ${panel.id}`, `panel:${panel.id}`, () => editor.panels.add(panel))
		if (extension.actions) step('to add its actions', undefined, () => putActions(editor, extension.actions!))
		for (const menu of extension.menus ?? []) step(`to add the menu ${menu.id}`, undefined, () => editor.menus.declare(menu))
		for (const source of extension.search ?? []) step(`to add the search ${source.id}`, `search:${source.id}`, () => editor.search.add(source))
		for (const section of extension.inspector ?? [])
			step(`to add the section ${section.id}`, `section:${section.id}`, () => editor.inspector.add(section))
		for (const theme of extension.themes ?? []) step(`to add the theme ${theme.id}`, undefined, () => giveTheme(editor, theme))
		for (const layout of extension.layouts ?? []) step(`to add the layout ${layout.id}`, `layout:${layout.id}`, () => editor.layouts.add(layout))
		for (const lane of extension.lanes ?? []) step(`to add the lane ${lane.kind}`, undefined, () => editor.lanes.add(lane))
		if (extension.setup) step('in its setup', undefined, () => extension.setup!(editor))
		let gone = false
		const takeAway = (keep?: Set<string>) => {
			if (gone) return
			gone = true
			// the last first: its setup's undoing before anything it set up on is taken away
			for (const { key, back } of put.reverse()) {
				if (key && keep?.has(key)) continue
				try {
					back()
				} catch (error) {
					failed(extension, 'as it was taken away', error)
				}
			}
			if (this.live.get(extension.id)?.takeAway === takeAway) this.live.delete(extension.id)
			this.changed()
		}
		this.live.set(extension.id, { extension, takeAway })
		this.changed()
		return () => takeAway()
	}

	/** Takes an extension away, everything it brought, by its id */
	remove(id: string): void {
		this.live.get(id)?.takeAway()
	}
	/** The extension that was added under that id, or `undefined` when there is none */
	get(id: string): EditorExtension | undefined {
		return this.live.get(id)?.extension
	}
	/** Whether an extension of that id is added now */
	has(id: string): boolean {
		return this.live.has(id)
	}
	/** The extensions in the editor, in the order they came */
	list(): EditorExtension[] {
		return [...this.live.values()].map((each) => each.extension)
	}
	/** Told as one comes or goes. Gives back what stops it */
	onChange(listener: () => void): () => void {
		this.changedListeners.add(listener)
		return () => void this.changedListeners.delete(listener)
	}
	/**
	 * Takes every extension away, and everything they brought
	 *
	 * @internal
	 */
	dispose(): void {
		this.registry.forget(this)
		for (const id of [...this.live.keys()].reverse()) this.remove(id)
	}

	private changed(): void {
		for (const listener of [...this.changedListeners]) listener()
		this.editor.changes.mark('registries')
	}
}

/** What of an extension is put in the place of the one before as it comes: the parts that are by id */
function keysOf(extension: EditorExtension): Set<string> {
	return new Set([
		...(extension.kinds ?? []).map((kind) => `kind:${kind.id}`),
		...(extension.areas ?? []).map((area) => `area:${area.id}`),
		...(extension.tools ?? []).map((tool) => `tool:${tool.id}`),
		...(extension.panels ?? []).map((panel) => `panel:${panel.id}`),
		...(extension.search ?? []).map((source) => `search:${source.id}`),
		...(extension.inspector ?? []).map((section) => `section:${section.id}`),
		...(extension.layouts ?? []).map((layout) => `layout:${layout.id}`)
	])
}

/** An icon given until it is taken back: the one it was in the place of is back then */
function giveIcon(editor: EditorClient, name: string, icon: EditorIcon): () => void {
	const had = name in editor.icons
	const was = editor.icons[name]
	editor.setIcon(name, icon)
	return () => {
		if (editor.icons[name] !== icon) return
		if (had) editor.setIcon(name, was!)
		else {
			delete editor.icons[name]
			editor.changes.mark('registries')
		}
	}
}

/** A theme added until it is taken back: one it was in the place of is back then */
function giveTheme(editor: EditorClient, theme: EditorThemeDef): () => void {
	const was = editor.themes.find((each) => each.id === theme.id)
	editor.addTheme(theme)
	return () => {
		if (!editor.themes.includes(theme)) return
		if (was) editor.addTheme(was)
		else editor.removeTheme(theme.id)
	}
}

/**
 * An extension's actions in the editor's keys: its own asked before the editor's, the editor's it hides forgotten and
 * those it changes changed. Taken back, each is as it was, where it was
 */
function putActions(editor: EditorClient, actions: GameActions<EditorClient>): () => void {
	const keys = editor.keys
	const back: (() => void)[] = []
	/** An action as it is now, and the one after it, to put it back where it was */
	const kept = (id: string) => {
		const list = keys.list()
		const at = list.findIndex((each) => each.id === id)
		return at < 0 ? undefined : { def: list[at]!, before: list[at + 1]?.id }
	}
	const restore = (was: { def: ActionDef<EditorClient>; before?: string } | undefined, id: string) => () => {
		if (was) keys.define(was.def, { before: was.before })
		else keys.forget(id)
	}
	const hidden = (id: string) => !!actions.hide?.some((each) => (each.endsWith('*') ? id.startsWith(each.slice(0, -1)) : each === id))
	for (const def of keys.list().filter((each) => hidden(each.id))) {
		const was = kept(def.id)!
		keys.forget(def.id)
		back.push(restore(was, def.id))
	}
	for (const [id, change] of Object.entries(actions.change ?? {})) {
		const was = kept(id)
		if (!was) continue
		keys.define({ ...was.def, ...change, id })
		back.push(restore(was, id))
	}
	const first = keys.list()[0]?.id
	for (const def of actions.add ?? []) {
		const was = kept(def.id)
		keys.define(def, { before: first })
		back.push(restore(was, def.id))
	}
	return () => {
		for (const undo of back.reverse()) undo()
	}
}
