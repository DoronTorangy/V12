import type { LocalSession } from '@v12-engine/engine'
import type { GameClient } from './GameClient'
import type { ClientHud } from './game/hud'

/**
 * What a browser test reaches of the game on its page (X9): the members the specs ask for, by name, so that a member
 * renamed or made private in `GameClient` fails the build of the test handle, not a spec at runtime. The few parts the
 * specs look inside that the client keeps to itself (the canvas, the minimap, the daylight...) are named here too: a
 * test that reads them says so
 * @beta
 */
export type GameTestHandle = Pick<
	GameClient,
	| 'camera'
	| 'cellLayers'
	| 'cinematics'
	| 'controller'
	| 'debugTools'
	| 'debugView'
	| 'detail'
	| 'dialog'
	| 'doodads'
	| 'firstSeen'
	| 'floats'
	| 'foliage'
	| 'follow'
	| 'followedId'
	| 'frameCounter'
	| 'frozen'
	| 'fx'
	| 'hoverEveryFrame'
	| 'hud'
	| 'lights'
	| 'looks'
	| 'mapDecals'
	| 'mapEnvironment'
	| 'mapFx'
	| 'maxFps'
	| 'menu'
	| 'on'
	| 'outline'
	| 'pace'
	| 'picture'
	| 'pings'
	| 'playClip'
	| 'portraits'
	| 'project'
	| 'quality'
	| 'renderScale'
	| 'renderer'
	| 'score'
	| 'screenPass'
	| 'seeThrough'
	| 'setDialogLook'
	| 'settings'
	| 'sounds'
	| 'state'
	| 'stopClip'
	| 'teamColors'
	| 'transitionPass'
	| 'ui'
	| 'unitHud'
	| 'view'
	| 'warm'
	| 'warmed'
	| 'wind'
	| 'words'
	| 'world'
> & {
	/** The game's session: the specs play local games, their world in the page */
	readonly session: LocalSession
	readonly audio: GameClient['audio']
	readonly canvas: GameClient['canvas']
	/** What is said to the player, whole: the floating words are its (`floating`) */
	readonly talk: GameClient['talk']
	/** The HUD's side whole: the minimap drawn on the HUD's canvas is its (`minimapView`) */
	readonly hud: ClientHud
}

/** The game as its browser tests reach it: itself, its private parts the handle names included */
export const gameTestHandle = (client: GameClient): GameTestHandle => client as unknown as GameTestHandle

/**
 * What a page shows its browser tests (`window.__v12`, with `?test` in the page's address): the game on it, and
 * whatever else the page shows them by name (the editor's: `EditorTestHandles` of `@v12-engine/editor/testing`). Each is
 * there while it is on the page
 * @beta
 */
export interface TestHandles {
	/** The game on the page, reached for the browser tests */
	game: GameTestHandle
	/** Any other handle the page puts there by its name */
	[name: string]: unknown
}

/**
 * Whether the page was opened for its browser tests: `?test` in its address
 * @internal
 */
export const openedForTests = (): boolean => typeof location !== 'undefined' && new URLSearchParams(location.search).has('test')

/**
 * Shows a part of the page to its browser tests by a name (`window.__v12[name]`), when it was opened for them
 * (`?test`), or takes it away again (`undefined`; only while it is still the one shown: a newer one stays). A game's
 * own parts too: a panel, a stage, a HUD of its own its specs read
 * @beta
 */
export function showForTests<K extends keyof TestHandles>(name: K, value: TestHandles[K] | undefined, was?: TestHandles[K]): void {
	if (!openedForTests()) return
	const page = window as unknown as { __v12?: Partial<TestHandles> }
	const handles = (page.__v12 ??= {})
	if (value !== undefined) handles[name] = value
	else if (was === undefined || handles[name] === was) delete handles[name]
}
