/** Chapter 3 played by somebody simple: they take the stones, hold the near ones, and drive the herds to the ford once the dead are up */
import { capturePoint, cinematicPlayed, corpses, lineEnded, lineSaid, loadWorld, saveWorld, type World } from '@v12-engine/engine'
import { isUnburied } from 'folk'
import { describe, expect, it } from 'vitest'
import { away } from '../src/game/lib/index'
import { CAMP, DEAD, ilkaOf, STONES, torrunOf } from '../src/game/missions/stones/places'
import { rules } from '../src/game/rules'
import { PLAYER } from '../src/ids'
import { beginMission, unwatched } from './lib/mission'
import { countsCows, drives, isOver, lostBy, mine, quests, untilNoon, woundedAt } from './lib/stonesPlayer'
import { play } from './lib/world'

/** Somebody still speaks as a film begins */
const LONG_LINE = { speaker: 'soldier', text: 'stones.after.soldier', seconds: 60 }
const theDead = (world: World) => world.find({ owner: DEAD }).filter((one) => one.alive && one.isUnit)

/** A day on which nobody takes a stone from the player: straight to midday */
async function atMidday(): Promise<World> {
	const { world } = await beginMission('stones')
	countsCows(world)
	play(world, 2)
	for (let second = 0; second < 700 && !isOver(world) && quests(world).herds === undefined; second++) {
		for (const stone of Object.keys(STONES)) if (second > 4) capturePoint(world, stone, PLAYER)
		for (const hero of [torrunOf(world), ilkaOf(world)]) if (hero) hero.health = hero.maxHealth
		play(world, 1)
	}
	return world
}

