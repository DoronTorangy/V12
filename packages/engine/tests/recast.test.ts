/**
 * Recast windows (E2E-PLAN AB8): an ability cast again inside a window after it is cast (`AbilityDef.recast`), each
 * recast doing its own effects, the cooldown after the last or the window's end (`after`) or from the first cast
 * (`first`), a recast that goes to the unit the cast marked (`mark`), the window told to its owner's button
 * (`AbilityInfo.recast`). Famous MOBA recasts written as data
 */
import { afterEach, describe, expect, it } from 'vitest'
import {
	type AbilityDef,
	abilityAsCast,
	abilityValues,
	type BuffDef,
	casterFacts,
	checkRules,
	editableFields,
	endRecast,
	type Entity,
	hasBuff,
	LocalSession,
	messageSent,
	movesPack,
	type Rules,
	type System,
	type UnitTypeDef,
	type World
} from '@v12-engine/engine'
import { checkDeterminism, run, testWorld } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2

const unit = (id: string, abilities: string[]): UnitTypeDef => ({
	id,
	name: id,
	kind: 'unit',
	radius: 0.5,
	stats: { health: 1000, mana: 1000, attackDamage: 20, attackSpeed: 1, attackRange: 0.6, moveSpeed: 4, armor: 0 },
	sight: 20,
	attacks: [],
	abilities
})

const buffs: BuffDef[] = [{ id: 'sonic-wave', name: 'Tracking Wave', harmful: true, duration: 3 }]

const abilities: AbilityDef[] = [
	// Vixen's Threefold Dash: three dashes in ten seconds, the cooldown after the last
	{
		id: 'spirit-rush',
		name: 'Threefold Dash',
		target: 'point',
		range: 20,
		manaCost: 100,
		cooldown: 100,
		description: 'Cast again within {window}',
		recast: { window: 10, count: 2 },
		effects: [{ type: 'dash', distance: 5, speed: 50 }]
	},
	// Monk's Tracking Wave: the wave marks who it hits; cast again, he rushes to that one and strikes
	{
		id: 'sonic-wave',
		name: 'Tracking Wave',
		target: 'direction',
		range: 12,
		cooldown: 8,
		recast: { window: 3, mark: 'sonic-wave', effects: [{ type: 'dash', to: 'target', speed: 30, effects: [{ type: 'damage', amount: 100, damageType: 'true' }] }] },
		effects: [
			{
				type: 'missile',
				speed: 40,
				distance: 12,
				radius: 0.6,
				pierce: false,
				effects: [{ type: 'damage', amount: 50, damageType: 'true' }, { type: 'buff', buff: 'sonic-wave' }]
			}
		]
	},
	// Seamstress's Needlework: three casts, the cooldown from the first; each a blast around her
	{
		id: 'needlework',
		name: 'Needlework',
		target: 'none',
		cooldown: 20,
		recast: { window: 6, count: 2, cooldown: 'first' },
		effects: [{ type: 'damage', amount: 30, radius: 5, damageType: 'true' }]
	}
]

const game: Rules = {
	id: 'recast',
	name: 'Recast',
	units: [unit('hero', abilities.map((ability) => ability.id)), unit('dummy', [])],
	abilities,
	buffs,
	packs: [movesPack()]
}

const worlds: World[] = []
afterEach(() => {
	for (const world of worlds.splice(0)) world.dispose()
})

async function made(): Promise<World> {
	const world = await testWorld(game, { size: 64 })
	worlds.push(world)
	return world
}

function spawn(world: World, type: string, owner: number, x: number, z: number, learned: string[] = []): Entity {
	const entity = world.spawn(type, owner, { x, z })
	for (const state of entity.abilities) state.level = learned.includes(state.id) ? 1 : 0
	return entity
}

const stateOf = (entity: Entity, id: string) => entity.abilities.find((ability) => ability.id === id)!

const cast = (world: World, caster: Entity, ability: string, point?: { x: number; z: number }) =>
	world.issue({ type: 'cast', player: caster.owner, entities: [caster.id], ability, point: point ?? { x: caster.pos.x, z: caster.pos.z } })

const lost = (entity: Entity) => entity.maxHealth - entity.health

