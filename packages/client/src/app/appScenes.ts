/*
 * The scenes a game of `npm create @v12-engine` is made of, in one call (master plan FG1): the start screen, the game,
 * the settings, a random map, the map editor, a server to play on. What a project's `main.ts` was a hundred lines of
 * branches for is `startApp({ target, game, scenes: appScenes({ game, editor, server: true }) })`, and the list it
 * returns is a plain array the project adds to or takes from.
 */
import type { CreditsSceneOptions } from './creditsScene'
import { type Game, type GameMap, isGame, startOf } from '@v12-engine/engine'
import { type LoadedGame, readyGame } from '#client/client/game'
import type { GameSource } from '#client/client/prepare'
import { isDev } from '#client/client/dev'
import { lazyScene } from './lazy'
import type { RandomMapSceneOptions } from './randomMapScene'
import { menuScene } from './menuScene'
import { serverAddress } from './serverAddress'
import { type AppEditorScene, type GameScene, type LazyScene, type MenuScene, type Scene, sceneRef } from './types'

/** The scenes `appScenes` makes, by the names of `AppScenesOptions.ids` */
type SceneKey = 'home' | 'play' | 'editor' | 'server' | 'settings' | 'random' | 'credits' | 'profile'

/**
 * What a scene `appScenes` makes is changed in place by (`AppScenesOptions.scenes`)
 *
 * @beta
 */
export interface AppSceneChange {
	/** Its id, in place of the usual one */
	id?: string
	/** Its name, in place of the usual one */
	name?: string
	/** What its button says on the start screen: the name when left out and one is given */
	label?: string
	/** The game's loading screen (`GameScene.loading`): for `play`, and for the editor's Play here with it */
	loading?: GameScene['loading']
}

/**
 * What `appScenes` makes the scenes from
 *
 * @beta
 */
