/**
 * The scenes of a game in one call (master plan FG1): what `appScenes` gives for each option, the list a plain array,
 * and the scene the address asks for
 */
import { createGame, createMap, type Rules } from '@v12-engine/engine'
import { loadedGame } from '@v12-engine/client'
import {
	type AppEditorScene,
	appScenes,
	type GameScene,
	isGameScene,
	isLazyScene,
	type MenuScene,
	type Scene,
	sceneAsked,
	sceneKind,
	sceneLoaded,
	serverScene
} from '@v12-engine/client/app'
import { describe, expect, it } from 'vitest'
import { sceneRef } from '#client/app/types'

const rules: Rules = {
	id: 'app-scenes-test',
	name: 'Scenes',
	units: [{ id: 'scout', name: 'Scout', kind: 'unit', radius: 0.4, stats: { health: 100, moveSpeed: 5 }, sight: 10 }],
	victory: null
}
const view = { units: { looks: {} } }
const game = loadedGame(rules, view)
const field = createMap({ name: 'Field', width: 32, depth: 32, players: 2, game: rules.id })
const maps = { field, hills: createMap({ name: 'Hills', width: 32, depth: 32, players: 4, game: rules.id }) }

/** An editor's scene as `editorScene` makes one, keeping what the app's scenes gave it */
const made: AppEditorScene[] = []
const makeEditor = (scene: AppEditorScene & { layout?: string }): Scene => {
	made.push(scene)
	return { id: scene.id, name: scene.name, open: () => () => {} }
}
const lastMade = () => made.at(-1) as AppEditorScene & { layout?: string }

const ids = (scenes: readonly { id: string }[]) => scenes.map((scene) => scene.id)
/** A scene of the list, fetched as it would be as it opens */
const opened = (scenes: readonly Scene[], id: string) => sceneLoaded(scenes.find((scene) => scene.id === id)!)
const home = (scenes: readonly { id: string }[]) => scenes.find((scene) => scene.id === 'home') as MenuScene

describe('the game saved', () => {
	it('has no saving unless asked, and what is asked on the game it plays', async () => {
		const play = async (saves?: GameScene['saves']) => (await opened(appScenes({ game, maps, saves }), 'play')) as GameScene
		expect((await play()).saves).toBeUndefined()
		expect((await play({})).saves).toEqual({})
	})
})