describe('a window to cast it again', () => {
	it("Vixen's Threefold Dash: three dashes, one paid for; the cooldown after the last, and no fourth", async () => {
		const world = await made()
		const vixen = spawn(world, 'hero', PLAYER, 10, 30, ['spirit-rush'])
		world.step()
		const state = stateOf(vixen, 'spirit-rush')
		const session = new LocalSession(world, PLAYER)
		session.snapshot()

		cast(world, vixen, 'spirit-rush', { x: 28, z: 30 })
		run(world, 0.5)
		expect(vixen.pos.x).toBeCloseTo(15, 1)
		expect(vixen.mana).toBe(900)
		// no cooldown yet, the window open, and her button told so
		expect(state.cooldown).toBe(0)
		expect(state.recast).toMatchObject({ total: 10, used: 0 })
		const told = session.snapshot().entities.find((entity) => entity.id === vixen.id)?.own?.abilities?.find((ability) => ability.id === 'spirit-rush')
		expect(told?.recast).toMatchObject({ total: 10, count: 2 })
		expect(told!.recast!.left).toBeCloseTo(9.5, 1)

		cast(world, vixen, 'spirit-rush', { x: 28, z: 30 })
		run(world, 0.5)
		expect(vixen.pos.x).toBeCloseTo(20, 1)
		expect(state.recast?.used).toBe(1)
		cast(world, vixen, 'spirit-rush', { x: 10, z: 30 })
		run(world, 0.5)
		expect(vixen.pos.x).toBeCloseTo(15, 1)
		// the recasts cost nothing; the window closed with the last, the cooldown from then
		expect(vixen.mana).toBe(900)
		expect(state.recast).toBeUndefined()
		expect(state.cooldown).toBeCloseTo(99.5, 1)
		cast(world, vixen, 'spirit-rush', { x: 28, z: 30 })
		run(world, 0.5)
		expect(vixen.pos.x).toBeCloseTo(15, 1)
	})

	it('a window that runs out starts the cooldown at its end', async () => {
		const world = await made()
		const vixen = spawn(world, 'hero', PLAYER, 10, 30, ['spirit-rush'])
		world.step()
		const state = stateOf(vixen, 'spirit-rush')
		cast(world, vixen, 'spirit-rush', { x: 28, z: 30 })
		run(world, 9.8)
		expect(state.recast).toBeDefined()
		expect(state.cooldown).toBe(0)
		run(world, 0.4)
		expect(state.recast).toBeUndefined()
		expect(state.cooldown).toBeGreaterThan(99.7)
		// and a game may close it itself
		state.cooldown = 0
		cast(world, vixen, 'spirit-rush', { x: 28, z: 30 })
		run(world, 0.3)
		expect(endRecast(state)).toBe(true)
		expect(state.cooldown).toBe(100)
		expect(endRecast(state)).toBe(false)
	})

	it("Monk's Tracking Wave: no second cast with nobody marked; with the mark, to that one and a blow", async () => {
		const world = await made()
		const lee = spawn(world, 'hero', PLAYER, 10, 30, ['sonic-wave'])
		const foe = spawn(world, 'dummy', ENEMY, 19, 30)
		world.step()
		const told: string[] = []
		world.events.on(messageSent, (message) => void told.push(message.message.key))
		const state = stateOf(lee, 'sonic-wave')

		// aimed away: it marks nobody, and the recast is refused
		cast(world, lee, 'sonic-wave', { x: 10, z: 50 })
		run(world, 0.5)
		expect(state.recast).toBeDefined()
		cast(world, lee, 'sonic-wave')
		run(world, 0.3)
		expect(told).toContain('noMark')
		expect(lee.pos.x).toBeCloseTo(10, 1)
		run(world, 3)
		expect(state.recast).toBeUndefined()
		expect(state.cooldown).toBeGreaterThan(7)

		// at the foe: marked, and the recast takes him there
		state.cooldown = 0
		cast(world, lee, 'sonic-wave', { x: 19, z: 30 })
		run(world, 0.5, () => hasBuff(foe, 'sonic-wave'))
		expect(lost(foe)).toBe(50)
		expect(abilityAsCast(world.registry.ability('sonic-wave'), state).target).toBe('none')
		cast(world, lee, 'sonic-wave')
		run(world, 1, () => lost(foe) > 50)
		expect(lost(foe)).toBe(150)
		expect(lee.pos.x).toBeGreaterThan(17.5)
		expect(state.recast).toBeUndefined()
		expect(state.cooldown).toBeGreaterThan(7)
	})

	it("Seamstress's Needlework: the cooldown from the first cast, and the recasts all the same while it runs", async () => {
		const world = await made()
		const seamstress = spawn(world, 'hero', PLAYER, 10, 30, ['needlework'])
		const foe = spawn(world, 'dummy', ENEMY, 13.5, 30)
		world.step()
		const state = stateOf(seamstress, 'needlework')
		cast(world, seamstress, 'needlework')
		run(world, 0.2)
		expect(lost(foe)).toBe(30)
		expect(state.cooldown).toBeGreaterThan(19.5)
		cast(world, seamstress, 'needlework')
		run(world, 1)
		cast(world, seamstress, 'needlework')
		run(world, 0.2)
		expect(lost(foe)).toBe(90)
		expect(state.recast).toBeUndefined()
		// the cooldown went on from the first, nothing added at the window's end
		expect(state.cooldown).toBeCloseTo(18.6, 1)
		cast(world, seamstress, 'needlework')
		run(world, 0.2)
		expect(lost(foe)).toBe(90)
	})

	it('its tooltip says the window', async () => {
		const world = await made()
		const vixen = spawn(world, 'hero', PLAYER, 10, 30, ['spirit-rush'])
		expect(abilityValues(world.registry.ability('spirit-rush'), 1, casterFacts(world, vixen)).get('window')).toMatchObject({ total: 10, unit: 's' })
	})
})

