/**
 * The page: the game's start screen, and what it goes to from there, each a screen of an app of scenes (`startApp`,
 * `@v12-engine/client/app`), one shown at a time. `appScenes` makes them: the start screen, the game, a random map when
 * the rules have a generator, and the settings.
// @if editor
 * The map editor too, set up in `src/editor.ts`.
// @end
// @if server
 * A seat at the game's server too (`npm run server`).
// @end
 * The list is a plain array: add a scene of your own to it, or take one away. The address opens straight into a scene
 * by its id (`sceneAsked`: `/?settings`, and those the README says), the start screen otherwise. The debug panel (🐞 on
 * the top bar, Alt+Shift+D) and its cheats are in the game while developing (`npm run dev`), not in a built page:
 * `debug` says otherwise
 */
// @if !desktop
import { appScenes, sceneAsked, startApp } from '@v12-engine/client/app'
// @end
// @if desktop
import { appScenes, exitButton, sceneAsked, startApp } from '@v12-engine/client/app'
// @end
import '@v12-engine/client/styles.css'
// the theme's typefaces come with the client: the page's own font stays what it was
import '@v12-engine/client/fonts.css'
// @if editor
import { editor } from './editor'
// @end
import { game } from './game'
// @if desktop
// what the desktop app adds: its shell's stores, the game saved as the window closes, an error log, updates, Exit
import { desktop } from './desktop'
// @end

// @if desktop
const shell = desktop()

// @end
const scenes = appScenes({
	// the game (`src/game.ts`): its rules say what the start screen shows, its maps and its start are the scenes', and its
	// look (and the client that draws it) is fetched as a scene first plays it, so that the start screen shows at once
	game,
	// @if editor
	editor,
	// @end
	// @if single
	server: true,
	// @end
	// @if rooms
	server: { rooms: true },
	// @end
	// @if generator
	// the random map's preview made in a worker of the page's (`src/generate.worker.ts`): the menu goes on while it is made
	generatorWorker: () => new Worker(new URL('./generate.worker.ts', import.meta.url), { type: 'module' }),
	// @end
	// @if desktop
	// the game saved from its pause menu, as files, and as the window closes
	saves: {},
	// @end
	// @if !desktop
	menu: { description: 'A game made with V12.' },
	// @end
	// @if desktop
	// Exit, last on the start screen: in the shell alone, as a page cannot close its tab
	menu: { description: 'A game made with V12.', buttons: [exitButton(shell)] },
	// @end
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

// @if !desktop
const app = startApp({ target: '#game', game, scenes, start: sceneAsked(scenes, 'home'), groundWorker, navigationWorker })
// @end
// @if desktop
const app = startApp({ target: '#game', game, scenes, start: sceneAsked(scenes, 'home'), groundWorker, navigationWorker, ...shell.options })
shell.started(app)
// @end
Object.assign(window, { app })
