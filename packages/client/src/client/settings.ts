import type { JSX } from 'solid-js'
import type { HudClient } from './hudClient'
import { choosePadKind, type PadKind } from './pad/device'
import { pads } from './pad/reader'
import { type Accessor, createSignal } from 'solid-js'
import type { KeptBindings } from './actions'
import type { KeepPointer } from './locks'
import { FRAME_CAPS, frameCapLabel, QUALITY_SETTINGS } from './quality'
import type { TeamColors } from './colors'
import { type KeptStorage, pageStorage } from './storage'
import type { Store } from './store'
import type { GameClientApi } from './clientApi'
import { browserLanguages, type Languages, languageName, matchLanguage, type Words } from './language'

/*
 * What a player sets: how the view scrolls, what is drawn, how loud, how big the HUD is. Kept for the player (in this
 * browser, under the page's storage prefix), read and written in code (`client.settings`), shown on the pause menu's
 * settings. A game adds its own (`GameView.hud.settings`), and leaves out or changes the client's.
 */

/**
 * What a setting holds
 *
 * @beta
 */
export type SettingValue = boolean | number | string

interface SettingBase<V extends SettingValue> {
	id: string
	/** What it is called on the settings screen */
	label: string
	/** What it does, in a few words: shown with it */
	hint?: string
	/** Where it is on the settings screen: `game`, `view`, `sound`, `interface`, or a section of the game's own */
	section?: string
	/**
	 * Kept, read and set in code, and not on the settings screen: what has a screen of its own (the keys), or none (a
	 * hint the player has seen). Putting every setting back leaves it
	 */
	hidden?: boolean
	/**
	 * Whether it is on the settings screen of this game: a game speed only where the player holds the pace. On every
	 * screen when left out, and on one with no game running @beta
	 */
	shown?: (client: GameClientApi) => boolean
	default: V
	/** Puts the value to use: on the camera, the renderer, the mix. Called as the game starts, and each time it changes */
	apply?: (client: GameClientApi, value: V) => void
	/**
	 * What it is before the player ever set it, where that is not `default`: a value kept elsewhere before there were
	 * settings (the HUD's size, the mix)
	 */
	initial?: (client: GameClientApi) => V | undefined
}

/**
 * A setting: on or off, a number in a range, one of a few, words, or a colour
 *
 * @beta
 */
export type SettingDef =
	| (SettingBase<boolean> & { kind: 'toggle' })
	| (SettingBase<number> & {
			kind: 'number'
			min: number
			max: number
			step?: number
			/** How the value is shown: `50%` */ show?: (value: number) => string
	  })
	| (SettingBase<string> & { kind: 'choice'; options: readonly { value: string; label: string }[] })
	| (SettingBase<string> & { kind: 'text' })
	/** A colour, as `#rrggbb` */
	| (SettingBase<string> & { kind: 'color' })

/** The game speeds a player picks from (the setting `gameSpeed`): `client.pace` takes any between 0.25 and 4 @internal */
export const GAME_SPEEDS: readonly number[] = [0.5, 0.75, 1, 1.25, 1.5, 2, 3]

/**
 * The sections of the settings screen the client's own are in, in order
 *
 * @internal
 */
export const SETTING_SECTIONS = ['game', 'view', 'sound', 'interface'] as const

/**
 * How near a unit those of its type are that a double-click on it selects, in cells: the setting `selectRange`, and what
 * the double-click goes by where a game left that setting out (`GameSettings.hide`)
 *
 * @internal
 */
export const SELECT_RANGE = 18

const percent = (value: number) => `${Math.round(value * 100)}%`

/** How fast what is said is typed, as the setting `textSpeed` offers it: times the game's pace, or all at once */
const TEXT_SPEEDS: readonly (readonly [string, string])[] = [
	['0.5', 'Slower'],
	['1', 'As the game has it'],
	['2', 'Faster'],
	['instant', 'All at once']
]

/**
 * The client's own settings
 *
 * @internal
 */
