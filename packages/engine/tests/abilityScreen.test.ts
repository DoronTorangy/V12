/**
 * The screen for abilities, what the rules tell it (E2E-PLAN AB19): which effect of an ability something is
 * (`effectIndex`, `effectAt`: Vixen's orb, Eyebeast's split, Flame Strike's fall and its burning ground), the areas on the
 * ground for everyone who sees them (`Snapshot.areas`: a zone for its life with its shape, a delayed blast until it goes
 * off), the strike and the missile told which effect they are, a rush told to everyone (Jailer's pull, a dash), and an
 * effect played between two (`world.fx(name, { on, toward })`: a beam, a tether)
 */
import { afterEach, describe, expect, it } from 'vitest'
import {
	type AbilityDef,
	dashing,
	effectAt,
	effectFields,
	effectIndex,
	type Entity,
	LocalSession,
	type Rules,
	type SessionEvent,
	type Snapshot,
	type UnitTypeDef,
	type Vec2,
	type World
} from '@v12-engine/engine'
import { checkDeterminism, run, testWorld } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2

const unit = (id: string, abilities: string[], moveSpeed = 4, sight = 16): UnitTypeDef => ({
	id,
	name: id,
	kind: 'unit',
	radius: 0.5,
	stats: { health: 1000, mana: 500, attackDamage: 20, attackSpeed: 1, attackRange: 0.6, moveSpeed },
	sight,
	attacks: [{ damagePoint: 0.3, acquisitionRange: 0 }],
	abilities
})

const hit = (amount: number) => ({ type: 'damage' as const, amount, damageType: 'true' as const })

const abilities: AbilityDef[] = [
	// Vixen's Glimmer Orb: one orb, out and back
	{
		id: 'orb',
		name: 'Glimmer Orb',
		target: 'point',
		range: 10,
		effects: [{ type: 'missile', speed: 15, distance: 10, radius: 0.6, returns: true, hitsOnReturn: true, effects: [hit(40)] }]
	},
	// Eyebeast's Split Bolt: a bolt that splits at its end, the two halves an effect of their own
	{
		id: 'fission',
		name: 'Split Bolt',
		target: 'point',
		range: 10,
		effects: [
			{
				type: 'missile',
				speed: 20,
				distance: 6,
				radius: 0.5,
				effects: [hit(80)],
				split: [{ type: 'missile', look: 'halves', count: 2, spread: Math.PI, speed: 15, distance: 5, radius: 0.5, effects: [hit(80)] }]
			}
		]
	},
	// Flame Strike: a pillar falls after a moment, then the ground burns for a while
	{
		id: 'flamestrike',
		name: 'Flame Strike',
		target: 'point',
		range: 10,
		effects: [
			{
				type: 'after',
				delay: 1,
				effects: [
					{ ...hit(100), radius: 2.5 },
					{ type: 'zone', duration: 2, radius: 2.5, effects: [{ ...hit(10), radius: 2.5 }] }
				]
			}
		]
	},
	// a wall of fire laid the way it was aimed: a zone of a shape
	{
		id: 'firewall',
		name: 'Wall of Fire',
		target: 'point',
		range: 12,
		effects: [{ type: 'zone', duration: 2, shape: 'rect', length: 6, width: 0.5, effects: [{ ...hit(10), shape: 'rect', length: 6, width: 0.5 }] }]
	},
	// Jailer's Ironhook: a hook that pulls who it catches
	{
		id: 'hook',
		name: 'Ironhook',
		target: 'point',
		range: 10,
		effects: [{ type: 'missile', speed: 20, distance: 10, radius: 0.5, effects: [{ type: 'pull', seconds: 0.5 }] }]
	},
	// a chain: the hit waits for the missile's (`when`), as a game may write it
	{
		id: 'chained',
		name: 'Chained',
		target: 'point',
		range: 10,
		effects: [
			{ type: 'missile', speed: 20, distance: 10, radius: 0.5 },
			{ ...hit(30), when: 'hit' }
		]
	},
	// a meteor wound up for a second: its shape on the ground for everyone until it falls, or is called off (B46)
	{
		id: 'meteor',
		name: 'Meteor',
		target: 'point',
		range: 10,
		castTime: 1,
		effects: [{ ...hit(100), radius: 2 }]
	}
]

