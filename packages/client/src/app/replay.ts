import type { HudWidgetDef } from '#client/client/index'
import { APP_COMPONENTS, prepareGame } from '#client/client/prepare'
import { asGameScene } from './gameSceneShape'
import { type NavigationBuilds, playReplay, type Replay } from '@v12-engine/engine'
import { type LoadedGame, gameById } from '#client/client/game'
import type { GameClient } from '#client/client/GameClient'
import type { GameRunContext } from '#client/client/run'
import { createReplayPlayback, createReplays, type ReplayPlayback } from '#client/client/screens/index'
import type { Own } from '#client/client/own'
import { loadReplay } from '#client/client/replays'
import { drawPiece } from '#client/ui/kit/index'
import { ReplayBar, type ReplayBarProps, type ReplaysProps, ReplaysScreen } from '#client/ui/screens/Replays.tsx'
import { type Scene, type GameScene, type SceneRef, sceneRef } from './types'

/*
 * Watching a game again (see the engine's `recordGame` and `playReplay`): the replays this browser kept, and one played
 * back as a watcher saw it, with what plays it: hold, faster, slower, and on to any moment.
 *
 * Each is a controller and a view: what there is and what can be done (`ReplaysController`, `ReplayPlayback`, of
 * `@v12-engine/client`), and the client's screen of it (`ReplaysScreen`, `ReplayBar`), which a game puts its own in the place of.
 */

/** The bar over a replay, as a panel of its HUD: the client's (`ReplayBar`), or the game's own in its place */
function bar(playback: ReplayPlayback, own: Own<ReplayBarProps> | undefined): HudWidgetDef {
	return { id: 'replay', place: 'top', mount: (element: HTMLElement) => drawPiece(element, own, { playback }, ReplayBar) }
}

/**
 * What a replay's scene is opened with: one kept in this browser (`id`) or opened from a file (`replay`), and the tick
 * to start from (`at`)
 *
 * @beta
 */
export interface ReplayArgs {
	/** The id of a replay kept in this browser */
	id?: string
	/** A replay opened from a file, played in place of one by `id` */
	replay?: Replay
	/** The tick to start playing from; the beginning when left out */
	at?: number
}

/**
 * A scene that plays a replay back: kept in this browser (`id`), or opened from a file (`replay`), from `at`
 * (`ReplayArgs`). `bar` is the bar over it as the game draws it: a component or an element, given what plays the replay
 * (`ReplayPlayback`). The client's (`ReplayBar`) when left out
 *
 * @beta
 */
export function replayScene(options: { id?: string; exit?: GameScene['exit']; bar?: Own<ReplayBarProps> } = {}): GameScene<ReplayArgs> {
	const scene: GameScene<ReplayArgs> = asGameScene<ReplayArgs>({
		id: options.id ?? 'replay',
		name: 'Replay',
		exit: options.exit ?? { label: 'Replays', scene: sceneRef('replays') },
		// what is watched again is not recorded again
		replays: false,
		async load({ canvas, overlay, args, navigation, runtime, client: asked }) {
			const { id, at } = args
			const replay = args.replay ?? (id ? await loadReplay(id, runtime.storage) : undefined)
			if (!replay) throw new Error('There is no such replay')
			const found = gameById(replay.game)
			if (!found) throw new Error(`This page does not have the game the replay is of (${replay.game})`)
			return watchReplay(replay, { game: found, at, canvas, overlay, client: asked, bar: options.bar, ...(navigation && { navigation }) })
		}
	})
	return scene
}

/**
 * A replay played back where the caller says, as a watcher saw it, with the bar that plays it over it (hold, faster,
 * slower, on to any moment): the client of it, made of the game it is of (`game`: its rules and its view), from `at`.
 * What `replayScene` shows, and what the editor opens a replay of a map in, in the place of the scene. `bar` as
 * `replayScene`'s. The client is the caller's: what plays the replay goes with it
 *
 * @beta
 */
export async function watchReplay(
	replay: Replay,
	options: {
		game: Pick<LoadedGame, 'rules' | 'view'>
		at?: number
		canvas: HTMLCanvasElement
		overlay: HTMLCanvasElement
		client?: GameRunContext['client']
		bar?: Own<ReplayBarProps>
		/** Who builds the navigation of the world played again (`SceneContext.navigation`): this thread when left out */
		navigation?: NavigationBuilds
	}
): Promise<GameClient> {
	const { rules: game, view } = options.game
	if (replay.game !== game.id) throw new Error(`The replay is of another game (${replay.game}), not of ${game.name}`)
	// with what the app kept in the world recorded (the seat), without which its saves do not load
	const player = playReplay(replay, { rules: game, at: options.at, components: APP_COMPONENTS, ...(options.navigation && { navigation: options.navigation }) })
	const session = await player.session
	const playback = createReplayPlayback(player, replay)
	// the camera over what the player watched has
	const prepared = await prepareGame({ session: () => session })
	// the client that draws the game (and Babylon with it) fetched as the replay opens: not part of the start screen's code
	const { assembleClient } = await import('#client/client/run')
	const client = await assembleClient(prepared, {
		...options.client,
		canvas: options.canvas,
		overlay: options.overlay,
		view: { ...view, hud: { ...view.hud, widgets: [...(view.hud?.widgets ?? []), bar(playback, options.bar)] } }
	}).catch((error: unknown) => {
		// what plays the replay goes with a client that could not be made
		playback.dispose()
		player.stop()
		throw error
	})
	client.onDispose(() => {
		playback.dispose()
		player.stop()
	})
	return client
}

/**
 * A scene of the replays this browser kept, newest first: to watch, keep as a file or throw away; and one opened from
 * a file. `component` or `mount` is the screen as the game draws it, given the replays (`ReplaysController`) and the
 * way out. The client's (`ReplaysScreen`) when left out. `play` is the scene that plays one (`replay`)
 *
 * @beta
 */
export function replaysScene(options: { id?: string; play?: SceneRef<ReplayArgs> } & Own<ReplaysProps> = {}): Scene {
	return {
		id: options.id ?? 'replays',
		name: 'Replays',
		open(element, { goTo, runtime }) {
			const replays = createReplays({ play: (what) => goTo(options.play ?? sceneRef<ReplayArgs>('replay'), what), storage: runtime.storage })
			return drawPiece(element, options, { replays, leave: () => goTo() }, ReplaysScreen)
		}
	}
}
