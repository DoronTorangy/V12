/**
 * Saving a world and loading it again, case by case: what is on its way (a strike to come, missiles, a flight), a
 * worker in a mine, work under way, sleeping creeps, commands not yet carried out; what is refused; and what saves once
 * lost. On the fixture game, with a strike and a fan of arrows of its own
 */
import { entityRemoved } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import {
	type EffectOf,
	type AbilityDef,
	campsOf,
	constructionSite,
	createWorld,
	decodeSave,
	encodeSave,
	type Rules,
	loadWorld,
	productionOf,
	saveWorld,
	spawnCamp,
	underConstruction,
	type UnitTypeDef,
	type World,
	type WorldSave,
	moving
} from '@v12-engine/engine'
import { fixtureGame, flatTerrain, order, run } from '@v12-engine/engine/testing'

const NEUTRAL = 0
const PLAYER = 1
const ENEMY = 2
const CREEPS = 3

/** A spot struck a second after the cast */
const strike: AbilityDef = {
	id: 'strike',
	name: 'Strike',
	target: 'point',
	range: 20,
	effects: [{ type: 'after', delay: 1, effects: [{ type: 'damage', amount: 50, radius: 3 }] }]
}
/** Three arrows in a cone, each stopping at the first enemy it meets, none hit by two */
const arrowFan: AbilityDef = {
	id: 'arrowFan',
	name: 'Arrow Fan',
	target: 'direction',
	effects: [
		{
			type: 'missile',
			count: 3,
			spread: 0.7,
			speed: 25,
			distance: 15,
			radius: 0.35,
			pierce: false,
			kinds: ['unit'],
			effects: [{ type: 'damage', amount: 20 }]
		}
	]
}
const flyer: UnitTypeDef = { id: 'flyer', name: 'Flyer', kind: 'unit', radius: 0.6, flying: true, stats: { health: 100, moveSpeed: 5 }, sight: 10 }
const dummy: UnitTypeDef = { id: 'dummy', name: 'Dummy', kind: 'unit', radius: 0.5, stats: { health: 1000 }, sight: 2 }

const fixture = fixtureGame()
const game: Rules = {
	...fixture,
	units: [...fixture.units, flyer, dummy],
	abilities: [...fixture.abilities!, strike, arrowFan],
	// creeps sleep at night
	day: { length: 480, start: 8, dawn: 6, dusk: 18 }
}

const steps = (world: World, ticks: number) => {
	for (let i = 0; i < ticks; i++) world.step()
}

/** Through text and back, the way a save is kept */
const load = (save: WorldSave) => loadWorld(decodeSave(encodeSave(save)), { rules: game })

/** A save as JSON, for comparing two of them */
const asData = (world: World) => JSON.parse(encodeSave(saveWorld(world)))

/** A small world, with creeps, for the cases one at a time */
const smallWorld = () =>
	createWorld({
		terrain: flatTerrain(64),
		rules: game,
		seed: 5,
		players: [
			{ id: NEUTRAL, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
			{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1], resources: { gold: 2000, lumber: 2000 } },
			{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0], resources: { gold: 2000, lumber: 2000 } },
			{ id: CREEPS, name: 'Creeps', team: 3, color: [0.4, 0.3, 0.2], creeps: true }
		]
	})

/** Saves, loads, then plays both on for `ticks` and expects them to be the same all the way */
async function playsOnTheSame(world: World, ticks: number): Promise<World> {
	const loaded = await load(saveWorld(world))
	expect(asData(loaded)).toEqual(asData(world))
	steps(world, ticks)
	steps(loaded, ticks)
	expect(asData(loaded)).toEqual(asData(world))
	return loaded
}

