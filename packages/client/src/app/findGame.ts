import { createGameList } from '#client/client/screens/index'
import type { Own } from '#client/client/own'
import { drawPiece } from '#client/ui/kit/index'
import { type FindGameProps, FindGameScreen } from '#client/ui/screens/FindGame.tsx'
import { type Scene, type SceneRef, sceneRef } from './types'
import type { OnlineArgs } from './online'

/**
 * What a scene of the games on a server is opened with: the server's address
 *
 * @beta
 */
export interface FindGameArgs {
	/** The server's address (`ws://host:port`) whose games are listed; the page's default server when left out */
	server?: string
}

/**
 * A scene of a server's games (features-plan H1): what its list says (`GET /games`), read again every few seconds, to
 * join one while it waits for players or watch one, in the scene that plays a game on a server (`online`, given the
 * game's address and whether to watch). The server is `server` the scene is opened with (`FindGameArgs`), `?server=` of the
 * page, the scene's `server`, or port 8787 of the machine the page came from. `component` or `mount` is the screen as
 * the game draws it, given the games (`GameListController`) and the way out; the client's (`FindGameScreen`) when left out
 *
 * @beta
 */
export function findGameScene(
	options: { id?: string; name?: string; server?: string; online?: SceneRef<OnlineArgs> } & Own<FindGameProps> = {}
): Scene<FindGameArgs> {
	return {
		id: options.id ?? 'find-game',
		name: options.name ?? 'Find a game',
		open(element, { args, goTo }) {
			const query = new URLSearchParams(location.search)
			const server = String(args.server ?? query.get('server') ?? options.server ?? `ws://${location.hostname || 'localhost'}:8787`)
			const games = createGameList({
				server,
				play: ({ url, watch, ticket }) => goTo(options.online ?? sceneRef<OnlineArgs>('online'), { url, watch, ...(ticket && { ticket }) })
			})
			return drawPiece(element, options, { games, leave: () => goTo() }, FindGameScreen)
		}
	}
}
