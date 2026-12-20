import type { GameMap, Rules, PlayerId, World } from '@v12-engine/engine'
import { asGameScene } from './gameSceneShape'
import { loadPack } from '#client/client/maps/packs'
import { loadMap } from '#client/client/maps/storage'
import { prepareGame } from '#client/client/prepare'
import type { GameView } from '#client/client/view'
import type { GameScene } from './types'

/**
 * What a game says of playing a map of its own made in the editor (see `mapPlayScene`)
 *
 * @beta
 */
export interface MapPlayOptions {
	/** The scene's id: what the game's editor scene names as its `play` */
	id: string
	/** What the scene is called in the list of scenes */
	name: string
	/** The game's rules the map is played by */
	rules: Rules
	/** The game's view that draws the map */
	view: GameView
	/** The editor scene to go back to, from the debug panel. None when left out */
	editor?: string
	/**
	 * Who the player at the screen is. The first player with a start when left out, or the first player of the map
	 * when none has one: a game that has its players decide nothing of the kind, a tower defense, says
	 */
	player?: (map: GameMap) => PlayerId
	/**
	 * What the game does once the world is made, and before anyone plays: computer players, a mission given, the first
	 * wave sent. Nothing when left out
	 */
	onStart?: (world: World, context: { map: GameMap; player: PlayerId }) => void | Promise<void>
	/**
	 * Whether it is saved and loaded from the HUD: a save opens the scene again from it, and the world is loaded as it
	 * was, with the game's `afterLoad` (where it seats its computer players again, say), not `start`. `name` is what a
	 * save is called, `autosave` how it saves by itself (`AutosaveOptions`). No saving when left out
	 */
	saves?: boolean | NonNullable<GameScene['saves']>
}

/**
 * A scene that plays a map of a game made in its editor, as the editor's Play button does: the world made from the
 * map with the game's rules, what the game starts on it, and the game's view. Any game has one with this: what it
 * needs of a map is its own to say (`MapEditorDef.check`), not a town hall
 *
 * @beta
 */
export function mapPlayScene(options: MapPlayOptions): GameScene {
	const { id, name, rules: game, view, editor } = options
	const saves = options.saves ? (typeof options.saves === 'object' ? options.saves : {}) : undefined
	return asGameScene({
		id,
		name,
		...(saves && { saves }),
		async load({ canvas, overlay, args, navigation, goTo, runtime, client: asked, progress }) {
			const mapId = args.map
			// a map kept in the browser, unless the editor's Play hands over the one being edited or a random map's scene
			// asks the game's generator for one (`prepareGame`)
			const map = (!args.editing && !args.generated && mapId ? await loadMap(mapId, runtime.storage) : undefined) ?? undefined
			if (!map && !args.editing && !args.generated && !args.from)
				throw new Error('There is no such map in this browser. Open it in the editor and save it first')
			const prepared = await prepareGame({
				progress,
				navigation,
				game: { id: game.id, rules: game, view },
				map,
				editing: args.editing,
				generated: args.generated,
				from: args.from,
				...(options.player && { player: (_: World, played?: GameMap) => (played ? options.player!(played) : undefined) }),
				...(options.onStart && {
					onStart: (world: World, context: { player: PlayerId; map?: GameMap }) => options.onStart!(world, { ...context, map: context.map! })
				}),
				debug: true,
				// the files the map brings with it
				pack: !args.editing && mapId ? await loadPack(mapId, runtime.storage) : undefined
			})
			// the client that draws the game (and Babylon with it) fetched as the scene opens: not part of the start screen's code
			const { assembleClient } = await import('#client/client/run')
			const client = await assembleClient(prepared, { ...asked, canvas, overlay, view })
			if (editor && !args.editing)
				client.debugTools.actions.push({ id: 'editor', label: 'Back to the editor', run: () => goTo(editor, { map: mapId }) })
			return client
		}
	})
}
