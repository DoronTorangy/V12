import { type CinematicOutcome, createMap, type Game, type GameMap, type MapEnvironment } from '@v12-engine/engine'
import { framesDrawn } from '#client/client/framesDrawn'
import { asGameScene } from './gameSceneShape'
import type { Assets, MapPack } from '#client/client/assets'
import type { Cinematic, PlayOptions } from '#client/client/cinematic'
import type { CinematicDef } from '#client/client/cinematics/def'
import type { Playing } from '#client/client/cinematics/player'
import { type LoadedGame, readyGame } from '#client/client/game'
import type { GameClient } from '#client/client/GameClient'
import { type GameSource, prepareGame } from '#client/client/prepare'
import type { GameView } from '#client/client/view'
import type { GameScene, GoTo, SceneArgs, SceneRef } from './types'

/*
 * A scene that is only a cinematic (cinematic plan D4): a title sequence before the menu, a cut on a map of its own
 * between missions, a story told before a game starts. Most cinematics play in the game that is running, cued by its
 * rules (an intro, a boss coming in); this one has no game to play in, so the scene makes the least of one: the map
 * loaded into a world with the game's rules, held from its first tick (nothing moves but what the cinematic moves), no
 * computers, no replay, no saves, the fog lifted, and the HUD hidden before the first frame. The cinematic plays, and
 * when it ends or is skipped the scene goes where `then` says, with how it ended.
 *
 * It is a game scene (`GameScene`) like any, with the same loading and error screens: `gameScene` is the model.
 */

/**
 * Where a cinematic scene goes once its cinematic is over: a scene (with what it is opened with), or code that decides,
 * told how the cinematic ended (`ended`, `skipped`, `stopped`) and given the way to other scenes
 *
 * @beta
 */
export type CinematicSceneThen =
	{ scene?: SceneRef<any>; args?: SceneArgs<Record<string, unknown>> } | ((outcome: CinematicOutcome, goTo: GoTo) => void)

/**
 * What a cinematic scene is made with (`cinematicScene`): the map and the rules as `gameScene` takes them, the
 * cinematic, how it is played, and where the scene goes after
 *
 * @beta
 */
export interface CinematicSceneOptions extends Omit<GameSource, 'game' | 'map' | 'player' | 'debug' | 'environment' | 'editing' | 'generated'> {
	/** The scene's id, by which the app and `goTo` open it */
	id: string
	/**
	 * The game whose rules and view the cinematic plays under: one made by `createGame`, whose view is fetched as the scene is first
	 * opened (`rules.view(() => import('./view'))`), or one loaded already (`LoadedGame`)
	 */
	game: Game<unknown> | LoadedGame
	/** What it is called: on its loading screen, the list of scenes. The cinematic's name or id when left out */
	name?: string
	/**
	 * The map it plays on, or what makes one each time the scene is opened. A world made in code (`world`) may stand for
	 * it. `'none'` for no world at all: a black stage (a title sequence), where the screen, dialog, picture and sound
	 * lanes play and what the cinematic puts down (a prop) shows, with no ground, water or sky @beta
	 */
	map?: GameMap | 'none' | ((args: SceneArgs) => GameMap | Promise<GameMap>)
	/** The game's look for this scene: another one, or its own changed */
	view?: GameView | ((view: GameView) => GameView)
	/** A look to play the map with, over its own: one of the game's by name (`GameView.world.environments`) or one given whole */
	environment?: string | MapEnvironment
	/**
	 * The cinematic: one of the view's by its id (`GameView.cinematics.defs`), a def (`CinematicDef`, as `readCinematic` reads
	 * a file of the editor's), or a script
	 */
	cinematic: string | CinematicDef | Cinematic
	/**
	 * How it is played (`PlayOptions`): over what the def or the view's entry says. `hold` is always on (the world stands
	 * still for it), the HUD is away, and `back` changes nothing (the scene ends with it)
	 */
	play?: PlayOptions
	/** What it is handed (`Cinematic`'s params), over `play.params` */
	params?: Record<string, unknown>
	/** Whether Esc skips it. Yes when left out */
	skippable?: boolean
	/** Where to go once it is over: the list of scenes when left out */
	then?: CinematicSceneThen
	/** All of the map seen, the fog lifted: yes when left out (a cinematic is not a game the player plays) */
	reveal?: boolean
	/** Where the view starts before the cinematic's first shot, in the place of the first player's start */
	lookAt?: { x: number; z: number }
	/** A view of the map to start with, by its name (`MapCamera`) */
	startView?: string
	/** The files the map brings with it (`MapPack`) */
	pack?: MapPack
	/** Where the game's files are */
	assets?: { base?: string } | Assets
	/** Where the HUD's way out goes (the pause menu's line): `then`'s scene when left out */
	exit?: GameScene['exit']
	/** What shows while the scene loads, as `GameScene.loading` takes it */
	loading?: GameScene['loading']
	/** What shows when loading fails, as `GameScene.error` takes it */
	error?: GameScene['error']
	/** What runs when the game crashes while the cinematic plays, as `GameScene.onCrash` takes it */
	onCrash?: GameScene['onCrash']
}

