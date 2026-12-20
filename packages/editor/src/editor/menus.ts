import { SYMMETRY_LABELS } from '@v12-engine/client/common'
import { DEBUG_VIEWS } from '@v12-engine/client/lite-views'
import { EDITOR_ACTIONS } from './actions'
import type { EditorClient } from './EditorClient'
import { VIEW_OVERLAYS } from './viewOverlays'
import type { DockSide } from './layout'
import type { Symmetry } from './MapEditor'
import { panelFits, panelName } from './panels'

/*
 * The menus at the top of the editor (S22): File, Edit, View, Map, Play, Window, Help, with everything the editor does
 * in them and its key beside it. Plain data, each line asked of the editor as it is shown (what it says, whether it is
 * on, whether it can be done now), so that a game adds its own lines and menus the same way, declared
 * (`EditorOptions.menus`) or in code (`editor.menus.add`).
 */

/**
 * A line of a menu of the editor's bar
 *
 * @beta
 */
export interface EditorMenuEntry {
	/** The entry's id, which the action `menus.add` and `menus.remove` find it by */
	id: string
	/**
	 * The action of the editor's it does, by name (`editor.keys`: one of the editor's own, or the game's): the line says
	 * what the action is called and the key it is on now, and does it, unless it says otherwise itself (`label`, `keys`,
	 * `run`). The search finds such a line once, as the action
	 */
	action?: string
	/** What it says: words, or worked out from the editor as the menu is shown ("Undo: raise the ground"). Its action's, when left out */
	label?: string | ((client: EditorClient) => string)
	/** The key that does it too, as it is shown beside it: words, or asked of the editor as the menu is shown. Its action's, when left out */
	keys?: string | ((client: EditorClient) => string)
	/** Its icon, by name in the editor's table of icons */
	icon?: string
	/** What it does. Its action, when left out */
	run?: (client: EditorClient) => void | Promise<void>
	/** A line that is on or off: shown with a tick while it is on */
	checked?: (client: EditorClient) => boolean
	/** Whether it cannot be done now: shown, dimmed */
	disabled?: (client: EditorClient) => boolean
	/** Whether it is left out now: a line for a project, in an editor without one */
	hidden?: (client: EditorClient) => boolean
	/** A line drawn before it */
	separator?: boolean
	/** A menu under it, in the place of something it does */
	items?: EditorMenuEntry[] | ((client: EditorClient) => EditorMenuEntry[])
}

/**
 * A menu of the editor's bar
 *
 * @beta
 */
export interface EditorMenu {
	/** The menu's id; a line added to the menu of the same id is put at its end */
	id: string
	/** What the menu is called in the bar */
	label: string
	/** The lines of the menu, or a function working them out from the editor as the menu is opened */
	items: EditorMenuEntry[] | ((client: EditorClient) => EditorMenuEntry[])
}

/**
 * A line that does one of the editor's actions (`EDITOR_ACTIONS`): its name, and the key it is on now beside it, as
 * the game left it or the one who uses the editor moved it
 */
function action(id: string, change: Partial<EditorMenuEntry> = {}): EditorMenuEntry {
	if (!EDITOR_ACTIONS.some((each) => each.id === id)) throw new Error(`The editor has no action "${id}"`)
	return { id, action: id, ...change }
}

const MAP_SIZES = [64, 96, 128, 192, 256]

/** The ways the map can be kept fair, by what each is called: for the menu, and for the bar over the scene */
export const SYMMETRY_NAMES: readonly { symmetry: Symmetry; label: string }[] = SYMMETRY_LABELS

const SIDE_NAMES: Record<DockSide, string> = { left: 'Left', right: 'Right', bottom: 'Bottom' }

const step = (steps: string[]) => (steps.length ? `: ${steps[0]}` : '')

