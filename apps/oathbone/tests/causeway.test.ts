/** Chapter 1 played by somebody simple: they hold the wall, send Vaela along the villages, and go to the gate at noon */
import { castRange, cinematicPlayed, type Entity, lineEnded, lineSaid, loadWorld, saveWorld, type Vec2, type World } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { away, order, savedOf } from '../src/game/lib/index'
import { carries } from '../src/game/missions'
import { savedVillages } from '../src/game/missions/causeway'
import { doorOf } from '../src/game/missions/causeway/headland'
import { harrowOf, orsenOf, vaelaOf } from '../src/game/missions/causeway/places'
import { rules } from '../src/game/rules'
import { ALLY, ENEMY, PLAYER, RIVAL } from '../src/ids'
import { beginMission, unwatched } from './lib/mission'
import { play } from './lib/world'

const quests = (world: World) => Object.fromEntries(world.objectives.of(PLAYER).map(({ id, status }) => [id.split('.').at(-1), status]))
const lostBy = (world: World) => world.objectives.of(PLAYER).find(({ status, required }) => required && status === 'failed')?.reason?.key
const mine = (world: World) => world.find({ owner: PLAYER }).filter((one) => one.alive)
const point = (world: World, name: string): Vec2 => world.map.point(name)
const foesNear = (world: World, near: Vec2, radius: number) =>
	world.query({ near, radius, is: 'enemy', of: PLAYER, kinds: ['unit'] }).filter((one) => !one.def.ignored)
const isOver = (world: World) => world.winner !== null || world.player(PLAYER).defeated

/** Casts what is ready where there is somebody to cast it at */
function casts(world: World): void {
	for (const hero of mine(world).filter((one) => one.def.hero)) {
		for (const { id: ability, level } of hero.abilities.filter((state) => state.level > 0 && state.cooldown <= 0)) {
			const def = world.registry.ability(ability)
			const foes = foesNear(world, hero.pos, def.target === 'none' ? 3 : castRange(world, hero, def, level))
			if (foes.length < (def.target === 'unit' ? 1 : 2)) continue
			const { id: target, pos } = foes[foes.length - 1]
			world.issue({ type: 'order', player: PLAYER, entities: [hero.id], order: { type: 'cast', ability, target, point: { x: pos.x, z: pos.z } } })
			break
		}
	}
}

/** Vaela and those who went with her: to each village, and with whoever follows her up to the high road, not faster than they walk */
function theDaughter(world: World): () => void {
	const stops = [
		['low-haven', 'lowhaven'],
		['saltmarsh', 'saltmarsh'],
		['eel-end', 'eelend']
	] as const
	let stop = 0
	let leads = false
	return () => {
		const her = vaelaOf(world)
		if (!her?.alive || her.owner !== PLAYER || stop >= stops.length) return
		const [place, group] = stops[stop]
		const band = theirs(world)
		const [foe] = foesNear(world, her.pos, 10)
		if (foe) return order(world, band, { type: 'attackMove', point: foe.pos })
		const { left, saved, lost } = savedOf(world, group)
		if (saved + lost > 0 && !left) {
			stop++
			leads = false
			return
		}
		if (away(her.pos, point(world, place)) < 7 && left) leads = true
		const behind = world.find({ owner: ALLY }).filter((one) => !one.hidden && one.currentOrder?.type === 'follow' && away(one.pos, her.pos) > 9)
		order(world, band, { type: 'move', point: leads && behind.length ? her.pos : point(world, leads ? 'safe' : place) })
	}
}
/** Vaela, and the three who are with her from the moment she is the player's */
const theirs = (world: World): Entity[] => {
	const her = vaelaOf(world)
	if (her?.owner !== PLAYER) return []
	if (!ESCORT.has(world)) {
		const near = mine(world).filter((one) => !one.def.hero && away(one.pos, her.pos) < 9 && one.pos.x > her.pos.x - 3)
		ESCORT.set(
			world,
			near
				.sort((a, b) => b.id - a.id)
				.slice(0, 3)
				.map(({ id }) => id)
		)
	}
	return mine(world).filter((one) => one === her || ESCORT.get(world)!.includes(one.id))
}
const ESCORT = new WeakMap<World, number[]>()

/** Holds the wall until noon: whoever comes over the planks is met at the postern */
function holds(world: World, until: () => boolean, vaela?: () => void): void {
	for (let second = 0; second < 400 && !isOver(world) && !until(); second++) {
		const all = mine(world).filter((one) => !theirs(world).includes(one) && (vaela || one !== vaelaOf(world)))
		// (a hero who is nearly dead is taken out of it, as anybody would)
		const hurt = all.filter((one) => one.def.hero && one.health < one.maxHealth * 0.35)
		const wall = all.filter((one) => !hurt.includes(one))
		const south = foesNear(world, { x: 140, z: 48 }, 16)
		if (second % 3 === 0) {
			const half = south.length ? wall.filter((_, i) => i % 2) : []
			order(world, half, { type: 'attackMove', point: point(world, 'postern') })
			order(
				world,
				wall.filter((one) => !half.includes(one)),
				{ type: 'attackMove', point: point(world, 'wall') }
			)
			order(world, hurt, { type: 'move', point: point(world, 'safe') })
			vaela?.()
		} else casts(world)
		play(world, 1)
	}
}
const isNoon = (world: World) => () => quests(world).gate === 'open'

