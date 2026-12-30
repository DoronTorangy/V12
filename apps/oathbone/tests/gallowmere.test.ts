/** Chapter 4 played by somebody simple: they break the gate, go from tower to tower, hold the south door for whoever runs, and end at the chapel */
import { hasBuff, loadWorld, saveWorld, type World } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { away } from '../src/game/lib/index'
import { CAMP, GATE, OUTER_Z, SOUTH_DOOR, TOWERS } from '../src/game/missions/gallowmere/places'
import { TOWNSFOLK } from '../src/game/missions/gallowmere/town'
import { HOUSE, TOWER } from '../src/game/missions/gallowmere/types'
import { rules } from '../src/game/rules'
import { ALLY, ENEMY, PLAYER, RIVAL } from '../src/ids'
import { besieges } from './lib/gallowmerePlayer'
import { beginMission, unwatched } from './lib/mission'
import { lostBy, mine, quests } from './lib/stonesPlayer'
import { play } from './lib/world'

const alive = (world: World, owner: number) => world.find({ owner }).filter((one) => one.alive && one.isUnit)
/** The day has begun, and nobody of Brinehold is left to spoil what is looked at */
async function quietDay(): Promise<World> {
	const { world } = await beginMission('gallowmere')
	play(world, 2)
	for (const one of alive(world, ENEMY)) if (world.nameOf(one) !== 'castellan') world.kill(one, undefined, false, 'removed')
	return world
}

