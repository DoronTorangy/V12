/**
 * What the client's tests build a world with: the engine's fixture game (`fixtureGame`) on flat ground, a neutral
 * player and two enemies, as the engine's own tests have it
 */
import type { Logger, Terrain, World } from '@v12-engine/engine'
import { fixtureGame, testWorld as engineTestWorld } from '@v12-engine/engine/testing'
import { loadedGame } from '#client/client/game'

export const NEUTRAL = 0
export const PLAYER = 1
export const ENEMY = 2

export { flatTerrain, order, run } from '@v12-engine/engine/testing'

/** A world of the fixture game for a test, on `terrain` (flat, 48 cells a side, when left out) */
export const testWorld = (terrain?: Terrain, options: { log?: Logger } = {}): Promise<World> =>
	engineTestWorld(fixtureGame(), { terrain, log: options.log })

/** The fixture game whole, for what takes a game and how it looks: its rules, and a view that draws nothing of its own */
export const testGame = () => loadedGame(fixtureGame(), { units: { looks: {} } })
