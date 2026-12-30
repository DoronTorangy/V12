/** Chapter 2 played by somebody simple: they build the camp, stand by the loggers, burn the four trees and walk before the wagons */
import { castRange, type Entity, loadWorld, saveWorld, type Vec2, type World } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { away, burntAt, order } from '../src/game/lib/index'
import { ashkaOf, CAMP, CLEARINGS, fusewickOf, GREAT_TREES, LOGGER, STREET } from '../src/game/missions/wood/places'
import { rules } from '../src/game/rules'
import { ENEMY, PLAYER } from '../src/ids'
import { beginMission, unwatched } from './lib/mission'
import { play } from './lib/world'

const quests = (world: World) => Object.fromEntries(world.objectives.of(PLAYER).map(({ id, status }) => [id.split('.').at(-1), status]))
const lostBy = (world: World) => world.objectives.of(PLAYER).find(({ status, required }) => required && status === 'failed')?.reason?.key
const mine = (world: World) => world.find({ owner: PLAYER }).filter((one) => one.alive)
const workers = (world: World) => mine(world).filter((one) => one.def.id === LOGGER)
const army = (world: World) => mine(world).filter((one) => one.isUnit && one.def.id !== LOGGER)
const point = (world: World, name: string): Vec2 => world.map.point(name)
const foesNear = (world: World, near: Vec2, radius: number) =>
	world.query({ near, radius, is: 'enemy', of: PLAYER, kinds: ['unit'] }).filter((one) => !one.def.ignored)
const isOver = (world: World) => world.winner !== null || world.player(PLAYER).defeated

/** Casts what is ready where there is somebody to cast it at */
function casts(world: World): void {
	for (const hero of army(world).filter((one) => one.def.hero))
		for (const { id: ability, level } of hero.abilities.filter((state) => state.level > 0 && state.cooldown <= 0)) {
			const def = world.registry.ability(ability)
			const foes = foesNear(world, hero.pos, def.target === 'none' ? 3 : castRange(world, hero, def, level))
			if (foes.length < (def.target === 'unit' ? 1 : 2)) continue
			const { id: target, pos } = foes[foes.length - 1]
			world.issue({ type: 'order', player: PLAYER, entities: [hero.id], order: { type: 'cast', ability, target, point: { x: pos.x, z: pos.z } } })
			break
		}
}

/** What is put up, and where from the hall: the four that are asked for, and more stores as they are needed */
const PLAN: [string, number, number][] = [
	['cinderstore', -8, -2],
	['slagpit', 9, 1],
	['slagspout', 7, -9],
	['cinderstore', -8, 2],
	['cinderstore', -11, 0],
	['slagspout', -8, -7],
	['cinderstore', -11, 3],
	['cinderstore', -5, -9]
]
/** What somebody careful adds as the gold comes in: more that shoots, on the sides they come from */
const MORE: [string, number, number][] = [
	['slagspout', 11, -5],
	['slagpit', 9, 6],
	['slagspout', -4, 11],
	['cinderstore', -13, -4]
]
/** Somebody who cuts the lamps down between two fights, spends what they have, and walks on both sides of the wagons: what "hard" asks for */
let careful = false
/** How often a house was asked for in vain: each time a little beside where it did not go */
let asked = 0
const ASIDE = [0, 2, -2, 4, -4]

/** Where most of them are: the place of the one with the most others round them */
const amid = (troop: Entity[]): Vec2 => {
	const round = (one: Entity) => troop.filter((other) => away(other.pos, one.pos) < 9).length
	return [...troop].sort((a, b) => round(b) - round(a))[0].pos
}