describe('what a save keeps', () => {
	it('a caster that is gone, whose strike is still to come', async () => {
		const world = await smallWorld()
		const caster = world.spawn('soldier', PLAYER, { x: 20, z: 20 })
		const target = world.spawn('dummy', ENEMY, { x: 30, z: 30 })
		const ability = world.registry.ability('strike')
		const strike = ability.effects[0] as EffectOf<'after'>
		world.delayed.push({ left: 1, caster, ability, level: 1, point: { x: 30, z: 30 }, effects: strike.effects! })
		world.kill(caster)
		world.step()
		expect(world.entities.has(caster.id)).toBe(false)

		const save = saveWorld(world)
		expect(save.detached.map((entity) => entity.id)).toEqual([caster.id])
		// the strike points into the definition of the ability, not at a copy of it
		expect(save.delayed[0].effects).toEqual({ path: ['effects', 0, 'effects'] })
		const loaded = await playsOnTheSame(world, 45)
		expect(loaded.delayed).toHaveLength(0)
		expect(loaded.get(target.id)!.health).toBeLessThan(loaded.get(target.id)!.maxHealth)
	})

	it('missiles sent together, which share what they have passed through', async () => {
		const world = await smallWorld()
		const caster = world.spawn('soldier', PLAYER, { x: 10, z: 30 })
		for (let i = 0; i < 3; i++) world.spawn('dummy', ENEMY, { x: 18 + i * 2, z: 30 })
		const ability = world.registry.ability('arrowFan')
		const missile = ability.effects.find((effect) => effect.type === 'missile')!
		world.registry.effect('missile')({ world, caster, ability, level: 1, point: { x: 30, z: 30 }, charged: false }, missile)
		world.step()
		expect(world.missiles.length).toBeGreaterThan(1)

		const loaded = await load(saveWorld(world))
		expect(new Set(loaded.missiles.map((sent) => sent.hit)).size).toBe(1)
		expect(loaded.missiles[0].effect).toBe(missile)
		await playsOnTheSame(world, 60)
	})

	it('a worker inside a gold mine', async () => {
		const world = await smallWorld()
		world.spawn('hall', PLAYER, { x: 20, z: 20 })
		const mine = world.spawn('mine', NEUTRAL, { x: 32, z: 20 })
		const worker = world.spawn('worker', PLAYER, { x: 26, z: 20 })
		// a look around first: a mine nobody has seen cannot be sent to
		world.step()
		order(world, [worker], { type: 'harvest', target: mine.id })
		run(world, 20, () => worker.hidden)
		expect(worker.hidden).toBe(true)

		const loaded = await load(saveWorld(world))
		const twin = loaded.entities.get(worker.id)!
		expect(twin.hidden).toBe(true)
		expect(loaded.nav.hasAgent(worker.id)).toBe(false)
		// out again, with gold, and on to the hall with it: a worker that walks, so close and not the same
		const gold = loaded.player(PLAYER).resources.gold
		run(loaded, 20, () => loaded.player(PLAYER).resources.gold > gold)
		expect(loaded.player(PLAYER).resources.gold).toBeGreaterThan(gold)
		expect(twin.hidden).toBe(false)
	})

	it('a building going up, a unit being trained and research under way', async () => {
		const world = await smallWorld()
		const worker = world.spawn('worker', PLAYER, { x: 24, z: 27 })
		world.spawn('supply', PLAYER, { x: 40, z: 40 })
		const barracks = world.spawn('barracks', PLAYER, { x: 34, z: 20 })
		const smithy = world.spawn('barracks', PLAYER, { x: 14, z: 40 })
		// a tick for the supply to count
		world.step()
		order(world, [worker], { type: 'build', unitType: 'supply', point: { x: 24, z: 24 } })
		world.issue({ type: 'train', player: PLAYER, building: barracks.id, unitType: 'soldier' })
		world.issue({ type: 'research', player: PLAYER, building: smithy.id, upgrade: 'armour' })
		run(world, 5)
		const site = [...world.entities.values()].find((entity) => entity.has(constructionSite))!
		expect(underConstruction(site)!.progress).toBeGreaterThan(0)
		expect(productionOf(barracks)!.queue).toHaveLength(1)
		expect(world.player(PLAYER).researching.has('armour')).toBe(true)

		// the worker stands at the site, hammering: nothing walks
		const loaded = await playsOnTheSame(world, 300)
		expect(underConstruction(loaded.entities.get(site.id)!)).toBeUndefined()
		expect([...loaded.entities.values()].some((entity) => entity.def.id === 'soldier')).toBe(true)
		// research takes longer: the loaded game finishes it all the same
		run(loaded, 120, () => loaded.player(PLAYER).upgrades.has('armour'))
		expect(loaded.player(PLAYER).upgrades.get('armour')).toBe(1)
	})

	it('creeps asleep at night, who stay asleep', async () => {
		const world = await smallWorld()
		const camp = spawnCamp(world, CREEPS, { x: 40, z: 40 }, ['creep', 'creep'])
		world.clock.setHour(22)
		run(world, 0.5)
		expect(camp.members.every((id) => world.get(id)!.asleep)).toBe(true)
		const loaded = await playsOnTheSame(world, 60)
		expect(campsOf(loaded)[0].members.every((id) => loaded.get(id)!.asleep)).toBe(true)
		expect(loaded.hour).toBeCloseTo(world.hour)
	})

	it('flyers on their way, and what each team has explored', async () => {
		const world = await smallWorld()
		const flyer = world.spawn('flyer', PLAYER, { x: 6, z: 6 })
		order(world, [flyer], { type: 'move', point: { x: 58, z: 58 } })
		run(world, 3)
		expect(flyer.get(moving)!.status).toBe('moving')
		// up in the air nothing is worked out ahead: the flight goes on exactly as it would have
		const loaded = await playsOnTheSame(world, 120)
		expect(loaded.fog.isExplored(1, 30, 30)).toBe(true)
		expect(loaded.fog.isExplored(1, 58, 6)).toBe(false)
	})

	it('commands given but not yet carried out', async () => {
		const world = await smallWorld()
		const flyer = world.spawn('flyer', PLAYER, { x: 10, z: 10 })
		world.step()
		world.issue({ type: 'order', player: PLAYER, entities: [flyer.id], order: { type: 'move', point: { x: 50, z: 10 } } })
		const loaded = await load(saveWorld(world))
		loaded.step()
		expect(loaded.entities.get(flyer.id)!.currentOrder?.type).toBe('move')
	})
})