const game: Rules = {
	id: 'screen',
	name: 'The screen for abilities',
	units: [
		unit(
			'hero',
			abilities.map((ability) => ability.id)
		),
		unit('dummy', [], 0),
		unit('scout', [], 0, 4)
	],
	abilities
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

const ability = (id: string) => abilities.find((each) => each.id === id)!

describe('which effect of an ability something is', () => {
	it('counts every effect first to last, each before those it holds: the missile, its hit, its split', () => {
		const fission = ability('fission')
		const bolt = fission.effects[0]
		expect(effectIndex(fission, bolt)).toBe(0)
		expect(effectAt(fission, 0)).toBe(bolt)
		expect(effectAt(fission, 1)?.type).toBe('damage')
		expect(effectAt(fission, 2)).toMatchObject({ type: 'missile', look: 'halves' })
		expect(effectAt(fission, 3)?.type).toBe('damage')
		expect(effectAt(fission, 4)).toBeUndefined()
		const flame = ability('flamestrike')
		expect([0, 1, 2, 3].map((index) => effectAt(flame, index)?.type)).toEqual(['after', 'damage', 'zone', 'damage'])
		// one made up in code is in none
		expect(effectIndex(flame, { type: 'damage', amount: 1 })).toBeUndefined()
	})

	it("the missile and its strike are told theirs: Vixen's orb out and back is one, Eyebeast's halves another", async () => {
		const world = await made()
		const caster = world.spawn('hero', PLAYER, { x: 10, z: 30 })
		const dummy = world.spawn('dummy', ENEMY, { x: 14, z: 30 })
		const session = new LocalSession(world, PLAYER)
		world.step()
		session.snapshot()
		cast(world, caster, 'orb', { x: 20, z: 30 })
		run(world, 0.2, () => world.missiles.length > 0)
		expect(session.snapshot().missiles.map((missile) => missile.effect)).toEqual([0])
		run(world, 0.6, () => dummy.health < dummy.maxHealth)
		const strikes = session.snapshot().events.filter((event) => event.type === 'strike' && event.ability === 'orb')
		expect(strikes).toEqual([expect.objectContaining({ effect: 0, target: dummy.id })])
		// on the way back it is still the orb
		run(world, 1, () => world.missiles[0]?.returning === true)
		expect(session.snapshot().missiles.map((missile) => [missile.effect, missile.returning])).toEqual([[0, true]])

		cast(world, caster, 'fission', { x: 10, z: 40 })
		run(world, 1, () => world.missiles.filter((missile) => missile.ability === 'fission').length === 2)
		expect(
			session
				.snapshot()
				.missiles.filter((missile) => missile.ability === 'fission')
				.map((missile) => missile.effect)
		).toEqual([2, 2])
	})

	it('one a chain made (`when`) is told as the one written', async () => {
		const world = await made()
		const caster = world.spawn('hero', PLAYER, { x: 10, z: 30 })
		const dummy = world.spawn('dummy', ENEMY, { x: 14, z: 30 })
		const session = new LocalSession(world, PLAYER)
		world.step()
		session.snapshot()
		cast(world, caster, 'chained', { x: 20, z: 30 })
		run(world, 0.2, () => world.missiles.length > 0)
		expect(session.snapshot().missiles.map((missile) => missile.effect)).toEqual([0])
		run(world, 0.6, () => dummy.health < dummy.maxHealth)
		expect(session.snapshot().events.find((event) => event.type === 'strike')).toMatchObject({ effect: 0 })
	})
})

describe('the areas on the ground (`Snapshot.areas`)', () => {
	const areas = (snapshot: Snapshot) => snapshot.areas ?? []

	it('Flame Strike: the fall told until it goes off, then the burning ground for its life, to its side and to who sees it', async () => {
		const world = await made()
		const caster = world.spawn('hero', PLAYER, { x: 10, z: 30 })
		// one of the enemy's that sees the spot, and one far off that does not
		world.spawn('dummy', ENEMY, { x: 18, z: 30 })
		const ours = new LocalSession(world, PLAYER)
		const theirs = new LocalSession(world, ENEMY)
		world.step()
		ours.snapshot()
		theirs.snapshot()
		cast(world, caster, 'flamestrike', { x: 16, z: 30 })
		run(world, 0.5, () => world.delayed.length > 0)
		const falling = areas(ours.snapshot())
		expect(falling).toEqual([
			expect.objectContaining({
				kind: 'delayed',
				ability: 'flamestrike',
				effect: 0,
				source: caster.id,
				shape: 'circle',
				x: 16,
				z: 30,
				radius: 2.5,
				ours: true
			})
		])
		expect(falling[0].left).toBeGreaterThan(0.4)
		expect(falling[0].left).toBeLessThanOrEqual(1)
		expect(areas(theirs.snapshot())).toEqual([expect.objectContaining({ kind: 'delayed', x: 16, z: 30 })])
		expect(areas(theirs.snapshot())[0].ours).toBeUndefined()

		run(world, 1.5, () => world.zones.length > 0)
		const burning = areas(ours.snapshot())
		expect(burning).toEqual([expect.objectContaining({ kind: 'zone', id: world.zones[0].id, effect: 2, shape: 'circle', radius: 2.5 })])
		const left = burning[0].left
		run(world, 0.5)
		expect(areas(ours.snapshot())[0].left).toBeCloseTo(left - 0.5, 1)
		run(world, 2, () => world.zones.length === 0)
		expect(ours.snapshot().areas).toBeUndefined()
	})

	it('a wall of fire: a zone of a shape is told its shape, sizes and the way it faces', async () => {
		const world = await made()
		const caster = world.spawn('hero', PLAYER, { x: 10, z: 30 })
		const session = new LocalSession(world, PLAYER)
		world.step()
		cast(world, caster, 'firewall', { x: 16, z: 30 })
		run(world, 0.5, () => world.zones.length > 0)
		const [wall] = areas(session.snapshot())
		expect(wall).toMatchObject({ kind: 'zone', shape: 'rect', x: 16, z: 30, length: 6, width: 0.5, effect: 0 })
		// aimed along +x
		expect(wall.heading).toBeCloseTo(Math.PI / 2, 2)
	})

	it('one where the player does not see is not told them', async () => {
		const world = await made()
		const caster = world.spawn('hero', PLAYER, { x: 10, z: 30 })
		// the enemy sees only around its scout, far off
		world.spawn('scout', ENEMY, { x: 50, z: 50 })
		const theirs = new LocalSession(world, ENEMY)
		world.step()
		cast(world, caster, 'firewall', { x: 16, z: 30 })
		run(world, 0.5, () => world.zones.length > 0)
		expect(theirs.snapshot().areas).toBeUndefined()
	})
})

describe('a rush told to everyone who sees it', () => {
	it("Jailer's hook: who it pulls is told it is pulled, by which effect, until it arrives", async () => {
		const world = await made()
		const jailer = world.spawn('hero', PLAYER, { x: 10, z: 30 })
		const dummy = world.spawn('hero', ENEMY, { x: 16, z: 30 })
		const theirs = new LocalSession(world, ENEMY)
		world.step()
		cast(world, jailer, 'hook', { x: 20, z: 30 })
		run(world, 1, () => !!dummy.get(dashing))
		const told = theirs.snapshot().entities.find((entity) => entity.id === dummy.id)!.components?.['core.dashing']
		// the pull is the hook's second effect: the missile (0), its pull (1)
		expect(told).toEqual({ ability: 'hook', effect: 1, pulled: true })
		run(world, 2, () => !dummy.get(dashing))
		expect(theirs.snapshot().entities.find((entity) => entity.id === dummy.id)!.components?.['core.dashing']).toBeUndefined()
	})
})

describe('a wind-up called off (B46)', () => {
	const told = (snapshot: Snapshot) => snapshot.events.filter((event) => event.type === 'windup' || event.type === 'castCancelled' || event.type === 'cast')

	it('is told to who sees the caster as it is killed mid wind-up; one that goes off is not, nor one a stun holds up', async () => {
		const world = await made()
		world.registry.buffs.define({ id: 'stunned', name: 'Stunned', stun: true, duration: 1 })
		const caster = world.spawn('hero', PLAYER, { x: 10, z: 30 })
		world.spawn('dummy', ENEMY, { x: 14, z: 30 })
		const ours = new LocalSession(world, PLAYER)
		const theirs = new LocalSession(world, ENEMY)
		world.step()
		ours.snapshot()
		theirs.snapshot()

		// wound up to the end: it goes off, nothing called off
		cast(world, caster, 'meteor', { x: 15, z: 30 })
		run(world, 1.5)
		expect(told(ours.snapshot()).map((event) => event.type)).toEqual(['windup', 'cast'])

		// a stun holds it up (abilities.md, `castTime`): not called off, it goes off a stun later
		cast(world, caster, 'meteor', { x: 15, z: 30 })
		run(world, 0.3)
		caster.addBuff({ id: 'stunned', level: 1, remaining: 1, elapsed: 0, source: 0 })
		run(world, 1.2)
		expect(told(ours.snapshot()).map((event) => event.type)).toEqual(['windup'])
		run(world, 1)
		expect(told(ours.snapshot()).map((event) => event.type)).toEqual(['cast'])

		cast(world, caster, 'meteor', { x: 15, z: 30 })
		run(world, 0.3)
		theirs.snapshot()
		world.kill(caster)
		world.step()
		expect(told(ours.snapshot())).toEqual([expect.objectContaining({ type: 'windup' }), { type: 'castCancelled', id: caster.id, ability: 'meteor' }])
		expect(told(theirs.snapshot())).toEqual([{ type: 'castCancelled', id: caster.id, ability: 'meteor' }])
	})

	it('a fear calls it off, and what is left of it is told anew as it lets go', async () => {
		const world = await made()
		world.registry.buffs.define({ id: 'terrify', name: 'Terrify', harmful: true, duration: 0.5, control: 'fear' })
		const caster = world.spawn('hero', PLAYER, { x: 10, z: 30 })
		const enemy = world.spawn('dummy', ENEMY, { x: 14, z: 30 })
		const ours = new LocalSession(world, PLAYER)
		world.step()
		ours.snapshot()
		cast(world, caster, 'meteor', { x: 15, z: 30 })
		run(world, 0.3)
		caster.addBuff({ id: 'terrify', level: 1, remaining: 0.5, elapsed: 0, source: enemy.id })
		world.step()
		expect(told(ours.snapshot()).map((event) => event.type)).toEqual(['windup', 'castCancelled'])
		run(world, 0.7)
		const again = told(ours.snapshot())
		expect(again).toEqual([expect.objectContaining({ type: 'windup', ability: 'meteor' })])
		const left = (again[0] as Extract<SessionEvent, { type: 'windup' }>).duration
		expect(left).toBeGreaterThan(0.6)
		expect(left).toBeLessThan(0.8)
		run(world, 1)
		expect(told(ours.snapshot()).map((event) => event.type)).toEqual(['cast'])
	})
})

describe('an effect played between two (`toward`)', () => {
	it('a beam from one to another is told with its other end, to who sees either', async () => {
		const world = await made()
		const a = world.spawn('hero', PLAYER, { x: 10, z: 30 })
		const b = world.spawn('dummy', ENEMY, { x: 14, z: 30 })
		const session = new LocalSession(world, PLAYER)
		world.step()
		session.snapshot()
		world.fx('ray', { on: a, toward: b })
		world.fx('tether', { at: { x: 12, z: 30 }, toward: { x: 13, z: 31 } })
		world.step()
		const played = session.snapshot().events.filter((event) => event.type === 'fx')
		expect(played).toEqual([
			expect.objectContaining({ fx: 'ray', on: a.id, toward: b.id }),
			expect.objectContaining({ fx: 'tether', x: 12, z: 30, tx: 13, tz: 31 })
		])
	})
})

describe('the Data panel and the rules', () => {
	it('every effect has its `look`, a name of its look', () => {
		expect(effectFields(game, 'missile').map((field) => field.path)).toContain('look')
		expect(effectFields(game, 'zone').map((field) => field.path)).toContain('look')
	})

	it('comes out the same twice and from a save with a fall waiting, a zone burning and a pull under way', async () => {
		const make = async () => {
			const world = await made()
			const caster = world.spawn('hero', PLAYER, { x: 10, z: 30 })
			const other = world.spawn('hero', PLAYER, { x: 10, z: 40 })
			world.spawn('hero', ENEMY, { x: 16, z: 40 })
			world.step()
			cast(world, caster, 'flamestrike', { x: 16, z: 30 })
			cast(world, other, 'hook', { x: 20, z: 40 })
			run(world, 0.3)
			return world
		}
		const report = await checkDeterminism(make, { ticks: 40, from: 0, rules: game })
		expect(report).toEqual({ twice: null, fromSave: null })
	})
})