export interface AppScenesOptions {
	/**
	 * The game (`createGame`): its rules say what the start screen shows (its name, its units, whether it makes random
	 * maps), and its view (`Game.view(() => import('./view'))`), with the client that draws it, is fetched as a scene
	 * first plays it, so that the start screen shows at once. Its maps and its start are the scenes' where `maps` and
	 * `onStart` are left out. Or one loaded already (`LoadedGame`), with its `maps` said
	 */
	game: Game<unknown> | LoadedGame
	/**
	 * The game's maps by name, in the place of the game's (`Game.maps`). The first is the one a game is on when nothing
	 * says which. Each is the map, or what gives it (`mapsFrom` of a lazy glob): a map given so is fetched and read as a
	 * scene opens on it, and not as the page loads
	 */
	maps?: Readonly<Record<string, GameMap | (() => Promise<GameMap>)>>
	/** The map a game starts on: a name of `maps`, or what makes one. The first of `maps` when left out */
	map?: string | (() => GameMap | Promise<GameMap>)
	/** What happens as a game starts, before anyone plays: computer players seated, a mission given. The game's (`Game.onStart`) when left out */
	onStart?: GameSource['onStart']
	/** Whether the game (`play`) can be saved and loaded from its HUD, as `GameScene.saves`: `{}` for the client's defaults. No saving when left out */
	saves?: GameScene['saves']
	/** The debug panel in the game (🐞 on the top bar, Alt+Shift+D) and its cheats: on while the app is being developed (its runtime's `dev`) when left out, and the start screen's server lines with it */
	debug?: boolean
	/**
	 * The start screen's own words: its title and description (the rules' name and "A game made with V12." when
	 * left out), lines added to what it says of the game (`details`), buttons added after the ones the scenes give
	 */
	menu?: Partial<Pick<MenuScene, 'name' | 'title' | 'description' | 'details' | 'buttons' | 'background'>>
	/**
	 * The map editor as a scene (Map editor on the start screen, `/?editor`), made by what is given: the editor's
	 * `editorScene` (`@v12-engine/editor`) for one that opens on the first map, with Play here into the game's
	 * scene, or a function that sets it up as the game wants (`(scene) => editorScene({ ...scene, extensions })`), or
	 * that fetches the editor's package as it opens and gives back its `editorScene` (a promise: the start screen then
	 * carries none of the editor). Asked as the scene first opens. The page imports
	 * `@v12-engine/editor/styles.css` beside it. None when left out: the page has none of the editor's code
	 */
	editor?: (scene: AppEditorScene) => Scene | Promise<Scene>
	/**
	 * A server to play on: `true` for one game at a time on the machine the page came from (`npm run server`, port
	 * 8787; `/?server=ws://host:port` names another), `{ url }` for a given one, `{ rooms: true }` for a server of many
	 * games (Find a game, `/?find-game`)
	 */
	server?: boolean | { url?: string; rooms?: boolean }
	/** A random map's scene (the rules' generator set as the player likes, played): when the rules have a generator, unless `false` */
	randomMap?: boolean
	/**
	 * What makes the worker the random map's preview is made in (`RandomMapSceneOptions.generatorWorker`): the starters'
	 * `generate.worker.ts`. This thread when left out
	 */
	generatorWorker?: RandomMapSceneOptions['generatorWorker']
	/** The settings scene: on unless `false` */
	settings?: boolean
	/** The credits (`creditsScene`): who made the game, by parts, and a track under them. No Credits without */
	credits?: Pick<CreditsSceneOptions, 'title' | 'sections' | 'music' | 'speed'>
	/** The player's profile of the game (`profileScene`): what they played and the achievements (`GameView.achievements`). None unless `true` */
	profile?: boolean
	/**
	 * The start screen as a project wants it, declared here and not patched on the list after (`home.buttons.unshift`):
	 * `buttons` come first, before the ones the scenes give (the campaign's menu), `after` last (Exit); `behind` is the
	 * game played under the buttons (`MenuDef.behind`), `component` the screen drawn in place of the client's
	 * (`MenuDef.component`; `mount`, the same drawn into an element), `pointerThrough` the pointer let through the screen to the game behind it, for a menu
	 * drawn in the game's world (`MenuDef.pointerThrough`)
	 */
	home?: {
		buttons?: MenuScene['buttons']
		after?: MenuScene['buttons']
		behind?: MenuScene['behind']
		component?: MenuScene['component']
		mount?: MenuScene['mount']
		pointerThrough?: boolean
	}
	/**
	 * Scenes of the project's own, in the list after the ones above (the campaign's menu and its missions). Their
	 * buttons are `home.buttons`
	 */
	extra?: readonly Scene[]
	/**
	 * Each scene made, renamed or wrapped in place: its `id` (in place of `ids`), its `name` (the campaign's "Free play"
	 * for `play`), the `label` of its button on the start screen, and, for `play`, the `loading` its screen has
	 * (`GameScene.loading`). The name and the label are one thing said once: `label` is the `name` when left out
	 */
	scenes?: Partial<Record<SceneKey, AppSceneChange>>
	/**
	 * The ids of the scenes, where a project wants others: `home`, `play`, `editor`, `server`, `settings`, `random`, `credits`, `profile`
	 *
	 * @deprecated `scenes: { play: { id } }` says it beside the name
	 */
	ids?: Partial<Record<'home' | 'play' | 'editor' | 'server' | 'settings' | 'random' | 'credits' | 'profile', string>>
}

/**
 * The scenes a game is made of, as a list for `startApp`: the start screen (`home`: what the game is, and a button
 * for each scene), the game (`play`), the settings, a random map when the rules generate one, the map editor and a
 * server when asked. The list is a plain array: a project adds its own scenes to it, or takes one away
 *
 *     startApp({ target: '#game', game, scenes: appScenes({ game, editor, server: true }), start: 'home' })
 *
 * `sceneAsked` picks the scene the address names (`/?editor`), for `start`
 *
 * @public
 */
