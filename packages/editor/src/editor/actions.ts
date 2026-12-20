import type { ActionDef, DebugCheat, GameClient } from '@v12-engine/client'
import { withGameActions } from '@v12-engine/client/common'
import { DEBUG_VIEWS } from '@v12-engine/client/lite-views'
import { CAMERA_ACTIONS } from '@v12-engine/client/common'
import type { EditorChangeKind } from './changes'
import { armSpawn, cheat, giveCheatItem, nextSpeed, playCheats, TEST_POINTS_FOLD } from './cheats'
import type { EditorClient } from './EditorClient'
import type { MapKindDef } from './kinds'
import type { DockSide } from './layout'
import { type EditorPanelDef, panelName } from './panels'
import type { EditorOptions } from './options'
import { BRUSH_GROUPS, TOOL_KEYS } from './toolNames'
import type { GameToolDef, GizmoMode } from './tools'
import { pickUnderBrush, sizeBrush, strengthenBrush } from './tools/brush'
import { turnPoint } from './tools/markers'
import { NUDGE_STEPS, nudgeWay, resizeSelection, SCALE_STEP, TURN_STEP } from './tools/select'
import { VIEW_OVERLAYS } from './viewOverlays'

/*
 * What the editor does, by name, with the keys it comes with (S33): one table, on the module the game's own keys are
 * on (`client/actions.ts`). The keys' listener asks it, the menus and the tools' tooltips show its keys, the search
 * finds it, and the list of every key is made from it: no key is said in a second place. The one who uses the editor
 * puts an action on other keys (`editor.keys`, the list of every key), and a game adds its own, declared
 * (`EditorOptions.actions`, a tool's `key` and `actions`) or in code (`editor.keys.define`).
 */

/**
 * Something the editor does, by name: an action (`ActionDef`) that is handed the editor. `run` gives false when it is
 * not its to do now (another tool is picked, nothing is selected): the next action on the same key is asked
 *
 * @beta
 */
export type EditorAction = ActionDef<EditorClient>

/**
 * The headings the editor's actions are listed under, as the list of every key has them
 *
 * @internal
 */
export const ACTION_HEADINGS = {
	map: 'The map',
	view: 'The view',
	selection: 'What is selected',
	shown: 'What is shown',
	/** The cheats of a game played here (`play.cheat.*`): heard over the game alone */
	cheats: 'Cheats, in Play here',
	/** The handles, the keys that pick a tool, and what a tool's own keys do: asked after the picked tool had the key (`Tool.key`) */
	tools: 'Tools'
} as const

/**
 * When an action of the editor counts, where that is not whenever a key is the editor's (`ActionDef.when`), with the
 * words the list of every key says it in. `always`, `typing` and `play` are what the keys' listener reads: an action
 * counts while something is typed in a field of the editor only with the first two, and over a game played here only
 * with `always` or `play` (that one then alone: the cheats). The rest say which tool an action is for: its `run`
 * gives false with another picked
 *
 * @internal
 */
export const EDITOR_WHEN: Readonly<Record<string, string>> = {
	always: 'also while typing, and over a game played here',
	typing: 'also while typing',
	play: 'while the map is played here, over the game',
	select: 'with something selected',
	brush: 'with a brush',
	point: 'with the point tool',
	place: 'putting things down',
	cinematic: 'with the keyboard in the Cinematic panel',
	animation: 'with the keyboard in the Animation panel'
}

/**
 * What the editor says of one of its own panels, with no screen (`EDITOR_PANELS`): what draws it is the editor's own
 * extension's (`EDITOR_EXTENSION`, a component by the panel's id)
 *
 * @beta
 */
export interface EditorPanelInfo {
	/** The panel's id, the key it is opened and kept by */
	id: string
	/** The title shown on the panel's tab */
	title: string
	/** The icon shown for the panel in menus and on its tab */
	icon: string
	/** The side of the editor the panel docks to when nothing is kept for it */
	side: DockSide
	/** The name of its action where it is not the panel's id */
	action?: string
	/** What it is for, under its help button */
	help?: string
	/** The page of the docs about it */
	docs?: string
	/** How big it is docked, and how small it may be made, in pixels */
	size?: number
	/** The smallest size the panel may be made when docked, in pixels */
	minSize?: number
	/** What is typed in ⌘K before words to search only what it finds (`c intro`) */
	prefix?: string
	/** Only while the map is played here (`EditorPanelDef.when`): the Cheats */
	when?: 'play'
}

/**
 * The editor's own panels, by what each is called in a layout and in code (`editor.dock.open('inspector')`), with all
 * the editor says of each: its title, icon and rail, its help and docs, its size. The one place of what they are; what
 * draws each is the editor's own extension's (`EDITOR_EXTENSION`), by id
 *
 * @beta
 */