export const CLIENT_SETTINGS: readonly SettingDef[] = [
	{
		id: 'edgeScroll',
		label: 'Edge scrolling',
		hint: 'The view moves when the pointer is at the edge of the screen',
		section: 'game',
		kind: 'toggle',
		default: true,
		apply: (client, on) => (client.camera.edgePan = on)
	},
	{
		id: 'edgeSize',
		label: 'Edge width',
		hint: 'How near the edge the pointer must be, in pixels',
		section: 'game',
		kind: 'number',
		min: 2,
		max: 60,
		step: 2,
		default: 12,
		apply: (client, value) => (client.camera.edgeSize = value)
	},
	{
		id: 'playerName',
		label: 'Your name',
		hint: 'What the others see you as, in a game on a server',
		section: 'game',
		kind: 'text',
		default: 'Player'
	},
	{
		id: 'keepPointer',
		label: 'Keep the pointer in the game',
		hint: 'It cannot leave the game, so the view scrolls at the edges of the screen. Esc and the menu give it back',
		section: 'game',
		kind: 'choice',
		options: [
			{ value: 'never', label: 'Never' },
			{ value: 'fullscreen', label: 'In full screen' },
			{ value: 'always', label: 'Always' }
		],
		default: 'fullscreen',
		apply: (client, value) => (client.pointerLock.keep = value as KeepPointer)
	},
	{
		// a game played in this page, or its worker: a server's pace is the host's, a replay has its own (`client.pace`)
		id: 'gameSpeed',
		label: 'Game speed',
		hint: 'How fast the game goes, against yourself or the computer. A game with others goes at the pace of its host',
		section: 'game',
		kind: 'choice',
		options: GAME_SPEEDS.map((speed) => ({ value: String(speed), label: speed === 1 ? 'Normal' : `${speed}×` })),
		default: '1',
		shown: (client) => client.pace !== undefined,
		apply: (client, value) => (client.pace = Number(value))
	},
	{
		id: 'scrollSpeed',
		label: 'Scroll speed',
		section: 'game',
		kind: 'number',
		min: 5,
		max: 120,
		step: 5,
		default: 40,
		apply: (client, value) => (client.camera.panSpeed = value)
	},
	{
		id: 'zoom',
		label: 'Zoom out',
		hint: 'How far the wheel takes the view, of as far as the game lets it',
		section: 'game',
		kind: 'number',
		min: 0.5,
		max: 1,
		step: 0.05,
		show: percent,
		default: 1,
		apply: (client, value) => (client.camera.playerZoom = value)
	},
	{
		id: 'selectRange',
		label: 'Double-click selects within',
		hint: 'A double-click on a unit selects those of its type this near it',
		section: 'game',
		kind: 'number',
		min: 1,
		max: 200,
		step: 1,
		default: SELECT_RANGE
	},
	{
		id: 'healthBars',
		label: 'Always show health',
		hint: 'Bars over every unit in view, not only those selected or hurt. A key shows them while it is held',
		section: 'view',
		kind: 'toggle',
		default: false,
		apply: (client, on) => (client.showAllBars = on)
	},
	{
		id: 'teamColors',
		label: 'Players’ colours',
		hint: 'Colours anyone can tell apart, or one for you, one for your allies and one for your enemies',
		section: 'view',
		kind: 'choice',
		options: [
			{ value: 'game', label: 'As the game has them' },
			{ value: 'distinct', label: 'Easy to tell apart' },
			{ value: 'sides', label: 'You, allies, enemies' }
		],
		default: 'game',
		apply: (client, value) => (client.teamColors = value as TeamColors)
	},
	{
		id: 'sideMarks',
		label: 'Marks by side',
		hint: 'A shape under every unit and on the minimap: a circle yours, a square an ally’s, a triangle an enemy’s',
		section: 'view',
		kind: 'toggle',
		default: false,
		apply: (client, on) => (client.sideMarks = on)
	},
	{
		id: 'blood',
		label: 'Blood',
		section: 'view',
		kind: 'toggle',
		default: true,
		initial: (client) => client.blood,
		apply: (client, on) => (client.blood = on)
	},
	// how much drawing the game asks of the device: a preset, and each knob (`client.quality`)
	...QUALITY_SETTINGS,
	{
		// after the quality's knobs, as no preset sets it (`client.maxFps`)
		id: 'maxFps',
		label: 'Frames a second at most',
		hint: 'Fewer spare the battery, the fans and a GPU that runs hot. No cap draws as many as the screen shows',
		section: 'view',
		kind: 'choice',
		options: FRAME_CAPS.map((fps) => ({ value: String(fps), label: frameCapLabel(fps) })),
		default: '0',
		apply: (client, value) => (client.maxFps = Number(value))
	},
	{
		id: 'showFps',
		label: 'Show FPS',
		hint: 'How many frames a second are drawn, at the top of the screen',
		section: 'view',
		kind: 'toggle',
		default: false,
		apply: (client, on) => (client.frameCounter.fps = on)
	},
	{
		id: 'showFrameTimes',
		label: 'Show CPU and GPU ms',
		hint: 'The milliseconds a frame takes of the processor and of the graphics card, beside the frames a second',
		section: 'view',
		kind: 'toggle',
		default: false,
		apply: (client, on) => (client.frameCounter.times = on)
	},
	{
		id: 'screenShake',
		label: 'Screen shake',
		hint: 'The view shakes for what is heavy: a blast, a building coming down',
		section: 'view',
		kind: 'toggle',
		default: true,
		apply: (client, on) => (client.camera.shakes = on)
	},
	{
		id: 'shakeStrength',
		label: 'Shake strength',
		hint: 'How hard the view shakes, where it does: for a blast, a critical strike, a kill',
		section: 'view',
		kind: 'number',
		min: 0,
		max: 1,
		step: 0.25,
		show: percent,
		default: 1,
		apply: (client, value) => (client.camera.shakeScale = value)
	},
	{
		id: 'hitStop',
		label: 'Hit-stop',
		hint: 'The fighters pause a few frames on a critical strike or a kill',
		section: 'view',
		kind: 'choice',
		options: [
			{ value: 'full', label: 'Full' },
			{ value: 'less', label: 'Less' },
			{ value: 'off', label: 'Off' }
		],
		default: 'full',
		apply: (client, value) => (client.hitStop = value === 'off' ? 0 : value === 'less' ? 0.5 : 1)
	},
	{
		id: 'motion',
		label: 'Motion',
		hint: 'How the interface moves: panels sliding in, lists unfolding. Less for whoever is troubled by it',
		section: 'view',
		kind: 'choice',
		options: [
			{ value: 'system', label: 'As the system says' },
			{ value: 'less', label: 'Less' },
			{ value: 'full', label: 'Full' }
		],
		default: 'system',
		// over what the system asks for (`prefers-reduced-motion`), for this game's element and what is in it
		apply: (client, value) => {
			const { style } = client.layers.root
			if (value === 'system') style.removeProperty('--vg-motion')
			else style.setProperty('--vg-motion', value === 'less' ? '0' : '1')
		}
	},
	{
		id: 'masterVolume',
		label: 'Volume',
		section: 'sound',
		kind: 'number',
		min: 0,
		max: 1,
		step: 0.05,
		show: percent,
		default: 1,
		initial: (client) => client.sounds.level('master'),
		apply: (client, value) => client.sounds.setLevel('master', value)
	},
	{
		id: 'musicVolume',
		label: 'Music',
		section: 'sound',
		kind: 'number',
		min: 0,
		max: 1,
		step: 0.05,
		show: percent,
		default: 0.6,
		initial: (client) => client.sounds.level('music'),
		apply: (client, value) => client.sounds.setLevel('music', value)
	},
	{
		id: 'effectsVolume',
		label: 'Effects',
		section: 'sound',
		kind: 'number',
		min: 0,
		max: 1,
		step: 0.05,
		show: percent,
		default: 1,
		initial: (client) => client.sounds.level('effects'),
		apply: (client, value) => client.sounds.setLevel('effects', value)
	},
	{
		id: 'voiceVolume',
		label: 'Voices',
		hint: 'What is said: the lines of a cinematic, a unit’s answers',
		section: 'sound',
		kind: 'number',
		min: 0,
		max: 1,
		step: 0.05,
		show: percent,
		default: 0.8,
		initial: (client) => client.sounds.level('voice'),
		apply: (client, value) => client.sounds.setLevel('voice', value)
	},
	{
		id: 'ambienceVolume',
		label: 'Ambience',
		hint: 'The sounds of the place: wind, water, birds',
		section: 'sound',
		kind: 'number',
		min: 0,
		max: 1,
		step: 0.05,
		show: percent,
		default: 0.5,
		initial: (client) => client.sounds.level('ambience'),
		apply: (client, value) => client.sounds.setLevel('ambience', value)
	},
	{
		id: 'interfaceVolume',
		label: 'Interface',
		hint: 'The clicks of the buttons and the menus, the alerts',
		section: 'sound',
		kind: 'number',
		min: 0,
		max: 1,
		step: 0.05,
		show: percent,
		default: 0.8,
		initial: (client) => client.sounds.level('interface'),
		apply: (client, value) => client.sounds.setLevel('interface', value)
	},
	{
		id: 'hints',
		label: 'Hints',
		hint: 'The game’s hints as it is played: what to try, where to look',
		section: 'interface',
		kind: 'toggle',
		default: true,
		apply: (client, value) => client.ui.setHints(value)
	},
	{
		id: 'subtitles',
		label: 'Subtitles',
		hint: 'What is said shown as a film’s subtitles, or in its box with who says it',
		section: 'interface',
		kind: 'choice',
		options: [
			{ value: 'game', label: 'As the game has it' },
			{ value: 'on', label: 'Subtitles' },
			{ value: 'off', label: 'In a box' }
		],
		default: 'game',
		apply: (client, value) => client.ui.setDialogPrefs({ ...client.ui.dialogPrefs(), subtitles: value === 'game' ? undefined : value === 'on' })
	},
	{
		id: 'textSpeed',
		label: 'Text speed',
		hint: 'How fast what is said is typed out',
		section: 'interface',
		kind: 'choice',
		options: TEXT_SPEEDS.map(([value, label]) => ({ value, label })),
		default: '1',
		apply: (client, value) => client.ui.setDialogPrefs({ ...client.ui.dialogPrefs(), textSpeed: value === 'instant' ? Infinity : Number(value) || 1 })
	},
	{
		id: 'hudSize',
		label: 'HUD size',
		section: 'interface',
		kind: 'number',
		min: 0.5,
		max: 2,
		step: 0.05,
		show: percent,
		default: 1,
		// kept under a key of its own before there were settings
		initial: (client) => Number(client.runtime.storage.read('hud-size', { legacy: 'hud-size' })) || undefined,
		apply: (client, value) => client.ui.setHudSize(value)
	},
	{
		id: 'padSigns',
		label: 'Controller buttons',
		hint: 'Whose names the buttons of a controller are shown with',
		section: 'game',
		kind: 'choice',
		options: [
			{ value: 'auto', label: 'As the controller' },
			{ value: 'xbox', label: 'Xbox' },
			{ value: 'playstation', label: 'PlayStation' },
			{ value: 'generic', label: 'Plain letters' }
		],
		default: 'auto',
		shown: () => pads.connected(),
		apply: (_client, value) => choosePadKind(value as PadKind | 'auto')
	},
	{
		id: 'padShakes',
		label: 'Controller vibration',
		section: 'game',
		kind: 'toggle',
		default: true,
		shown: () => pads.connected(),
		apply: (_client, on) => (pads.shakes = on)
	},
	{
		// the player's own keys, by action (`client.keys`): they have a screen of their own
		id: 'keys',
		label: 'Keys',
		kind: 'text',
		hidden: true,
		default: '{}',
		apply: (client, value) => {
			let kept: unknown
			try {
				kept = JSON.parse(value)
			} catch {
				// not what was kept: the keys the actions come with
			}
			client.keys.load(kept && typeof kept === 'object' ? (kept as KeptBindings) : undefined)
		}
	}
]

