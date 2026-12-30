import { expect, it } from 'vitest'
import { game } from '../src/game'
import { missions } from '../src/game/missions'
import { rules } from '../src/game/rules'
import { PLAYER } from '../src/ids'
import { maps } from '../src/maps'

/** Abilities a mission gives while it is played (`grantAbility`), which no unit has from the start */
const GIVEN_IN_PLAY = ['letrun']
/** Units that come with a mission, and that nobody trains: Windhollow's riders */
const COMES_WITH_A_MISSION = ['hornrider', 'standardbearer']

const HEROES = new Set(
	rules
		.toRules()
		.units.filter(({ hero }) => hero)
		.map(({ id }) => id)
)

it('has rules, missions and maps that fit each other', async () => {
	const problems = await game.check()
	expect(problems.filter(({ id }) => ![...GIVEN_IN_PLAY, ...COMES_WITH_A_MISSION].includes(id ?? ''))).toEqual([])
})

it.each(Object.keys(missions))('has the map of the mission "%s"', (id) => {
	expect(maps).toHaveProperty(id)
})

it.each(Object.keys(missions))('has a hero of the player\'s own on the map of "%s", so that it can be started by itself', async (id) => {
	const map = await game.loadMap(id)
	expect(map.objects.some(({ type, owner }) => owner === PLAYER && HEROES.has(type))).toBe(true)
})