describe('appScenes', () => {
	it('says what each scene is, and the map that the game plays, without fetching any (the editor\'s Project panel)', () => {
		const scenes = appScenes({ game, maps, map: 'hills', editor: makeEditor })
		const byId = (id: string) => scenes.find((scene) => scene.id === id)!
		expect(sceneKind(byId('home'))).toBe('menu')
		expect(sceneKind(byId('play'))).toBe('game')
		expect(byId('play').shows).toEqual({ map: 'hills' })
		expect(sceneKind(byId('editor'))).toBe('editor')
		expect(sceneKind(byId('settings'))).toBe('screen')
		// a map said in code: nothing to name
		expect(appScenes({ game, maps, map: () => field }).find((scene) => scene.id === 'play')!.shows).toBeUndefined()
		// a game scene that says nothing is told from what it has
		expect(sceneKind({ id: 'mine', name: 'Mine', open: () => () => {}, load: async () => undefined } as unknown as Scene)).toBe('game')
		expect(sceneKind({ id: 'mine', name: 'Mine', open: () => () => {} })).toBe('screen')
	})

	it('gives the start screen, the game and the settings, and nothing more, when asked for nothing more', () => {
		const scenes = appScenes({ game, maps })
		expect(ids(scenes)).toEqual(['home', 'play', 'settings'])
		const menu = home(scenes)
		expect(menu.title).toBe('Scenes')
		expect(menu.buttons.map((button) => button.label)).toEqual(['Play', 'Settings'])
		expect(menu.details).toEqual([
			{ label: 'Units', value: 'Scout' },
			{ label: 'Maps', value: 'Field, Hills' },
			{ label: 'Players', value: 'up to 4' }
		])
	})

	it('adds the credits after the settings where it is given them, a scene that goes back home (campaign plan SH1)', async () => {
		const scenes = appScenes({ game, maps, credits: { sections: [{ title: 'Design', names: ['Ada'] }] } })
		expect(ids(scenes)).toEqual(['home', 'play', 'settings', 'credits'])
		expect(home(scenes).buttons.map((button) => button.label)).toEqual(['Play', 'Settings', 'Credits'])
		const credits = scenes.find((scene) => scene.id === 'credits')!
		expect(credits.names?.map((ref) => ref.id)).toEqual(['home'])
	})

	it('adds the player’s profile where asked, after the credits (campaign plan SH3)', () => {
		const scenes = appScenes({ game, maps, profile: true, credits: { sections: [] } })
		expect(ids(scenes)).toEqual(['home', 'play', 'settings', 'credits', 'profile'])
		expect(home(scenes).buttons.at(-1)?.label).toBe('Profile')
	})

	it('adds the editor on the first map and a server, each with its button', async () => {
		const scenes = appScenes({ game, maps, editor: makeEditor, server: { url: 'ws://games.example:9000' } })
		expect(ids(scenes)).toEqual(['home', 'play', 'editor', 'server', 'settings'])
		// each fetched as it opens: the editor's maker is asked then, the scene what it gave, made of what the app's scenes said
		const asked = made.length
		expect(isLazyScene(scenes.find((scene) => scene.id === 'editor')!)).toBe(true)
		expect(made.length).toBe(asked)
		expect(isGameScene(await opened(scenes, 'editor'))).toBe(false)
		const editor = lastMade()
		expect(editor.game).toBe(game)
		expect(editor.exit).toEqual({ label: 'Home', scene: { id: 'home' } })
		expect(editor.startFile).toBe('field')
		expect(editor.play.id).toBe('play')
		expect(editor.startMap()).toEqual(field)
		expect(editor.startMap()).not.toBe(field)
		expect(home(scenes).buttons.map((button) => button.label)).toEqual(['Play', 'Map editor', 'Play on the server', 'Settings'])
		expect(home(scenes).details?.at(-1)).toEqual({ label: 'Server', value: 'ws://games.example:9000, npm run server' })
		const server = (await opened(scenes, 'server')) as GameScene & { url: string }
		expect(isGameScene(server)).toBe(true)
		expect(server.url).toBe('ws://games.example:9000')
	})

	it('opens the game and the editor on maps fetched as they are asked for, and fetches none for the start screen', async () => {
		const asked: string[] = []
		const lazy = {
			field: async () => (asked.push('field'), field),
			hills: async () => (asked.push('hills'), maps.hills)
		}
		const scenes = appScenes({ game, maps: lazy, editor: makeEditor })
		// the start screen lists the maps by their files and says no players: nothing was fetched to say more
		expect(home(scenes).details).toEqual([
			{ label: 'Units', value: 'Scout' },
			{ label: 'Maps', value: 'field, hills' }
		])
		expect(asked).toEqual([])
		await opened(scenes, 'editor')
		expect(asked).toEqual(['field'])
		const editor = lastMade()
		expect(editor.startMap()).toEqual(field)
		expect(editor.startMap()).not.toBe(field)
		expect(appScenes({ game, maps: lazy, map: 'hills' }).find((scene) => scene.id === 'play')!.shows).toEqual({ map: 'hills' })
		expect(() => appScenes({ game, maps: lazy, map: 'nowhere' })).toThrow(/there is no map "nowhere"/)
	})

	it('shows the server command and address on the start screen of a development page only', () => {
		const built = home(appScenes({ game, maps, debug: false, server: { url: 'ws://games.example:9000' } }))
		expect(built.details?.some((detail) => detail.label === 'Server')).toBe(false)
		expect(built.buttons.map((button) => button.label)).toContain('Play on the server')
		expect(home(appScenes({ game, maps, debug: false, server: { rooms: true } })).details?.some((detail) => detail.label === 'Server')).toBe(false)
		// a test is a page being developed, as Vitest says
		expect(home(appScenes({ game, maps, server: { rooms: true } })).details?.at(-1)?.label).toBe('Server')
	})

	it('gives Find a game for a server of rooms, and the random map only for rules with a generator', () => {
		const rooms = appScenes({ game, maps, server: { rooms: true } })
		expect(ids(rooms)).toEqual(['home', 'play', 'find-game', 'online', 'settings'])
		expect(home(rooms).buttons.map((button) => button.label)).toContain('Find a game')
		expect(ids(appScenes({ game, maps, randomMap: true }))).not.toContain('random')
	})

	it('takes the map, the words and the ids a project gives, and the editor set up its own way', async () => {
		const scenes = appScenes({
			game,
			maps,
			map: 'hills',
			ids: { home: 'start', play: 'game', editor: 'maps' },
			menu: { title: 'Hills of Scenes', description: 'Two lines.', buttons: [{ label: 'Credits', scene: sceneRef('credits') }] },
			editor: (scene) => makeEditor({ ...scene, layout: 'wide' }),
			settings: false
		})
		expect(ids(scenes)).toEqual(['start', 'game', 'maps'])
		// a name the project gives a scene of the list is the one it has as it opens (the campaign's Free play)
		scenes[1].name = 'Free play'
		scenes[2].name = 'Maps'
		const menu = home(scenes.map((scene) => (scene.id === 'start' ? { ...scene, id: 'home' } : scene)))
		expect(menu.title).toBe('Hills of Scenes')
		expect(menu.description).toBe('Two lines.')
		expect(menu.buttons.map((button) => button.label)).toEqual(['Play', 'Map editor', 'Credits'])
		const play = (await opened(scenes, 'game')) as GameScene
		expect(play.id).toBe('game')
		expect(play.name).toBe('Free play')
		expect((await opened(scenes, 'maps')).name).toBe('Maps')
		const editor = lastMade()
		expect(editor.layout).toBe('wide')
		expect(editor.startFile).toBe('hills')
		expect(editor.play.id).toBe('game')
	})

	it('fetches the view of a createGame once, as a scene first opens: the start screen says what its rules say', async () => {
		let fetches = 0
		const made = createGame(rules)
			.maps(maps)
			.view(async () => {
				fetches++
				return { view }
			})
		const scenes = appScenes({ game: made, editor: makeEditor })
		expect(home(scenes).title).toBe('Scenes')
		expect(home(scenes).details?.[0]).toEqual({ label: 'Units', value: 'Scout' })
		expect(fetches).toBe(0)
		const [play, editor] = await Promise.all([opened(scenes, 'play'), opened(scenes, 'editor'), opened(scenes, 'settings')])
		expect(fetches).toBe(1)
		expect(isGameScene(play)).toBe(true)
		expect(isGameScene(editor)).toBe(false)
		expect(lastMade().game).toMatchObject({ id: rules.id, rules, view })
		expect(lastMade().startFile).toBe('field')
	})

	it("fetches a game's view again after a fetch that failed, and wants the maps beside a game loaded already", async () => {
		let fetches = 0
		const made = createGame(rules)
			.maps(maps)
			.view(async () => {
				if (fetches++ === 0) throw new Error('offline')
				return { view }
			})
		const scenes = appScenes({ game: made })
		await expect(opened(scenes, 'play')).rejects.toThrow('offline')
		expect(isGameScene(await opened(scenes, 'play'))).toBe(true)
		expect(fetches).toBe(2)
		expect(() => appScenes({ game })).toThrow(/maps/)
	})

	it('refuses a map that is not there, and no maps at all', () => {
		expect(() => appScenes({ game, maps, map: 'sea' })).toThrow(/no map "sea".*field, hills/)
		expect(() => appScenes({ game, maps: {} })).toThrow(/no maps/)
	})

	it('is a plain list a project adds to', () => {
		const scenes = appScenes({ game, maps })
		scenes.push({ id: 'credits', name: 'Credits', open: () => () => {} })
		expect(ids(scenes)).toContain('credits')
	})
})

