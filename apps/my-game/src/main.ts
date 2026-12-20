/**
 * The page: the game's start screen, and what it goes to from there, each a screen of an app of scenes (`startApp`,
 * `@v12-engine/client/app`), one shown at a time. `appScenes` makes them: the start screen, the game, a random map when
 * the rules have a generator, and the settings.
 * The map editor too, set up in `src/editor.ts`.
 * The list is a plain array: add a scene of your own to it, or take one away. The address opens straight into a scene
 * by its id (`sceneAsked`: `/?settings`, and those the README says), the start screen otherwise. The debug panel (🐞 on
 * the top bar, Alt+Shift+D) and its cheats are in the game while developing (`npm run dev`), not in a built page:
 * `debug` says otherwise
 */
import { appScenes, playScene, sceneAsked, startApp } from '@v12-engine/client/app'
import '@v12-engine/client/styles.css'
// the theme's typefaces come with the client: the page's own font stays what it was
import '@v12-engine/client/fonts.css'
import { warden } from './campaign'
import { editor } from './editor'
import { DEFAULT_MAP, mapKeyOf, mapNamed, maps } from './maps'
import campaignFile from './campaign.json'
import { mapLoading } from './look/screens/LoadingScreen'
import { StartScreen } from './look/screens/StartScreen'
import { livingScene } from './menu/menu'
import { resumeMission } from './game/hot'
import { game } from './game'
import { shellFullscreen } from './shell'

/** A mission whose code was saved while it ran, played again as the page loads (`game/hot.ts`, npm run dev) */
const resumed = import.meta.hot ? resumeMission() : undefined

const scenes = appScenes({
	// the game (`src/game.ts`): its rules say what the start screen shows, its maps and its start are the scenes', and
	// its look (and the client that draws it) is fetched as a scene first plays it: the start screen shows at once
	game,
	map: resumed && resumed in maps ? resumed : DEFAULT_MAP in maps ? DEFAULT_MAP : () => mapNamed(),
	editor,
	menu: {
		description: 'The Warden of the Lowmarch: a people come back to the land the sea gives up, and one man with them to heal.',
		details: [{ label: 'Book I', value: 'The Landing: eight missions, played in order' }]
	},
	// the Credits on the start screen (`creditsScene`): who made the game, by parts, scrolling
	credits: {
		sections: [
			{ title: 'Made by', names: ['Doron Torangy'] },
			{ title: 'Made with', names: ['V12'] }
		]
	},
	// the campaign's button first on the start screen (`/?warden` opens the menu), the start screen in the look over the
	// living scene of the Reach (`look/screens/StartScreen.tsx`, `menu/menu.ts`)
	home: { buttons: [{ label: 'Campaign', scene: warden.menu }], component: StartScreen, behind: livingScene },
	// the campaign's menu and its missions among the scenes
	extra: warden.scenes,
	scenes: {
		// the game on its own is Free play: a map with its mission's rules, nothing carried or kept. It and the editor's
		// Play here load on the look's screen: the mission's picture and words where the map is a mission's, the map's own
		// where it is not (`look/screens/LoadingScreen.tsx`)
		play: {
			name: 'Free play',
			loading: (args) => {
				const { map: named, editing } = (args ?? {}) as { map?: unknown; editing?: unknown }
				const asked = editing ?? (typeof named === 'string' ? maps[named] : undefined) ?? maps[DEFAULT_MAP]
				const map = asked as { name?: string; description?: string; loading?: string } | undefined
				const key = map?.name ? mapKeyOf({ name: map.name }) : undefined
				return mapLoading(map, campaignFile.missions.find((mission) => mission.map === key)?.id)
			}
		}
	}
})

// the campaign's menu over the same scene as the start screen: played in an element under the menu's own
const openMenu = warden.menu.open.bind(warden.menu)
warden.menu.open = (element, context) => {
	const layer = () => Object.assign(document.createElement('div'), { style: 'position:absolute;inset:0' })
	const [behind, front] = [layer(), layer()]
	element.style.position ||= 'relative'
	element.append(behind, front)
	const stopBehind = playScene(livingScene, behind, { ...context, args: {} })
	const stopFront = openMenu(front, context)
	return () => {
		stopFront?.()
		stopBehind()
		behind.remove()
		front.remove()
	}
}

/** The ground's textures made in a worker of the page's (`src/ground.worker.ts`), made at the first texture: the page goes on while they are made */
const groundWorker = () => new Worker(new URL('./ground.worker.ts', import.meta.url), { type: 'module' })
/** The navigations of its worlds built in another (`src/navigation.worker.ts`), made at the first build: the page goes on while a large map's is built */
const navigationWorker = () => new Worker(new URL('./navigation.worker.ts', import.meta.url), { type: 'module' })

/**
 * The campaign's missions played in the page, and in another (`src/sim.worker.ts`) only with `?simInWorker` in the
 * address. Measured on a quiet machine (2026-11-13, the Well, 54 entities, 3 runs each): the worker gave p99 27.5 ms
 * against 16.5 in the page and 12 frames over 33 ms against none — the simulation is too small to gain and the worker's
 * hand-over adds hitches (architecture plan C7b). The page until that is found
 */
const worker = new URLSearchParams(location.search).has('simInWorker')
	? () => new Worker(new URL('./sim.worker.ts', import.meta.url), { type: 'module' })
	: undefined

const app = startApp({
	target: '#game',
	game,
	scenes,
	start: resumed ? 'play' : sceneAsked(scenes, 'home'),
	groundWorker,
	navigationWorker,
	worker,
	...(shellFullscreen && { fullscreenHost: shellFullscreen, keepPointer: 'always' as const })
})
Object.assign(window, { app })
