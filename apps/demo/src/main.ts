/**
 * The page: the start screen, the game on the empty field, and the map editor (`/?editor`). `/?play` opens straight
 * into the field. The debug panel (🐞, Alt+Shift+D) has its cheats while developing
 */
import { appScenes, sceneAsked, startApp } from '@v12-engine/client/app'
import '@v12-engine/client/styles.css'
import '@v12-engine/client/fonts.css'
import { editor } from './editor'
import { game } from './game'

const scenes = appScenes({
	game,
	editor,
	menu: { description: 'Characters of V12, one at a time, on an empty field.' },
	credits: {
		sections: [
			{ title: 'Made by', names: ['Doron Torangy'] },
			{ title: 'Characters and animations', names: ['Mixamo'] },
			{ title: 'Made with', names: ['V12'] }
		]
	}
})

const groundWorker = () => new Worker(new URL('./ground.worker.ts', import.meta.url), { type: 'module' })
const navigationWorker = () => new Worker(new URL('./navigation.worker.ts', import.meta.url), { type: 'module' })

const app = startApp({ target: '#game', game, scenes, start: sceneAsked(scenes, 'home'), groundWorker, navigationWorker })
Object.assign(window, { app })
