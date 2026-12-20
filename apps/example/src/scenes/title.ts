// The title: a cinematic with no world, then a menu with a cinematic behind it, on melee's view (`./melee`)
import type { Cut } from '@v12-engine/client'
import { cinematicScene, creditsScene, menuScene, profileScene, sceneRef } from '@v12-engine/client/app'
import { meleeLoaded } from './melee'
import { melee } from '#example/games/melee/index'
import { sandboxWorld } from './sandboxWorld'

/**
 * A title sequence: a cinematic with no world (`map: 'none'`), on a black stage, its lines said and gone, then the menu
 * with a cinematic behind it. Both are the client's (master plan OH11); the showcase of every feature (OG4) builds on them
 */
export const titleScene = cinematicScene({
	id: 'title',
	name: 'Title',
	game: meleeLoaded,
	map: 'none',
	cinematic: async (cut: Cut) => {
		await cut.fade(0, 0)
		await cut.say('V12', 'A game made with the engine, from the first line', 3)
		await cut.say('V12', 'Built by its players, played by its makers', 3)
		await cut.wait(0.5)
	},
	then: { scene: sceneRef('menu') }
})

/** The menu's background: the sandbox's map, the camera going slowly round it for as long as the menu is up */
const flyOver = cinematicScene({
	id: 'menu-behind',
	name: 'Fly-over',
	game: meleeLoaded,
	world: async () => (await sandboxWorld(melee, { full: true })).world,
	skippable: false,
	// the whole picture, no bars: it is a background
	play: { letterbox: false },
	cinematic: async (cut: Cut) => {
		for (let turn = 0; ; turn++) {
			await cut.camera({ at: { x: 64, z: 64 }, distance: 70, yaw: turn * (Math.PI / 2), pitch: 0.7 }, 8, 'linear')
		}
	},
	// it never ends by itself; leaving the menu takes it away
	then: () => {}
})

/** The menu, over its fly-over (`behind`, a scene composed in) */
export const titleMenu = menuScene({
	id: 'menu',
	name: 'Menu',
	title: 'V12',
	description: 'The example, as a game would open',
	buttons: [
		// the app's scenes, named by id: `startApp` says as it starts if one is not there
		// a game of melee on its map, the Bay, against the computer
		{ label: 'Play', scene: sceneRef('bay') },
		{ label: 'Map editor', scene: sceneRef('editor') },
		{ label: 'Profile', scene: sceneRef('profile') },
		{ label: 'Credits', scene: sceneRef('credits') },
		{ label: 'Scenes', run: (goTo) => goTo() }
	],
	// what Play opens, its code and files fetched ahead as the menu stands (`MenuDef.warm`)
	warm: [sceneRef('bay')],
	behind: flyOver
})

/** Who made the example, scrolling (`creditsScene`, campaign plan SH1): back to the menu */
export const credits = creditsScene({
	title: 'V12',
	sections: [
		{ title: 'Made with', names: ['V12, the engine and its editor'] },
		{ title: 'Models', names: ['The example’s own, made in the editor'] },
		{ title: 'Thanks', names: ['Everyone who played it'] }
	],
	back: { scene: sceneRef('menu') }
})

/** What the player has of melee: what they played, and its achievements (`profileScene`, campaign plan SH3) */
export const profile = profileScene({ game: meleeLoaded, back: { scene: sceneRef('menu') } })