describe('sceneAsked', () => {
	const scenes = appScenes({ game, maps, editor: makeEditor, server: true })
	it('is the scene the address names, else the one given', () => {
		expect(sceneAsked(scenes, 'home', '?editor')).toBe('editor')
		expect(sceneAsked(scenes, 'home', '?server=ws://host:1')).toBe('server')
		expect(sceneAsked(scenes, 'home', '?nothing')).toBe('home')
		expect(sceneAsked(scenes, 'home', '')).toBe('home')
	})
})

describe('serverScene', () => {
	it('is a game scene with a seat at the server for its session, at the address given or the machine the page came from', () => {
		const given = serverScene({ game, url: 'ws://games.example:9000' })
		expect(isGameScene(given)).toBe(true)
		expect(given.id).toBe('server')
		expect(given.name).toBe('Scenes on the server')
		expect(given.url).toBe('ws://games.example:9000')
		expect(serverScene({ game }).url).toMatch(/^ws:\/\/.+:8787$/)
	})
})

describe('appScenes declared, not patched after', () => {
	const campaign: Scene = { id: 'missions', name: 'Missions', open: () => () => {} }
	const screen = () => null
	const behind = { id: 'living', name: 'Living', load: async () => ({}) } as unknown as GameScene
	const loading = () => ({ text: 'Loading' })
	const scenes = appScenes({
		game,
		maps,
		home: {
			buttons: [{ label: 'Campaign', scene: sceneRef('missions') }],
			after: [{ label: 'Exit', run: () => {} }],
			behind,
			component: screen as never
		},
		extra: [campaign],
		scenes: { play: { name: 'Free play', loading }, settings: { id: 'options', label: 'Options' } }
	})
	it('puts the project buttons first and last, and the screen and the scene behind it on the start screen', () => {
		expect(home(scenes).buttons.map((button) => button.label)).toEqual(['Campaign', 'Free play', 'Options', 'Exit'])
		expect(home(scenes).behind).toBe(behind)
		expect(home(scenes).component).toBe(screen)
	})
	it('adds the extra scenes, renames a scene and its button, and gives another id', () => {
		expect(ids(scenes)).toEqual(['home', 'play', 'options', 'missions'])
		expect(scenes.find((scene) => scene.id === 'play')!.name).toBe('Free play')
		expect(scenes.find((scene) => scene.id === 'options')!.name).toBe('Settings')
		expect(home(scenes).buttons[2].scene?.id).toBe('options')
	})
	it('gives the game the loading screen', async () => {
		expect(((await opened(scenes, 'play')) as GameScene).loading).toBe(loading)
	})
	it('leaves the old ways working: ids, and the list patched after', () => {
		const old = appScenes({ game, maps, ids: { settings: 'prefs' } })
		expect(ids(old)).toContain('prefs')
		home(old).buttons.unshift({ label: 'X', scene: sceneRef('prefs') })
		expect(home(old).buttons[0].label).toBe('X')
	})
})
