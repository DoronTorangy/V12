/**
 * Mission II played by somebody simple: a computer keeps the house (it gathers, builds and trains), and everyone who can fight goes to
 * whoever is nearest to the great lamp, stands at the north gate where nobody is, and at the end goes for the camp
 */
import { canPlaceStructure, type Entity, loadWorld, saveWorld, type World } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { game } from '../src/game'
import type { Difficulty } from '../src/game/difficulty'
import { away, order, placeOf } from '../src/game/lib/index'
import { RAID } from '../src/game/missions/harbor/places'
import { rules } from '../src/game/rules'
import { ENEMY, PLAYER, RIVAL } from '../src/ids'
import { beginMission, unwatched } from './lib/mission'
import { play } from './lib/world'

const status = (world: World, quest: string) => world.objectives.of(PLAYER).find(({ id }) => id.endsWith(`.${quest}`))?.status
const minutes = (world: World) => world.tick / world.tickRate / 60

async function begin(difficulty: Difficulty = 'normal') {
	const begun = await beginMission('harbor', difficulty)
	// (its army stays at home: where it goes is said here)
	begun.world.computers.seat(PLAYER, { difficulty: 'normal', settings: { folk: { patience: 40, hunts: false } } })
	return begun
}

const soldiers = (world: World): Entity[] =>
	world.query({ owner: PLAYER, kinds: ['unit'], where: (one) => !!one.def.attacks?.length && !one.def.harvester })

/** Everyone to where they are needed now */
function command(world: World, asks: boolean): void {
	const mine = soldiers(world)
	const orsen = mine.find(({ def }) => def.id === 'tidesworn')
	const calls = asks && !!orsen && status(world, 'daughter') === 'open'
	if (calls) order(world, [orsen], { type: 'move', point: placeOf(world, 'seaGate') })
	const army = calls ? mine.filter((one) => one !== orsen) : mine
	const lamp = placeOf(world, 'lamp')
	const [foe] = world.query({
		near: placeOf(world, 'market'),
		radius: 56,
		kinds: ['unit'],
		where: (one) => [ENEMY, RIVAL, RAID].includes(one.owner) && one.pos.x < 122 && !one.def.naval,
		sort: (a, b) => away(a.pos, lamp) - away(b.pos, lamp)
	})
	if (foe) return order(world, army, { type: 'attackMove', point: { x: foe.pos.x, z: foe.pos.z } })
	if (status(world, 'camp') !== 'open') return order(world, army, { type: 'attackMove', point: placeOf(world, 'northGate') })
	const [hall, store] = [world.named('camp-hall'), world.named('store')]
	const goal = hall?.alive ? hall : store
	if (!goal?.alive) return
	// nothing of his powder is hit by itself: it has to be meant
	const there = army.filter((one) => away(one.pos, goal.pos) < 12)
	order(
		world,
		army,
		goal === store && there.length > army.length / 2
			? { type: 'attack', target: goal.id }
			: { type: 'attackMove', point: { x: goal.pos.x, z: goal.pos.z } }
	)
}

function until(world: World, most: number, done: () => boolean, asks = true): void {
	while (minutes(world) < most && !done() && world.winner === null && !world.players.get(PLAYER)?.defeated) {
		command(world, asks)
		play(world, 2)
	}
}

describe('Lantern Harbor', () => {
	it('is won on normal by somebody simple who asks in time, and goes on from a save', async () => {
		const begun = await begin()
		const { films } = begun
		until(begun.world, 9, () => films.includes('harbor.asked'))
		expect(films).toEqual(['harbor.opening', 'harbor.asked'])
		expect(status(begun.world, 'muster')).toBe('done')
		expect(status(begun.world, 'daughter')).toBe('done')
		play(begun.world, 3)
		expect(begun.world.query({ owner: PLAYER, type: 'krakenbride' })).toHaveLength(1)

		const world = await loadWorld(saveWorld(begun.world), { rules: rules.toRules(), map: await game.loadMap('harbor') })
		const after = unwatched(world)
		until(world, 20, () => after.includes('harbor.lit'))
		expect(status(world, 'light')).toBe('done')
		// (somebody clever has read the row of kegs: the rest of the camp is for the army)
		world.kill(world.named('keg-1')!)
		until(world, 40, () => false)
		expect(after).toEqual(['harbor.lit', 'harbor.end'])
		expect(world.objectives.of(PLAYER).filter(({ status }) => status === 'open')).toEqual([])
		expect(world.winner).toBe(world.player(PLAYER).team)
	}, 120_000)

	it('brings her all the same once the wall is down', async () => {
		const { world, films } = await begin()
		until(world, 18, () => films.includes('harbor.asked'), false)
		expect(films).toEqual(['harbor.opening', 'harbor.asked'])
		expect(
			world.named('seawall-1')?.alive && world.named('seawall-2')?.alive && world.named('seawall-3')?.alive && world.named('seawall-4')?.alive
		).toBeFalsy()
	}, 120_000)

	it('is lost with the great lamp', async () => {
		const { world } = await begin()
		play(world, 2)
		world.kill(world.named('great-lamp')!)
		play(world, 1)
		expect(status(world, 'light')).toBe('failed')
		expect(world.players.get(PLAYER)?.defeated).toBe(true)
	}, 60_000)

	it('blows the camp up from one spark, whoever it belongs to', async () => {
		const { world } = await begin()
		play(world, 2)
		const near = () => world.query({ owner: RIVAL, near: world.named('camp-hall') ?? placeOf(world, 'camp'), radius: 16, kinds: ['building'] })
		const before = near().reduce((sum, { health }) => sum + health, 0)
		world.kill(world.named('keg-1')!)
		play(world, 10)
		expect(world.named('store')?.alive).toBeFalsy()
		expect(world.query({ type: 'campkeg' })).toEqual([])
		expect(near().reduce((sum, { health }) => sum + health, 0)).toBeLessThan(before * 0.6)
	}, 60_000)

	it('keeps the way up to a camp free of the camp', async () => {
		const { world } = await begin()
		play(world, 1)
		const house = world.registry.unit(world.query({ owner: RIVAL, kinds: ['building'] })[0].def.id)
		const road = world.map.path('bayRoad').at(world.map.path('bayRoad').length * 0.7)
		expect(canPlaceStructure(world, house, road)).toBe(true)
		expect(canPlaceStructure(world, house, road, RIVAL)).toBe(false)
		// and from the fork one comes right up to the hall of either
		for (const hall of world.query({ kinds: ['building'], where: (one) => !!one.def.tags?.includes('hall') && one.owner !== PLAYER })) {
			const door = { x: hall.pos.x - hall.def.footprint!.w / 2 - 1.5, z: hall.pos.z }
			const [there] = world.nav.findPath(placeOf(world, 'fork'), door)?.slice(-1) ?? []
			expect(there && away(there, door), hall.def.id).toBeLessThan(1.5)
		}
	}, 60_000)

	it('gives what lies off the way', async () => {
		const { world } = await begin()
		play(world, 2)
		const [orsen] = world.query({ owner: PLAYER, type: 'tidesworn' })
		for (const place of ['island', 'wreck'] as const) {
			for (const guard of world.query({ owner: RAID, near: placeOf(world, place), radius: 12 })) world.kill(guard)
			const { x, z } = placeOf(world, place)
			world.place(orsen, { x, z })
			play(world, 2)
		}
		expect(status(world, 'menders')).toBe('done')
		expect(status(world, 'wreck')).toBe('done')
	}, 60_000)
})