describe('the black accord', () => {
	it('is won on normal, also from a save in the middle of the siege', async () => {
		const begun = await beginMission('gallowmere')
		play(begun.world, 1.7)
		besieges(begun.world, { stop: () => quests(begun.world).towers === 'open' })
		expect(quests(begun.world)).toMatchObject({ wall: 'done', towers: 'open' })

		const world = await loadWorld(saveWorld(begun.world), { rules: rules.toRules() })
		const films = unwatched(world)
		besieges(world)
		expect(lostBy(world)).toBeUndefined()
		expect(quests(world)).toMatchObject({ towers: 'done', chapel: 'done' })
		expect(world.winner).toBe(world.player(PLAYER).team)
		expect([...begun.films, ...films]).toEqual(['gallowmere.offer', 'gallowmere.chapel', 'gallowmere.furnaces'])
	}, 400_000)

	it('is lost with Ashka, with Oma, and with the camp', async () => {
		for (const [name, reason] of [
			['ashka', 'gallowmere.defeat.ashka'],
			['oma', 'gallowmere.defeat.oma']
		]) {
			const { world } = await beginMission('gallowmere')
			play(world, 2)
			world.kill(world.named(name)!)
			play(world, 2)
			expect(lostBy(world)).toBe(reason)
		}
		const { world } = await beginMission('gallowmere')
		play(world, 2)
		world.kill(world.find({ owner: PLAYER, type: 'blackfurnace' })[0])
		play(world, 2)
		expect(lostBy(world)).toBe('gallowmere.defeat.siege')
	}, 200_000)

	it('has towers that nail a kilnback from afar and cannot hit who stands at their foot, with nobody of theirs left to see for them', async () => {
		const world = await quietDay()
		play(world, 5)
		const tower = world.named('stone-tower-2')!
		expect(tower.def.id).toBe(TOWER)
		const beast = world.named('kilnback-1')!
		world.place(beast, { x: TOWERS[1].x, z: TOWERS[1].z - 13 })
		const before = beast.health
		play(world, 6, () => hasBuff(beast, 'nailed'))
		expect(hasBuff(beast, 'nailed')).toBe(true)
		expect(before - beast.health).toBeGreaterThan(50)

		world.place(beast, CAMP)
		const [one] = mine(world).filter(({ def }) => def.id === 'shardrunner')
		world.place(one, { x: TOWERS[1].x + 0.6, z: TOWERS[1].z - 4 })
		const whole = one.health
		play(world, 6)
		expect(one.health).toBe(whole)
	}, 100_000)

	it('trains no other kilnback, and says so when one is lost', async () => {
		const world = await quietDay()
		expect(quests(world).kilnbacks).toBe('open')
		const answer = world.issue({
			type: 'build',
			player: PLAYER,
			entities: world.find({ owner: PLAYER, type: 'ashraker' }).map(({ id }) => id),
			building: 'giantmould',
			point: { x: CAMP.x, z: CAMP.z + 12 }
		} as never)
		play(world, 3)
		expect(answer).not.toBe(true)
		expect(world.find({ owner: PLAYER, type: 'giantmould' })).toEqual([])
		world.kill(world.named('kilnback-2')!)
		play(world, 1)
		expect(quests(world).kilnbacks).toBe('failed')
	}, 100_000)

	it('has a town that goes about its day, and runs for the south door when the wall falls', async () => {
		const world = await quietDay()
		const folk = () => alive(world, RIVAL)
		expect(folk()).toHaveLength(TOWNSFOLK)
		const were = new Map(folk().map(({ id, pos }) => [id, { ...pos }]))
		play(world, 20)
		expect(folk().filter(({ id, pos }) => away(pos, were.get(id)!) > 4).length).toBeGreaterThan(4)
		// (the ally is held back: this is about where they run)
		for (const one of alive(world, ALLY)) if (one.def.id !== 'skarneth') world.kill(one, undefined, false, 'removed')
		world.kill(world.named('stone-gate')!)
		play(world, 60)
		const inside = { x: SOUTH_DOOR.x, z: OUTER_Z + 10 }
		expect(folk().filter(({ pos }) => away(pos, inside) < 14).length).toBeGreaterThan(TOWNSFOLK / 2)
	}, 200_000)

	it('lets out whoever runs, once the inside of the door is held', async () => {
		const world = await quietDay()
		for (const one of alive(world, ALLY)) if (one.def.id !== 'skarneth') world.kill(one, undefined, false, 'removed')
		// (the day has its opening first, and then what the castellan says)
		play(world, 30)
		world.kill(world.named('stone-gate')!)
		play(world, 12)
		world.kill(world.named('stone-tower-2')!, mine(world)[0])
		play(world, 6)
		expect(quests(world).door).toBe('open')
		for (const [i, one] of mine(world).slice(0, 8).entries()) world.place(one, { x: SOUTH_DOOR.x - 4 + i, z: OUTER_Z + 8 })
		const progress = () => world.objectives.of(PLAYER).find(({ id }) => id.split('.').at(-1) === 'door')?.progress?.value ?? 0
		const before = progress()
		play(world, 90, () => progress() >= before + 20)
		expect(progress()).toBeGreaterThanOrEqual(before + 20)
	}, 200_000)

	it('has an ally that raises the first who falls beside it', async () => {
		const world = await quietDay()
		const near = alive(world, ALLY).find(({ def }) => def.id === 'fleshhook')!
		const one = mine(world).find(({ def }) => def.id === 'shardrunner')!
		world.place(one, { x: near.pos.x + 2, z: near.pos.z })
		world.kill(one)
		play(world, 9, () => !!world.named('orrin'))
		expect(world.named('orrin')?.owner).toBe(ALLY)
	}, 100_000)

	it('has every house of the town stand for one that can be pointed at, and be gone with it', async () => {
		const world = await quietDay()
		const houses = world.map.doodads.filter(({ name }) => /-house-\d+$/.test(name ?? ''))
		expect(houses.length).toBeGreaterThan(80)
		expect(world.find({ type: HOUSE })).toHaveLength(houses.length)
		const one = world.named(`stone-${houses[0].name}`)!
		world.kill(one)
		play(world, 20)
		expect(world.find({ type: HOUSE })).toHaveLength(houses.length - 1)
		expect(away(GATE, CAMP)).toBeGreaterThan(40)
	}, 100_000)
})