/** The editor's own menus */
export function defaultMenus(): EditorMenu[] {
	return [
		{
			id: 'file',
			label: 'File',
			items: (client) => [
				{
					id: 'new',
					label: 'New map',
					items: (editor: EditorClient) => [
						// its key's: the game's map, else one of 128 × 128 (as its line below)
						...(editor.startMap ? [action('new-map', { label: "The game's map to start from" })] : []),
						...MAP_SIZES.map((size, index) => ({
							id: `new-${size}`,
							label: `${size} × ${size}`,
							separator: index === 0 && !!editor.startMap,
							...(size === 128 && !editor.startMap && { id: 'new-map', action: 'new-map' }),
							run: (client: EditorClient) => {
								void client.mayDiscard().then((may) => may && client.open(client.newMap(size), undefined))
							}
						})),
						// the game's templates, beside the sizes: each a new map made of it
						...editor.templates.names().map((name, index) => ({
							id: `new-template-${name}`,
							label: `From the template ${name}`,
							separator: index === 0,
							run: (client: EditorClient) => void client.templates.open(name)
						}))
					]
				},
				action('new-generated', { hidden: (editor) => !editor.generator }),
				action('open-map'),
				{
					id: 'recent',
					label: 'Open Recent',
					items: (editor: EditorClient) => {
						const maps = editor.recent.list()
						return [
							action('reopen-map', { label: 'The map before this one', disabled: (client) => !client.recent.previous() }),
							...maps.map((entry, index): EditorMenuEntry => ({
								id: `recent-${index}`,
								label: entry.file && entry.file !== entry.name ? `${entry.name} · ${entry.file}` : entry.name,
								separator: index === 0,
								checked: (client) => client.recent.isOpen(entry),
								run: (client) => void client.recent.open(entry)
							})),
							action('clear-recent', { separator: true, label: 'Clear the list', disabled: () => !maps.length })
						]
					}
				},
				action('pin-map', { hidden: (editor) => editor.tabs.keepsOpen }),
				action('save', { label: (editor) => (editor.project.has() ? 'Save to the project' : 'Save in this browser') }),
				action('save-template', { label: 'Save as a template…' }),
				action('open-versions', { label: 'Versions of this map' }),
				action('export', { separator: true }),
				action('import'),
				action('assets', { separator: true, label: 'Assets…' }),
				action('import-files'),
				action('settings', { separator: true }),
				action('storage'),
				...(client.shell.leave
					? [
							{
								id: 'leave',
								label: client.shell.leave.label,
								separator: true,
								run: (editor: EditorClient) => {
									void editor.mayDiscard().then((may) => may && editor.shell.leave?.run())
								}
							}
						]
					: [])
			]
		},
		{
			id: 'edit',
			label: 'Edit',
			items: [
				action('undo', { label: (client) => `Undo${step(client.doc.steps.undo)}`, disabled: (client) => !client.doc.canUndo }),
				action('redo', { label: (client) => `Redo${step(client.doc.steps.redo)}`, disabled: (client) => !client.doc.canRedo }),
				action('open-history', { label: 'History' }),
				action('cut', { separator: true }),
				action('copy'),
				action('paste'),
				action('copy-values', { label: 'Copy values' }),
				action('paste-values', { label: 'Paste values' }),
				action('duplicate'),
				action('delete'),
				action('pin-inspector', { label: (client) => (client.pin.on ? 'Unpin the Inspector' : 'Pin the Inspector') }),
				action('select-all', { separator: true }),
				action('select.invert', { label: 'Invert the selection' }),
				{
					id: 'selection-sets',
					label: 'Selections kept',
					items: (client: EditorClient) => {
						const sets = client.selection.keptSets()
						return [
							// each by its name, on its key where it has one: Ctrl+Alt and the key keeps another there
							...sets.map((set, at) =>
								set.key !== undefined
									? action(`selection.select.${set.key}`, { label: set.name })
									: { id: `selection-set-${at}`, label: set.name, run: (client: EditorClient) => void client.selection.selectSet(set.name) }
							),
							...(sets.length
								? []
								: [
										{
											id: 'selection-sets-none',
											label: `None: ${client.keys.key('selection.keep.1') || 'Ctrl + Alt + 1'} to 9 keeps one`,
											disabled: () => true
										}
									])
						]
					}
				},
				action('group', { separator: true }),
				action('ungroup'),
				action('isolate', { separator: true, label: (client) => (client.isolating ? 'Show everything again' : 'Isolate what is selected') }),
				action('hide-selection'),
				action('lock-selection'),
				action('show-all'),
				{
					id: 'arrange',
					label: 'Arrange what is selected',
					separator: true,
					items: [
						action('align-x'),
						action('align-z'),
						action('spread-x'),
						action('spread-z'),
						action('spread-line', { separator: true }),
						action('spread-circle'),
						action('face-toward', { separator: true }),
						action('face-away'),
						action('face-along'),
						action('snap-ground', { separator: true }),
						action('mirror-selection'),
						action('flip-selection', { label: 'Flip in place' }),
						action('randomise')
					]
				}
			]
		},
		{
			id: 'view',
			label: 'View',
			items: [
				...VIEW_OVERLAYS.map((item) =>
					action(`overlay-${item.overlay}`, { label: item.label, checked: (client) => client.overlays.has(item.overlay) })
				),
				{
					id: 'debug-view',
					label: 'Debug view',
					items: DEBUG_VIEWS.map((item) =>
						action(`debug-view-${item.kind}`, { label: item.label, checked: (client) => client.debugViewShown === item.kind })
					)
				},
				action('frame', { separator: true, label: 'Look at what is selected' }),
				action('close-look'),
				action('top-view'),
				action('slant-view'),
				{
					id: 'look-from',
					label: 'Look from',
					items: [
						action('view-from-south', { label: 'The south' }),
						action('view-from-east', { label: 'The east' }),
						action('view-from-north', { label: 'The north' }),
						action('view-from-west', { label: 'The west' })
					]
				},
				action('ortho-view', { checked: (client) => client.framing.isOrtho() }),
				action('reset-view'),
				action('save-view'),
				action('view-picture'),
				{
					id: 'kept-views',
					label: 'Views kept on keys',
					items: (client: EditorClient) => {
						const keys = client.framing.keptViews()
						return [
							// each by its key: the key goes back to it, Ctrl and the key keeps another there
							...keys.map((key) => action(`view.go.${key}`, { label: `The view on ${key}` })),
							...(keys.length
								? []
								: [{ id: 'kept-views-none', label: `None: ${client.keys.key('view.keep.1') || 'Ctrl + 1'} to 9 keeps one`, disabled: () => true }]),
							action('forget-views', { separator: true, disabled: () => !keys.length })
						]
					}
				},
				action('panels', { separator: true, label: 'The scene alone', checked: (client) => client.panelsHidden }),
				action('full-screen', { label: 'Full screen', checked: (client) => client.fullScreen }),
				action('minimap', { label: 'Minimap', checked: (client) => client.prefs.minimap }),
				action('minimap-corner', { label: (client) => (client.prefs.minimapCorner === 'left' ? 'Minimap at the right' : 'Minimap at the left') }),
				action('view-cube', { label: 'View cube', checked: (client) => client.prefs.viewCube }),
				action('hover-outline', { label: 'Outline what the pointer is over', checked: (client) => client.prefs.hoverOutline }),
				action('selection-outline', { label: 'Outline what is selected', checked: (client) => client.prefs.selectionOutline }),
				action('animate-units', { label: 'Animate units', checked: (client) => client.prefs.animateUnits }),
				action('merge-scenery', { label: 'Merge scenery', checked: (client) => client.prefs.mergeScenery }),
				action('full-detail', { label: 'Full detail', checked: (client) => client.prefs.fullDetail }),
				action('open-statistics', { separator: true, label: 'Statistics' })
			]
		},
		{
			id: 'map',
			label: 'Map',
			items: [
				action('open-map-settings', { label: 'Players and settings' }),
				action('open-look', { label: 'The look of the map' }),
				action('open-problems', { label: (client) => (client.problems.length ? `Problems (${client.problems.length})` : 'Problems: none') }),
				action('regenerate', {
					label: (client) => `Regenerate: seed ${(client.map.generated?.seed ?? 0) + 1}`,
					hidden: (client) => !client.generator || !client.map.generated
				}),
				{
					id: 'checks',
					label: "The game's checks ↗",
					hidden: (client) => !client.project.has(),
					run: (client) => client.openDefinition('', 'check')
				},
				{
					id: 'symmetry',
					label: 'Symmetry',
					separator: true,
					items: SYMMETRY_LABELS.map((item) => ({
						id: `symmetry-${item.symmetry}`,
						label: item.label,
						checked: (client: EditorClient) => client.symmetry === item.symmetry,
						run: (client: EditorClient) => {
							client.symmetry = item.symmetry
							client.changes.mark('tool')
						}
					}))
				}
			]
		},
		{
			id: 'play',
			label: 'Play',
			items: (client) => [
				action('play-here', {
					label: (editor) => (editor.playState === 'stopped' ? 'Play here, from where the view is' : 'Stop: back to the map'),
					hidden: (editor) => !editor.shell.playHere
				}),
				action('pause-play', {
					label: (editor) => (editor.playState === 'paused' ? 'Go on' : 'Pause'),
					hidden: (editor) => !editor.shell.playHere,
					disabled: (editor) => editor.playState !== 'running' && editor.playState !== 'paused'
				}),
				action('step-play', {
					label: 'Step a tick',
					hidden: (editor) => !editor.shell.playHere,
					disabled: (editor) => editor.playState !== 'running' && editor.playState !== 'paused'
				}),
				action('play.show-map', {
					label: 'Edit the map while it plays',
					hidden: (editor) => !editor.shell.playHere,
					disabled: (editor) => !editor.played,
					checked: (editor) => editor.plays.mapShown
				}),
				{
					id: 'play-push',
					label: 'Push map edits into the game',
					hidden: (editor) => !editor.shell.playHere,
					checked: (editor) => editor.plays.pushingEdits,
					run: (editor) => ((editor.plays.pushingEdits = !editor.plays.pushingEdits), editor.changes.mark('play'))
				},
				{
					id: 'play-as',
					label: 'Play here as',
					hidden: (editor) => !editor.shell.playHere,
					items: [
						{
							id: 'play-as-game',
							label: 'As the game says',
							checked: (editor: EditorClient) => editor.playAs === undefined,
							run: (editor: EditorClient) => ((editor.playAs = undefined), editor.changes.mark('play'))
						},
						...client.map.players.map((player) => ({
							id: `play-as-${player.id}`,
							label: player.name,
							checked: (editor: EditorClient) => editor.playAs === player.id,
							run: (editor: EditorClient) => ((editor.playAs = player.id), editor.changes.mark('play'))
						}))
					]
				},
				{
					id: 'play-revealed',
					label: 'Everything seen, no fog',
					hidden: (editor) => !editor.shell.playHere,
					checked: (editor) => editor.playRevealed,
					run: (editor) => ((editor.playRevealed = !editor.playRevealed), editor.changes.mark('play'))
				},
				{
					// the cheats of the game played here, on their keys: the Cheats panel's (EQ1)
					id: 'play-cheats',
					label: 'Cheats',
					hidden: (editor) => !editor.shell.playHere,
					disabled: (editor) => editor.playState === 'stopped',
					items: EDITOR_ACTIONS.filter((each) => each.id.startsWith('play.cheat.')).map((each) => action(each.id))
				},
				// the test points of the map, and Play to (EQ2)
				action('play.test-point', {
					label: 'Save a test point',
					separator: true,
					hidden: (editor) => !editor.shell.playHere,
					disabled: (editor) => !editor.world
				}),
				{
					id: 'play-from',
					label: 'Play from',
					hidden: (editor) => !editor.shell.playHere,
					disabled: (editor) => editor.plays.testPoints().length === 0,
					items: (editor) =>
						editor.plays
							.testPoints()
							.map((name) => ({ id: `play-from-${name}`, label: name, run: (client: EditorClient) => void client.plays.playFrom(name) }))
				},
				action('play.to', { label: 'Play to…', hidden: (editor) => !editor.shell.playHere, disabled: (editor) => !editor.world }),
				{
					// the replays of what was played here, kept with the map (EQ11), the newest first
					id: 'play-replays',
					label: 'Replays',
					hidden: (editor) => !editor.shell.playHere,
					disabled: (editor) => editor.plays.replays().length === 0,
					items: (editor) =>
						editor.plays.replays().map((name) => ({
							id: `play-replay-${name}`,
							label: name,
							checked: (client: EditorClient) => client.plays.watching === name,
							run: (client: EditorClient) => void client.plays.watchReplay(name)
						}))
				},
				action('play', { separator: true, hidden: (editor) => !editor.canPlay }),
				action('sandbox', { hidden: (editor) => !editor.canSandbox })
			]
		},
		{
			id: 'window',
			label: 'Window',
			items: (client) => {
				const dock = client.dock
				if (!dock) return []
				const panels = dock.all().filter((panel) => panelFits(panel, client))
				return [
					...(['left', 'right', 'bottom'] as const).flatMap((side) =>
						panels
							.filter((panel) => dock.sideOf(panel.id) === side)
							.map((panel, index): EditorMenuEntry => ({
								id: `panel-${panel.id}`,
								// the panel's action: the line says the key it is on now, and does it
								action: client.panels.actionsOf(panel.id).toggle,
								label: dock.panel(panel.id)?.title() ?? panelName(panel),
								icon: panel.icon,
								separator: index === 0 && side !== 'left',
								checked: () => dock.stateOf(panel.id) !== 'closed'
							}))
					),
					action('content-drawer', { separator: true, label: 'The content drawer' }),
					{
						id: 'layouts',
						label: 'Layouts',

						items: () => [
							...dock.layouts.list().map((layout, index, all): EditorMenuEntry => ({
								id: `layout-${layout.id}`,
								label: layout.name,
								separator: layout.own && !all[index - 1]?.own,
								run: () => dock.layouts.use(layout.id)
							})),
							{
								id: 'layout-save',
								label: 'Keep this layout as…',
								separator: true,
								run: (editor) => (editor.shell.openDialog('layout'), editor.changes.mark('dialog'))
							},
							...(dock.layouts.list().some((layout) => layout.own)
								? [
										{
											id: 'layout-remove',
											label: 'Forget a layout',
											items: dock.layouts
												.list()
												.filter((layout) => layout.own)
												.map((layout) => ({ id: `layout-remove-${layout.id}`, label: layout.name, run: () => dock.layouts.remove(layout.id) }))
										}
									]
								: [])
						]
					},
					action('reset-layout', { label: 'Reset the layout' }),
					{
						id: 'move',
						label: 'Move a panel to',
						separator: true,
						items: () =>
							panels.map((panel) => ({
								id: `move-${panel.id}`,
								label: panelName(panel),
								items: (['left', 'right', 'bottom'] as const).map((side) => ({
									id: `move-${panel.id}-${side}`,
									label: SIDE_NAMES[side],
									checked: () => dock.sideOf(panel.id) === side,
									run: () => dock.move(panel.id, side)
								}))
							}))
					}
				]
			}
		},
		{
			id: 'help',
			label: 'Help',
			items: [
				action('palette', { label: 'Search everything' }),
				action('commands', { label: 'The commands' }),
				action('shortcuts'),
				action('fly', { label: 'How to move the view' }),
				action('tour', { separator: true }),
				action('guide', { label: 'The guide', hidden: (editor) => !editor.guide }),
				action('panel-docs', { label: 'The docs of this panel', hidden: (editor) => !editor.guide && !editor.options.docs })
			]
		}
	]
}