export const EDITOR_PANELS: readonly EditorPanelInfo[] = [
	{
		id: 'hierarchy',
		title: 'Hierarchy',
		icon: 'hierarchy',
		side: 'left',
		help: 'Everything on the map by kind, and the groups things are put in. Select many (Ctrl, Shift), hide or lock a thing with the eye and the lock on its row, isolate the selection (Shift+I), rename in place (F2), group (Ctrl+G).',
		docs: 'editor/getting-around#hide-lock-group-and-isolate'
	},
	{
		id: 'place',
		title: 'Place',
		icon: 'place',
		side: 'left',
		help: 'What goes on the map: unit types by group, creep camps, scenery and prefabs. Pick one and click the map, or drag it in; [ and ] turn it.',
		docs: 'editor/placing'
	},
	{
		id: 'terrain',
		title: 'Terrain',
		icon: 'terrain',
		side: 'left',
		help: 'The ground: raised, lowered, smoothed, terraced, painted, watered, with cliffs and ramps; brushes of every size, Shift for the opposite.',
		docs: 'editor/terrain'
	},
	{
		id: 'markers',
		title: 'Markers',
		icon: 'markers',
		side: 'left',
		help: 'What the rules and the view find by name: regions, points, paths, lights, effects and sounds, each put down with its tool.',
		docs: 'editor/placing#mark-regions-points-and-paths'
	},
	{
		id: 'project',
		title: 'Project',
		icon: 'project',
		side: 'left',
		help: 'The game as a whole: the scenes of its app, its maps with their pictures, sizes and players, its cinematics and campaign; the project’s name, version, scripts, servers, layers, Node and desktop app, and what its code imports of the library. Each opens here, in the game, or in the code editor.',
		docs: 'editor/files#browse-the-project-and-its-code'
	},
	{
		id: 'code',
		title: 'Code',
		icon: 'code',
		side: 'left',
		help: 'The game’s code and data files, read only: the files of its folder, the definitions found in them (an id, a define call), a search through the names and through the file shown, and a button that opens the file in the code editor. The editor does not write code.',
		docs: 'editor/files#browse-the-project-and-its-code'
	},
	{
		id: 'run',
		title: 'Run',
		icon: 'run',
		side: 'left',
		help: 'The project run from here: the scripts it lets the editor run, started and stopped by the dev server, with their last lines (and all of them in the Console); the web game opened in a tab at a scene and a map, watched (alive, scene, frames a second) and closed from here.',
		docs: 'editor/play#run-the-project-s-scripts'
	},
	{
		id: 'inspector',
		title: 'Inspector',
		icon: 'inspector',
		side: 'right',
		help: 'What is selected: where it stands, whose it is, what it starts as, the game’s fields, its data and its look; a model looked into part by part.',
		docs: 'editor/getting-around#edit-many-things-at-once'
	},
	{
		id: 'look',
		title: 'Look',
		icon: 'look',
		side: 'right',
		help: 'How the map looks: the sky, the light by day and night, mist, water, weather, the ground’s borders, detail by distance, the picture.',
		docs: 'editor/look'
	},
	{
		id: 'map',
		title: 'Map settings',
		icon: 'map',
		side: 'right',
		action: 'map-settings',
		help: 'The map itself: its name and size, players and forces, random groups and item tables, what the game asks of a map.',
		docs: 'editor/missions#set-up-players-and-teams'
	},
	{
		id: 'data',
		title: 'Data',
		icon: 'data',
		side: 'right',
		help: 'The game’s definitions with the fields it lets be changed: tried at once in a game played here, kept in data.json.',
		docs: 'editor/data'
	},
	{
		id: 'objectives',
		title: 'Objectives',
		icon: 'objectives',
		side: 'right',
		help: 'What the map sets its players to do: each with its id, its words (a message key, or the words themselves) and more about it, whether the mission needs it, and whether it is given at the start or by a rule; dragged to another order, and shown as the quest log draws them. Kept with the map, given by the game’s map objectives pack.',
		docs: 'editor/missions#give-players-objectives'
	},
	{
		id: 'rules',
		title: 'Rules',
		icon: 'rules',
		side: 'right',
		help: 'What the mission does as the game goes, without code: each rule a condition of the computer players’ language (units in a region, an objective done, a word told, time gone by) and what it does when it turns true (give an objective, say a line, play a cinematic, spawn a prefab, tell a computer, set a relation, start a timer, win, lose). Kept with the map, run by the game’s mission rules pack.',
		docs: 'editor/missions#make-mission-rules-without-code'
	},
	{
		id: 'sounds',
		title: 'Sounds',
		icon: 'sounds',
		side: 'right',
		help: 'Every sound there is, and how each is played wherever it is played from: its volume, how much higher or lower each time, how far it is heard and past where it is not started, its bus; played as it is set (Space). Written to sounds.json, laid over the game’s code.',
		docs: 'editor/look#add-sounds-and-music-to-the-map'
	},
	{
		id: 'campaign',
		title: 'Campaign',
		icon: 'campaign',
		side: 'right',
		help: 'The game’s campaign: its chapters, and its missions in the order they are played, each with its map (opened in a tab of its own), its picture, its briefing, its loading screen, its debrief and a difficulty of its own. Written to campaign.json, which defineCampaign reads; what is code (a mission’s start, carry, next) stays in the code.',
		docs: 'editor/missions#build-the-campaign'
	},
	{
		id: 'statistics',
		title: 'Statistics',
		icon: 'statistics',
		side: 'right',
		help: 'What is on the map, counted: each player’s units, buildings and supply, the mines and trees at each start, how much of the ground is walked and built on, the triangles drawn against what each quality may draw. A click on a count selects what it counts.',
		docs: 'editor/debug#count-what-is-on-the-map'
	},
	{
		id: 'fx',
		title: 'Effects',
		icon: 'fx',
		side: 'right',
		help: 'Effects, the game’s and the ready-made ones: their parts and knobs tuned on a stage, written to fx.json, played on the map.',
		docs: 'editor/look#tune-effects-unit-plates-floating-words-and-pings'
	},
	{
		id: 'material',
		title: 'Material',
		icon: 'material',
		side: 'right',
		help: 'A unit type’s model, its materials picked by name or by a mesh drawn with them: their colour, what shines, their pictures, metal and roughness. Written to looks.json, drawn at once.',
		docs: 'editor/look#materials'
	},
	{
		id: 'unitHud',
		title: 'Unit HUD',
		icon: 'unitHud',
		side: 'right',
		help: 'The plates over units, by type and for all: widgets in a tree, drawn live over the model as hurt, mana, level, buffs and who looks are set; when each plate shows, from how far, for whom; written to hud.json.',
		docs: 'editor/look#tune-effects-unit-plates-floating-words-and-pings'
	},
	{
		id: 'floats',
		title: 'Words',
		icon: 'floats',
		side: 'right',
		help: 'The floating words: damage, healing, experience, a level, the game’s own; their font, colour, motions and merging tuned over a unit hit on a stage; written to floats.json.',
		docs: 'editor/look#tune-effects-unit-plates-floating-words-and-pings'
	},
	{
		id: 'content',
		title: 'Content',
		icon: 'content',
		side: 'bottom',
		help: 'Everything that goes on the map as pictures: unit types, scenery, prefabs, the game’s kinds, cinematics. Click one then the map, or drag it in; a right click has the rest.',
		docs: 'editor/placing'
	},
	{
		id: 'assets',
		title: 'Assets',
		icon: 'assets',
		side: 'bottom',
		help: 'Every file: the map’s own, the game’s folder, the shared ones and the package’s, by place and folder; where each is used, its tags and credit; files dropped here are taken in.',
		docs: 'editor/files#bring-in-models-sounds-and-pictures',
		size: 340,
		minSize: 220
	},
	{
		id: 'languages',
		title: 'Languages',
		icon: 'languages',
		side: 'bottom',
		help: 'The game’s words in each of its languages: every key there is to say (the client’s, the engine’s, the game’s, its maps’, its campaign’s, its cinematics’) and every name of what it defines, a row each with its source and a column a language; what was translated from a source that changed since is marked stale. Written to languages/<id>.json; out to CSV and back in.',
		docs: 'editor/missions#translate-the-game-s-words',
		size: 320,
		minSize: 180
	},
	{
		id: 'problems',
		title: 'Problems',
		icon: 'problems',
		side: 'bottom',
		help: 'What is wrong with the map, as the editor and the game check it: a click goes to it; an error keeps the map from being played.',
		docs: 'editor/debug#fix-the-map-s-problems'
	},
	{
		id: 'history',
		title: 'History',
		icon: 'history',
		side: 'bottom',
		help: 'Every step taken on the map, to go back to and forward again.',
		docs: 'editor/getting-around'
	},
	{
		id: 'versions',
		title: 'Versions',
		icon: 'versions',
		side: 'bottom',
		help: 'The map as it was at each of its last 20 saves, kept in this browser: what changed since each, in words, and one taken back as a change to save.',
		docs: 'editor/files#get-back-unsaved-or-earlier-work'
	},
	{
		id: 'cinematic',
		title: 'Cinematic',
		icon: 'cinematic',
		side: 'bottom',
		help: 'The game’s cinematics: lanes of keys and clips on a clock, camera shots, dialog, the screen; previewed here, played in the game by id.',
		docs: 'editor/cinematics',
		size: 300,
		minSize: 160,
		prefix: 'c'
	},
	{
		id: 'animation',
		title: 'Animation',
		icon: 'animation',
		side: 'bottom',
		help: 'A model’s clips as keys on a timeline, previewed on any unit type or model on a stage of its own: keys moved, eased, posed with the gizmo; the clip trimmed, retimed, looped and marked (hit, foot, fx); the clips written beside the model, what the look says of them into looks.json.',
		docs: 'editor/animation',
		size: 340,
		minSize: 180
	},
	{
		id: 'cheats',
		title: 'Cheats',
		icon: 'cheats',
		side: 'right',
		when: 'play',
		help: 'The game’s debug tools while the map is played here: test points saved into the map’s files and played from, Play to a time, an objective or a wave; the fog lifted, invulnerable, resources, the time of day, the speed, units spawned, an item or a level for what is selected, won or lost. Each on a key (Alt+Shift and a letter), through the simulation.',
		docs: 'editor/play#use-cheats'
	},
	{
		id: 'console',
		title: 'Console',
		icon: 'console',
		side: 'bottom',
		help: 'What the editor and the game say: errors, warnings and logs, and a line to run commands.',
		docs: 'editor/debug#read-the-console'
	},
	{
		id: 'metrics',
		title: 'Metrics',
		icon: 'metrics',
		side: 'bottom',
		help: 'What the frame costs: draws, triangles, units and what is at which level of detail.',
		docs: 'editor/debug#see-what-a-frame-costs'
	}
]

