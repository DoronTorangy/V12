import { asGameScene, type GameScene, mapPlayScene, sceneRef } from '@v12-engine/client/app'
import { assembleClient, loadedGame, prepareGame } from '@v12-engine/client'
import { editorScene } from '@v12-engine/editor/scene'
import { LANE_SPAWNER_KIND, type World } from '@v12-engine/engine'
import { lanesBrain } from '@v12-engine/engine/ai'
import { lanesLook } from '#example/games/lanes/view/index'
import { meleeView } from '#example/games/melee/view/index'
import { editorGuide } from './editorGuide'
import { BLUE, lanesGame, lanesMap, RED } from './lanesGame'

/*
 * The lanes game's scenes: the game, its map editor and a map of the editor's played, with melee's view under the
 * lanes' look
 */

/** The lanes game on melee's units and its look */
export const lanes = loadedGame(lanesGame(), lanesLook(meleeView))

const PLAYER = BLUE[0]

function seatComputers(world: World, player: number): void {
	for (const other of [...BLUE, ...RED]) if (other !== player && !world.computers.get(other)) world.computers.seat(other, { brain: lanesBrain })
}

/** The lanes game (`scenes/lanes.ts`' `lanesScene`) */
export const lanesScene: GameScene = asGameScene({
	id: 'lanes',
	name: 'Lanes',
	saves: { name: () => 'Lanes' },
	async load({ canvas, overlay, args, client: asked }) {
		let hero: { x: number; z: number } | undefined
		const prepared = await prepareGame({
			game: lanes,
			map: lanesMap(),
			from: args.from,
			player: PLAYER,
			debug: true,
			beforePlay(world, { player }) {
				seatComputers(world, player)
				hero = [...world.entities.values()].find((entity) => entity.owner === player && entity.def.hero)?.pos
			}
		})
		return await assembleClient({ ...prepared, lookAt: hero ?? { x: 16, z: 80 } }, { ...asked, canvas, overlay, view: lanes.view })
	}
})

/** The map editor on the lanes game, on the editor's stage of our own */
export const lanesEditor = editorScene({
	id: 'lanes-editor',
	name: 'Lanes map editor',
	game: lanes,
	play: sceneRef('lanes-map'),
	kinds: [{ ...LANE_SPAWNER_KIND, key: 'KeyJ' }],
	startMap: () => lanesMap(),
	guide: editorGuide
})

/** A map of the lanes game made in its editor */
export const lanesOnMap = mapPlayScene({
	id: 'lanes-map',
	name: 'Lanes, on a map of the editor',
	rules: lanes.rules,
	view: lanes.view,
	editor: 'lanes-editor',
	player: () => PLAYER,
	onStart: (world, { player }) => seatComputers(world, player)
})
