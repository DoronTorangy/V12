import { type Rules, presetTiles } from '@v12-engine/engine'
import { fixtureGame } from '@v12-engine/engine/testing'

/**
 * The game the editor's tests make maps of: the engine's fixture game (`fixtureGame`), with the engine's ground tiles to
 * paint with (grass, dark grass, dirt, road, sand, rock, snow). A new one each time
 */
export const editedGame = (): Rules => ({ ...fixtureGame(), tiles: [...presetTiles] })