const listOf = (items: EditorMenu['items'], client: EditorClient): EditorMenuEntry[] => (typeof items === 'function' ? items(client) : items)

/**
 * The menus of an editor: its own, and what a game or code adds to them (`add`, `addMenu`). Read as they are shown,
 * so a line added shows the next time its menu opens
 *
 * @beta
 */
export class EditorMenus {
	private readonly menus: EditorMenu[]
	/** Lines added to a menu, by the menu's id, with the line each goes before (at the end without) */
	private readonly added = new Map<string, { entry: EditorMenuEntry; before?: string }[]>()
	/** Lines a game declared for one of the menus there are, by the menu's id: at its end, read as it is shown */
	private readonly declared = new Map<string, EditorMenu['items'][]>()

	constructor(
		menus: EditorMenu[] = defaultMenus(),
		private readonly changed: () => void = () => {}
	) {
		this.menus = [...menus]
	}

	/** The menus, in the order they are on the bar */
	list(): readonly EditorMenu[] {
		return this.menus
	}

	/** The lines of a menu now: its own, with those added, without those that are left out now */
	items(menu: string, client: EditorClient): EditorMenuEntry[] {
		const found = this.menus.find((each) => each.id === menu)
		if (!found) return []
		const lines = [...listOf(found.items, client)]
		for (const more of this.declared.get(menu) ?? []) {
			const own = listOf(more, client)
			// under a line of their own, the first time
			lines.push(...own.map((line, index) => (index === 0 && lines.length ? { separator: true, ...line } : line)))
		}
		for (const { entry, before } of this.added.get(menu) ?? []) {
			const at = before === undefined ? -1 : lines.findIndex((line) => line.id === before)
			if (at < 0) lines.push(entry)
			else lines.splice(at, 0, entry)
		}
		return lines.filter((line) => !line.hidden?.(client))
	}

