/**
 * Ground objects (E2E-PLAN AB13), the ground objects pack (`groundObjectsPack`): walls laid along a line (Icebird's
 * Crystallize) or round a ring (Prince's Cataclysm), a wall of wind that eats enemy missiles (Windblade's Gale Screen), a trap
 * that arms (Scout's Toxic Trap), a pickup for its maker alone (Wanderer's chimes), things others use (Jailer's Lantern Pull,
 * Wanderer's Portal) and barrels that burst and set each other off (Pirate's Blasting Cask)
 */
import { afterEach, describe, expect, it } from 'vitest'
import {
	type AbilityDef,
	checkRules,
	editableFields,
	effectFields,
	type Entity,
	groundObject,
	groundObjectsPack,
	madeBy,
	type Rules,
	type UnitTypeDef,
	type Vec2,
	type World
} from '@v12-engine/engine'
import { checkDeterminism, order, run, testWorld } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2

const unit = (id: string, abilities: string[], moveSpeed = 4): UnitTypeDef => ({
	id,
	name: id,
	kind: 'unit',
	radius: 0.5,
	stats: { health: 1000, mana: 1000, attackDamage: 20, attackSpeed: 1, attackRange: 0.6, moveSpeed },
	sight: 16,
	attacks: [{ damagePoint: 0.3, acquisitionRange: 0 }],
	abilities
})

/** Something put down: no attack, no walking */
const thing = (id: string, more: Partial<UnitTypeDef>): UnitTypeDef => ({ id, name: id, kind: 'unit', radius: 0.3, stats: { health: 100 }, sight: 2, ...more })

const units: UnitTypeDef[] = [
	thing('iceWall', { kind: 'building', radius: 0.5, footprint: { w: 1, d: 1 }, stats: { health: 500 } }),
	thing('earth', { kind: 'building', radius: 0.5, footprint: { w: 1, d: 1 }, stats: { health: 500 } }),
	thing('windWall', { radius: 0.6, invulnerable: true, blocksMissiles: 'enemies', lifetime: 4 }),
	thing('shroom', { trigger: { ability: 'shroomBurst', radius: 0.8, arm: 1 } }),
	thing('chime', { trigger: { ability: 'chimeGain', by: 'maker' } }),
	thing('lantern', { invulnerable: true, lifetime: 6, use: { ability: 'lanternPull', times: 1 } }),
	thing('portal', { invulnerable: true, use: { ability: 'journey', by: 'all' } }),
	thing('keg', { stats: { health: 3 }, uses: 3, burst: { ability: 'kegBlast', chain: 4 } })
]

const hit = (amount: number) => ({ type: 'damage' as const, amount, damageType: 'true' as const })

const abilities: AbilityDef[] = [
	// Icebird's Crystallize: five pieces of ice across the way she aims
	{
		id: 'crystallize',
		name: 'Crystallize',
		target: 'point',
		range: 12,
		effects: [{ type: 'spawn', unit: 'iceWall', duration: 5, line: { count: 5, length: 4, across: true } }]
	},
	// Prince's Cataclysm: a ring of earth round where he lands
	{ id: 'cataclysm', name: 'Cataclysm', target: 'point', range: 12, effects: [{ type: 'spawn', unit: 'earth', duration: 3.5, ring: { count: 8, radius: 3 } }] },
	// Windblade's Gale Screen: a line of wind across his way
	{
		id: 'windwall',
		name: 'Gale Screen',
		target: 'point',
		range: 6,
		effects: [{ type: 'spawn', unit: 'windWall', line: { count: 5, length: 4, across: true } }]
	},
	{ id: 'bolt', name: 'Bolt', target: 'direction', range: 14, effects: [{ type: 'missile', speed: 15, distance: 14, radius: 0.4, effects: [hit(50)] }] },
	// Scout's Toxic Trap and what it does
	{ id: 'trap', name: 'Toxic Trap', target: 'point', range: 12, effects: [{ type: 'spawn', unit: 'shroom' }] },
	{ id: 'shroomBurst', name: 'Shroom', target: 'none', effects: [{ ...hit(100), radius: 2 }] },
	// Wanderer's chimes: his alone to pick up
	{ id: 'chimes', name: 'Chimes', target: 'point', range: 12, effects: [{ type: 'spawn', unit: 'chime', owner: 'neutral' }] },
	{ id: 'chimeGain', name: 'Chime', target: 'none', effects: [{ type: 'mana', amount: 50, on: 'caster' }] },
	// Jailer's Lantern Pull: an ally who clicks the lantern is pulled to him
	{ id: 'passage', name: 'Lantern Pull', target: 'point', range: 10, effects: [{ type: 'spawn', unit: 'lantern' }] },
	{ id: 'lanternPull', name: 'Lantern', target: 'none', effects: [{ type: 'pull', seconds: 0.5 }] },
	// Wanderer's Portal: one end where he stands, one where he aims; anyone who takes one is carried to the other
	{ id: 'journeyGate', name: 'Wayfarer Portal', target: 'point', range: 20, effects: [{ type: 'spawn', unit: 'portal', line: { count: 2 } }] },
	{ id: 'journey', name: 'Journey', target: 'none', effects: [{ type: 'pull', toPoint: true, seconds: 0.5 }] },
	// Pirate's Blasting Cask and its blast
	{ id: 'keg', name: 'Blasting Cask', target: 'point', range: 20, effects: [{ type: 'spawn', unit: 'keg' }] },
	{ id: 'kegBlast', name: 'Blast', target: 'none', effects: [{ ...hit(200), radius: 3 }] }
]

