import { createContext } from 'solid-js'
import type { GameClient } from '#client/client/GameClient'
import type { NavigationBuilds } from '@v12-engine/engine'
import { type ClientRuntime, pageRuntime } from '#client/client/runtime'

/**
 * What the app hands every scene it shows (`startApp`): who builds the navigations of the worlds they make, what the
 * app runs with (`runtime`: where it keeps things in the browser) and who is told of each game it plays (`onGame`).
 * The page's runtime outside an app (a scene shown on its own)
 */
export const AppContext = createContext<{
	readonly navigation?: NavigationBuilds
	readonly runtime: ClientRuntime
	readonly onGame?: (client: GameClient) => void | (() => void)
}>({ runtime: pageRuntime })