const { map: MAP, view: VIEW, selection: SELECTION, shown: SHOWN, tools: TOOLS, cheats: CHEATS } = ACTION_HEADINGS

/** A cheat of Play here, on Alt+Shift and a key: false while nothing is played here that may use them, the key not its */
const cheatAction = (
	id: string,
	label: string,
	key: string,
	run: (game: GameClient, client: EditorClient) => void,
	more: Partial<EditorAction> = {}
): EditorAction => ({
	id: `play.cheat.${id}`,
	label,
	group: CHEATS,
	default: [`Alt+Shift+${key}`],
	when: 'play',
	run: (client) => cheat(client, (game) => run(game, client)),
	...more
})

/** A switch of the cheats turned the other way */
const flip = (game: GameClient, which: DebugCheat) => game.debugTools.cheat(which, !game.debugTools.cheating(which))

/** What an action changed, said: the panels that follow it read it again */
const done = (client: EditorClient, ...kinds: EditorChangeKind[]) => client.changes.mark(...kinds)

const apple = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform ?? '')

/** A key with Ctrl, and with ⌘ for a keyboard that has it: the platform's own first, which is the one shown beside a menu's line */
const command = (key: string): string[] => (apple ? [`Meta+${key}`, `Ctrl+${key}`] : [`Ctrl+${key}`, `Meta+${key}`])

/**
 * The actions of a panel, the editor's own or a game's: `open-<name>`, which opens it (or brings it to the front), and
 * `toggle-<name>`, on its key (`EditorPanelDef.key`), which opens and closes it as its icon does
 */
export function panelActions(panel: EditorPanelDef, name = panel.id): EditorAction[] {
	const title = panelName(panel)
	return [
		{
			id: `open-${name}`,
			label: `Open ${title}`,
			words: 'panel window show',
			group: SHOWN,
			default: [],
			run: (client) => client.panels.open(panel.id)
		},
		{
			id: `toggle-${name}`,
			label: `Open or close ${title}`,
			words: 'panel window show hide',
			group: SHOWN,
			default: panel.key === undefined ? [] : [panel.key],
			run: (client) => (client.dock ? client.dock.toggle(panel.id) : client.panels.open(panel.id))
		}
	]
}

/** The handles of the strip of tools, by the id each has there, with the key it comes with */
const HANDLE_ACTIONS: { id: string; mode: GizmoMode; key: string; label: string }[] = [
	{ id: 'select', mode: 'none', key: 'KeyQ', label: 'Select, with no handles' },
	{ id: 'move', mode: 'move', key: 'KeyW', label: 'Handles to move what is selected' },
	{ id: 'turn', mode: 'turn', key: 'KeyE', label: 'Handles to turn it' },
	{ id: 'resize', mode: 'size', key: 'KeyR', label: 'Handles to resize it' }
]

/** What each tool or family of the strip that has a key (`TOOL_KEYS`) is called */
const STRIP_NAMES: Record<string, string> = {
	...Object.fromEntries(BRUSH_GROUPS.map((group) => [`family.${group.name.toLowerCase()}`, `${group.name} brushes`])),
	'family.paint': 'Paint brushes',
	'family.regions': 'Regions',
	point: 'Point',
	path: 'Path',
	measure: 'Measure'
}

/** Turns what is about to be put down, or what the next thing put down faces */
export function turnPutDown(client: Pick<EditorClient, 'tool' | 'changes'>, turn: number): void {
	client.tool.facing = (client.tool.facing + turn + Math.PI * 2) % (Math.PI * 2)
	client.changes.mark('tool')
}

/**
 * Everything the editor does that has a name: undo, save, copy, what is shown, the view, the tools' keys. In the order
 * they are asked: where two are on one key, the first whose `run` does not give false has it
 *
 * @beta
 */
