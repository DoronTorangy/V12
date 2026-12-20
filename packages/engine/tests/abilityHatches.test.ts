/**
 * Escape hatch I (E2E-PLAN AB1): what a game's own effect stands on to do what the engine's do. Its effects run and
 * land as the engine's (`runEffects`, `landEffects`, the strike told), go off from somewhere other than the caster
 * (`EffectContext.origin`: Clockmaker's ball) in the caster's name, send missiles it keeps and takes out
 * (`launchMissile`, `removeMissile`: Windblade's gale screen), end a zone early (`endZone`: Lightmage's Light Well), set
 * and cut cooldowns (`setCooldown`, `reduceCooldown`), and keep state of their own on the ability (`AbilityState.data`)
 */
import { afterEach, describe, expect, it } from 'vitest'
import {
	type AbilityDef,
	damaged,
	defineEffect,
	type EffectDef,
	effectOrigin,
	endZone,
	type Entity,
	landEffects,
	launchMissile,
	LocalSession,
	missileRemoved,
	reduceCooldown,
	removeMissile,
	type Rules,
	runEffects,
	setCooldown,
	type System,
	type UnitTypeDef,
	type Vec2,
	type World
} from '@v12-engine/engine'
import { checkDeterminism, run, testWorld } from '@v12-engine/engine/testing'

declare module '@v12-engine/engine' {
	interface EffectTypes {
		/** Clockmaker's: puts the ball down where the ability landed, or moves it there */
		hatchBall: object
		/** Clockmaker's: its `effects` go off from the ball, wherever it is */
		hatchFromBall: { effects?: EffectDef[] }
		/** Clockmaker's Dissonance: its `effects` land around the ball, told as a strike from it */
		hatchAtBall: { effects?: EffectDef[] }
		/** Lightmage's Light Well: a zone, ended early by the second cast */
		hatchSingularity: { effects?: EffectDef[]; onEnd?: EffectDef[] }
		/** Windblade's Gale Screen: a wall that eats the enemy's missiles for a while */
		hatchWindWall: object
		/** A cooldown cut by half of what is left */
		hatchRefund: object
	}
}

const PLAYER = 1
const ENEMY = 2

const unit = (id: string, abilities: string[], extra: Partial<UnitTypeDef> = {}): UnitTypeDef => ({
	id,
	name: id,
	kind: 'unit',
	radius: 0.5,
	stats: { health: 500, mana: 500, attackDamage: 20, attackSpeed: 1, attackRange: 0.6, moveSpeed: 4 },
	sight: 14,
	attacks: [{ damagePoint: 0.3, acquisitionRange: 0 }],
	abilities,
	...extra
})

/** The state of an ability of a unit, kept by the engine: where a game's effect keeps its own (`data`) */
const stateOf = (entity: Entity, ability: string) => entity.abilities.find((known) => known.id === ability)!

/** Clockmaker's ball: a unit of hers, put down by her Q, kept by id on the ability */
const ball = defineEffect({
	type: 'hatchBall',
	run: ({ world, caster, point }) => {
		const state = stateOf(caster, 'command')
		const kept = typeof state.data?.ball === 'number' ? world.get(state.data.ball) : undefined
		if (kept?.alive) return world.place(kept, point)
		state.data = { ball: world.spawn('ball', caster.owner, point).id }
	}
})

const ballOf = (world: World, caster: Entity): Entity | undefined => {
	const id = stateOf(caster, 'command').data?.ball
	return typeof id === 'number' ? world.get(id) : undefined
}

const fromBall = defineEffect({
	type: 'hatchFromBall',
	run: (context, effect) => {
		const at = ballOf(context.world, context.caster)
		if (at) runEffects({ ...context, origin: at }, effect.effects)
	}
})

const atBall = defineEffect({
	type: 'hatchAtBall',
	run: (context, effect) => {
		const at = ballOf(context.world, context.caster)
		if (at) landEffects({ ...context, origin: at, point: { x: at.pos.x, z: at.pos.z } }, effect.effects)
	}
})

