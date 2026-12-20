import type { MenuDef, MenuScene } from './types'
import { openMenu } from './Scene'

/**
 * A menu: its title and buttons, what the game is and its facts, a background, and a game scene played behind its
 * buttons (`behind`: a cinematic that loops, composed in: `menuScene({ ..., behind: cinematicScene({ ... }) })`); drawn
 * by the client, a component of the game's or an element of its own (`MenuDef`). A scene like any other (U2): what
 * names it names the menu itself, and what its buttons go to is what it names (`Scene.names`)
 *
 *     const home = menuScene({ id: 'home', name: 'Home', title: 'My game', buttons: [{ label: 'Play', scene: play }] })
 *
 * @public
 */
export function menuScene(def: MenuDef): MenuScene {
	const scene: MenuScene = {
		...def,
		names: [...def.buttons.flatMap((button) => (button.scene ? [button.scene] : [])), ...(def.warm ?? []).map((to) => (typeof to === 'string' ? { id: to } : to))],
		open: (element, context) => openMenu(scene, element, context)
	}
	return scene
}
