import { type GameMap, isGame, type MapEnvironment, startOf } from '@v12-engine/engine'
import { asGameScene } from './gameSceneShape'
import { prepareGame } from '#client/client/prepare'
import { gameName, type LoadedGame, readyGame } from '#client/client/game'
import type { GamePlayOptions } from '#client/ui/launch'
import type { GameScene, SceneArgs } from './types'

/**
 * What a scene of a game is made with (`gameScene`): what a game is played with, as `launch` takes it
 * (`GamePlayOptions`: where the game comes from, its name, its look, its files, its screens), and what the scene says of
 * itself
 *
 * @beta
 */
export interface GameSceneOptions extends Omit<GamePlayOptions, 'map' | 'editing' | 'generated' | 'from' | 'environment'> {
	/** The scene's id, by which the app and `goTo` open it */
	id: string
	/**
	 * A map of the game, or what makes one each time the scene is opened, with what the scene was opened with: the
	 * world is made from it with the game's rules. A scene opened with `SceneArgs.generated` makes that map with the
	 * game's generator in its place. A promise where the map is fetched as the scene opens (`LazyMaps`)
	 */
	map?: GameMap | ((args: SceneArgs) => GameMap | Promise<GameMap>)
	/**
	 * A look to play the map with, over its own: one of the game's by name (`GameView.world.environments`) or one given whole.
	 * Its parts of a look replace the map's (`withEnvironment`); the map's sounds and grounds stay
	 */
	environment?: string | MapEnvironment
	/** Where the HUD's button out of the game goes: a menu of the game's. The list of scenes when left out */
	exit?: GameScene['exit']
	/** Where games played here are saved as replays and listed, as `GameScene.replays` takes it */
	replays?: GameScene['replays']
	/** Where the player's saved games are kept and listed, as `GameScene.saves` takes it */
	saves?: GameScene['saves']
	/** How it comes in over the scene before (`SceneTransition`): as the app says when left out */
	transition?: GameScene['transition']
}

/**
 * A scene of a game, from what `launch` takes: the world made from the map (or made in code, loaded from a save, or
 * joined: `GameSource`), what the game starts on it, and the client that shows it. For an app of scenes (`startApp`)
 * with a menu before the game and the editor beside it: opened from the editor's Play, it plays the map as it is being
 * edited (`SceneArgs.editing`), and from a save (`SceneArgs.from`) it goes on from it
 *
 *     gameScene({ id: 'play', game, map: () => mapNamed(), onStart, debug: true, exit: { label: 'Menu', scene: 'home' } })
 *
 * @public
 */
export function gameScene(options: GameSceneOptions): GameScene {
	const { id, game } = options
	const { name = gameName(game), exit, replays, saves, loading, error, onCrash, transition } = options
	const viewOf = (loaded: LoadedGame) => (typeof options.view === 'function' ? options.view(loaded.view) : (options.view ?? loaded.view))
	return asGameScene({
		id,
		name,
		...(exit && { exit }),
		...(replays !== undefined && { replays }),
		...(saves && { saves }),
		...(loading && { loading }),
		...(error && { error }),
		...(onCrash && { onCrash }),
		...(transition && { transition }),
		warmFiles: async ({ args }) => {
			const [module, loaded] = await Promise.all([import('#client/client/warmFiles'), readyGame(game)])
			return module.warmFiles({ view: viewOf(loaded), map: options.map, args, rules: loaded.rules, assets: options.assets })
		},
		async load({ canvas, overlay, args, navigation, runtime, client: asked, progress }) {
			const loaded = await readyGame(game)
			const view = viewOf(loaded)
			const look = typeof options.environment === 'string' ? view.world?.environments?.[options.environment] : options.environment
			if (typeof options.environment === 'string' && !look)
				throw new Error(`gameScene: the game has no look named "${options.environment}" (GameView.world.environments)`)
			const prepared = await prepareGame({
				progress,
				navigation,
				...options,
				game: loaded,
				// a game's own start (`Game.onStart`) where the scene says none
				onStart: options.onStart ?? (isGame(game) ? startOf(game) : undefined),
				// the debug tools while the app is being developed, unless the scene says
				debug: options.debug ?? runtime.dev,
				// the scene's map, but where the editor's Play hands over the map being edited or a random map's scene asks
				// the game's generator for one (`SceneArgs`)
				map: typeof options.map === 'function' ? await options.map(args) : options.map,
				editing: args.editing,
				generated: args.generated,
				from: args.from,
				environment: look
			})
			// the client that draws the game (and Babylon with it) fetched as the scene opens: not part of the start screen's code
			const { assembleClient } = await import('#client/client/run')
			return assembleClient(prepared, {
				...asked,
				log: options.log,
				canvas,
				overlay,
				view,
				assets: options.assets,
				runtime
			})
		}
	})
}