describe('a save that does not fit', () => {
	it('is not loaded: another format, or an effect no longer where it was in its ability', async () => {
		const world = await smallWorld()
		const caster = world.spawn('soldier', PLAYER, { x: 20, z: 20 })
		const ability = world.registry.ability('strike')
		world.delayed.push({ left: 5, caster, ability, level: 1, point: { x: 30, z: 30 }, effects: (ability.effects[0] as EffectOf<'after'>).effects! })
		const save = saveWorld(world)

		await expect(load({ ...save, format: 99 as never })).rejects.toThrow(/format 99 is newer/)
		// the ability lost the effect the strike in flight points to: a game changed since the save was made. A game that
		// says nothing of its saves reads its very own and no other
		const changed = { ...game, abilities: game.abilities!.map((def) => (def.id === 'strike' ? { ...def, effects: [] } : def)) }
		await expect(loadWorld(save, { rules: changed })).rejects.toThrow(/another version/)
		// one that loads the saves of before a patch (`Rules.saves`): what such a save cannot be read through says so
		await expect(loadWorld(save, { rules: { ...changed, saves: { version: 1, migrate: {} } } })).rejects.toThrow(/not where it was/)
		await expect(loadWorld(save, { rules: changed, anyVersion: true })).rejects.toThrow(/not where it was/)
	})
})

describe('a save of another game', () => {
	it('is not loaded, and what is not plain data is not saved', async () => {
		const world = await smallWorld()
		const save = saveWorld(world)
		await expect(loadWorld(save, { rules: { ...game, id: 'other' } })).rejects.toThrow(/fixture/)

		const soldier = world.spawn('soldier', ENEMY, { x: 20, z: 20 })
		world.issue({ type: 'order', player: ENEMY, entities: [soldier.id], order: { type: 'hold' } })
		world.step()
		soldier.orders[0].state.seen = new Set([1])
		expect(() => saveWorld(world)).toThrow(/soldier#\d+\.orders\[0\]\.state\.seen is a Set/)
	})
})

describe('what a save once lost (L8)', () => {
	const players = [
		{ id: NEUTRAL, name: 'Neutral', team: 0, color: [1, 1, 0] as [number, number, number], neutral: true },
		{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] as [number, number, number] },
		{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] as [number, number, number] },
		{ id: CREEPS, name: 'Third', team: 3, color: [0, 1, 0] as [number, number, number] }
	]

	it('the dead not yet taken out: they are, the tick after the load', async () => {
		const world = await createWorld({ terrain: flatTerrain(), rules: game, seed: 1, players })
		const unit = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		world.step()
		// killed between two ticks, as a listener does: taken out at the end of the next
		world.kill(unit)
		const loaded = await load(saveWorld(world))
		const removed: number[] = []
		loaded.events.on(entityRemoved, (entity) => removed.push(entity.id))
		loaded.step()
		expect(loaded.entities.has(unit.id)).toBe(false)
		expect(removed).toEqual([unit.id])
	})

	it("each team's bit of fog, after a player moved to another team", async () => {
		const world = await createWorld({ terrain: flatTerrain(), rules: game, seed: 1, players })
		const hall = world.spawn('hall', ENEMY, { x: 30, z: 30 })
		world.step()
		world.sides.setTeam(PLAYER, 2)
		world.step()
		const loaded = await load(saveWorld(world))
		for (const team of [0, 1, 2, 3]) expect(loaded.fog.teamBit(team)).toBe(world.fog.teamBit(team))
		// the hall was seen by its own team, as it was, and not by a team that never saw it
		const seen = loaded.entities.get(hall.id)!.seenBy
		expect(seen & loaded.fog.teamBit(2)).toBe(seen & world.fog.teamBit(2))
		expect(seen & loaded.fog.teamBit(3)).toBe(0)
	})

	it("a system's own memory, put back once the world it points into is", async () => {
		let found: boolean | undefined
		let kept = 0
		const keeping = {
			...game,
			systems: [
				{
					name: 'test.keeper',
					update: () => {},
					save: () => ({ id: kept }),
					restore: (world: World, data: unknown) => (found = world.entities.has((data as { id: number }).id))
				}
			]
		}
		const world = await createWorld({ terrain: flatTerrain(), rules: keeping, seed: 1, players })
		kept = world.spawn('soldier', PLAYER, { x: 10, z: 10 }).id
		await loadWorld(decodeSave(encodeSave(saveWorld(world))), { rules: keeping })
		expect(found).toBe(true)
	})
})