	/** Adds a line to a menu, at its end or before another of its lines. Gives back what takes it out again */
	add(menu: string, entry: EditorMenuEntry, options: { before?: string } = {}): () => void {
		const line = { entry, before: options.before }
		this.added.set(menu, [...(this.added.get(menu) ?? []), line])
		this.changed()
		return () => {
			this.added.set(
				menu,
				(this.added.get(menu) ?? []).filter((each) => each !== line)
			)
			this.changed()
		}
	}

	/**
	 * Adds a menu to the bar, before another (before Window when nothing is said: the last two are the editor's own, as
	 * everywhere), or puts it in the place of one with its id. Gives back what takes it out again
	 */
	addMenu(menu: EditorMenu, options: { before?: string } = {}): () => void {
		const same = this.menus.findIndex((each) => each.id === menu.id)
		const before = this.menus.findIndex((each) => each.id === (options.before ?? 'window'))
		if (same >= 0) this.menus.splice(same, 1, menu)
		else if (before >= 0) this.menus.splice(before, 0, menu)
		else this.menus.push(menu)
		this.changed()
		return () => this.remove(menu.id)
	}

	/**
	 * A menu as a game declares it (`EditorOptions.menus`): a new one on the bar, before Window; or, with the id of one
	 * there is (`file`, `map`…), its lines at the end of that one. To put a menu in the place of one of the editor's,
	 * `addMenu`. Gives back what takes it out again
	 */
	declare(menu: EditorMenu): () => void {
		if (!this.menus.some((each) => each.id === menu.id)) return this.addMenu(menu)
		const items = menu.items
		this.declared.set(menu.id, [...(this.declared.get(menu.id) ?? []), items])
		this.changed()
		return () => {
			this.declared.set(
				menu.id,
				(this.declared.get(menu.id) ?? []).filter((each) => each !== items)
			)
			this.changed()
		}
	}