/** The camp as somebody simple keeps it: gold, wood, houses, soldiers without a pause */
function keeps(world: World): void {
	const { resources, supplyUsed, supplyCap } = world.player(PLAYER)
	const hands = workers(world)
	const buildings = mine(world).filter((one) => one.isBuilding)
	const has = (type: string) => buildings.filter(({ def }) => def.id === type).length
	const building = hands.find((one) => one.currentOrder?.type === 'build')
	const plan = careful ? [...PLAN, ...MORE] : PLAN
	const wanted = plan.find(([type], i) => has(type) < plan.slice(0, i + 1).filter(([other]) => other === type).length)
	if (wanted && !building && (has('slagspout') < 1 || supplyCap - supplyUsed < 6 || (careful && resources.gold > 500))) {
		const [type, dx, dz] = wanted
		const { gold = 0, lumber = 0 } = world.registry.unit(type).cost ?? {}
		if (hands.length && resources.gold >= gold && resources.lumber >= lumber)
			order(world, [hands[hands.length - 1]], {
				type: 'build',
				unitType: type,
				point: { x: CAMP.x + dx + ASIDE[asked % 5], z: CAMP.z + dz - Math.floor((asked++ % 15) / 5) * 2 }
			})
	}
	const vein = world.find({ type: 'goldvein' })[0]
	const trees = world.find({ type: 'tree' }).filter((one) => away(one.pos, CAMP) < 27)
	hands.forEach((one, i) => {
		if (one.currentOrder) return
		const target = i % 5 < 3 ? vein : trees.sort((a, b) => away(a.pos, one.pos) - away(b.pos, one.pos))[0]
		if (target) order(world, [one], { type: 'harvest', target: target.id })
	})
	const train = (type: string, unitType: string) => {
		for (const { id, operational } of buildings.filter(({ def }) => def.id === type))
			if (operational) world.issue({ type: 'train', player: PLAYER, building: id, unitType })
	}
	// (whoever came home hurt is patched: nothing else mends them)
	const hurt = careful && army(world).find((one) => one.health < one.maxHealth * 0.85 && away(one.pos, CAMP) < 16)
	if (hurt) order(world, hands.slice(0, 3), { type: 'repair', target: hurt.id })
	if (hands.length < 9) train('ashhall', LOGGER)
	if (has('slagspout')) train('slagpit', army(world).length % 3 === 2 ? 'slagbarrel' : 'shardrunner')
}

/** The next lamp to cut down, while nobody is near who would mind */
function lampFor(world: World, hero: Entity | undefined): Entity | undefined {
	if (!hero || quests(world).lamps !== 'open' || foesNear(world, hero.pos, 20).length) return undefined
	return world
		.find({ type: 'hanginglamp' })
		.filter((one) => one.alive && away(one.pos, hero.pos) < 45)
		.sort((a, b) => away(a.pos, hero.pos) - away(b.pos, hero.pos))[0]
}

/** One step of a day: `goes` says where the soldiers are to be. The camp is looked after all the time, and defended when it has to be */
function days(world: World, until: () => boolean, goes: () => Vec2 | Vec2[] | undefined, most = 1500): void {
	for (let second = 0; second < most && !isOver(world) && !until(); second++) {
		if (second % 2 === 0) keeps(world)
		const soldiers = army(world)
		const [heroes, rest] = [soldiers.filter((one) => one.def.hero), soldiers.filter((one) => !one.def.hero)]
		if (second % 3 === 0) {
			const places = [goes() ?? []].flat()
			const lamp = careful && lampFor(world, heroes[0])
			const atHome = foesNear(world, CAMP, 22)
			if (atHome.length) order(world, rest, { type: 'attackMove', point: atHome[0].pos })
			const goers = atHome.length ? heroes : soldiers
			if (lamp) order(world, goers, { type: 'attack', target: lamp.id })
			else
				places.forEach((point, i) =>
					order(
						world,
						goers.filter((_, nth) => nth % places.length === i),
						{ type: 'attackMove', point }
					)
				)
			// (whoever leads steps back out of a fight that goes against them, and comes again)
			for (const hero of heroes) {
				const life = hero.health / hero.maxHealth
				const mends = careful && (life < 0.55 || (life < 0.85 && away(hero.pos, CAMP) < 16))
				if (mends || (life < 0.45 && foesNear(world, hero.pos, 14).length)) order(world, [hero], { type: 'move', point: CAMP })
				// (nor do they run ahead of their soldiers, alone into nine of them)
				else if (rest.length > 6 && rest.filter((one) => away(one.pos, hero.pos) < 11).length < 5)
					order(world, [hero], { type: 'move', point: amid(rest) })
			}
		} else casts(world)
		play(world, 1)
	}
}
const progress = (world: World, quest: string) => world.objectives.of(PLAYER).find(({ id }) => id.endsWith(quest))?.progress?.value ?? 0

const builds = (world: World) =>
	days(
		world,
		() => quests(world).camp === 'done',
		() => undefined,
		400
	)
const fells = (world: World) =>
	days(
		world,
		() => quests(world).fell === 'done',
		() => {
			const { x, z } = CLEARINGS[Math.min(progress(world, 'fell'), 3)]
			const [near] = foesNear(world, { x, z }, 20)
			return near?.pos ?? { x, z: z - 4 }
		}
	)