/**
 * The setting `language` of a game with languages (`GameView.languages`, campaign plan LO1): one of them, each by
 * what it is called in itself, the browser's where the game has it, else the game's first. On the screen with two
 * or more; put to use as `client.words.use`
 *
 * @internal
 */
export function languageSetting(languages: Languages): SettingDef {
	const ids = Object.keys(languages)
	return {
		id: 'language',
		label: 'Language',
		hint: 'What the game says things in',
		section: 'interface',
		kind: 'choice',
		options: ids.map((id) => {
			const given = languages[id]
			return { value: id, label: languageName(id, typeof given === 'function' ? undefined : given) }
		}),
		default: matchLanguage(browserLanguages(), ids) ?? ids[0],
		hidden: ids.length < 2,
		apply: (client, value) =>
			void client.words
				.use(value)
				.catch((error: unknown) => client.log.warn('client', `the language ${value} could not be fetched`, { language: value, error: String(error) }))
	}
}

/** Where the values are kept: one record for every game, so that the view scrolls the same in each */
const KEY = 'settings'

/**
 * The settings as a store keeps them: one record, of every value of every game the player has played
 *
 * @beta
 */
export interface SettingsRecord {
	/** The id the settings are kept under: one record for all games */
	id: string
	/** The kept values by setting id */
	values: Record<string, SettingValue>
}

