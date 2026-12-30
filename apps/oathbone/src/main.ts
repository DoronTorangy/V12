/** The page: the game's scenes, one shown at a time. The address opens straight into one by its id (`/?play&map=proving`, `/?editor`) */
import { applyTokens } from '@v12-engine/client'
import { appScenes, type Scene, sceneAsked, startApp } from '@v12-engine/client/app'
import '@v12-engine/client/styles.css'
import '@v12-engine/client/fonts.css'
import { campaign, missionIds } from './campaign'
import { ironNameScene } from './cinematics/duel/titleScene'
import { duelScene } from './cinematics/duel/scene'
import { prologueScene } from './cinematics/prologue/scene'
import { filmScenes } from './cinematics/scenes'
import { editor } from './editor'
import { game } from './game'
import { hudTheme } from './look/hud'
import './look/cursors.css'
import './look/hud.css'
import { curtain } from './menu/stage/curtain'
import { campaignScene, creditsScene, filmsScene, inTheLook, settingsScene, titleScene, trophyScenes } from './menu/scenes'

/** The map the address asks for (`/?play&map=proving`), else the first */
const asked = new URLSearchParams(location.search).get('map')
const map = asked && Object.hasOwn(game.toMaps(), asked) ? asked : undefined

/** The client's usual scenes, less its start screen: the title is a place of the game's own (`menu/scenes.ts`) */
const usual = appScenes({
	game,
	...(map && { map }),
	editor,
	extra: [...campaign.scenes, prologueScene, duelScene, ironNameScene, ...filmScenes],
	ids: { settings: 'every-setting' }
})
	.filter((scene) => scene.id !== 'home')
	.map((scene) => (scene.id === campaign.menu.id ? campaignScene(scene) : scene.id === 'every-setting' ? inTheLook(scene) : scene))
const home = { id: 'home' }
const scenes = [
	titleScene({
		campaign: campaign.menu,
		cinematics: { id: 'cinematics' },
		settings: { id: 'settings' },
		credits: { id: 'credits' },
		missions: missionIds
	}),
	settingsScene({ back: home, all: { id: 'every-setting' } }),
	filmsScene(home),
	creditsScene(home),
	...trophyScenes(home),
	...usual
]

/** The ground's textures made in a worker of the page's (`src/ground.worker.ts`), and its worlds' navigations in another */
const groundWorker = () => new Worker(new URL('./ground.worker.ts', import.meta.url), { type: 'module' })
const navigationWorker = () => new Worker(new URL('./navigation.worker.ts', import.meta.url), { type: 'module' })

/** The opening film plays once, before the title on the first visit; after that it hangs with the others (`filmsScene`) */
const SEEN = 'oathbone:opening-seen'
function firstScene(): string {
	try {
		if (localStorage.getItem(SEEN)) return 'home'
		localStorage.setItem(SEEN, '1')
		return prologueScene.id
	} catch {
		// (a browser that keeps nothing would show the film every time)
		return 'home'
	}
}

const start = sceneAsked(scenes, firstScene())
// What the app itself asks over a scene (whether a saved game is to go) is on the game's boards too; the editor has a look of its own
if (start !== 'editor') {
	const page = document.body
	applyTokens(page, hudTheme)
	page.dataset.theme = 'oak'
}

// The loading screen is down from the page's first paint (`index.html`). The first scene holds it itself or has a loading screen of its own
const first = curtain()
const opens = scenes.map((scene): Scene =>
	scene.id !== start
		? scene
		: {
				...scene,
				open(element, context) {
					const close = scene.open(element, context)
					setTimeout(first.lift, 200)
					return close
				}
			}
)

const app = startApp({ target: '#game', game, scenes: opens, start, groundWorker, navigationWorker })
Object.assign(window, { app })
