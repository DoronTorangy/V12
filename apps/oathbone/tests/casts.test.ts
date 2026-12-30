/** Who may come in each mission (`look/casts.ts`): what is loaded behind the game as it plays, and no more */
import { expect, it } from 'vitest'
import { game } from '../src/game'
import { missions } from '../src/game/missions'
import { rules } from '../src/game/rules'
import { castOn, casts } from '../src/look/casts'
import { castOf } from './lib/castOf'

const TYPES = new Set(rules.toRules().units.map(({ id }) => id))

it.each(Object.keys(missions) as (keyof typeof missions)[])('has everyone "%s" speaks of, under its map\'s name', async (id) => {
	const map = await game.loadMap(id)
	expect([...casts[id].types].sort()).toEqual(castOf(id, map, TYPES))
	expect(casts[id].map).toBe(map.name)
	expect(castOn(map.name)).toBe(casts[id].types)
})

it("says nothing of a map that is no mission's", () => {
	expect(castOn('Proving ground')).toBeUndefined()
})