	/** Takes a menu off the bar */
	remove(menu: string): void {
		const at = this.menus.findIndex((each) => each.id === menu)
		if (at < 0) return
		this.menus.splice(at, 1)
		this.changed()
	}
}

/** The lines of a menu under a line, now, without those left out */
export const entriesOf = (entry: Pick<EditorMenuEntry, 'items'>, client: EditorClient): EditorMenuEntry[] =>
	(typeof entry.items === 'function' ? entry.items(client) : (entry.items ?? [])).filter((line) => !line.hidden?.(client))

/** What a line says now: its own words, or what its action is called */
export const labelOf = (entry: EditorMenuEntry, client: EditorClient): string =>
	(typeof entry.label === 'function' ? entry.label(client) : entry.label) ?? (entry.action && client.keys.def(entry.action)?.label) ?? entry.id

/** The key beside a line now: its own, or the one its action is on. None for a line without, or whose action is on no key */
export const keysOf = (entry: Pick<EditorMenuEntry, 'keys' | 'action'>, client: EditorClient): string | undefined =>
	(typeof entry.keys === 'function' ? entry.keys(client) : entry.keys) ?? ((entry.action && client.keys.key(entry.action)) || undefined)

/** Whether a line does something: itself, or by its action */
export const doesSomething = (entry: Pick<EditorMenuEntry, 'run' | 'action'>): boolean => !!entry.run || !!entry.action

/** Does what a line does: its own, or its action, as that action's key would */
export const doEntry = (entry: Pick<EditorMenuEntry, 'run' | 'action'>, client: EditorClient): void | Promise<void> =>
	entry.run ? entry.run(client) : entry.action ? void client.keys.press(entry.action) : undefined