/**
 * Where the settings are kept (`launch({ settings: { store } })`): the browser's when none is given
 *
 * @beta
 */
export type SettingsStore = Store<SettingsRecord>

/**
 * The settings of this browser: the one record, as a JSON object under the app's name in `localStorage` (`storage`, its
 * runtime's; the page's when left out), which is how they have always been kept
 *
 * @beta
 */
export function browserSettings(storage: KeptStorage = pageStorage): SettingsStore {
	const read = (): SettingsRecord | undefined => {
		try {
			const values = JSON.parse(storage.read(KEY) ?? '{}')
			return values && typeof values === 'object' ? { id: KEY, values } : undefined
		} catch {
			return undefined
		}
	}
	return {
		async list() {
			const record = read()
			return record ? [record] : []
		},
		async read(id) {
			return id === KEY ? read() : undefined
		},
		async write(record) {
			storage.keep(KEY, JSON.stringify(record.values))
		},
		async remove() {
			storage.keep(KEY, null)
		}
	}
}

/** What a store keeps of the settings, before a game reads them: what the engine is made with is asked of them first */
export async function readSettings(store: SettingsStore = browserSettings()): Promise<Record<string, SettingValue> | undefined> {
	try {
		return (await store.read(KEY))?.values
	} catch {
		return undefined
	}
}