/** Lightmage's E: first cast puts the zone down and keeps it; the second, while it is there, ends it at once */
const singularity = defineEffect({
	type: 'hatchSingularity',
	run: (context, effect) => {
		const { world, caster, ability, level, point } = context
		const state = stateOf(caster, ability.id)
		const kept = world.zones.find((zone) => zone.id === state.data?.zone)
		if (kept) {
			endZone(world, kept)
			delete state.data
			// the cooldown starts once it went off
			setCooldown(caster, ability.id, 10)
			return
		}
		runEffects(context, [{ type: 'zone', duration: 5, radius: 2, effects: effect.effects, onEnd: effect.onEnd }])
		const made = world.zones[world.zones.length - 1]
		state.data = { zone: made.id }
		// ready at once for the second cast
		setCooldown(caster, ability.id, 0)
		void level
		void point
	}
})

/** Windblade's wall: a component would hold it in a game; a list of its own is enough here */
interface Wall {
	x: number
	z: number
	owner: number
	left: number
}
const walls = new WeakMap<World, Wall[]>()
const windWall = defineEffect({
	type: 'hatchWindWall',
	run: ({ world, caster, point }) => {
		const list = walls.get(world) ?? []
		walls.set(world, list)
		list.push({ x: point.x, z: point.z, owner: caster.owner, left: 4 })
	}
})
/** Every tick, after missiles moved: what of the enemy's is inside a wall is gone */
const windWalls: System = {
	name: 'hatchWindWalls',
	after: ['abilities'],
	phase: 'resolve',
	update(world, dt) {
		const list = walls.get(world)
		if (!list?.length) return
		for (const wall of list) {
			wall.left -= dt
			for (const missile of [...world.missiles]) {
				if (!world.areEnemies(wall.owner, missile.owner)) continue
				if (Math.abs(missile.x - wall.x) <= 0.5 && Math.abs(missile.z - wall.z) <= 3) removeMissile(world, missile)
			}
		}
		walls.set(
			world,
			list.filter((wall) => wall.left > 0)
		)
	}
}

const refund = defineEffect({
	type: 'hatchRefund',
	run: ({ caster, ability }) => void reduceCooldown(caster, ability.id, { share: 0.5 })
})

const bolt = { type: 'missile', speed: 20, distance: 12, radius: 0.6, pierce: false } as const

const abilities: AbilityDef[] = [
	// Clockmaker: Command: Attack moves the ball, hurting what it passes; Dissonance goes off around the ball
	{
		id: 'command',
		name: 'Command: Attack',
		target: 'point',
		range: 20,
		effects: [
			{ type: 'hatchFromBall', effects: [{ ...bolt, toPoint: true, pierce: true, effects: [{ type: 'damage', amount: 60, damageType: 'true' }] }] },
			{ type: 'hatchBall' }
		]
	},
	{
		id: 'dissonance',
		name: 'Dissonance',
		target: 'none',
		effects: [{ type: 'hatchAtBall', effects: [{ type: 'damage', amount: 70, radius: 2.5, damageType: 'true' }] }]
	},
	// Lightmage: Light Well, cast again to set it off
	{
		id: 'singularity',
		name: 'Light Well',
		target: 'point',
		range: 20,
		cooldown: 10,
		effects: [{ type: 'hatchSingularity', effects: [], onEnd: [{ type: 'damage', amount: 90, radius: 2, damageType: 'true' }] }]
	},
	// the enemy's bolt, and Windblade's wall
	{ id: 'bolt', name: 'Bolt', target: 'direction', range: 12, effects: [{ ...bolt, effects: [{ type: 'damage', amount: 50, damageType: 'true' }] }] },
	{ id: 'wall', name: 'Gale Screen', target: 'point', range: 20, effects: [{ type: 'hatchWindWall' }] },
	{ id: 'refund', name: 'Refund', target: 'none', cooldown: 8, effects: [{ type: 'hatchRefund' }] }
]

