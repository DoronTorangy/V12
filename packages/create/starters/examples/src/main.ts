/**
 * The page: the examples' list first (`src/shell/scenes.ts`), each example a scene of an app of scenes (`startApp`,
 * `@v12-engine/client/app`), one shown at a time. `appScenes` makes the usual ones beside them: the start screen,
 * the game on its field, and the settings.
// @if editor
 * The map editor too, set up in `src/editor.ts`.
// @end
// @if server
 * A seat at the game's server too (`npm run server`).
// @end
 * The address opens straight into a scene by its id: `/?fx-fireball`, an example; `/?home`, the start screen; the
 * examples' list otherwise. The debug panel (🐞 on the top bar, Alt+Shift+D) and its cheats are in the game while
 * developing (`npm run dev`), not in a built page
 */
// @if !desktop
import { appScenes, sceneAsked, sceneRef, startApp } from '@v12-engine/client/app'
// @end
// @if desktop
import { appScenes, exitButton, sceneAsked, sceneRef, startApp } from '@v12-engine/client/app'
// @end
import '@v12-engine/client/styles.css'
// the theme's typefaces come with the client: the page's own font stays what it was
import '@v12-engine/client/fonts.css'
// @if editor
import { editor } from './editor'
// @end
import { game } from './game'
import { EXAMPLES, exampleScenes, examplesIndex } from './shell/scenes'
// @if desktop
// what the desktop app adds: its shell's stores, the game saved as the window closes, an error log, updates, Exit
import { desktop } from './desktop'
// @end

// @if desktop
const shell = desktop()

// @end
const scenes = appScenes({
	// the game (`src/game.ts`): its look (and the client that draws it) is fetched as a scene first plays it, so that the
	// list shows at once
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
	// the examples' list first on the start screen, and every example among the scenes
	home: {
		buttons: [{ label: 'Examples', scene: sceneRef(EXAMPLES) }],
		// @if desktop
		// Exit, last on the start screen: in the shell alone, as a page cannot close its tab
		after: [exitButton(shell)]
		// @end
	},
	extra: [examplesIndex, ...exampleScenes()],
	menu: { description: 'What V12 can do, a small scene each.' },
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
const app = startApp({
	target: '#game',
	game,
	scenes,
	start: sceneAsked(scenes, EXAMPLES),
	groundWorker,
	navigationWorker
})
// @end
// @if desktop
const app = startApp({
	target: '#game',
	game,
	scenes,
	start: sceneAsked(scenes, EXAMPLES),
	groundWorker,
	navigationWorker,
	...shell.options
})
shell.started(app)
// @end
Object.assign(window, { app })
