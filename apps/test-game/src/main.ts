/**
 * The page: the game's start screen, and what it goes to from there, each a screen of an app of scenes (`startApp`,
 * `@v12-engine/client/app`), one shown at a time. `appScenes` makes them: the start screen, the game, a random map when
 * the rules have a generator, and the settings.
 * The map editor too, set up in `src/editor.ts`.
 * A seat at the game's server too (`npm run server`).
 * The list is a plain array: add a scene of your own to it, or take one away. The address opens straight into a scene
 * by its id (`sceneAsked`: `/?settings`, and those the README says), the start screen otherwise. The debug panel (🐞 on
 * the top bar, Alt+Shift+D) and its cheats are in the game while developing (`npm run dev`), not in a built page:
 * `debug` says otherwise
 */
import { appScenes, gameScene, sceneAsked, sceneRef, startApp } from '@v12-engine/client/app'
import '@v12-engine/client/styles.css'
// the theme's typefaces come with the client: the page's own font stays what it was
import '@v12-engine/client/fonts.css'
import { editor } from './editor'
import { game } from './game'
import { withArmyToggle } from './armyToggle'
import { withMergeToggle } from './mergeToggle'

const scenes = appScenes({
	// the game (`src/game.ts`): its rules say what the start screen shows, its maps and its start are the scenes', and its
	// look (and the client that draws it) is fetched as a scene first plays it, so that the start screen shows at once
	game,
	editor,
	server: true,
	// the random map's preview made in a worker of the page's (`src/generate.worker.ts`): the menu goes on while it is made
	generatorWorker: () => new Worker(new URL('./generate.worker.ts', import.meta.url), { type: 'module' }),
	menu: { description: 'A game made with V12.' },
	// a button for the army scene below, before the usual ones
	home: { buttons: [{ label: '100 footmen', scene: sceneRef('footmen') }] },
	// the Credits on the start screen (`creditsScene`): who made the game, by parts, scrolling
	credits: {
		sections: [
			{ title: 'Made by', names: ['You'] },
			{ title: 'Made with', names: ['V12'] }
		]
	}
})

// 100 footmen on a field of their own (`armyField` in src/rules.ts): zoom in and pan to see units near the camera and in
// view drawn with a skeleton each, the rest as copies of one mesh. Opens straight with `/?footmen`. A button over the map
// switches whether the footmen's parts are merged into one mesh (`src/mergeToggle.ts`), with the draws a frame; another switches
// between 100 and 1000 footmen (`src/armyToggle.ts`)
scenes.push(
	gameScene({
		id: 'footmen',
		name: '100 footmen',
		game,
		view: (view) => withArmyToggle(withMergeToggle(view, 'footman')),
		map: () => game.loadMap('footmen'),
		onStart: game.toStart(),
		exit: { label: 'Home', scene: sceneRef('home') }
	})
)

/** The ground's textures made in a worker of the page's (`src/ground.worker.ts`), made at the first texture: the page goes on while they are made */
const groundWorker = () => new Worker(new URL('./ground.worker.ts', import.meta.url), { type: 'module' })
/** The navigations of its worlds built in another (`src/navigation.worker.ts`), made at the first build */
const navigationWorker = () => new Worker(new URL('./navigation.worker.ts', import.meta.url), { type: 'module' })

const app = startApp({ target: '#game', game, scenes, start: sceneAsked(scenes, 'home'), groundWorker, navigationWorker })
Object.assign(window, { app })