/**
 * A scene that is only a cinematic: see the top of this file
 *
 *     cinematicScene({ id: 'intro', game, world: makeWorld, cinematic: readCinematic(introFile), then: { scene: menu } })
 *
 * @public
 */
export function cinematicScene(options: CinematicSceneOptions): GameScene {
	const { id, game, cinematic, then, loading, error, onCrash } = options
	const viewOf = (loaded: LoadedGame) => (typeof options.view === 'function' ? options.view(loaded.view) : (options.view ?? loaded.view))
	const named = typeof cinematic === 'string' ? cinematic : typeof cinematic === 'object' ? (cinematic.name ?? cinematic.id) : undefined
	const name = options.name ?? named ?? 'Cinematic'
	const exit = options.exit ?? (then && typeof then === 'object' && then.scene ? { label: 'Skip', scene: then.scene } : undefined)
	return asGameScene({
		id,
		name,
		...(typeof cinematic === 'string'
			? { shows: { cinematic } }
			: typeof cinematic === 'object' && cinematic.id
				? { shows: { cinematic: cinematic.id } }
				: {}),
		// a cinematic is not a game: nothing of it is kept to watch again
		replays: false,
		...(exit && { exit }),
		...(loading && { loading }),
		...(error && { error }),
		...(onCrash && { onCrash }),
		warmFiles: async ({ args }) => {
			const [module, loaded] = await Promise.all([import('#client/client/warmFiles'), readyGame(game)])
			return module.warmFiles({ view: viewOf(loaded), map: options.map, args, rules: loaded.rules, assets: options.assets })
		},
		async load({ canvas, overlay, args, navigation, goTo, client: asked }) {
			const loaded = await readyGame(game)
			const view = viewOf(loaded)
			const stage = options.map === 'none'
			const map = stage
				? stageMap(loaded.rules.id)
				: typeof options.map === 'function'
					? await options.map(args)
					: (options.map as GameMap | undefined)
			const look = typeof options.environment === 'string' ? view.world?.environments?.[options.environment] : options.environment
			if (typeof options.environment === 'string' && !look)
				throw new Error(`cinematicScene: the game has no look named "${options.environment}" (GameView.world.environments)`)
			const prepared = await prepareGame({ ...options, game: loaded, map, environment: look, reveal: options.reveal ?? true, navigation })
			// held from the first tick: nothing moves before the cinematic's own hold takes over, and after it lets go
			if (prepared.local) prepared.local.speed = 0
			// the client that draws the game (and Babylon with it) fetched as the scene opens: not part of the start screen's code
			const { assembleClient } = await import('#client/client/run')
			const client = await assembleClient(prepared, { ...asked, log: options.log, canvas, overlay, view, assets: options.assets })
			// no world: what there is of one is put away before the first frame, against black
			if (stage) client.hideWorld()
			playCinematicScene(client, options, goTo)
			// the loading screen stays until the cinematic has drawn: under it is still the world as it was before the first cut
			await framesDrawn(2)
			return client
		}
	})
}

/** A map of nothing for a cinematic with no world (`map: 'none'`): small, empty, one player and no start */
function stageMap(game: string): GameMap {
	return createMap({ name: 'Stage', width: 8, depth: 8, players: 1, game })
}

/**
 * What a cinematic scene does with its client once it is made: the HUD hidden for good, the cinematic played held, and
 * the scene's `then` once it is over (not when the scene was left before: the client is gone then). Gives the playing
 *
 * @beta
 */
export function playCinematicScene(
	client: Pick<GameClient, 'cinematics' | 'hideHud' | 'disposed'>,
	options: Pick<CinematicSceneOptions, 'cinematic' | 'play' | 'params' | 'skippable' | 'then'>,
	goTo: GoTo
): Playing {
	const { then } = options
	// no HUD, ever: hidden before the first frame is drawn (the dialog box and the letterbox are not of it)
	client.hideHud()
	const params = options.params || options.play?.params ? { ...options.play?.params, ...options.params } : undefined
	const playing = client.cinematics.play(options.cinematic, {
		...options.play,
		hold: true,
		skippable: options.skippable ?? options.play?.skippable ?? true,
		...(params && { params })
	})
	void playing.done.then((outcome) => {
		// the scene left before it was over (the player went elsewhere): it is not this scene's to go on from
		if (client.disposed) return
		if (typeof then === 'function') then(outcome, goTo)
		else goTo(then?.scene, then?.args)
	})
	return playing
}