export const EDITOR_ACTIONS: readonly EditorAction[] = [
	// ---- the map
	{ id: 'undo', label: 'Undo', group: MAP, default: command('KeyZ'), repeat: true, run: (client) => client.undo() },
	{ id: 'redo', label: 'Redo', group: MAP, default: [...command('Shift+KeyZ'), ...command('KeyY')], repeat: true, run: (client) => client.redo() },
	{ id: 'save', label: 'Save the map', group: MAP, default: command('KeyS'), run: (client) => void client.save() },
	{
		// (on Export's key, over a game played here alone: asked first)
		id: 'play.test-point',
		label: 'Save a test point: the game played here as it stands, into the map’s files',
		words: 'save state checkpoint test play from',
		group: MAP,
		default: command('Shift+KeyS'),
		when: 'play',
		run: (client) => (client.played ? void client.plays.saveTestPoint() : false)
	},
	{ id: 'export', label: 'Export the map to a file', group: MAP, default: command('Shift+KeyS'), run: (client) => client.mapFiles.exportFile() },
	{ id: 'import', label: 'Import a map from a file…', group: MAP, default: command('Shift+KeyO'), run: (client) => client.shell.pickFile() },
	{
		id: 'open-map',
		label: 'Open a map…',
		group: MAP,
		default: command('KeyO'),
		run: (client) => (client.shell.openDialog('open'), done(client, 'dialog'))
	},
	{
		// (not Ctrl+N: the browser's, a page is not told of it)
		id: 'new-map',
		label: "New map: the game's to start from, else one of 128 × 128",
		words: 'blank empty create fresh',
		group: MAP,
		default: ['Alt+KeyN'],
		run: (client) => void client.mayDiscard().then((may) => may && client.open(client.startMap ? client.firstMap() : client.newMap(128), undefined))
	},
	{
		// (not Ctrl+Shift+T, the browser's: a page is not told of it)
		id: 'reopen-map',
		label: 'Open the map opened before this one',
		words: 'recent last previous back reopen switch',
		group: MAP,
		default: command('Alt+KeyO'),
		run: (client) => void client.recent.openPrevious()
	},
	{
		id: 'clear-recent',
		label: 'Clear the list of maps opened last',
		words: 'recent forget history',
		group: MAP,
		default: [],
		run: (client) => client.recent.clear()
	},
	{
		id: 'pin-map',
		label: 'Pin this map as a tab',
		words: 'tab tabs several maps open keep',
		group: MAP,
		default: [],
		run: (client) => client.tabs.pin()
	},
	{
		id: 'save-template',
		label: 'Save as a template…',
		words: 'template start from keep players look markers new map',
		group: MAP,
		default: [],
		run: (client) => (client.shell.openDialog('template-name'), done(client, 'dialog'))
	},
	{
		id: 'new-generated',
		label: 'New map from a generator…',
		words: 'generate random procedural map seed symmetry',
		group: MAP,
		default: [],
		run: (client) => (client.generator ? (client.shell.openDialog('generate'), done(client, 'dialog')) : false)
	},
	{
		id: 'regenerate',
		label: 'Regenerate the map',
		words: 'generate random another seed',
		group: MAP,
		default: [],
		run: (client) => void client.regenerate()
	},
	{
		id: 'settings',
		label: "The editor's settings…",
		words: 'preferences options graphics quality shadows resolution anti-aliasing smooth edges renderer webgpu performance',
		group: MAP,
		default: command('Comma'),
		run: (client) => (client.shell.openDialog('settings'), done(client, 'dialog'))
	},
	{
		id: 'storage',
		label: 'Storage in this browser…',
		words: 'indexeddb storage quota space full not enough disk cache delete clear data drafts localstorage',
		group: MAP,
		default: [],
		run: (client) => (client.shell.openDialog('storage'), done(client, 'dialog'))
	},
	{ id: 'assets', label: 'Open the assets', group: MAP, default: [], run: (client) => (client.openAssets(), done(client, 'assets')) },
	{
		id: 'import-files',
		label: 'Import files…',
		words: 'assets models glb gltf pictures textures images sounds music mp3 upload add bring',
		group: MAP,
		default: command('KeyI'),
		run: (client) => client.shell.pickAssets()
	},
	{ id: 'play-here', label: 'Play here, or stop', group: MAP, default: command('KeyP'), when: 'always', run: (client) => client.plays.playOrStop() },
	{
		id: 'pause-play',
		label: 'Pause the game played here, or go on',
		group: MAP,
		default: command('Shift+KeyP'),
		when: 'always',
		// (with no game played here, the key is the commands')
		run: (client) => (client.playState === 'stopped' ? false : client.plays.pausePlay())
	},
	{
		id: 'step-play',
		label: 'Step the game played here by a tick',
		group: MAP,
		default: command('Alt+KeyP'),
		when: 'always',
		repeat: true,
		run: (client) => client.plays.stepPlay()
	},
	{
		// the map edited while it plays, what is changed pushed into the game (EQ10)
		id: 'play.show-map',
		label: 'Edit the map while it plays, or back to the game',
		hint: 'The game plays on out of sight; what is placed, moved, taken away and done to the ground goes into it',
		words: 'live edit push hot change while playing map game',
		group: MAP,
		default: command('Shift+KeyE'),
		when: 'always',
		run: (client) => (client.played ? void client.plays.showMap() : false)
	},
	// the cheats of a game played here (EQ1), the Cheats panel's in code: through the simulation, as its debug tools are
	cheatAction('reveal', 'Lift the fog, or bring it back', 'KeyR', (game) => game.debugTools.reveal(!game.debugTools.revealed)),
	cheatAction('invulnerable', 'Invulnerable: yours take no harm, or do again', 'KeyI', (game) => flip(game, 'invulnerable')),
	cheatAction('noCooldowns', 'No cooldowns, or cooldowns again', 'KeyC', (game) => flip(game, 'noCooldowns')),
	cheatAction('noManaCosts', 'No mana costs, or mana costs again', 'KeyM', (game) => flip(game, 'noManaCosts')),
	cheatAction('resources', 'Give resources, as much as the Cheats panel says', 'KeyG', (game, client) =>
		game.debugTools.giveResources(playCheats(client).get().resources)
	),
	cheatAction('experience', 'Give the heroes experience, as much as the Cheats panel says', 'KeyH', (game, client) =>
		game.debugTools.giveExperience(playCheats(client).get().experience)
	),
	cheatAction('later', 'An hour later in the day', 'KeyT', (game) => game.debugTools.setHour((game.state.hour ?? 0) + 1), { repeat: true }),
	cheatAction('faster', 'The game faster', 'Equal', (game) => (game.speed = nextSpeed(game.speed, 1))),
	cheatAction('slower', 'The game slower, down to paused', 'Minus', (game) => (game.speed = nextSpeed(game.speed, -1))),
	{
		...cheatAction('spawn', 'Spawn what the Cheats panel picked, where the game’s map is clicked', 'KeyS', () => {}),
		run: (client) => armSpawn(client)
	},
	{ ...cheatAction('giveItem', 'Give the selected the item the Cheats panel picked', 'KeyB', () => {}), run: (client) => giveCheatItem(client) },
	cheatAction('levelUp', 'The selected heroes a level up', 'KeyU', (game) => void game.debugTools.levelUp(), { repeat: true }),
	cheatAction(
		'setLevel',
		'The selected heroes to the level the Cheats panel says',
		'KeyJ',
		(game, client) => void game.debugTools.setLevel(playCheats(client).get().level)
	),
	cheatAction('win', 'Win the game', 'KeyW', (game) => game.debugTools.win()),
	cheatAction('lose', 'Lose the game', 'KeyX', (game) => game.debugTools.lose()),
	{
		// the Cheats panel's Test points, where Play to is asked (EQ2)
		id: 'play.to',
		label: 'Play to a moment: a time, an objective, a wave, at full speed',
		words: 'fast forward skip run until test point',
		group: MAP,
		default: [],
		when: 'play',
		run: (client) => {
			if (!client.played) return false
			client.panels.open('cheats')
			client.shell.revealFold(TEST_POINTS_FOLD)
		}
	},
	{ id: 'play', label: 'Save the map and play it', group: MAP, default: command('Enter'), run: (client) => void client.plays.play() },
	{ id: 'sandbox', label: 'Save the map and try it in the sandbox', group: MAP, default: [], run: (client) => void client.plays.sandbox() },

	// ---- the view
	{
		id: 'frame',
		label: 'Look at what is selected (all of the map with nothing)',
		group: VIEW,
		default: ['KeyF'],
		run: (client) => void client.framing.frameSelection()
	},
	{ id: 'close-look', label: 'Look closely, and back', group: VIEW, default: ['Shift+KeyZ'], run: (client) => client.framing.closeLook() },
	{ id: 'reset-view', label: 'Reset the camera view', group: VIEW, default: ['Home'], run: (client) => client.framing.resetView() },
	// (the numpad's, as in Blender: 7 from above, 1 from the front, 5 the perspective)
	{ id: 'top-view', label: 'Look straight down', group: VIEW, default: ['Numpad7'], run: (client) => client.framing.topView() },
	{ id: 'slant-view', label: 'Look at the usual slant', group: VIEW, default: ['Numpad1'], run: (client) => client.framing.topView(false) },
	// (a face of the view cube, by its side of the map: a click on the cube does the same)
	...(['south', 'east', 'north', 'west'] as const).map((side) => ({
		id: `view-from-${side}`,
		label: `Look from the ${side}`,
		words: 'view cube face side orientation gizmo',
		group: VIEW,
		default: [],
		run: (client: EditorClient) => client.framing.lookFrom(side)
	})),
	{
		id: 'ortho-view',
		label: 'Without perspective, from above',
		words: 'orthographic ortho top view flat projection perspective plan',
		group: VIEW,
		default: ['Numpad5'],
		run: (client) => client.framing.orthoView()
	},
	{ id: 'save-view', label: 'Save this view as a camera', group: VIEW, default: [], run: (client) => client.framing.saveView() },
	{
		id: 'view-picture',
		label: 'A picture of the view…',
		words: 'screenshot capture image photo picture loading screen preview render',
		group: VIEW,
		default: [],
		run: (client) => (client.shell.openDialog('view-picture'), done(client, 'dialog'))
	},
	{
		id: 'view.look',
		label: 'Look around',
		hint: 'Held over the map. While it is, W A S D fly, Q and E go down and up, Shift is faster. Let go of without moving, it is a right click',
		group: VIEW,
		default: ['MouseRight'],
		pointer: true,
		held: true
	},
	{ id: 'view.orbit', label: 'Turn about where the view looks', group: VIEW, default: ['Alt+MouseLeft'], pointer: true, held: true },
	{
		id: 'view.dolly',
		label: 'Come closer, go back',
		hint: 'The wheel does it too',
		group: VIEW,
		default: ['Alt+MouseRight'],
		pointer: true,
		held: true
	},
	// the arrows move what is selected with the select tool (EQ5), a cell, Shift a quarter, Alt ten, along the map's side
	// nearest the view's way: before the camera's, which scrolls the view on them with nothing selected
	...(['left', 'right', 'up', 'down'] as const).map((arrow): EditorAction => {
		const code = `Arrow${arrow[0].toUpperCase()}${arrow.slice(1)}`
		return {
			id: `selection.nudge-${arrow}`,
			label: `Move what is selected ${arrow === 'up' ? 'up the view' : arrow === 'down' ? 'down the view' : `to the ${arrow}`}: a cell, Shift a quarter, Alt ten`,
			hint: 'The view scrolls on the arrows with nothing selected',
			words: 'nudge move arrow step',
			group: SELECTION,
			family: 'Move what is selected with the arrows',
			default: [code, `Shift+${code}`, `Alt+${code}`],
			when: 'select',
			repeat: true,
			run: (client, press) => {
				// a key a field or a list of a panel took (the Hierarchy's arrows walk its tree) is not the scene's
				if (client.tool.picked.kind !== 'select' || press.event?.defaultPrevented) return false
				const step = press.binding?.alt ? NUDGE_STEPS.alt : press.binding?.shift ? NUDGE_STEPS.shift : NUDGE_STEPS.plain
				return client.nudgeSelection(nudgeWay(arrow, client.camera.yaw, step), { run: true })
			}
		}
	}),
	// the camera's own, as every tool with a camera has them: Q and E are keys of the handles here, so the view turns with Alt held
	...CAMERA_ACTIONS.map((def): EditorAction => ({
		...def,
		group: VIEW,
		...(def.id === 'camera.turnLeft' && { default: ['Alt+KeyQ'] }),
		...(def.id === 'camera.turnRight' && { default: ['Alt+KeyE'] })
	})),
	...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((key): EditorAction => ({
		id: `view.keep.${key}`,
		label: `Keep the view on ${key}`,
		group: VIEW,
		family: 'Keep the view on a key',
		default: command(`Digit${key}`),
		run: (client) => client.framing.keepView(key)
	})),
	...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((key): EditorAction => ({
		id: `view.go.${key}`,
		label: `Go back to the view kept on ${key}`,
		group: VIEW,
		family: 'Go back to a view kept',
		default: [`Digit${key}`],
		run: (client) => client.framing.goToView(key)
	})),
	{
		id: 'forget-views',
		label: 'Forget the views kept on keys',
		words: 'bookmarks camera views clear 1 2 3 4 5 6 7 8 9',
		group: VIEW,
		default: [],
		run: (client) => client.framing.forgetViews()
	},
	{
		id: 'fly',
		label: 'How to move the view',
		group: VIEW,
		default: [],
		run: (client) => client.say('Hold the right button over the map, and W A S D to fly; Alt and drag to turn about, the wheel to come closer')
	},

	// ---- what is selected
	{
		id: 'back',
		label: 'Take a drag back, let go of what a tool picked, back to selecting, select nothing',
		group: SELECTION,
		default: ['Escape'],
		run: (client) => {
			// a panel asking for a click first: no longer; then what is isolated shown again; then out of what is going on: a drag goes back to where it began; then what the tool picked
			if (client.pickRequests.escape()) return
			if (client.isolating) return client.editorState.stopIsolating()
			if (client.active.busy) client.active.cancel?.()
			else if (client.active.escape?.()) {
				// the tool's own
			} else if (client.tool.picked.kind !== 'select') client.setTool({ kind: 'select' })
			else client.selection.clear()
		}
	},
	{ id: 'select-all', label: 'Select everything', group: SELECTION, default: command('KeyA'), run: (client) => client.selection.selectEverything() },
	{
		id: 'select.invert',
		label: 'Invert the selection: everything else selected',
		words: 'inverse opposite others reverse',
		group: SELECTION,
		default: ['Alt+KeyI'],
		run: (client) => client.selection.invert()
	},
	{
		// (Alt and the left button alone turn the view about: the lasso's is asked first, with the select tool)
		id: 'select.lasso',
		label: 'Draw a lasso round what to select',
		hint: 'Held over the map with the select tool, and dragged round: what is inside is selected',
		words: 'freehand polygon shape select',
		group: SELECTION,
		default: ['Alt+Shift+MouseLeft'],
		when: 'select',
		pointer: true,
		held: true
	},
	...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((key): EditorAction => ({
		id: `selection.keep.${key}`,
		label: `Keep the selection on ${key}`,
		group: SELECTION,
		family: 'Keep the selection on a key',
		default: command(`Alt+Digit${key}`),
		run: (client) => void client.selection.keepSet({ key })
	})),
	...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((key): EditorAction => ({
		id: `selection.select.${key}`,
		label: `Select the selection kept on ${key}`,
		group: SELECTION,
		family: 'Select a selection kept',
		default: [`Alt+Digit${key}`],
		run: (client) => {
			if (!client.selection.selectSet(key))
				client.say(`No selection is kept on ${key}: ${client.keys.key(`selection.keep.${key}`) || 'its key'} keeps one`)
		}
	})),
	{ id: 'copy', label: 'Copy what is selected', group: SELECTION, default: command('KeyC'), run: (client) => client.clipboard.copySelection() },
	{ id: 'cut', label: 'Cut what is selected', group: SELECTION, default: command('KeyX'), run: (client) => client.clipboard.copySelection(true) },
	{
		id: 'paste',
		label: 'Paste where the pointer is',
		group: SELECTION,
		default: command('KeyV'),
		run: async (client) => void client.said(await client.clipboard.paste())
	},
	{
		// (the things' values, as the Inspector shows them: not the things, which Ctrl+C copies)
		id: 'copy-values',
		label: 'Copy the values of what is selected: what they have alike, as the Inspector shows it',
		words: 'inspector fields properties settings attributes copy',
		group: SELECTION,
		default: command('Shift+KeyC'),
		run: (client) => void client.said(client.clipboard.copyValues())
	},
	{
		id: 'paste-values',
		label: 'Paste values onto what is selected',
		words: 'inspector fields properties settings attributes paste apply',
		group: SELECTION,
		default: command('Shift+KeyV'),
		run: async (client) => void client.said(await client.clipboard.pasteValues())
	},
	{
		id: 'duplicate',
		label: 'A copy to the side',
		group: SELECTION,
		default: command('KeyD'),
		run: (client) => void client.said(client.clipboard.duplicateSelection())
	},
	{
		id: 'delete',
		label: 'Delete what is selected',
		group: SELECTION,
		default: ['Delete', 'Backspace'],
		run: (client) => client.selection.deleteSelection()
	},
	{
		id: 'group',
		label: 'Group what is selected',
		words: 'folder hierarchy',
		group: SELECTION,
		default: command('KeyG'),
		run: (client) => void client.groupSelection()
	},
	{ id: 'ungroup', label: 'Ungroup what is selected', group: SELECTION, default: [], run: (client) => client.ungroupSelection() },
	{
		id: 'isolate',
		label: 'Isolate what is selected, or show everything again',
		words: 'solo hide others',
		group: SELECTION,
		default: ['Shift+KeyI'],
		run: (client) => (client.isolating ? client.editorState.stopIsolating() : client.isolateSelection())
	},
	{ id: 'hide-selection', label: 'Hide what is selected', group: SELECTION, default: [], run: (client) => client.hideSelection() },
	{ id: 'lock-selection', label: 'Lock what is selected', group: SELECTION, default: [], run: (client) => client.lockSelection() },
	{ id: 'show-all', label: 'Show and unlock everything', group: SELECTION, default: [], run: (client) => client.showEverything() },
	{ id: 'align-x', label: 'Line up along x', group: SELECTION, default: [], run: (client) => client.arrange('alignX') },
	{ id: 'align-z', label: 'Line up along z', group: SELECTION, default: [], run: (client) => client.arrange('alignZ') },
	{ id: 'spread-x', label: 'Spread out along x', group: SELECTION, default: [], run: (client) => client.arrange('spreadX') },
	{ id: 'spread-z', label: 'Spread out along z', group: SELECTION, default: [], run: (client) => client.arrange('spreadZ') },
	{
		id: 'face-toward',
		label: 'Face toward a point (click it)',
		words: 'turn look at',
		group: SELECTION,
		default: [],
		run: (client) => client.askFaceToward()
	},
	{
		id: 'face-away',
		label: 'Face away from a point (click it)',
		words: 'turn',
		group: SELECTION,
		default: [],
		run: (client) => client.askFaceToward(true)
	},
	{ id: 'face-along', label: 'Face along a path', words: 'turn road', group: SELECTION, default: [], run: (client) => client.faceAlong() },
	{ id: 'spread-line', label: 'Spread evenly along a line', group: SELECTION, default: [], run: (client) => client.spreadAlong('line') },
	{
		id: 'spread-circle',
		label: 'Spread evenly round a circle',
		words: 'ring',
		group: SELECTION,
		default: [],
		run: (client) => client.spreadAlong('circle')
	},
	{ id: 'snap-ground', label: 'Snap to the ground', words: 'height lifted', group: SELECTION, default: [], run: (client) => client.snapToGround() },
	{
		id: 'mirror-selection',
		label: 'Mirror across the map’s symmetry',
		words: 'copy',
		group: SELECTION,
		default: [],
		run: (client) => client.mirrorSelection()
	},
	{
		id: 'flip-selection',
		label: 'Flip in place, as the map’s symmetry mirrors',
		words: 'mirror flip reverse',
		group: SELECTION,
		default: [],
		run: (client) => client.flipSelection()
	},
	{
		id: 'randomise',
		label: 'Randomise the turn and the size',
		words: 'random vary',
		group: SELECTION,
		default: [],
		run: (client) => client.randomiseSelection()
	},

	// ---- what is shown
	{
		id: 'content-drawer',
		label: 'Open the content drawer, and close it',
		group: SHOWN,
		default: command('Space'),
		run: (client) => client.dock?.toggle('content')
	},
	{ id: 'reset-layout', label: 'Put the panels back where they were at first', group: SHOWN, default: [], run: (client) => client.dock?.reset() },
	...EDITOR_PANELS.flatMap((panel) => panelActions({ id: panel.id, name: panel.title }, panel.action ?? panel.id)),
	{
		id: 'panels',
		label: 'Hide every panel: the scene alone, and back',
		words: 'close all clear panels windows rails bars viewport view maximize focus put away',
		group: SHOWN,
		default: ['Backslash'],
		run: (client) => ((client.panelsHidden = !client.panelsHidden), done(client, 'view'))
	},
	{
		id: 'minimap',
		label: 'Show the minimap, or not',
		words: 'overview map small radar',
		group: SHOWN,
		default: ['Shift+KeyM'],
		run: (client) => client.setPrefs({ minimap: !client.prefs.minimap })
	},
	{
		id: 'minimap-corner',
		label: 'The minimap in the other bottom corner',
		words: 'move minimap left right corner anchor',
		group: SHOWN,
		default: [],
		run: (client) => client.setPrefs({ minimap: true, minimapCorner: client.prefs.minimapCorner === 'left' ? 'right' : 'left' })
	},
	{
		id: 'pin-inspector',
		label: 'Pin the Inspector to what is selected, or let it go',
		words: 'lock keep inspector selection hold stay',
		group: SELECTION,
		default: [],
		run: (client) => client.pin.toggle()
	},
	{
		id: 'view-cube',
		label: 'Show the view cube, or not',
		words: 'gizmo axes orientation cube corner face',
		group: SHOWN,
		default: [],
		run: (client) => client.setPrefs({ viewCube: !client.prefs.viewCube })
	},
	{
		id: 'hover-outline',
		label: 'A line around what the pointer is over, or not',
		words: 'outline highlight hover edges ink',
		group: SHOWN,
		default: [],
		run: (client) => client.setPrefs({ hoverOutline: !client.prefs.hoverOutline })
	},
	{
		id: 'selection-outline',
		label: 'A line around the objects selected, or not',
		words: 'outline highlight selection selected edges',
		group: SHOWN,
		default: [],
		run: (client) => client.setPrefs({ selectionOutline: !client.prefs.selectionOutline })
	},
	{
		id: 'animate-units',
		label: 'Animate the units on the map, or hold them still',
		hint: 'Off, every unit holds still in one pose, near and far. On, they play their idle. Play draws them as the game does either way',
		words: 'animate animation idle loop still pose units creeps camps moving',
		group: SHOWN,
		default: [],
		run: (client) => client.setPrefs({ animateUnits: !client.prefs.animateUnits })
	},
	{
		id: 'merge-scenery',
		label: 'Merge the scenery by chunks, or draw each model as copies',
		words: 'batch batching merge chunks scenery doodads props draw calls performance static',
		group: SHOWN,
		default: [],
		run: (client) => client.setPrefs({ mergeScenery: !client.prefs.mergeScenery })
	},
	{
		id: 'full-detail',
		label: 'Draw everything at full detail, or by levels as in play',
		hint: 'Full detail draws every model as made, whatever the game and the map say of levels of detail',
		words: 'detail lod levels of detail full quality distance lighter triangles',
		group: SHOWN,
		default: [],
		run: (client) => client.setPrefs({ fullDetail: !client.prefs.fullDetail })
	},
	{
		id: 'full-screen',
		label: 'Fill the screen with the editor, and back',
		words: 'full screen fullscreen maximize whole monitor',
		group: SHOWN,
		default: ['Alt+Enter'],
		run: (client) => client.toggleFullScreen()
	},
	...DEBUG_VIEWS.map((item): EditorAction => ({
		id: `debug-view-${item.kind}`,
		label: `Debug view: ${item.label.toLowerCase()}, or not`,
		hint: item.hint,
		words: 'debug view render scene draw rendering debugger',
		group: SHOWN,
		default: [],
		run: (client) => void client.debugView(client.debugViewShown === item.kind ? null : item.kind)
	})),
	...VIEW_OVERLAYS.map((item): EditorAction => ({
		id: `overlay-${item.overlay}`,
		label: `Show ${item.label.toLowerCase()}, or not`,
		hint: item.hint,
		group: SHOWN,
		default: [`Shift+Key${item.key}`],
		run: (client) => client.toggleOverlay(item.overlay)
	})),
	{
		id: 'tour',
		label: 'A tour of the editor',
		group: SHOWN,
		default: [],
		run: (client) => ((client.shellState.tourShown = true), done(client, 'dialog'))
	},
	{ id: 'guide', label: 'The guide to the editor', group: SHOWN, default: [], run: (client) => client.openGuide() },
	{
		id: 'panel-docs',
		label: 'The docs of the panel the keyboard is in',
		words: 'help manual documentation page guide panel',
		group: SHOWN,
		default: ['F1'],
		// in a field of the panel too: F1 types nothing
		when: 'typing',
		run: (client) => client.openPanelDocs()
	},
	{
		id: 'shortcuts',
		label: 'Every key',
		hint: 'What each key does, and other keys for it',
		group: SHOWN,
		// where ? is on a QWERTY keyboard: a key is its place
		default: ['Shift+Slash'],
		run: (client) => ((client.shellState.shortcutsShown = !client.shellState.shortcutsShown), done(client, 'dialog'))
	},
	{
		id: 'palette',
		label: 'Search everything',
		group: SHOWN,
		default: command('KeyK'),
		when: 'typing',
		run: (client) => (
			client.shellState.paletteOpen ? (client.shellState.paletteOpen = false) : client.shellState.openPalette(),
			done(client, 'dialog')
		)
	},
	{
		// (and the game played here's pause while there is one: that is asked first)
		id: 'commands',
		label: 'The commands: what the editor does, the panel’s first',
		hint: 'The search, of what the editor does alone (>); the actions of the panel the keyboard is in first',
		words: 'command palette actions list run do panel',
		group: SHOWN,
		default: command('Shift+KeyP'),
		when: 'typing',
		run: (client) => (
			client.shellState.paletteOpen ? (client.shellState.paletteOpen = false) : client.shellState.openPalette('>'),
			done(client, 'dialog')
		)
	},

	// ---- tools: asked after the picked tool had the key, as its own would be
	{
		id: 'selection.turn-left',
		label: 'Turn what is selected left',
		group: TOOLS,
		family: 'Turn what is selected',
		default: ['BracketLeft'],
		when: 'select',
		repeat: true,
		run: (client) =>
			client.tool.picked.kind === 'select' && client.selection.ids('objects').size > 0 && (client.transformSelection({ turn: -TURN_STEP }), true)
	},
	{
		id: 'selection.turn-right',
		label: 'Turn what is selected right',
		group: TOOLS,
		family: 'Turn what is selected',
		default: ['BracketRight'],
		when: 'select',
		repeat: true,
		run: (client) =>
			client.tool.picked.kind === 'select' && client.selection.ids('objects').size > 0 && (client.transformSelection({ turn: TURN_STEP }), true)
	},
	{
		id: 'selection.smaller',
		label: 'Make what is selected smaller',
		group: TOOLS,
		family: 'Make what is selected smaller, bigger',
		default: ['Minus'],
		when: 'select',
		repeat: true,
		run: (client) => client.tool.picked.kind === 'select' && client.selection.ids('objects').size > 0 && (resizeSelection(client, -SCALE_STEP), true)
	},
	{
		id: 'selection.bigger',
		label: 'Make what is selected bigger',
		group: TOOLS,
		family: 'Make what is selected smaller, bigger',
		default: ['Equal'],
		when: 'select',
		repeat: true,
		run: (client) => client.tool.picked.kind === 'select' && client.selection.ids('objects').size > 0 && (resizeSelection(client, SCALE_STEP), true)
	},
	// as Unity's terrain tools: - and = are what makes a selection smaller and bigger
	{
		id: 'brush.smaller',
		label: 'A smaller brush',
		group: TOOLS,
		family: 'A brush smaller, bigger',
		default: ['BracketLeft'],
		when: 'brush',
		repeat: true,
		run: (client) => client.tool.picked.kind === 'brush' && (sizeBrush(client, -1), true)
	},
	{
		id: 'brush.bigger',
		label: 'A bigger brush',
		group: TOOLS,
		family: 'A brush smaller, bigger',
		default: ['BracketRight'],
		when: 'brush',
		repeat: true,
		run: (client) => client.tool.picked.kind === 'brush' && (sizeBrush(client, 1), true)
	},
	// ; and ', beside the brackets that size it (EQ5)
	{
		id: 'brush.weaker',
		label: 'A weaker brush',
		hint: 'Alt+Shift and the wheel too',
		group: TOOLS,
		family: 'A brush weaker, stronger',
		default: ['Semicolon'],
		when: 'brush',
		repeat: true,
		run: (client) => client.tool.picked.kind === 'brush' && (strengthenBrush(client, -1), true)
	},
	{
		id: 'brush.stronger',
		label: 'A stronger brush',
		hint: 'Alt+Shift and the wheel too',
		group: TOOLS,
		family: 'A brush weaker, stronger',
		default: ['Quote'],
		when: 'brush',
		repeat: true,
		run: (client) => client.tool.picked.kind === 'brush' && (strengthenBrush(client, 1), true)
	},
	{
		id: 'brush.pick-height',
		label: 'Take what is under the pointer for the brush',
		hint: 'The height for Set height, Flatten (which becomes Set height at it) and Flood; the tile for Paint and Fill; the value of the cells, pathing or look of the cliffs for theirs. Or Ctrl (⌘)+click',
		group: TOOLS,
		default: ['KeyI'],
		when: 'brush',
		run: (client) => pickUnderBrush(client, client.hovered)
	},
	{
		id: 'point.turn-left',
		label: 'Turn the point picked left',
		group: TOOLS,
		family: 'Turn the point picked',
		default: ['BracketLeft'],
		when: 'point',
		repeat: true,
		run: (client) => client.tool.picked.kind === 'point' && (turnPoint(client, -TURN_STEP), true)
	},
	{
		id: 'point.turn-right',
		label: 'Turn the point picked right',
		group: TOOLS,
		family: 'Turn the point picked',
		default: ['BracketRight'],
		when: 'point',
		repeat: true,
		run: (client) => client.tool.picked.kind === 'point' && (turnPoint(client, TURN_STEP), true)
	},
	// before the handles' keys: R is the resize handles' from any other tool, and a prefab's turn with the prefab tool picked
	{
		id: 'prefab.turn',
		label: 'Turn the prefab put down a quarter',
		hint: 'Shift and the wheel turn it a step at a time, as [ and ] do',
		group: TOOLS,
		default: ['KeyR'],
		when: 'place',
		repeat: true,
		run: (client) => client.tool.picked.kind === 'prefab' && (turnPutDown(client, Math.PI / 2), true)
	},
	// the handles' keys from any tool, as in Unity: back to selecting, with those handles
	...HANDLE_ACTIONS.map((handle): EditorAction => ({
		id: `tool.${handle.id}`,
		label: handle.label,
		group: TOOLS,
		default: [handle.key],
		run: (client) => {
			if (client.tool.picked.kind !== 'select') {
				if (client.active.busy) return false
				client.setTool({ kind: 'select' })
			}
			client.tool.gizmo.mode = handle.mode
			done(client, 'tool')
		}
	})),
	// a tool's key, as the strip shows it: a family's picks the one of it used last, and its next one when it is the one picked
	...Object.entries(TOOL_KEYS).map(([strip, key]): EditorAction => ({
		id: `tool.${strip}`,
		label: STRIP_NAMES[strip] ?? strip,
		hint: strip.startsWith('family.') ? 'The one of them used last; again, the next of them' : undefined,
		group: TOOLS,
		default: [`Key${key}`],
		run: (client) => !client.active.busy && !!client.pickStripTool(strip)
	})),
	{
		id: 'put.turn-left',
		label: 'Turn what is put down left',
		group: TOOLS,
		family: 'Turn what is put down',
		default: ['BracketLeft'],
		when: 'place',
		repeat: true,
		run: (client) => turnPutDown(client, -TURN_STEP)
	},
	{
		id: 'put.turn-right',
		label: 'Turn what is put down right',
		group: TOOLS,
		family: 'Turn what is put down',
		default: ['BracketRight'],
		when: 'place',
		repeat: true,
		run: (client) => turnPutDown(client, TURN_STEP)
	}
]

