/**
 * Heroes carried between worlds: what a hero earned in one mission, its level, experience, abilities and items, taken
 * as plain data into the next
 */
import { describe, expect, it } from 'vitest'
import {
	applyHeroRecord,
	carryIn,
	carryOut,
	carryResearch,
	carryResources,
	carryUnits,
	giveResearch,
	giveResources,
	placeUnits,
	veterancy,
	createItem,
	giveItem,
	grantXp,
	heroFromRecord,
	heroRecord,
	learn,
	missionWon,
	newCampaignProgress,
	readCampaignProgress,
	readHeroRecord,
	statsOf,
	slotsOf,
	heroOf
} from '@v12-engine/engine'
import { fixtureGame, testWorld } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2

/** The fixture game, with a second type of hero */
function game() {
	const fixture = fixtureGame()
	const hero = fixture.units.find((def) => def.id === 'hero')!
	return { ...fixture, units: [...fixture.units, { ...hero, id: 'mage', name: 'Mage' }] }
}

async function seasoned() {
	const world = await testWorld(game())
	const veteran = world.spawn('hero', PLAYER, { x: 20, z: 20 }, { name: 'hero' })
	grantXp(world, veteran, 1000)
	learn(world, veteran, 'heal')
	learn(world, veteran, 'heal')
	learn(world, veteran, 'guard')
	giveItem(world, veteran, createItem(world, 'sword'))
	giveItem(world, veteran, createItem(world, 'potion', 2))
	slotsOf(veteran)![0] = null
	return { world, veteran }
}

describe('a hero carried over', () => {
	it('comes into another world with its level, experience, points, abilities and items in their slots', async () => {
		const { world, veteran } = await seasoned()
		const record = heroRecord(world, veteran)
		expect(record).toMatchObject({
			type: 'hero',
			name: 'hero',
			level: heroOf(veteran)!.level,
			xp: heroOf(veteran)!.xp,
			abilities: { heal: 2, guard: 1 }
		})
		// through text, as a campaign keeps it
		const kept = readHeroRecord(JSON.parse(JSON.stringify(record)))
		const next = await testWorld(game())
		const hero = heroFromRecord(next, kept, PLAYER, { x: 30, z: 30 })
		expect(heroOf(hero)).toEqual(heroOf(veteran))
		const learned = (entity: typeof hero) => entity.abilities.map((ability) => [ability.id, ability.level])
		expect(learned(hero)).toEqual(learned(veteran))
		expect(learned(hero)).toEqual(
			expect.arrayContaining([
				['heal', 2],
				['guard', 1]
			])
		)
		expect(slotsOf(hero)!.map((slot) => slot && [slot.item, slot.charges])).toEqual(
			slotsOf(veteran)!.map((slot) => slot && [slot.item, slot.charges])
		)
		expect(statsOf(next, hero).attackDamage).toBe(statsOf(world, veteran).attackDamage)
		expect(next.named('hero')).toBe(hero)
		// whole, and nothing cooling down
		expect(hero.health).toBe(hero.maxHealth)
		expect(hero.mana).toBe(hero.maxMana)
	})

	it('takes the place of what a hero placed on the next map had, and drops what the game no longer has', async () => {
		const { world, veteran } = await seasoned()
		const record = heroRecord(world, veteran)
		record.items.push({ item: 'noSuchItem', charges: 0 })
		record.abilities.noSuchAbility = 3
		const next = await testWorld(game())
		const placed = next.spawn('hero', PLAYER, { x: 30, z: 30 })
		giveItem(next, placed, createItem(next, 'sword'))
		applyHeroRecord(next, placed, record)
		expect(heroOf(placed)!.level).toBe(heroOf(veteran)!.level)
		expect(
			slotsOf(placed)!
				.filter(Boolean)
				.map((slot) => slot!.item)
		).toEqual(['potion'])
	})

	it('is no record of what is no hero, and a broken one says what is wrong', async () => {
		const world = await testWorld(game())
		expect(() => heroRecord(world, world.spawn('soldier', ENEMY, { x: 10, z: 10 }))).toThrow('no hero')
		expect(() => readHeroRecord({ level: 2 })).toThrow('what type')
		expect(() => readHeroRecord({ type: 'hero', level: 'high' })).toThrow('level is a number')
	})
})

