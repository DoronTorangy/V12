import type { GameScene, MenuScene, Scene, SceneKind } from './types'
import { playScene } from './Scene'

/**
 * A game scene of what it is made of (`GameScene` but its `open`): shown by the app as it plays one (`playScene`: run
 * with its HUD), naming its way out (`names`) unless it says what it names. What the client's makers of game scenes
 * use (`gameScene`, `cinematicScene`, a campaign's missions, a replay, a seat on a server), and a game's own
 *
 * @beta
 */
export function asGameScene<A extends object = {}, More extends object = {}>(def: Omit<GameScene<A>, 'open'> & More): NoInfer<GameScene<A> & More> {
	const scene: GameScene<A> & More = {
		...def,
		names: def.names ?? (def.exit ? [def.exit.scene] : []),
		open: (element, context) => playScene(scene, element, context)
	}
	return scene
}

/**
 * Whether a scene plays a game (`GameScene`: it has `load`): what something that plays games itself asks of a scene
 * before it makes its client (the editor's Play here)
 *
 * @beta
 */
export const isGameScene = (scene: Scene | undefined): scene is GameScene<any> =>
	typeof (scene as Partial<GameScene> | undefined)?.load === 'function'

/**
 * What a scene is (`SceneKind`): as it says (`Scene.kind`), else told from it. One fetched as it opens that says nothing is a screen
 *
 * @beta
 */
export const sceneKind = (scene: Scene): SceneKind =>
	scene.kind ?? (isGameScene(scene) ? 'game' : (scene as Partial<MenuScene>).buttons ? 'menu' : 'screen')
