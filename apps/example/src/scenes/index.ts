import { createScenes, lazyScene, type Scene, type SceneKind } from '@v12-engine/client/app'

/**
 * A scene fetched as it is opened: the list of scenes loads none of the games, their client or the editor (OF2). The
 * games of this app are known to the page (`./games`: for a save, or a server's game, that names its own) before any
 * of its scenes shows
 */
const scene = (id: string, name: string, load: () => Promise<Scene>, kind?: SceneKind) =>
	lazyScene(
		id,
		name,
		async () => {
			await import('./games')
			return load()
		},
		{ kind }
	)

const dev = scene('dev', 'Dev sandbox', () => import('./dev').then((module) => module.devScene), 'game')
const map = scene('map', 'Custom map', () => import('./showcase').then((module) => module.mapScene), 'game')
const randomMap = scene('random-map', 'Melee, a random map', () => import('./showcase').then((module) => module.randomMap), 'game')
const bay = scene('bay', 'Melee on the Bay', () => import('./showcase').then((module) => module.bayGame), 'game')

const editor = scene('editor', 'Map editor', () => import('./editor').then((module) => module.mapEditor), 'editor')
const lanesEditor = scene('lanes-editor', 'Lanes map editor', () => import('./lanes').then((module) => module.lanesEditor), 'editor')
const grassEditor = scene('grass-editor', 'Map editor, grass that burns', () => import('./grassEditor').then((module) => module.grassEditor), 'editor')
const grassMap = scene('grass-map', 'Custom map, grass that burns', () => import('./grassEditor').then((module) => module.grassMapScene), 'game')
const intro = scene('intro', 'Intro', () => import('./intro').then((module) => module.introScene))
const title = scene('title', 'Title', () => import('./title').then((module) => module.titleScene))
const menu = scene('menu', 'Menu', () => import('./title').then((module) => module.titleMenu))
const credits = scene('credits', 'Credits', () => import('./title').then((module) => module.credits))
const profile = scene('profile', 'Profile', () => import('./title').then((module) => module.profile))
const replays = scene('replays', 'Replays', () => import('./showcase').then((module) => module.replays))
const replay = scene('replay', 'Replay', () => import('./showcase').then((module) => module.replay), 'game')
const lanes = scene('lanes', 'Lanes', () => import('./lanes').then((module) => module.lanesScene), 'game')
const lanesMap = scene('lanes-map', 'Lanes, on a map of the editor', () => import('./lanes').then((module) => module.lanesOnMap), 'game')
const shop = scene('shop', 'Shop', () => import('./shop').then((module) => module.shopScene), 'game')

/**
 * The scenes of the example app, and the list it starts with: the dev sandbox (with the Gold rush mod too), the map
 * editors with the scenes that play their maps, the showcase (a random map, the Bay, replays, lanes, the shop), the
 * intro and the title's menu over a cinematic (the asset gallery is an app of its own: apps/gallery). More are added
 * in code: `scenes.register(scene, { label })`
 */
export const scenes = createScenes(
	[
		dev,
		map,
		editor,
		intro,
		title,
		menu,
		credits,
		profile,
		randomMap,
		bay,
		replays,
		replay,
		lanes,
		lanesEditor,
		lanesMap,
		shop,
		grassEditor,
		grassMap
	],
	[
		{ label: 'Dev sandbox', description: 'Melee with a bit of everything', scene: dev },
		{
			label: 'Gold rush',
			description: 'The sandbox with a mod on melee: cheaper workers, richer mines, double bounty',
			scene: dev,
			args: { mods: ['goldRush'] }
		},
		{ label: 'Melee on the Bay', description: 'Melee on the map it ships, against the computer', scene: bay },
		{
			label: 'Melee, a random map',
			description: 'A map made by melee’s generator: its size, symmetry, mines, camps and woods',
			scene: randomMap
		},
		{ label: 'Lanes', description: 'Two sides of two, three lanes, waves of minions', scene: lanes },
		{ label: 'Shop', description: 'The sandbox’s heroes by a shop of melee’s items', scene: shop },
		{ label: 'Replays', description: 'The games played in this browser, to watch again', scene: replays },
		{ label: 'Map editor', description: 'Maps for melee', scene: editor },
		{ label: 'Map editor, lanes', description: 'Maps for the lanes game', scene: lanesEditor },
		{ label: 'Map editor, grass that burns', description: 'Maps for melee whose bushes are the foliage pack’s', scene: grassEditor },
		{ label: 'Intro', description: 'A scene that is only a cinematic', scene: intro },
		{ label: 'Title', description: 'A cinematic with no world, then a menu with a cinematic behind it', scene: title }
	]
)