/** What an action of a tool of the game's own counts with: that tool picked (`ActionDef.when`, for the list of every key) */
export const toolWhen = (tool: string): string => `tool:${tool}`

/** The key that picks a tool of the game's own (`GameToolDef.key`), as an action: with the editor's own tools' keys */
const pickAction = (def: GameToolDef): EditorAction => ({
	id: `tool.custom.${def.id}`,
	label: def.name,
	hint: def.hint,
	group: TOOLS,
	default: def.key === undefined ? [] : [def.key],
	run: (client) => !client.active.busy && (client.setTool({ kind: 'custom', id: def.id }), true)
})

/** The key that picks the tool of a kind of thing of the game's own (`MapKindDef.key`), as an action: with the editor's own tools' keys */
export const kindAction = (kind: MapKindDef): EditorAction => ({
	id: `tool.thing.${kind.id}`,
	label: kind.name,
	hint: kind.hint,
	group: TOOLS,
	default: kind.key === undefined ? [] : [kind.key],
	run: (client) => !client.active.busy && (client.setTool({ kind: 'thing', thing: kind.id }), true)
})

/** A tool's own keys (`GameToolDef.actions`): each counts while that tool is picked, and is another's or nobody's with another */
const ownActions = (def: GameToolDef): EditorAction[] =>
	(def.actions ?? []).map((action) => ({
		...action,
		when: action.when ?? toolWhen(def.id),
		run: (client, press) => (client.tool.picked.kind === 'custom' && client.tool.picked.id === def.id ? action.run?.(client, press) : false)
	}))