/** Somebody still speaks as the last film begins */
const LONG_LINE = { speaker: 'soldier', text: 'causeway.planks.soldier', seconds: 60 }

/** Along the high road and the crown with everybody left, to the door, and through it */
function toTheWheel(world: World): void {
	const goes = (name: string, over: () => boolean, seconds = 90) => {
		for (let second = 0; second < seconds && !isOver(world) && !over(); second++) {
			if (second % 3 === 0)
				order(
					world,
					mine(world).filter((one) => !theirs(world).includes(one)),
					{ type: 'attackMove', point: point(world, name) }
				)
			else casts(world)
			play(world, 1)
		}
	}
	const there = (name: string) => () => away(orsenOf(world)!.pos, point(world, name)) < 6 && !foesNear(world, point(world, name), 11).length
	for (const name of ['ramp-top', 'outriders-1', 'dyke-end', 'outriders-2', 'hessa']) goes(name, there(name))
	goes('yard', () => quests(world).house === 'open')
	goes('door', () => !world.find({ owner: RIVAL }).some((one) => one.alive && !one.def.ignored))
	let calling = false
	for (let second = 0; second < 90 && !isOver(world); second++) {
		const door = doorOf(world)
		if (door?.alive) order(world, mine(world), { type: 'attack', target: door.id })
		else if (!calling) {
			calling = true
			world.dialog.say(PLAYER, LONG_LINE)
		}
		play(world, 1)
	}
}

describe('the endless war', () => {
	it('is won on normal, also from a save at noon, with the villages emptied', async () => {
		const begun = await beginMission('causeway')
		holds(begun.world, isNoon(begun.world), theDaughter(begun.world))
		expect(quests(begun.world)).toMatchObject({ hold: 'done', gate: 'open' })
		const { supplyUsed, supplyCap } = begun.world.player(PLAYER)
		expect(supplyUsed).toBeLessThan(supplyCap)

		const world = await loadWorld(saveWorld(begun.world), { rules: rules.toRules() })
		const films = unwatched(world)
		// (the world stands still under a film, and so would a line that somebody was saying: over all of it)
		const speaking = new Set<number>()
		world.events.on(lineSaid, ({ id, seconds }) => void (seconds === LONG_LINE.seconds && speaking.add(id)))
		world.events.on(lineEnded, ({ id }) => void speaking.delete(id))
		const under: number[] = []
		world.events.on(cinematicPlayed, () => void under.push(speaking.size))
		toTheWheel(world)
		expect(under).toEqual([0, 0])
		expect(world.winner).toBe(world.player(PLAYER).team)
		expect([...begun.films, ...films]).toEqual(['causeway.wall', 'causeway.door', 'causeway.wheel'])
		expect(quests(world)).toMatchObject({ hold: 'done', gate: 'done', house: 'done' })
		expect(savedVillages(world).length).toBeGreaterThan(0)
		expect(carries.causeway!(world)).toEqual({ savedVillages: savedVillages(world) })
	}, 240_000)

	it('is lost when nobody holds the road, and with Orsen or Harrow', async () => {
		const { world } = await beginMission('causeway')
		for (let second = 0; second < 300 && !isOver(world); second++) {
			order(world, mine(world), { type: 'move', point: { x: 180, z: 67 } })
			play(world, 1)
		}
		expect(lostBy(world)).toMatch(/^causeway\.defeat\./)
		for (const [who, reason] of [
			[orsenOf, 'causeway.defeat.orsen'],
			[harrowOf, 'causeway.defeat.harrow']
		] as const) {
			const { world: other } = await beginMission('causeway')
			play(other, 2)
			other.kill(who(other)!)
			play(other, 2)
			expect(lostBy(other)).toBe(reason)
		}
	}, 240_000)

	it('has Vaela carried back to the camp and on her feet again when she falls', async () => {
		const { world } = await beginMission('causeway')
		holds(world, () => vaelaOf(world)?.owner === PLAYER)
		const her = vaelaOf(world)!
		world.kill(her)
		expect(her.alive).toBe(false)
		play(world, 25, () => her.alive)
		expect(her.alive).toBe(true)
		expect(away(her.pos, point(world, 'wounded'))).toBeLessThan(9)
	}, 240_000)

	it('has the boy ring his bell when nobody comes near him, and riders come for it', async () => {
		const { world } = await beginMission('causeway')
		holds(world, () => vaelaOf(world)?.owner === PLAYER)
		const her = vaelaOf(world)!
		world.place(her, { x: point(world, 'saltmarsh').x + 9, z: point(world, 'saltmarsh').z - 6 })
		play(world, 1)
		order(world, [her], { type: 'move', point: point(world, 'eel-end') })
		world.place(her, point(world, 'camp'))
		const before = world.find({ owner: ENEMY }).length
		play(world, 14, () => quests(world).bells === 'failed')
		expect(quests(world).bells).toBe('failed')
		expect(world.find({ owner: ENEMY }).length).toBeGreaterThan(before - 3)
	}, 240_000)
})