const casts = ['crystallize', 'cataclysm', 'windwall', 'bolt', 'trap', 'chimes', 'passage', 'journeyGate', 'keg']

const game: Rules = {
	id: 'groundObjects',
	name: 'Ground objects',
	units: [unit('hero', casts), unit('runner', []), ...units],
	abilities,
	packs: [groundObjectsPack()]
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

const cast = (world: World, caster: Entity, ability: string, point: Vec2) =>
	world.issue({ type: 'cast', player: caster.owner, entities: [caster.id], ability, point })

const lost = (entity: Entity) => entity.maxHealth - entity.health
const all = (world: World, type: string) => [...world.entities.values()].filter((entity) => entity.def.id === type && entity.alive)
const round = (entity: Entity) => [Math.round(entity.pos.x * 10) / 10, Math.round(entity.pos.z * 10) / 10]

async function scene() {
	const world = await made()
	const hero = world.spawn('hero', PLAYER, { x: 20, z: 30 })
	world.step()
	return { world, hero }
}

describe('walls', () => {
	it('Crystallize: five pieces across the way she aims, standing in the way, gone after their time', async () => {
		const { world, hero } = await scene()
		cast(world, hero, 'crystallize', { x: 25, z: 30 })
		run(world, 1, () => all(world, 'iceWall').length > 0)
		const ice = all(world, 'iceWall')
		expect(ice.length).toBe(5)
		expect(ice.every((piece) => Math.abs(piece.pos.x - 25.5) < 0.6)).toBe(true)
		expect(ice.map((piece) => Math.floor(piece.pos.z)).sort()).toEqual([28, 29, 30, 31, 32])
		expect(ice.every((piece) => !world.grid.isFree(Math.floor(piece.pos.x), Math.floor(piece.pos.z)))).toBe(true)
		expect(ice.every((piece) => piece.get(madeBy)?.by === hero.id && piece.get(madeBy)?.group?.length === 5)).toBe(true)
		run(world, 5.5)
		expect(all(world, 'iceWall').length).toBe(0)
	})

	it('Cataclysm: a ring of eight round where it landed', async () => {
		const { world, hero } = await scene()
		cast(world, hero, 'cataclysm', { x: 30, z: 30 })
		run(world, 2, () => all(world, 'earth').length > 0)
		const ring = all(world, 'earth')
		expect(ring.length).toBe(8)
		for (const piece of ring) expect(Math.hypot(piece.pos.x - 30, piece.pos.z - 30)).toBeGreaterThan(2.2)
	})

	it("Gale Screen: an enemy's missile is gone where it meets the wall; his own goes through", async () => {
		for (const wall of [true, false]) {
			const { world, hero } = await scene()
			const foe = world.spawn('hero', ENEMY, { x: 30, z: 30 })
			world.step()
			if (wall) {
				cast(world, hero, 'windwall', { x: 23, z: 30 })
				run(world, 1, () => all(world, 'windWall').length > 0)
			}
			cast(world, foe, 'bolt', { x: 20, z: 30 })
			run(world, 2, () => world.missiles.length === 0 && (lost(hero) > 0 || world.tick > 30))
			run(world, 0.5)
			expect(lost(hero)).toBe(wall ? 0 : 50)
			cast(world, hero, 'bolt', { x: 30, z: 30 })
			run(world, 2, () => lost(foe) > 0)
			expect(lost(foe)).toBe(50)
		}
	})
})

describe('traps and pickups', () => {
	it('Toxic Trap: not yet armed, it lets one pass; armed, an enemy sets it off and those around are hurt; an ally does not', async () => {
		const { world, hero } = await scene()
		cast(world, hero, 'trap', { x: 25, z: 30 })
		run(world, 1, () => all(world, 'shroom').length > 0)
		const early = world.spawn('runner', ENEMY, { x: 25, z: 30.4 })
		run(world, 0.3)
		expect(lost(early)).toBe(0)
		order(world, [early], { type: 'move', point: { x: 25, z: 40 } })
		run(world, 2)
		expect(all(world, 'shroom').length).toBe(1)
		const ally = world.spawn('runner', PLAYER, { x: 25, z: 26 })
		order(world, [ally], { type: 'move', point: { x: 25, z: 30 } })
		run(world, 1.5)
		expect(all(world, 'shroom').length).toBe(1)
		const late = world.spawn('runner', ENEMY, { x: 25, z: 34 })
		const beside = world.spawn('runner', ENEMY, { x: 26.5, z: 30 })
		order(world, [late], { type: 'move', point: { x: 25, z: 30 } })
		run(world, 2, () => lost(late) > 0)
		expect(lost(late)).toBe(100)
		expect(lost(beside)).toBe(100)
		expect(lost(ally)).toBe(0)
		expect(all(world, 'shroom').length).toBe(0)
	})

	it("chimes: an enemy walks over one and nothing happens; Wanderer picks it up, and it is gone", async () => {
		const { world, hero } = await scene()
		hero.mana = 100
		cast(world, hero, 'chimes', { x: 25, z: 30 })
		run(world, 1, () => all(world, 'chime').length > 0)
		const foe = world.spawn('runner', ENEMY, { x: 25, z: 33 })
		order(world, [foe], { type: 'move', point: { x: 25, z: 27 } })
		run(world, 2)
		expect(all(world, 'chime').length).toBe(1)
		order(world, [hero], { type: 'move', point: { x: 25, z: 30 } })
		run(world, 3, () => all(world, 'chime').length === 0)
		expect(all(world, 'chime').length).toBe(0)
		expect(hero.mana).toBeGreaterThanOrEqual(150)
	})
})

describe('things others use', () => {
	it('Lantern Pull: an ally told to the lantern walks up to it and is pulled to Jailer; an enemy told to it only walks', async () => {
		const { world, hero } = await scene()
		cast(world, hero, 'passage', { x: 28, z: 30 })
		run(world, 1, () => all(world, 'lantern').length > 0)
		const lantern = all(world, 'lantern')[0]
		const foe = world.spawn('runner', ENEMY, { x: 31, z: 34 })
		order(world, [foe], { type: 'move', target: lantern.id })
		const ally = world.spawn('runner', PLAYER, { x: 31, z: 30 })
		order(world, [ally], { type: 'move', target: lantern.id })
		run(world, 4, () => Math.hypot(ally.pos.x - hero.pos.x, ally.pos.z - hero.pos.z) < 1.2)
		expect(Math.hypot(ally.pos.x - hero.pos.x, ally.pos.z - hero.pos.z)).toBeLessThan(1.2)
		expect(Math.hypot(foe.pos.x - hero.pos.x, foe.pos.z - hero.pos.z)).toBeGreaterThan(5)
		// used once, it is gone
		expect(all(world, 'lantern').length).toBe(0)
	})

	it('Wayfarer Portal: one end where he stood, one where he aimed; anyone taken to one is carried to the other', async () => {
		const { world, hero } = await scene()
		cast(world, hero, 'journeyGate', { x: 36, z: 30 })
		run(world, 1, () => all(world, 'portal').length > 0)
		expect(all(world, 'portal').map(round)).toEqual([
			[20, 30],
			[36, 30]
		])
		const foe = world.spawn('runner', ENEMY, { x: 22, z: 33 })
		world.issue({ type: 'smart', player: ENEMY, entities: [foe.id], point: all(world, 'portal')[0].pos, target: all(world, 'portal')[0].id })
		run(world, 4, () => foe.pos.x > 34)
		expect(foe.pos.x).toBeGreaterThan(34)
		expect(all(world, 'portal').length).toBe(2)
	})
})

describe('barrels', () => {
	it('Blasting Cask: the third hit brings one down, and its blast sets off the one near it, not the one far off', async () => {
		const { world, hero } = await scene()
		for (const at of [
			{ x: 25, z: 30 },
			{ x: 28, z: 30 },
			{ x: 36, z: 30 }
		]) {
			cast(world, hero, 'keg', at)
			run(world, 1, () => all(world, 'keg').some((keg) => Math.abs(keg.pos.x - at.x) < 0.5))
		}
		const [first, second, far] = all(world, 'keg').sort((a, b) => a.pos.x - b.pos.x)
		const foe = world.spawn('runner', ENEMY, { x: 28, z: 32 })
		world.step()
		for (let i = 0; i < 3; i++) world.damage(first, 10, hero)
		world.step()
		expect([first.alive, second.alive, far.alive]).toEqual([false, false, true])
		// out of the first's blast, in the second's
		expect(lost(foe)).toBe(200)
	})
})

describe('determinism, the checks and the Data panel', () => {
	it('comes out the same twice and from a save with a trap arming, a wall of wind, a missile and a portal on its way', async () => {
		const make = async () => {
			const world = await made()
			const hero = world.spawn('hero', PLAYER, { x: 20, z: 30 })
			const foe = world.spawn('hero', ENEMY, { x: 32, z: 30 })
			const runner = world.spawn('runner', ENEMY, { x: 26, z: 36 })
			world.step()
			cast(world, hero, 'windwall', { x: 23, z: 30 })
			cast(world, foe, 'bolt', { x: 20, z: 30 })
			cast(world, hero, 'trap', { x: 26, z: 33 })
			order(world, [runner], { type: 'move', point: { x: 26, z: 28 } })
			return world
		}
		expect(await checkDeterminism(make, { ticks: 40, from: 0, rules: game })).toEqual({ twice: null, fromSave: null })
		expect(await checkDeterminism(make, { ticks: 40, from: 12, rules: game })).toEqual({ twice: null, fromSave: null })
	})

	it('checkRules: an ability that is none, a line of what is no spawn, a wall that stops nothing, the fields without the pack', () => {
		const problems = checkRules({
			...game,
			units: [...game.units.filter((def) => def.id !== 'shroom'), thing('shroom', { trigger: { ability: 'shroomBrust' }, blocksMissiles: 'friends' as 'all' })],
			abilities: [...abilities, { id: 'x', name: 'X', target: 'point', effects: [{ ...hit(1), line: { count: 3 } } as AbilityDef['effects'][number]] }]
		})
		expect(problems).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ level: 'error', where: 'units.shroom.trigger.ability' }),
				expect.objectContaining({ level: 'warning', where: 'units.shroom.blocksMissiles' }),
				expect.objectContaining({ level: 'warning', where: 'abilities.x.effects[0].line' })
			])
		)
		const without = checkRules({ ...game, packs: [] })
		expect(without).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ level: 'warning', where: 'units.shroom.trigger' }),
				expect.objectContaining({ level: 'warning', where: 'abilities.crystallize.effects[0].line' })
			])
		)
		expect(checkRules(game).filter((problem) => problem.level === 'error')).toEqual([])
	})

	it("the Data panel offers a spawn its line and ring, and a trap's ability as an ability", () => {
		expect(effectFields(game, 'spawn').map((field) => field.path)).toEqual(expect.arrayContaining(['line.count', 'line.length', 'line.across', 'ring.count', 'ring.radius']))
		const fields = editableFields({ editable: 'all' }, 'units', units.find((def) => def.id === 'shroom')!)
		expect(fields.find((field) => field.path === 'trigger.ability')).toMatchObject({ kind: 'id', of: 'abilities' })
		const chime = editableFields({ editable: 'all' }, 'units', units.find((def) => def.id === 'chime')!)
		expect(chime.find((field) => field.path === 'trigger.by')).toMatchObject({ kind: 'choice', options: ['enemies', 'allies', 'all', 'maker'] })
	})

	it('what a trap keeps is saved with it', async () => {
		const { world, hero } = await scene()
		cast(world, hero, 'trap', { x: 25, z: 30 })
		run(world, 0.5, () => all(world, 'shroom').length > 0)
		expect(all(world, 'shroom')[0].get(groundObject)?.arm).toBeGreaterThan(0)
	})
})