/**
 * Puts the language the settings keep to use on words with no game running (the app's menus): the one the player
 * chose, else the browser's where the game has it. Never rejects: a language that cannot be fetched leaves the one in use
 *
 * @internal
 */
export async function useKeptLanguage(words: Words, store: SettingsStore): Promise<void> {
	if (!words.languages.length) return
	const kept = await readSettings(store)
	const chosen = typeof kept?.language === 'string' ? kept.language : matchLanguage(browserLanguages(), words.languages)
	if (chosen !== undefined) await words.use(chosen).catch(() => {})
}

/**
 * Puts how much the player said the interface moves on what an app draws (the setting `motion`, as a game does on its
 * own element), with no game running
 *
 * @internal
 */
export async function useKeptMotion(element: HTMLElement, store: SettingsStore): Promise<void> {
	const motion = (await readSettings(store))?.motion
	if (motion === 'less' || motion === 'full') element.style.setProperty('--vg-motion', motion === 'less' ? '0' : '1')
	else element.style.removeProperty('--vg-motion')
}

/**
 * Sets one setting where the settings are kept, with no game running: the lobby keeps the name a player goes by. The
 * others kept are kept as they are
 */
export async function writeSetting(store: SettingsStore, id: string, value: SettingValue): Promise<void> {
	try {
		const values = (await readSettings(store)) ?? {}
		await store.write({ id: KEY, values: { ...values, [id]: value } })
	} catch {
		// not kept: the next time asks again
	}
}

/**
 * The player's settings, while a game runs (`client.settings`): each read and set by id, told of as they change, put
 * back as they were. The settings screen draws it (a controller of S46). What was kept is read from the store
 * (`ready`), which the client waits for before the game starts; a value set before it is read is the one read over
 */
/**
 * What a screen of the settings draws: the settings while a game runs (`Settings`), or kept with no game running (`StoredSettings`)
 *
 * @beta
 */
