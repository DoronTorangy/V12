/*
 * A scene fetched ahead of its opening (LD3): `app.warm`, `MenuDef.warm`. A module of its own: a page that warms nothing
 * fetches none of it.
 */
import { errorFields } from '@v12-engine/engine'
import { clientLog } from '#client/client/log'
import type { ClientRuntime } from '#client/client/runtime'
import { loadGame } from '#client/ui/loadGame'
import { sceneLoaded } from './lazy'
import type { GameScene, MenuScene, Scene, SceneArgs, SceneOpenContext, SceneRef } from './types'
import type { Scenes } from './scenes'

/** What was warmed, by scene and by what it would be opened with: the same is not fetched twice */
const warmed = new WeakMap<Scene, Map<string, Promise<void>>>()

async function fetchAhead(scene: Scene, args: SceneArgs, runtime: ClientRuntime): Promise<void> {
	const made = await sceneLoaded(scene)
	const behind = (made as Partial<MenuScene>).behind
	const plays = behind ?? (made as Partial<GameScene>).load
	// the code that plays a game, and draws it: what is most of what a first game waits on
	if (plays) await Promise.all([import('./PlayedGame'), loadGame(), import('#client/client/run')])
	if (behind) await warmScene('scene' in behind ? behind.scene : behind, {}, runtime)
	await made.warmFiles?.({ args, runtime })
}

/**
 * Fetches a scene ahead of its opening: its code (a lazy one), the code that plays a game, and what the scene says of its
 * own files (`Scene.warmFiles`). Once for the same scene and args, again after a failure. It never fails: what did not come is
 * said in the log, and comes as the scene opens
 */
export function warmScene(scene: Scene, args: SceneArgs, runtime: ClientRuntime): Promise<void> {
	let ofScene = warmed.get(scene)
	if (!ofScene) warmed.set(scene, (ofScene = new Map()))
	const known = ofScene
	const key = JSON.stringify(args) ?? ''
	let going = known.get(key)
	if (!going) {
		going = fetchAhead(scene, args, runtime).catch((error: unknown) => {
			known.delete(key)
			clientLog.warn('client', `the scene "${scene.id}" was not fetched ahead`, { scene: scene.id, error: errorFields(error) })
		})
		known.set(key, going)
	}
	return going
}

/** Fetches a scene ahead of its opening, by its id or itself (`app.warm`): one the app has not is an error */
export async function warmNamed(scenes: Scenes, to: string | SceneRef<any>, args: SceneArgs<any> = {}, runtime: ClientRuntime): Promise<void> {
	const id = typeof to === 'string' ? to : to.id
	const scene = scenes.find(id)
	if (!scene) throw new Error(`There is no scene "${id}"`)
	await warmScene(scene, args, runtime)
}

/** What a menu says it leads to (`MenuDef.warm`) fetched ahead as the page has a moment */
export function warmSoon(scenes: readonly (string | SceneRef<any>)[], context: Pick<SceneOpenContext, 'warm'>): void {
	const ahead = () => scenes.forEach((scene) => void context.warm?.(scene))
	if (typeof requestIdleCallback === 'function') requestIdleCallback(ahead, { timeout: 1000 })
	else setTimeout(ahead, 200)
}