export function appScenes(options: AppScenesOptions): Scene[] {
	const given = options.game
	const rules = isGame(given) ? given.toRules() : given.rules
	const maps = options.maps ?? (isGame(given) ? given.toMaps() : undefined)
	if (!maps) throw new Error('appScenes: a game loaded already (`LoadedGame`) wants its maps beside it (`maps`)')
	const onStart = options.onStart ?? (isGame(given) ? startOf(given) : undefined)
	// the game got ready (its view fetched, once) as a scene first plays it, and known to the page from then on: what
	// arrives naming it (a replay, a server's welcome, a save) finds it. One loaded already is known at once
	if (!isGame(given)) void readyGame(given)
	const gameOf = (): Promise<LoadedGame> => readyGame(given)
	const ids = {
		home: 'home',
		play: 'play',
		editor: 'editor',
		server: 'server',
		settings: 'settings',
		random: 'random',
		credits: 'credits',
		profile: 'profile',
		...options.ids
	}
	const changes = options.scenes ?? {}
	for (const key of Object.keys(ids) as SceneKey[]) {
		const id = changes[key]?.id
		if (id) ids[key] = id
	}
	/** A scene's name where the project gave one, else the usual; its button's label likewise */
	const named = (key: SceneKey, usual: string) => changes[key]?.name ?? usual
	const labelOf = (key: SceneKey, usual: string) => changes[key]?.label ?? changes[key]?.name ?? usual
	const names = Object.keys(maps)
	if (!names.length) throw new Error('appScenes: the game has no maps: give it one, made in code (createMap) or in the editor')
	const firstName = typeof options.map === 'string' ? options.map : names[0]
	if (typeof options.map === 'string' && !maps[options.map])
		throw new Error(`appScenes: there is no map "${options.map}": the maps are ${names.join(', ')}`)
	// a copy each time: a game changes nothing of what the next one starts from. A map that is fetched is, as it is asked for
	// (the code that does it loads with the scene)
	const mapOf = (name: string) => import('./appMap').then((module) => module.appMap(maps, name))
	const mapNamed = typeof options.map === 'function' ? options.map : () => mapOf(firstName)
	const exit = { label: 'Home', scene: sceneRef(ids.home) }
	const details: NonNullable<MenuScene['details']> = []
	// the server's command and address, on the start screen of a page being developed (with its debug tools) only
	const developing = options.debug ?? isDev()
	const buttons: MenuScene['buttons'] = []
	const scenes: Scene[] = []

	// each scene's code (and the game's, for those that play it) fetched as it first opens, or as the pointer is over
	// its button: the start screen is all that loads with the page. A name the project gives a scene after (the
	// campaign's Free play) is the one it keeps
	// what each names is said with it, for `startApp` to check before anything is fetched
	const play: LazyScene = lazyScene(
		ids.play,
		named('play', rules.name),
		async () => {
			const [{ gameScene }, game] = await Promise.all([import('./gameScene'), gameOf()])
			const made = gameScene({
				id: ids.play,
				name: play.name,
				game,
				map: (args) => (args.map !== undefined && Object.hasOwn(maps, args.map) ? mapOf(args.map) : mapNamed()),
				onStart,
				debug: options.debug,
				exit,
				...(options.saves && { saves: options.saves })
			})
			if (changes.play?.loading) made.loading = changes.play.loading
			return made
		},
		{ names: [exit.scene], kind: 'game', ...(typeof options.map !== 'function' && { shows: { map: firstName } }) }
	)
	scenes.push(play)
	buttons.push({ label: labelOf('play', 'Play'), scene: play })

	if (options.randomMap !== false && rules.generator) {
		const random: LazyScene = lazyScene(
			ids.random,
			named('random', 'A random map'),
			async () => {
				const [{ randomMapScene }, game] = await Promise.all([import('./randomMapScene'), gameOf()])
				return randomMapScene({
					id: ids.random,
					name: random.name,
					game,
					play,
					generatorWorker: options.generatorWorker,
					back: { scene: sceneRef(ids.home) }
				})
			},
			{ names: [play, sceneRef(ids.home)] }
		)
		scenes.push(random)
		buttons.push({ label: labelOf('random', 'Random map'), scene: random })
	}
	const { editor: editorOf } = options
	if (editorOf) {
		const editor: LazyScene = lazyScene(
			ids.editor,
			named('editor', 'Map editor'),
			async () => {
				const [game, first] = await Promise.all([gameOf(), mapNamed()])
				return editorOf({
					id: ids.editor,
					name: editor.name,
					game,
					// it starts on the game's first map, as a file of the project: Save writes it back
					startMap: () => structuredClone(first),
					startFile: firstName,
					play,
					exit
				})
			},
			{ names: [play, exit.scene], kind: 'editor' }
		)
		scenes.push(editor)
		buttons.push({ label: labelOf('editor', 'Map editor'), scene: editor })
	}
	if (options.server) {
		const given = typeof options.server === 'object' ? options.server : {}
		if (given.rooms) {
			const online: LazyScene = lazyScene('online', 'Online game', () =>
				import('./online').then((module) => module.onlineScene({ name: online.name }))
			)
			const find: LazyScene = lazyScene(
				'find-game',
				'Find a game',
				() => import('./findGame').then((module) => module.findGameScene({ name: find.name })),
				{ names: [online] }
			)
			scenes.push(find, online)
			// the command and the address are a developer's: a player's menu shows neither
			if (developing) details.push({ label: 'Server', value: 'npm run server: Find a game lists its games' })
			buttons.push({ label: 'Find a game', scene: find })
		} else {
			const url = serverAddress(given.url)
			const server: LazyScene = lazyScene(
				ids.server,
				named('server', `${rules.name} on the server`),
				async () => {
					const [{ serverScene }, game] = await Promise.all([import('./serverScene'), gameOf()])
					return serverScene({ id: ids.server, name: server.name, game, url, exit })
				},
				{ names: [exit.scene], kind: 'game' }
			)
			scenes.push(server)
			if (developing) details.push({ label: 'Server', value: `${url}, npm run server` })
			buttons.push({ label: labelOf('server', 'Play on the server'), scene: server })
		}
	}
	if (options.settings !== false) {
		const settings: LazyScene = lazyScene(
			ids.settings,
			named('settings', 'Settings'),
			async () => {
				const [{ settingsScene }, game] = await Promise.all([import('./settingsScene'), gameOf()])
				return settingsScene({ id: ids.settings, name: settings.name, game, back: { scene: sceneRef(ids.home) } })
			},
			{ names: [sceneRef(ids.home)] }
		)
		scenes.push(settings)
		buttons.push({ label: labelOf('settings', 'Settings'), scene: settings })
	}
	if (options.credits) {
		const given = options.credits
		const credits: LazyScene = lazyScene(
			ids.credits,
			named('credits', 'Credits'),
			async () =>
				(await import('./creditsScene')).creditsScene({ ...given, id: ids.credits, name: credits.name, back: { scene: sceneRef(ids.home) } }),
			{ names: [sceneRef(ids.home)] }
		)
		scenes.push(credits)
		buttons.push({ label: labelOf('credits', 'Credits'), scene: credits })
	}
	if (options.profile) {
		const profile: LazyScene = lazyScene(
			ids.profile,
			named('profile', 'Profile'),
			async () => {
				const [{ profileScene }, game] = await Promise.all([import('./profileScene'), gameOf()])
				return profileScene({ id: ids.profile, name: profile.name, game, back: { scene: sceneRef(ids.home) } })
			},
			{ names: [sceneRef(ids.home)] }
		)
		scenes.push(profile)
		buttons.push({ label: labelOf('profile', 'Profile'), scene: profile })
	}

	const fetched = names.every((name) => typeof maps[name] !== 'function')
	const nameOf = (name: string) => {
		const given = maps[name]
		return typeof given === 'function' ? name : given.name
	}
	const units = rules.units.length > 5 ? `${rules.units.length} types` : rules.units.map((unit) => unit.name).join(', ')
	const home = menuScene({
		id: ids.home,
		name: named('home', rules.name),
		title: rules.name,
		description: 'A game made with V12.',
		...(options.home?.behind && { behind: options.home.behind }),
		...(options.home?.component && { component: options.home.component }),
		...(options.home?.mount && { mount: options.home.mount }),
		...(options.home?.pointerThrough && { pointerThrough: true }),
		...options.menu,
		details: [
			{ label: 'Units', value: units },
			// a map not yet fetched is said by its file's name, and the players it holds are not known: none are said
			{ label: 'Maps', value: names.map((name) => nameOf(name)).join(', ') },
			...(fetched ? [{ label: 'Players', value: `up to ${Math.max(...names.map((name) => (maps[name] as GameMap).players.length))}` }] : []),
			...details,
			...(options.menu?.details ?? [])
		],
		buttons: [...(options.home?.buttons ?? []), ...buttons, ...(options.menu?.buttons ?? []), ...(options.home?.after ?? [])]
	})

	return [home, ...scenes, ...(options.extra ?? [])]
}

/**
 * The scene the page's address asks for, by id: `/?editor` opens the scene with the id `editor`, `/?server` the
 * server's, `/?find-game` the rooms'; `fallback` (the start screen) when it names none. For `startApp`'s `start`
 *
 * @public
 */
export function sceneAsked(
	scenes: readonly Scene[],
	fallback: string,
	search: string = typeof location === 'undefined' ? '' : location.search
): string {
	const asked = new URLSearchParams(search)
	for (const scene of scenes) if (asked.has(scene.id)) return scene.id
	return fallback
}