export interface SettingsLike {
	/** Every setting there is, in order: the client's, the game's own after them. A signal */
	readonly list: Accessor<readonly SettingDef[]>
	/** What a setting is set to now. A signal: what reads it follows it */
	get<V extends SettingValue = SettingValue>(id: string): V
	/** Sets a setting: made to fit it, kept for the next games */
	set(id: string, value: SettingValue): void
	/** Puts one setting, or every one on the settings screen, back to what it is when nothing is set */
	reset(id?: string): void
	/** Whether the settings screen lists a setting: not `hidden`, and, while a game runs, its `shown` says so for it */
	shown(def: SettingDef): boolean
	/** The pages the game lays them out on (`GameSettings.pages`): one list by section when left out */
	readonly pages?: readonly SettingsPage[]
}

/**
 * The settings a game has, in order: the client's, as the game changes them (its language first, where it has
 * languages), and the game's own after them
 */
export function settingDefs(game: GameSettings | undefined, languages?: Languages): SettingDef[] {
	const hidden = new Set(game?.hide ?? [])
	const defs = new Map<string, SettingDef>()
	const ownLanguage = languages && Object.keys(languages).length ? [languageSetting(languages)] : []
	for (const def of [...ownLanguage, ...CLIENT_SETTINGS, ...(game?.add ?? [])]) {
		if (hidden.has(def.id)) continue
		const changed = game?.change?.[def.id]
		const made = (changed ? { ...def, ...changed } : def) as SettingDef
		defs.set(made.id, made)
	}
	return [...defs.values()]
}

/**
 * A value made to fit its setting: of its kind, in its range, one of its options
 *
 * @beta
 */
export function fitSetting(def: SettingDef, value: unknown): SettingValue {
	switch (def.kind) {
		case 'toggle':
			return typeof value === 'boolean' ? value : def.default
		case 'number': {
			const number = typeof value === 'number' && Number.isFinite(value) ? value : def.default
			return Math.min(def.max, Math.max(def.min, number))
		}
		case 'choice':
			return def.options.some((option) => option.value === value) ? (value as string) : def.default
		case 'text':
			return typeof value === 'string' ? value : def.default
		case 'color':
			return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : def.default
	}
}

/**
 * The settings of a running game: their definitions, their values as signals and their store, with the client's own and the game's after them
 *
 * @beta
 */
export class Settings implements SettingsLike {
	/** The pages the game lays them out on (`GameSettings.pages`): one list by section when left out */
	readonly pages?: readonly SettingsPage[]
	private readonly defs = new Map<string, SettingDef>()
	private readonly values = createSignal<Record<string, SettingValue>>({})
	private readonly listeners = new Set<(id: string, value: SettingValue) => void>()
	/** Every value kept for any game, as the store last had them: written back with this game's, so that none is lost */
	private kept: Record<string, SettingValue> = {}
	/** Every setting there is, in order: the client's, the game's own after them */
	readonly list: Accessor<readonly SettingDef[]>
	/** Done when what was kept is read and in use. Never rejects: a store that cannot be read leaves the defaults */
	readonly ready: Promise<void>

	constructor(
		private readonly client: GameClientApi,
		/** The game's own, and what it does to the client's (`GameView.hud.settings`) */
		game: GameSettings | undefined,
		/** Where the values are kept: the app's (`RuntimeOptions.stores`), else the browser's under the client's app's name, when none is given */
		private readonly store: SettingsStore = client.runtime.stores.settings ?? browserSettings(client.runtime.storage),
		/** The game's languages (`GameView.languages`): the setting `language` chooses one */
		languages?: Languages
	) {
		const ordered = settingDefs(game, languages)
		for (const def of ordered) this.defs.set(def.id, def)
		this.list = () => ordered
		if (game?.pages?.length) this.pages = game.pages
		const values: Record<string, SettingValue> = {}
		for (const def of ordered) values[def.id] = this.fit(def, def.initial?.(client) ?? def.default)
		this.values[1](values)
		this.ready = this.load()
	}

	/** Whether the settings screen lists a setting: not `hidden`, and its own `shown` says yes for the client */
	shown(def: SettingDef): boolean {
		return !def.hidden && (!def.shown || def.shown(this.client))
	}