describe('the same every time', () => {
	it('comes out the same twice and from a save mid-window, with a mark on', async () => {
		// the recast made at a tick after the save, by the game: in the world saved and the world loaded alike
		const recaster: System = {
			name: 'recaster',
			update: (world) => {
				if (world.tick !== 40) return
				const lee = [...world.units.values()].find((entity) => entity.owner === PLAYER)
				if (lee) cast(world, lee, 'sonic-wave')
			}
		}
		const rules: Rules = { ...game, systems: [recaster] }
		const make = async () => {
			const world = await testWorld(rules, { size: 64 })
			worlds.push(world)
			const lee = spawn(world, 'hero', PLAYER, 10, 30, ['sonic-wave', 'spirit-rush'])
			spawn(world, 'dummy', ENEMY, 19, 30)
			world.step()
			cast(world, lee, 'sonic-wave', { x: 19, z: 30 })
			cast(world, lee, 'spirit-rush', { x: 10, z: 50 })
			return world
		}
		const report = await checkDeterminism(make, { ticks: 120, from: 20, rules })
		expect(report).toEqual({ twice: null, fromSave: null })
	})
})

describe('the rules and the Data panel', () => {
	it('checkRules: a window of nothing, a count under one, a mark that is no buff, a cooldown that is neither, a passive', () => {
		const odd: Rules = {
			...game,
			abilities: [
				...abilities,
				{ id: 'odd', name: 'Odd', target: 'none', recast: { window: 0, count: 0, mark: 'sonic-wav', cooldown: 'later' as never }, effects: [] },
				{ id: 'still', name: 'Still', target: 'passive', recast: { window: 3 }, effects: [] }
			]
		}
		const where = checkRules(odd).map((problem) => problem.where)
		expect(where).toEqual(
			expect.arrayContaining(['abilities.odd.recast.window', 'abilities.odd.recast.count', 'abilities.odd.recast.mark', 'abilities.odd.recast.cooldown', 'abilities.still.recast'])
		)
		expect(checkRules(game).filter((problem) => problem.level === 'error')).toEqual([])
	})

	it('offers an ability its window, and one with a window the rest of it and what a recast does', () => {
		const plain = editableFields({ editable: 'all' }, 'abilities', { id: 'x', name: 'X', target: 'none', effects: [] }).map((field) => field.path)
		expect(plain).toContain('recast.window')
		expect(plain).not.toContain('recast.mark')
		const lee = editableFields({ editable: 'all' }, 'abilities', abilities[1]).map((field) => field.path)
		expect(lee).toEqual(expect.arrayContaining(['recast.window', 'recast.count', 'recast.cooldown', 'recast.mark', 'recast.range', 'recast.manaCost', 'recast.effects']))
	})
})
