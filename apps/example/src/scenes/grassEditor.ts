// The editor on melee with grass that burns, and the scene it plays its maps in. The grass is drawn by the layers of
// cells; its burning is not drawn yet (`LiteLayerMeans.burns`)
import { loadedGame } from '@v12-engine/client'
import { mapPlayScene, sceneRef } from '@v12-engine/client/app'
import { editorScene } from '@v12-engine/editor/scene'
import { foliagePack, type GamePack, type Rules } from '@v12-engine/engine'
import { meleeGame } from '#example/games/melee/game'
import { meleeView } from '#example/games/melee/view/index'

/**
 * Melee whose bushes are grass of the foliage pack (`foliagePack`) in the place of its concealment pack: they hide
 * who stands in them, catch fire and burn (`fire`), each style as its settings say. What the editor's Gameplay group,
 * Play here's grass brushes and the overlays of the grass are tried on (`editorGrassPlay.spec.ts`)
 */
const grassyMelee = (): Rules => withGrass(meleeGame.toRules())

function withGrass(melee: Rules): Rules {
	const bushes = (pack: GamePack) => pack.id === 'concealment' && (pack.options as { layer?: string } | undefined)?.layer === 'bush'
	return {
		...melee,
		packs: (melee.packs ?? []).map((pack) => (bushes(pack) ? foliagePack({ layer: 'bush', style: { conceals: true, flammable: 1, burns: 8 } }) : pack))
	}
}

/** Melee with grass that burns on a map of the editor: what its editor plays its maps with, here over it */
export const grassMapScene = mapPlayScene({
	id: 'grass-map',
	name: 'Custom map, grass that burns',
	rules: grassyMelee(),
	view: meleeView,
	editor: 'grass-editor'
})

/**
 * The map editor on melee with grass that burns (the bushes, `grassyMelee`): on the home list, and by its address
 * (`/?run=…&scene=grass-editor`)
 */
export const grassEditor = editorScene({
	id: 'grass-editor',
	name: 'Map editor, grass that burns',
	game: loadedGame(grassyMelee(), meleeView),
	play: sceneRef('grass-map')
})