	/** Reads what is kept again, where another game of the page's may have set it, and puts to use what is not as it was */
	async reread(): Promise<void> {
		const before = this.values[0]()
		await this.load((def, value) => value !== before[def.id])
	}

	/** Reads what was kept, and puts it to use over the defaults: every setting, or those that are to be */
	private async load(due?: (def: SettingDef, value: SettingValue) => boolean): Promise<void> {
		try {
			this.kept = (await this.store.read(KEY))?.values ?? {}
		} catch (error) {
			this.client.log.warn('client', 'the settings could not be read: the defaults are used', { error: String(error) })
			return
		}
		const values = { ...this.values[0]() }
		for (const def of this.list()) if (this.kept[def.id] !== undefined) values[def.id] = this.fit(def, this.kept[def.id])
		this.values[1](values)
		if (!due) this.applyAll()
		else for (const def of this.defs.values()) if (due(def, values[def.id])) this.applyOne(def, values[def.id])
	}

	/** Puts every value to use: the client does, once what they act on is there */
	applyAll(): void {
		for (const def of this.defs.values()) this.applyOne(def, this.values[0]()[def.id])
	}

	private applyOne(def: SettingDef, value: SettingValue): void {
		try {
			;(def.apply as ((client: GameClientApi, value: SettingValue) => void) | undefined)?.(this.client, value)
		} catch (error) {
			this.client.log.warn('client', `the setting ${def.id} could not be put to use`, { setting: def.id, error: String(error) })
		}
	}

	/** A value made to fit its setting: of its kind, in its range, one of its options */
	private fit(def: SettingDef, value: unknown): SettingValue {
		return fitSetting(def, value)
	}

	/** The setting of an id, as it is defined */
	def(id: string): SettingDef | undefined {
		return this.defs.get(id)
	}

	/** What a setting is set to now. A signal: what reads it follows it */
	get<V extends SettingValue = SettingValue>(id: string): V {
		const value = this.values[0]()[id]
		if (value === undefined) throw new Error(`There is no setting "${id}"`)
		return value as V
	}

	/** Sets a setting: made to fit it, put to use, kept for the next games, and told to who listens */
	set(id: string, value: SettingValue): void {
		const def = this.defs.get(id)
		if (!def) throw new Error(`There is no setting "${id}"`)
		const fitted = this.fit(def, value)
		if (fitted === this.values[0]()[id]) return
		this.values[1]({ ...this.values[0](), [id]: fitted })
		this.applyOne(def, fitted)
		this.keep()
		for (const listener of this.listeners) listener(id, fitted)
	}

	/** Puts one setting, or every one on the settings screen (not those that are `hidden`), back to what it is when nothing is set */
	reset(id?: string): void {
		if (id !== undefined) {
			const def = this.defs.get(id)
			if (def) this.set(def.id, def.default)
			return
		}
		for (const def of this.defs.values()) if (!def.hidden) this.set(def.id, def.default)
	}

	/** Told each time a setting changes. Gives back what stops it */
	onChange(listener: (id: string, value: SettingValue) => void): () => void {
		this.listeners.add(listener)
		return () => this.listeners.delete(listener)
	}

	/** Every value, as plain data */
	snapshot(): Record<string, SettingValue> {
		return { ...this.values[0]() }
	}

	private keep(): void {
		// those of other games are kept too: a record for all of them
		const values = { ...this.kept, ...this.values[0]() }
		this.kept = values
		this.store
			.write({ id: KEY, values })
			.catch((error: unknown) => this.client.log.warn('client', 'the settings were not kept', { error: String(error) }))
	}
}

/**
 * A page of the settings screen, as a game lays it out (`GameSettings.pages`)
 *
 * @beta
 */
export interface SettingsPage {
	/** Its id: what the player's language words it by (`setting.page.<id>`) */
	id: string
	/** What it is called, in a word: its id when left out */
	label?: string
	/** The ids of its settings, in order. One the game has not, or that is not shown now, is left out */
	settings: readonly string[]
	/** Something of the game's own under them: how it is played, who made it. Given the client while a game runs */
	below?: (client?: HudClient) => JSX.Element
}

/**
 * What a game says of the settings (`GameView.hud.settings`)
 *
 * @beta
 */
