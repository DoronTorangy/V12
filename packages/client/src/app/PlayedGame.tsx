/*
 * A game scene as the app shows it: run (`runGame`) and drawn with its HUD. A module of its own, fetched as the first
 * game opens: a start screen, a menu or a list of scenes carries none of the client that plays one (CL1)
 */
import { gameTestHandle, showForTests } from '#client/client/testHandles'
import { createEffect, lazy, onCleanup, useContext } from 'solid-js'
import { AppContext } from './appContext'
import type { LoadingLook } from '#client/ui/GameMount.tsx'
import type { GameClient } from '#client/client/GameClient'
import type { Scenes } from './scenes'
import type { GameScene, GoTo, SceneArgs } from './types'
import { replaysOf, runGame } from '#client/client/run'
import type { ClientRuntime } from '#client/client/runtime'
import type { NavigationBuilds } from '@v12-engine/engine'
import { loadGame } from '#client/ui/loadGame'

// fetched with the first game opened (OF2)
const GameMount = lazy(() => loadGame().then((module) => ({ default: module.GameMount })))

/** A game scene, loaded and shown with its HUD (`GameMount`). `leave` is the HUD's way out, the scene's own when left out */
export function Game(props: {
	scene: GameScene<any>
	args: SceneArgs
	goTo: GoTo
	scenes: Scenes
	/** What the app runs with, and who builds its worlds' navigations (`SceneOpenContext`) */
	runtime: ClientRuntime
	navigation?: NavigationBuilds
	leave?: { label: string; run: () => void }
	/** Told the client once the game is on */
	onLoaded?: (client: GameClient) => void
	/** Told once the game is on, or could not be: what the scene before is held for (`playScene`) */
	onSettled?: () => void
	/** The loading screen in place of the scene's (a menu's `behind`) */
	loading?: LoadingLook
	/** The music playing goes on, and the game starts none (a menu's `behind`, under the menu's own music) */
	keepsMusic?: boolean
	/** Told that the game could not be loaded, or that it stopped (a menu's `behind`, which is then not kept) */
	onFailed?: () => void
	/** It plays behind a menu: else it is a game in its own right */
	behind?: boolean
}) {
	const { scene, args, goTo } = props
	const app = { runtime: props.runtime, navigation: props.navigation }
	const replays = typeof scene.replays === 'function' ? scene.replays(args) : (scene.replays ?? true)
	/** What the place was opened with that a save can keep: not a save, nor a map handed over */
	const kept = (): Omit<SceneArgs, 'from' | 'editing'> => {
		const { from: _, editing: __, ...rest } = args
		return rest
	}
	let shown: GameClient | undefined
	// the app's own told of the game (`StartAppOptions.onGame`), and of its end
	const { onGame } = useContext(AppContext)
	let ended: (() => void) | void
	// the console's handle on the game is not what keeps a disposed one around
	onCleanup(() => {
		ended?.()
		if (app.runtime.dev && (window as any).game === shown) (window as any).game = undefined
		if (shown) showForTests('game', undefined, gameTestHandle(shown))
	})
	const run = runGame({
		name: scene.name,
		load: ({ canvas, overlay, root, client, progress }) =>
			scene.load({
				canvas,
				overlay,
				root,
				// (the app's runtime for every client of its scenes: what it keeps in the browser)
				client: { ...client, runtime: app.runtime },
				...(progress && { progress }),
				args,
				goTo,
				scenes: props.scenes,
				runtime: app.runtime,
				...(app.navigation && { navigation: app.navigation })
			}),
		leave: props.leave ?? (scene.exit ? { label: scene.exit.label, run: () => goTo(scene.exit!.scene) } : { label: 'Scenes', run: () => goTo() }),
		// where its way out goes, else where the app starts
		back: scene.exit ? { label: scene.exit.label, run: () => goTo(scene.exit!.scene) } : { label: 'Back', run: () => goTo() },
		restart: (from) => goTo(scene.id, { ...args, from }),
		saves: scene.saves && {
			slot: scene.id,
			args: kept(),
			name: () => scene.saves?.name?.(args) ?? scene.name,
			...(scene.saves.autosave && { autosave: scene.saves.autosave }),
			open: (id, opened, from) => goTo(id, { ...(opened as SceneArgs), from })
		},
		// what is played in the page is kept as a replay, in this browser
		replays: replaysOf(replays, scene.name, undefined, app.runtime.storage),
		// a game played in the page, whose rules throw: it ends there and the player is told (`Failure`), unless the game
		// says otherwise (`Rules.onError`). A picture that stands still is not an answer
		errorPolicy: 'end',
		...(props.keepsMusic && { keepsMusic: true }),
		...(props.behind && { behind: true }),
		onCrash: scene.onCrash,
		...(props.onFailed && { onError: props.onFailed }),
		onLoaded: (client) => {
			shown = client
			if (app.runtime.dev) (window as any).game = client
			showForTests('game', gameTestHandle(client))
			props.onLoaded?.(client)
			ended?.()
			ended = onGame?.(client)
		}
	})
	createEffect(() => (run.client() || run.failed()) && props.onSettled?.())
	// a scene's loading screen of its own, or the one for what it was opened with (a campaign's mission)
	const loading = props.loading ?? (typeof scene.loading === 'function' ? scene.loading(args) : scene.loading)
	return <GameMount run={run} loading={loading} error={scene.error} />
}
