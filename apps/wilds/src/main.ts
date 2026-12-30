/**
 * The page: a preview of V12's own models (its own `folk`, the shared art's `wilds`), in the map editor (`/?editor`, where the page
 * opens) or played (`/?play`)
 */
import { appScenes, sceneAsked, startApp } from '@v12-engine/client/app'
import '@v12-engine/client/styles.css'
import '@v12-engine/client/fonts.css'
import { editor } from './editor'
import { game } from './game'

/** The map the address asks for (`/?play&map=glade`), else the first */
const asked = new URLSearchParams(location.search).get('map')
const map = asked && Object.hasOwn(game.toMaps(), asked) ? asked : undefined

const scenes = appScenes({
	game,
	...(map && { map }),
	editor,
	generatorWorker: () => new Worker(new URL('./generate.worker.ts', import.meta.url), { type: 'module' }),
	menu: { description: 'V12’s own people, trees, bushes and logs.' }
})

/** The ground's textures made in a worker of the page's (`src/ground.worker.ts`) */
const groundWorker = () => new Worker(new URL('./ground.worker.ts', import.meta.url), { type: 'module' })
/** The navigations of its worlds built in another (`src/navigation.worker.ts`) */
const navigationWorker = () => new Worker(new URL('./navigation.worker.ts', import.meta.url), { type: 'module' })

const app = startApp({ target: '#game', game, scenes, start: sceneAsked(scenes, 'editor'), groundWorker, navigationWorker })
Object.assign(window, { app })
