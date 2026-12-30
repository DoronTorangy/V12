/** Games of the five races and nothing else, for their tests, their battles and their balance (`scripts/`) */
import { createGame, type Game, type GameInit } from '@v12-engine/engine'
import { DIFFICULTIES, meleeBrain } from '@v12-engine/engine/ai'
import { folkRules, heroesComeWhole } from './index'

const { units, packs, ...theirs } = folkRules

function folkGame(init: Pick<GameInit, 'id' | 'name' | 'victory' | 'hooks' | 'brains' | 'ai'>): Game {
	const game = createGame({ ...theirs, packs: packs(), settings: { combat: { corpseTime: 4 } }, ...init }) as Game
	for (const unit of units) game.unit(unit)
	return game
}

/** Whoever is put down fights: no end to it, and heroes are whole from the start */
export const game = folkGame({ id: 'folk', name: 'Folk', hooks: [...theirs.hooks, heroesComeWhole], victory: null })

/** The whole of it: a hall and five workers each, until one has nothing left (`field.ts` is a map for it). With the engine's own computer to measure theirs by, as hard as it has it */
export const skirmish = folkGame({
	id: 'folk-skirmish',
	name: 'Folk, a skirmish',
	hooks: theirs.hooks,
	brains: [...theirs.brains, meleeBrain],
	ai: { ...theirs.ai, difficulties: { ...theirs.ai.difficulties, 'engine-hard': DIFFICULTIES.hard } }
})