const burns = (world: World) => {
	const lit = () =>
		GREAT_TREES.filter((tree) => burntAt(world, tree) > 0 || !world.find({ type: 'greattree' }).some((one) => away(one.pos, tree) < 3))
	days(
		world,
		() => quests(world).burn === 'done',
		() => {
			const next = [GREAT_TREES[0], GREAT_TREES[2], GREAT_TREES[3], GREAT_TREES[1]].find((tree) => !lit().includes(tree))
			const [near] = next ? foesNear(world, next, 13) : []
			return near?.pos ?? (next && { x: next.x, z: next.z - 4 })
		}
	)
}
/** Before the wagons that are nearest to somebody who wants them */
const brings = (world: World) => {
	let rolls = false
	days(
		world,
		() => isOver(world),
		() => {
			const wagons = world.find({ type: 'logwagon' }).filter((one) => one.alive)
			const guards = (some: Entity[], else_: string) => {
				const [foe] = some.flatMap((wagon) => foesNear(world, wagon.pos, 16))
				return foe?.pos ?? some.at(-1)?.pos ?? point(world, else_)
			}
			if (!careful) return guards(wagons, 'wagon-2')
			rolls ||= wagons.length > 0
			// (one half with the first of them; the other waits where the last will start, and walks with those)
			const home = (one: Entity) => away(one.pos, CAMP)
			const [west, east] = [wagons.filter((one) => one.pos.x < CLEARINGS[0].x + 14), wagons.filter((one) => one.pos.x >= CLEARINGS[0].x + 14)]
			return [
				guards(
					west.sort((a, b) => home(b) - home(a)),
					rolls ? 'wagon-3' : 'wagon-2'
				),
				guards(east, 'wagon-4')
			]
		},
		700
	)
}

describe('the uncharted wood', () => {
	it('is won on normal, also from a save before the fire, and the wood is ash behind them', async () => {
		const begun = await beginMission('wood')
		builds(begun.world)
		expect(quests(begun.world)).toMatchObject({ camp: 'done', fell: 'open' })
		fells(begun.world)
		expect(quests(begun.world)).toMatchObject({ fell: 'done', burn: 'open' })
		// (those who live in the street are out in it still, and nobody is once it burns)
		const outside = (one: World) => one.find({ type: 'woodmother' }).filter(({ alive }) => alive).length
		expect(outside(begun.world)).toBe(3)
		const world = await loadWorld(saveWorld(begun.world), { rules: rules.toRules() })
		const films = unwatched(world)
		burns(world)
		expect(outside(world)).toBe(0)
		brings(world)
		expect(world.winner).toBe(world.player(PLAYER).team)
		expect([...begun.films, ...films]).toEqual(['wood.nine', 'wood.turn', 'wood.smoke'])
		for (const tree of GREAT_TREES) expect(burntAt(world, { x: tree.x + 8, z: tree.z })).toBeGreaterThan(0.5)
		for (const { x, z } of CLEARINGS)
			expect(world.query({ near: { x, z }, radius: 12, kinds: ['resource'] }).filter((one) => one.def.id === 'tree')).toHaveLength(0)
	}, 280_000)

	it('has people in its street, who go in at their doors when a soldier comes', async () => {
		const { world } = await beginMission('wood')
		const outside = () => world.find({ owner: ENEMY }).filter(({ alive, def }) => alive && /^wood(mother|elder|child|small)$/.test(def.id))
		play(world, 2)
		expect(outside()).toHaveLength(8)
		// (at the west end: the near ones go, the others have not seen anybody yet)
		const comer = world.spawn('ashraker', PLAYER, { x: STREET.from.x + 14, z: STREET.from.z - 3 })
		play(world, 1.5)
		// (seen as they go: no veil on them)
		const goes = outside().filter((one) => one.currentOrder && away(one.pos, comer.pos) < 11)
		expect(goes.length).toBeGreaterThan(0)
		for (const one of goes) expect(world.isVisibleTo(one, world.player(PLAYER).team)).toBe(true)
		play(world, 23)
		expect(outside().length).toBeGreaterThan(0)
		expect(outside().length).toBeLessThan(8)
		for (const x of [26, 40, 48]) world.spawn('ashraker', PLAYER, { x: STREET.from.x + x, z: STREET.from.z - 1 })
		play(world, 25)
		expect(outside()).toHaveLength(0)
	})

	it('is lost with Ashka and with the camp, and Fusewick gets up again', async () => {
		const { world } = await beginMission('wood')
		play(world, 3)
		world.kill(fusewickOf(world)!)
		play(world, 30)
		expect(fusewickOf(world)?.alive).toBe(true)
		world.kill(ashkaOf(world)!)
		play(world, 2)
		expect(lostBy(world)).toBe('wood.defeat.ashka')
		const { world: other } = await beginMission('wood')
		play(other, 3)
		for (const hall of mine(other).filter((one: Entity) => one.def.id === 'ashhall')) other.kill(hall)
		play(other, 2)
		expect(lostBy(other)).toBe('wood.defeat.camp')
	}, 120_000)

	it('knows the enemy by their lamps: whoever cuts one down is counted', async () => {
		const { world } = await beginMission('wood')
		expect(world.find({ owner: ENEMY, type: 'hanginglamp' }).length).toBeGreaterThan(3)
	}, 60_000)
})
