import {
	type CampaignProgress,
	carryIn,
	carryOut,
	createWorldFromMap,
	heroOf,
	missionWon,
	newCampaignProgress,
	setHeroLevel,
	type World
} from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { game } from '../src/game'
import { carryOn, type MissionId, missions, startMission } from '../src/game/missions'
import type { Carried } from '../src/game/missions/carried'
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

describe('what heroes have earned', () => {
	/** A chapter as the campaign starts it: those come in whom its map has a place for (`heroes: 'placed'`) */
	const begin = async (id: MissionId, progress: CampaignProgress<Carried>) => {
		const map = await game.loadMap(id)
		const world = await createWorldFromMap({ map, rules: rules.toRules() })
		const placed = progress.heroes.filter(({ name }) => map.objects.some((object) => object.name === name))
		carryIn(world, placed, PLAYER, { x: 0, z: 0 })
		startMission(id, world, { progress, fresh: true })
		return world
	}
	const leading = (world: World, name: string) => {
		const hero = world.named(name)!
		return { level: heroOf(hero)!.level, xp: heroOf(hero)!.xp }
	}

	it('goes on with them: into the next chapter for its new heroes, and with themselves to where they come back', async () => {
		const fresh = newCampaignProgress<Carried>('oathbone', 'causeway')
		const second = await begin('wood', fresh)
		const ashka = second.named('ashka')!
		setHeroLevel(second, ashka, 3)
		heroOf(ashka)!.xp += 40
		const { level, xp } = leading(second, 'ashka')
		const won = missionWon(fresh, 'wood', 60, carryOut(second, PLAYER), 'stones', carryOn('wood', second, { progress: fresh }))

		// another people's heroes: as far as hers had come
		const third = await begin('stones', won)
		expect(leading(third, 'torrun')).toMatchObject({ level, xp })
		expect(leading(third, 'ilka')).toMatchObject({ level, xp })
		// she is back in the fourth, with what she earned
		const fourth = await begin('gallowmere', won)
		expect(leading(fourth, 'ashka').level).toBeGreaterThanOrEqual(level)
		expect(leading(fourth, 'ashka').xp).toBeGreaterThanOrEqual(xp)
		// a chapter before it, played again, is as it was
		expect(heroOf((await begin('causeway', won)).named('orsen')!)!.level).toBe(1)
	})
})