export interface GameSettings {
	/**
	 * The settings on pages, one shown at a time, in this order: the few that players look for, sorted as they think of
	 * them. What is on none of them goes on a last page, "More". One long list by section when left out
	 */
	pages?: readonly SettingsPage[]
	/** Settings of the game's own, after the client's */
	add?: SettingDef[]
	/** The client's it leaves out, by id: a game with no blood, or a view that does not scroll */
	hide?: string[]
	/** What it changes of the client's, by id: another default, another range, other words */
	change?: Record<string, Partial<SettingDef>>
}

/**
 * The settings with no game running: a screen of them before the game (a start menu's Settings, `settingsScene`).
 * The client's and the game's own (`GameView.hud.settings`), as a game would list them, their values read from where they
 * are kept (`ready`) and written back as they are set, for the next game to read as it starts. What a setting does to
 * the client (`apply`) waits for one; what one is before it was ever set (`initial`) is its default here
 *
 * @beta
 */
export class StoredSettings implements SettingsLike {
	/** The pages the game lays them out on (`GameSettings.pages`): one list by section when left out */
	readonly pages?: readonly SettingsPage[]
	private readonly defs = new Map<string, SettingDef>()
	private readonly values = createSignal<Record<string, SettingValue>>({})
	/** Every setting there is, in order: the client's, then the game's own */
	readonly list: Accessor<readonly SettingDef[]>
	/** Done when what was kept is read and shown. Never rejects: a store that cannot be read leaves the defaults */
	readonly ready: Promise<void>

	constructor(
		/** The game's own, and what it does to the client's (`GameView.hud.settings`) */
		game?: GameSettings,
		/** Where the values are kept: the browser's when none is given */
		private readonly store: SettingsStore = browserSettings(),
		/** The game's languages (`GameView.languages`): the setting `language` chooses one */
		languages?: Languages
	) {
		const ordered = settingDefs(game, languages)
		for (const def of ordered) this.defs.set(def.id, def)
		this.list = () => ordered
		if (game?.pages?.length) this.pages = game.pages
		const values: Record<string, SettingValue> = {}
		for (const def of ordered) values[def.id] = def.default
		this.values[1](values)
		this.ready = readSettings(store).then((kept) => {
			if (!kept) return
			const read = { ...this.values[0]() }
			for (const def of ordered) if (kept[def.id] !== undefined) read[def.id] = fitSetting(def, kept[def.id])
			this.values[1](read)
		})
	}

	/** The definition of the setting with that id, or undefined where there is none */
	def(id: string): SettingDef | undefined {
		return this.defs.get(id)
	}

	/** The value of a setting by its id, typed as `V`; throws where there is no such setting */
	get<V extends SettingValue = SettingValue>(id: string): V {
		const value = this.values[0]()[id]
		if (value === undefined) throw new Error(`There is no setting "${id}"`)
		return value as V
	}

	/** Sets a setting, fitted to its definition; the store keeps it and what listens hears of it. Throws where there is no such setting */
	set(id: string, value: SettingValue): void {
		const def = this.defs.get(id)
		if (!def) throw new Error(`There is no setting "${id}"`)
		const fitted = fitSetting(def, value)
		if (fitted === this.values[0]()[id]) return
		this.values[1]({ ...this.values[0](), [id]: fitted })
		// after the one before it: each reads what is kept, sets its own and writes it all back, so two at once (every
		// setting "Reset all" puts back) would each read what was there before either, and the last written would be all
		// that is kept
		this.writing = this.writing.then(() => writeSetting(this.store, id, fitted))
	}

	/** The settings being written, one after the other (`set`): what the next waits for. Never rejects (`writeSetting`) */
	private writing: Promise<void> = Promise.resolve()

	/** Puts a setting back to its default, or every setting not hidden when no id is given */
	reset(id?: string): void {
		if (id !== undefined) {
			const def = this.defs.get(id)
			if (def) this.set(def.id, def.default)
			return
		}
		for (const def of this.defs.values()) if (!def.hidden) this.set(def.id, def.default)
	}

	/** Whether the settings screen lists a setting: with no game running, whatever is not `hidden` */
	shown(def: SettingDef): boolean {
		return !def.hidden
	}
}