describe('a campaign', () => {
	it('keeps the missions won with their times, the best one, and goes on to the next', () => {
		let progress = newCampaignProgress('saga', 'one')
		progress = missionWon(progress, 'one', 300, [], 'two')
		expect(progress.at).toBe('two')
		progress = missionWon(progress, 'one', 420, [], 'two')
		expect(progress.done.one).toMatchObject({ seconds: 420, best: 300 })
		// the last mission: it stays where it is
		progress = missionWon(progress, 'two', 200, [])
		expect(progress.at).toBe('two')
		// kept as text and read back
		expect(readCampaignProgress(JSON.parse(JSON.stringify(progress)))).toEqual(progress)
		expect(() => readCampaignProgress({ format: 99, campaign: 'saga', at: 'one' })).toThrow('does not know')
	})

	it('keeps what a mission carries of the game’s own, each mission’s keys over the ones before', () => {
		let progress = newCampaignProgress<{ footmen: number; choice: string; gold: number }>('saga', 'one')
		progress = missionWon(progress, 'one', 300, [], 'two', { footmen: 3, choice: 'duel' })
		progress = missionWon(progress, 'two', 300, [], 'three', { choice: 'charge', gold: 200 })
		expect(progress.data).toEqual({ footmen: 3, choice: 'charge', gold: 200 })
		// nothing carried: the data as it was
		expect(missionWon(progress, 'three', 300, []).data).toEqual(progress.data)
		expect(readCampaignProgress(JSON.parse(JSON.stringify(progress))).data).toEqual(progress.data)
	})

	it('carries units, research and resources out of a mission and into the next', async () => {
		const world = await testWorld(game())
		const hurt = world.spawn('soldier', PLAYER, { x: 20, z: 20 }, { name: 'sergeant' })
		hurt.health = Math.round(hurt.maxHealth / 2)
		hurt.set(veterancy, { xp: 60, rank: 1 })
		world.spawn('soldier', PLAYER, { x: 22, z: 20 })
		world.spawn('archer', PLAYER, { x: 24, z: 20 })
		world.spawn('hero', PLAYER, { x: 26, z: 20 })
		world.spawn('barracks', PLAYER, { x: 30, z: 30 })
		world.spawn('soldier', ENEMY, { x: 40, z: 40 })
		world.player(PLAYER).setUpgrade('armour', 2)
		world.player(PLAYER).resources.gold = 750

		// the soldiers only: not the archer, the hero (carried as a hero), the barracks, the enemy's
		const soldiers = carryUnits(world, PLAYER, (unit) => unit.def.id === 'soldier')
		expect(soldiers).toEqual([
			{ type: 'soldier', name: 'sergeant', health: 0.5, veterancy: { xp: 60, rank: 1 } },
			{ type: 'soldier', health: 1 }
		])
		expect(carryUnits(world, PLAYER).map((record) => record.type)).toEqual(['soldier', 'soldier', 'archer'])
		const research = carryResearch(world, PLAYER)
		expect(research).toEqual({ armour: 2 })
		expect(carryResources(world, PLAYER, ['gold'])).toEqual({ gold: 750 })

		const next = await testWorld(game())
		const before = next.player(PLAYER).resources.gold ?? 0
		// what the game has no longer is left out
		const placed = placeUnits(next, PLAYER, [...soldiers, { type: 'dragon', health: 1 }], { x: 10, z: 10 })
		expect(placed.map((unit) => unit.def.id)).toEqual(['soldier', 'soldier'])
		expect(next.named('sergeant')).toBe(placed[0])
		expect(placed[0].health).toBe(Math.round(placed[0].maxHealth / 2))
		expect(placed[0].get(veterancy)).toEqual({ xp: 60, rank: 1 })
		expect(Math.hypot(placed[1].pos.x - 10, placed[1].pos.z - 10)).toBeCloseTo(1.5, 5)
		giveResearch(next, PLAYER, { ...research, gone: 1 })
		expect(next.player(PLAYER).upgrades.get('armour')).toBe(2)
		expect(next.player(PLAYER).upgrades.has('gone')).toBe(false)
		giveResources(next, PLAYER, { gold: 750, mana: 5 })
		expect(next.player(PLAYER).resources.gold).toBe(before + 750)
		expect(next.player(PLAYER).resources.mana).toBeUndefined()
	})

	it("carries a player's heroes out of a mission and into the next, onto the ones its map has for them, or made new", async () => {
		const { world } = await seasoned()
		world.spawn('mage', PLAYER, { x: 25, z: 25 })
		world.spawn('hero', ENEMY, { x: 30, z: 30 })
		const carried = carryOut(world, PLAYER)
		expect(carried.map((record) => record.type)).toEqual(['hero', 'mage'])

		const next = await testWorld(game())
		const placed = next.spawn('hero', PLAYER, { x: 40, z: 40 }, { name: 'hero' })
		const [veteran, mage] = carryIn(next, carried, PLAYER, { x: 10, z: 10 })
		expect(veteran).toBe(placed)
		expect(heroOf(veteran)!.level).toBe(carried[0].level)
		// none on the map for it: made where heroes come in
		expect(mage.def.id).toBe('mage')
		expect(Math.hypot(mage.pos.x - 10, mage.pos.z - 10)).toBeLessThan(2)
	})
})