const game: Rules = {
	id: 'hatches',
	name: 'Hatches',
	units: [
		unit('mage', ['command', 'dissonance', 'singularity', 'wall', 'refund']),
		unit('caster', ['bolt']),
		unit('dummy', []),
		unit('ball', [], {
			stats: { health: 1, mana: 0, attackDamage: 0, attackSpeed: 1, attackRange: 0, moveSpeed: 0 },
			attacks: [],
			invulnerable: true
		})
	],
	abilities,
	effects: [ball, fromBall, atBall, singularity, windWall, refund],
	systems: [windWalls]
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

const cast = (world: World, caster: Entity, ability: string, point?: Vec2) =>
	world.issue({ type: 'cast', player: caster.owner, entities: [caster.id], ability, point: point ?? { x: caster.pos.x, z: caster.pos.z } })

describe("Clockmaker's ball: effects from an origin, in the caster's name", () => {
	it('sends the missile off from the ball, hurts what it passes as hers, and the next cast moves the ball', async () => {
		const world = await made()
		const clockmaker = world.spawn('mage', PLAYER, { x: 10, z: 30 })
		const dummy = world.spawn('dummy', ENEMY, { x: 24, z: 30 })
		world.step()
		// the first cast only puts the ball down: there is none to go off from yet
		cast(world, clockmaker, 'command', { x: 20, z: 30 })
		run(world, 0.2, () => !!ballOf(world, clockmaker))
		const orb = ballOf(world, clockmaker)!
		expect(orb.pos).toMatchObject({ x: 20, z: 30 })
		expect(world.missiles).toHaveLength(0)

		const blows: { source?: number; target: number }[] = []
		world.events.on(damaged, ({ source, target }) => void blows.push({ source: source?.id, target: target.id }))
		cast(world, clockmaker, 'command', { x: 28, z: 30 })
		run(world, 0.2, () => world.missiles.length > 0)
		// off from the ball, not from her
		const [missile] = world.missiles
		expect(Math.abs(missile.x - 20)).toBeLessThan(1)
		expect(missile.source).toBe(clockmaker.id)
		run(world, 1)
		expect(dummy.maxHealth - dummy.health).toBe(60)
		expect(blows).toEqual([{ source: clockmaker.id, target: dummy.id }])
		expect(ballOf(world, clockmaker)!.pos).toMatchObject({ x: 28, z: 30 })
	})

	it('Dissonance lands around the ball, not her, and every screen is told it struck from the ball', async () => {
		const world = await made()
		const clockmaker = world.spawn('mage', PLAYER, { x: 10, z: 30 })
		const near = world.spawn('dummy', ENEMY, { x: 21, z: 30 })
		const byHer = world.spawn('dummy', ENEMY, { x: 11.5, z: 30 })
		const session = new LocalSession(world, PLAYER)
		world.step()
		cast(world, clockmaker, 'command', { x: 20, z: 30 })
		run(world, 0.2, () => !!ballOf(world, clockmaker))
		session.snapshot()
		cast(world, clockmaker, 'dissonance')
		run(world, 0.2, () => near.health < near.maxHealth)
		expect(near.maxHealth - near.health).toBe(70)
		expect(byHer.health).toBe(byHer.maxHealth)
		// the ball is not hurt by its own wave, as the caster is not by hers
		const orb = ballOf(world, clockmaker)!
		expect(effectOrigin({ caster: clockmaker, origin: orb })).toBe(orb.pos)
		const strike = session.snapshot().events.find((event) => event.type === 'strike' && event.ability === 'dissonance')
		expect(strike).toMatchObject({ type: 'strike', id: clockmaker.id, x: 20, z: 30, radius: 2.5, from: { x: 20, z: 30 } })
	})
})

describe("Lightmage's Light Well: a zone kept on the ability and ended early", () => {
	it('the second cast sets it off at once, its cooldown starting then', async () => {
		const world = await made()
		const lightmage = world.spawn('mage', PLAYER, { x: 10, z: 30 })
		const dummy = world.spawn('dummy', ENEMY, { x: 16, z: 30 })
		const session = new LocalSession(world, PLAYER)
		world.step()
		cast(world, lightmage, 'singularity', { x: 16, z: 30 })
		run(world, 0.3, () => world.zones.length > 0)
		const state = stateOf(lightmage, 'singularity')
		expect(state.data).toEqual({ zone: world.zones[0].id })
		expect(state.cooldown).toBe(0)
		// what the button shows: the game's own state, told to its owner
		const told = session
			.snapshot()
			.entities.find((entity) => entity.id === lightmage.id)!
			.own!.abilities!.find((known) => known.id === 'singularity')!
		expect(told.data).toEqual({ zone: world.zones[0].id })
		run(world, 1)
		expect(dummy.health).toBe(dummy.maxHealth)

		cast(world, lightmage, 'singularity', { x: 16, z: 30 })
		run(world, 0.3, () => dummy.health < dummy.maxHealth)
		expect(world.zones).toHaveLength(0)
		expect(dummy.maxHealth - dummy.health).toBe(90)
		expect(state.data).toBeUndefined()
		expect(state.cooldown).toBeGreaterThan(9.5)
		// a zone no longer there cannot be ended twice
		expect(endZone(world, { id: -1 } as never)).toBe(false)
	})

	it('comes out the same twice and from a save while the zone is down and kept on the ability', async () => {
		const make = async () => {
			const world = await made()
			const lightmage = world.spawn('mage', PLAYER, { x: 10, z: 30 })
			world.spawn('dummy', ENEMY, { x: 16, z: 30 })
			world.step()
			cast(world, lightmage, 'singularity', { x: 16, z: 30 })
			run(world, 0.5)
			cast(world, lightmage, 'singularity', { x: 16, z: 30 })
			return world
		}
		const report = await checkDeterminism(make, { ticks: 40, from: 0, rules: game })
		expect(report).toEqual({ twice: null, fromSave: null })
	})
})

describe("Windblade's Gale Screen: a game's system takes missiles out", () => {
	it('an enemy bolt that reaches the wall is gone, told, and hurts nobody; one of his own passes', async () => {
		const world = await made()
		const windblade = world.spawn('mage', PLAYER, { x: 10, z: 30 })
		const enemy = world.spawn('caster', ENEMY, { x: 20, z: 30 })
		world.step()
		cast(world, windblade, 'wall', { x: 15, z: 30 })
		run(world, 0.2)
		const removed: number[] = []
		world.events.on(missileRemoved, (missile) => void removed.push(missile.id))
		cast(world, enemy, 'bolt', { x: 10, z: 30 })
		run(world, 0.2, () => world.missiles.length > 0)
		const id = world.missiles[0].id
		run(world, 1)
		expect(removed).toEqual([id])
		expect(windblade.health).toBe(windblade.maxHealth)
		expect(removeMissile(world, { id } as never)).toBe(false)
	})

	it('one taken out with its end lands its onEnd where it is', async () => {
		const world = await made()
		const mage = world.spawn('mage', PLAYER, { x: 10, z: 30 })
		const dummy = world.spawn('dummy', ENEMY, { x: 14, z: 31.5 })
		world.step()
		const [missile] = launchMissile(
			{ world, caster: mage, ability: world.registry.ability('bolt'), level: 1, point: { x: 30, z: 30 } },
			{ type: 'missile', speed: 10, distance: 20, radius: 0.3, onEnd: [{ type: 'damage', amount: 40, radius: 2, damageType: 'true' }] }
		)
		run(world, 0.4)
		expect(dummy.health).toBe(dummy.maxHealth)
		expect(removeMissile(world, missile, { end: true })).toBe(true)
		expect(world.missiles).toHaveLength(0)
		expect(dummy.maxHealth - dummy.health).toBe(40)
	})
})

describe('cooldowns set and cut in code', () => {
	it('reduceCooldown takes a share of what is left, setCooldown sets it, neither below 0', async () => {
		const world = await made()
		const mage = world.spawn('mage', PLAYER, { x: 10, z: 30 })
		world.step()
		cast(world, mage, 'refund')
		run(world, 0.1, () => stateOf(mage, 'refund').cooldown > 0)
		// the cooldown starts before the effects run: the refund halves it at once
		expect(stateOf(mage, 'refund').cooldown).toBeCloseTo(4, 1)
		expect(reduceCooldown(mage, 'refund', 10)).toBe(true)
		expect(stateOf(mage, 'refund').cooldown).toBe(0)
		expect(setCooldown(mage, 'refund', 3)).toBe(true)
		expect(stateOf(mage, 'refund').cooldown).toBe(3)
		expect(setCooldown(mage, 'nothing', 3)).toBe(false)
	})
})
