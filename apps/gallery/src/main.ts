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
import { appScenes, sceneAsked, startApp } from '@v12-engine/client/app'
import '@v12-engine/client/styles.css'
// the theme's typefaces come with the client: the page's own font stays what it was
import '@v12-engine/client/fonts.css'
import { editor } from './editor'
import { game } from './game'

const scenes = appScenes({
	// the game (`src/game.ts`): its rules say what the start screen shows, its maps and its start are the scenes', and its
	// look (and the client that draws it) is fetched as a scene first plays it, so that the start screen shows at once
	game,
	editor,
	server: true,
	// the random map's preview made in a worker of the page's (`src/generate.worker.ts`): the menu goes on while it is made
	generatorWorker: () => new Worker(new URL('./generate.worker.ts', import.meta.url), { type: 'module' }),
	menu: { description: 'A game made with V12.' },
	// the Credits on the start screen (`creditsScene`): who made the game, by parts, scrolling
	credits: {
		sections: [
			{ title: 'Made by', names: ['You'] },
			{ title: 'Made with', names: ['V12'] }
		]
	}
})

/** The ground's textures made in a worker of the page's (`src/ground.worker.ts`), made at the first texture: the page goes on while they are made */
const groundWorker = () => new Worker(new URL('./ground.worker.ts', import.meta.url), { type: 'module' })
/** The navigations of its worlds built in another (`src/navigation.worker.ts`), made at the first build */
const navigationWorker = () => new Worker(new URL('./navigation.worker.ts', import.meta.url), { type: 'module' })

const app = startApp({ target: '#game', game, scenes, start: sceneAsked(scenes, 'home'), groundWorker, navigationWorker })
Object.assign(window, { app })