describe('the dead get up', () => {
	it('is won on normal, also from a save in the middle of the day', async () => {
		const begun = await beginMission('stones')
		countsCows(begun.world)
		untilNoon(begun.world, () => quests(begun.world).hold === 'open')
		expect(quests(begun.world)).toMatchObject({ take: 'done', hold: 'open' })

		const world = await loadWorld(saveWorld(begun.world), { rules: rules.toRules() })
		countsCows(world)
		const films = unwatched(world)
		// (`lineEnded` is told of a line that is skipped, and of none that another has followed: the last one said is who speaks)
		let speaks: number | undefined
		const under: boolean[] = []
		world.events.on(lineSaid, ({ id, seconds }) => void (speaks = seconds === LONG_LINE.seconds ? id : undefined))
		world.events.on(lineEnded, ({ id }) => void (speaks === id && (speaks = undefined)))
		world.events.on(cinematicPlayed, () => void under.push(speaks !== undefined))
		untilNoon(world)
		expect(quests(world)).toMatchObject({ hold: 'done', herds: 'open' })
		let said = 0
		drives(world, () => {
			if (quests(world).ford !== 'open') return
			world.dialog.say(PLAYER, LONG_LINE)
			said++
		})
		expect(said).toBeGreaterThan(0)
		expect(lostBy(world)).toBeUndefined()
		expect(world.winner).toBe(world.player(PLAYER).team)
		expect(under).toEqual([false, false])
		expect([...begun.films, ...films]).toEqual(['stones.armies', 'stones.silence', 'stones.kell'])
	}, 400_000)

	it('has those who fell there get up, of every people, and again after they are killed', async () => {
		const world = await atMidday()
		expect(quests(world)).toMatchObject({ hold: 'done', herds: 'open' })
		play(world, 26)
		const up = theDead(world)
		expect(up.length).toBeGreaterThan(20)
		expect(up.every(isUnburied)).toBe(true)
		expect(new Set(up.map(({ def }) => def.race)).size).toBeGreaterThan(2)
		// one of the player's that falls now
		const one = mine(world).find(({ def }) => !def.hero)!
		const { type, near } = { type: one.def.id, near: { ...one.pos } }
		world.kill(one)
		const before = new Set(theDead(world).map(({ id }) => id))
		const isBack = () => theDead(world).some((other) => !before.has(other.id) && other.def.id === type && away(other.pos, near) < 12)
		play(world, 9, isBack)
		expect(isBack()).toBe(true)
		expect(world.state(corpses).some(({ id }) => id === one.id)).toBe(false)
	}, 240_000)

	it('has the wounded brought out by two riders who are sent for them, and is won all the same', async () => {
		const { world } = await beginMission('stones')
		countsCows(world)
		// (the first order comes a little later than in the first test: another day)
		play(world, 1.7)
		let asked = 0
		let met = 0
		let saved = 0
		const looks = () => {
			if (!asked && quests(world).wounded === 'open') asked = world.time
			if (met || quests(world).wounded !== 'done') return false
			met = world.time
			saved = [0, 1, 2, 3, 4, 5].filter((nth) => woundedAt(world, nth)?.owner === PLAYER).length
			return false
		}
		untilNoon(world, looks, { careful: true })
		expect(quests(world)).toMatchObject({ hold: 'done', wounded: 'done', herds: 'open' })
		expect(saved).toBe(4)
		// (not in passing, and not in the last moment either)
		expect(met - asked).toBeGreaterThan(60)
		expect(met - asked).toBeLessThan(180)
		drives(world)
		expect(lostBy(world)).toBeUndefined()
		expect(world.winner).toBe(world.player(PLAYER).team)
		expect(quests(world).wounded).toBe('done')
	}, 400_000)

	it('fails the wounded who are left lying at midday, and once too few can be brought', async () => {
		const world = await atMidday()
		expect(quests(world)).toMatchObject({ hold: 'done', wounded: 'failed' })
		// (nobody marching past has had them on their feet: they lie where they lay, and are of the dead now)
		play(world, 26)
		for (const nth of [0, 1, 2, 3, 4, 5]) expect(woundedAt(world, nth)?.owner).not.toBe(PLAYER)

		const { world: other } = await beginMission('stones')
		countsCows(other)
		untilNoon(other, () => quests(other).wounded === 'open')
		expect(quests(other).wounded).toBe('open')
		for (const nth of [0, 1]) other.kill(woundedAt(other, nth)!)
		play(other, 2)
		expect(quests(other).wounded).toBe('open')
		other.kill(woundedAt(other, 2)!)
		play(other, 2)
		expect(quests(other)).toMatchObject({ hold: 'open', wounded: 'failed' })
		expect(lostBy(other)).toBeUndefined()
	}, 400_000)

	it('has Ilka back on her feet, whom somebody has carried to the camp', async () => {
		const { world } = await beginMission('stones')
		play(world, 2)
		world.kill(ilkaOf(world)!)
		play(world, 5)
		expect(ilkaOf(world)?.alive).toBeFalsy()
		play(world, 18)
		expect(ilkaOf(world)?.alive).toBe(true)
		expect(away(ilkaOf(world)!.pos, CAMP)).toBeLessThan(20)
	}, 60_000)

	it('is lost with Torrun, with too few stones at midday, and with too few herds', async () => {
		const { world } = await beginMission('stones')
		play(world, 2)
		world.kill(torrunOf(world)!)
		play(world, 2)
		expect(lostBy(world)).toBe('stones.defeat.torrun')

		const { world: other } = await beginMission('stones')
		play(other, 2)
		for (const stone of ['south', 'hub', 'west', 'north', 'river']) {
			play(other, 6)
			capturePoint(other, stone, PLAYER)
		}
		play(other, 20)
		// (nobody stays to hold them)
		for (const one of mine(other)) other.place(one, { x: 150, z: 48 })
		for (const stone of ['west', 'north', 'hub']) capturePoint(other, stone, DEAD)
		play(other, 260, () => isOver(other))
		expect(lostBy(other)).toBe('stones.defeat.stones')

		const third = await atMidday()
		for (const cow of third.find({ type: 'herdcow' }).slice(0, 17)) third.kill(cow)
		play(third, 2)
		expect(lostBy(third)).toBe('stones.defeat.herds')
	}, 400_000)
})