/**
 * The actions of an editor, in the order they are asked: what the game adds (`EditorOptions.actions`: its own, those
 * of the editor it leaves out or changes), the keys of its tools while each is picked, the editor's own, and the keys
 * that pick the game's tools
 */
export function editorActionsOf(options: Pick<EditorOptions, 'tools' | 'actions'>): EditorAction[] {
	const tools = options.tools ?? []
	// (the keys of the kinds of the game's own come as each kind is added: `EditorKinds`)
	return withGameActions([...tools.flatMap(ownActions), ...EDITOR_ACTIONS, ...tools.map(pickAction)], options.actions)
}

/**
 * The actions of a tool of the game's own added once the editor is there (`editor.tools.add`): its own keys, asked
 * before the editor's (`before`, the editor's first), and the key that picks it, after them
 */
export function toolActions(def: GameToolDef): { own: EditorAction[]; pick: EditorAction; before: string } {
	return { own: ownActions(def), pick: pickAction(def), before: EDITOR_ACTIONS[0]!.id }
}

/** The words the list of every key says when an action counts in, for an editor with these tools (`EDITOR_WHEN`, and each tool by name) */
export const whenWords = (tools: readonly GameToolDef[] = []): Record<string, string> => ({
	...EDITOR_WHEN,
	...Object.fromEntries(tools.map((def) => [toolWhen(def.id), `with ${def.name}`]))
})
