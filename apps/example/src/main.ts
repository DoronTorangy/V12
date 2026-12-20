import { startApp } from '@v12-engine/client/app'
import { keepOffline } from './offline'
import { scenes } from './scenes'
import '@v12-engine/client/styles.css'
// the theme's typefaces, from the client's package: no font service is asked, so the page works with no network
import '@v12-engine/client/fonts.css'
import './app.css'

// the whole page is the app's: the kit's look and reset for all of it, what floats over the page among it
document.body.dataset.vg = ''
const app = startApp({
	target: '#root',
	scenes,
	// the navigations of its worlds built in a worker of the page's: a large map does not hold the page still. Each
	// worker made when first asked: the list of scenes fetches neither
	navigationWorker: () => new Worker(new URL('./navigation.worker.ts', import.meta.url), { type: 'module' }),
	// the ground's textures made in a worker of the page's too: the page goes on while they are made
	groundWorker: () => new Worker(new URL('./ground.worker.ts', import.meta.url), { type: 'module' })
})

// a build of the page keeps its files the first time it is visited, and works with no network after
keepOffline({
	onReady: () => app.overlays.toast('Kept on this device: the game now opens with no network'),
	onUpdate: (apply) => app.overlays.toast('A new version is ready', { seconds: 20, action: { label: 'Load it', run: apply } })
})
