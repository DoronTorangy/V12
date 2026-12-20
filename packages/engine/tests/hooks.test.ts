import { damaged, messageSent } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { canAttack, createWorld, defineHook, type EffectDef, type Rules, hasBuff, LocalSession, removeBuff } from '@v12-engine/engine'
import { acquireTarget } from '#engine/systems/combat'
import { fixtureGame, flatTerrain, run, testWorld } from '@v12-engine/engine/testing'

const NEUTRAL = 0
const PLAYER = 1
const ENEMY = 2

const messages = (world: Awaited<ReturnType<typeof testWorld>>) => {
	const said: string[] = []
	world.events.on(messageSent, (m) => said.push(m.message.key))
	return said
}

const players = [
	{ id: NEUTRAL, name: 'Neutral', team: 0, color: [1, 1, 0] as [number, number, number], neutral: true },
	{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] as [number, number, number], resources: {} },
	{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] as [number, number, number], resources: {} }
]

/** The fixture, with a training dummy that cannot die */
const fixture = fixtureGame()
const game: Rules = {
	...fixture,
	units: [...fixture.units, { id: 'dummy', name: 'Dummy', kind: 'unit', radius: 0.5, stats: { health: 1000 }, sight: 2, undying: true }]
}

/** The fixture with something changed, the way a mod would change it */
const worldOf = (changes: Partial<Rules>) => createWorld({ terrain: flatTerrain(), rules: { ...game, ...changes }, players, seed: 7 })

describe('hooks', () => {
	it('lets damage be changed or called off before it is dealt', async () => {
		const world = await testWorld(game)
		const soldier = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		world.hooks.add(defineHook({ hook: 'beforeDamage', id: 'double', run: (_, event) => void (event.amount *= 2) }))
		world.damage(soldier, 50, undefined, { damageType: 'true' })
		expect(soldier.maxHealth - soldier.health).toBe(100)

		world.hooks.add(defineHook({ hook: 'beforeDamage', id: 'shield', priority: 10, run: (_, event) => void (event.cancelled = true) }))
		world.damage(soldier, 50, undefined, { damageType: 'true' })
		expect(soldier.maxHealth - soldier.health).toBe(100)
	})

	it('runs handlers by priority, and puts one in the place of another with the same id', async () => {
		const world = await testWorld(game)
		const seen: string[] = []
		world.hooks.add(defineHook({ hook: 'spawn', id: 'b', run: () => void seen.push('b') }))
		world.hooks.add(defineHook({ hook: 'spawn', id: 'a', priority: -1, run: () => void seen.push('a') }))
		world.hooks.add(defineHook({ hook: 'spawn', id: 'b', run: () => void seen.push('b again') }))
		world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		expect(seen).toEqual(['a', 'b again'])
		expect(world.hooks.handlers('spawn')).toEqual(['a', 'b'])
	})

	it('can keep something alive, the way the undying are', async () => {
		const world = await testWorld(game)
		const dummy = world.spawn('dummy', PLAYER, { x: 10, z: 10 })
		world.damage(dummy, 1e6, undefined, { damageType: 'true' })
		expect(dummy.alive).toBe(true)
		expect(dummy.health).toBe(1)
		// removed by the rules rather than worn down: it goes
		world.kill(dummy)
		expect(dummy.alive).toBe(false)
	})

	it('lets a module do without a rule of the engine, or put its own in its place', async () => {
		const kill = async (world: Awaited<ReturnType<typeof worldOf>>) => {
			const hero = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
			const creep = world.spawn('creep', ENEMY, { x: 12, z: 10 })
			world.kill(creep, hero)
			return world.player(PLAYER)
		}
		expect((await kill(await worldOf({}))).resources.gold).toBeGreaterThan(0)
		expect((await kill(await worldOf({ withoutHooks: ['bounty'] }))).resources.gold).toBe(0)

		// a kill pays lumber instead, as a mode of its own might have it
		const lumber = defineHook({
			hook: 'death',
			id: 'bounty',
			run(world, { entity, killer }) {
				if (killer && world.areEnemies(killer.owner, entity.owner)) world.player(killer.owner).resources.lumber += 5
			}
		})
		const player = await kill(await worldOf({ hooks: [lumber] }))
		expect(player.resources.gold).toBe(0)
		expect(player.resources.lumber).toBe(5)
	})

	it('can refuse an order', async () => {
		const world = await worldOf({
			hooks: [defineHook({ hook: 'beforeOrder', id: 'noMoving', run: (_, event) => void (event.rejected = event.order.type === 'move') })]
		})
		const soldier = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		world.issue({ type: 'order', player: PLAYER, entities: [soldier.id], order: { type: 'move', point: { x: 30, z: 10 } } })
		run(world, 1)
		expect(soldier.pos.x).toBeCloseTo(10, 0)
	})

	it('can refuse a cast that goes off at once, cast on the spot, towards somewhere or kept up (B39)', async () => {
		const slap: EffectDef = { type: 'damage', amount: 10, radius: 3, damageType: 'true' }
		const world = await worldOf({
			units: [
				...game.units,
				{
					id: 'caster',
					name: 'Caster',
					kind: 'unit',
					radius: 0.5,
					stats: { health: 100, mana: 100, moveSpeed: 3 },
					sight: 8,
					abilities: ['nova', 'wave', 'storm']
				}
			],
			abilities: [
				...(game.abilities ?? []),
				{ id: 'nova', name: 'Nova', target: 'none', effects: [slap] },
				{ id: 'wave', name: 'Wave', target: 'direction', range: 6, effects: [{ ...slap, radius: 6 }] },
				{ id: 'storm', name: 'Storm', target: 'none', effects: [], channel: { duration: 1, effects: [slap] } }
			],
			hooks: [defineHook({ hook: 'beforeOrder', id: 'noCasts', run: (_, event) => void (event.rejected = event.order.type === 'cast') })]
		})
		const caster = world.spawn('caster', PLAYER, { x: 10, z: 10 })
		const dummy = world.spawn('dummy', ENEMY, { x: 11, z: 10 })
		world.step()
		for (const ability of ['nova', 'wave', 'storm']) {
			world.issue({ type: 'cast', player: PLAYER, entities: [caster.id], ability, point: { x: 12, z: 10 } })
			run(world, 1.5)
			expect(dummy.health, ability).toBe(dummy.maxHealth)
			expect(caster.abilities.find((state) => state.id === ability)!.cooldown, ability).toBe(0)
		}
		// without the handler, the same casts go off
		world.hooks.remove('beforeOrder', 'noCasts')
		world.issue({ type: 'cast', player: PLAYER, entities: [caster.id], ability: 'nova' })
		run(world, 0.1)
		expect(dummy.health).toBe(dummy.maxHealth - 10)
	})

	it('tells what died, and what left the world for good', async () => {
		const seen: string[] = []
		const world = await worldOf({
			hooks: [
				defineHook({ hook: 'death', id: 'log', run: (_, { entity }) => void seen.push(`death ${entity.def.id} alive=${entity.alive}`) }),
				defineHook({ hook: 'afterDeath', id: 'log', run: (_, { entity }) => void seen.push(`afterDeath ${entity.def.id} alive=${entity.alive}`) }),
				defineHook({ hook: 'remove', id: 'log', run: (_, entity) => void seen.push(`remove ${entity.def.id}`) })
			]
		})
		const soldier = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		world.kill(soldier)
		run(world, 0.1)
		expect(seen).toEqual(['death soldier alive=true', 'afterDeath soldier alive=false', 'remove soldier'])
	})
})

describe('events', () => {
	it('are told once the tick is over', async () => {
		const world = await testWorld(game)
		const soldier = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		const told: number[] = []
		world.events.on(damaged, () => told.push(world.tick))
		// outside of a tick: at once
		world.damage(soldier, 10)
		expect(told).toEqual([0])
		// during one: once it is over, when the clock has moved on
		world.addSystem({ name: 'hurt', update: (w) => w.damage(soldier, 10) })
		world.step()
		expect(told).toEqual([0, 1])
	})
})

describe('more hooks', () => {
	it('lets a unit size up its targets its own way', async () => {
		const world = await testWorld(game)
		const tower = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		const near = world.spawn('soldier', ENEMY, { x: 12, z: 10 })
		const far = world.spawn('soldier', ENEMY, { x: 15, z: 10 })
		run(world, 0.1)
		expect(acquireTarget(world, tower)).toBe(near)
		// as a tower might: whatever is furthest along, here simply the furthest away
		world.hooks.add(defineHook({ hook: 'targetScore', id: 'furthest', run: (_, event) => void (event.score = event.distance) }))
		expect(acquireTarget(world, tower)).toBe(far)
		// and one it will not go for at all
		world.hooks.add(
			defineHook({ hook: 'targetScore', id: 'spare', priority: 1, run: (_, event) => void (event.target === far && (event.score = -Infinity)) })
		)
		expect(acquireTarget(world, tower)).toBe(near)
	})

	it('sizes up targets by searching again, without losing its own place', async () => {
		const world = await testWorld(game)
		const tower = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		const near = world.spawn('soldier', ENEMY, { x: 12, z: 10 })
		const far = world.spawn('soldier', ENEMY, { x: 15, z: 10 })
		// far from the others: what a search around it finds is nothing of the tower's
		const lookout = world.spawn('soldier', ENEMY, { x: 50, z: 50 })
		run(world, 0.1)
		const scored: number[] = []
		world.hooks.add(
			defineHook({
				hook: 'targetScore',
				id: 'furthestWhileLooking',
				run: (w, event) => {
					if (event.attacker !== tower) return
					scored.push(event.target.id)
					// a search of its own in the middle of the tower's, as a hook asking "who would that one go for" does
					acquireTarget(w, lookout, 0.1)
					event.score = event.distance
				}
			})
		)
		expect(acquireTarget(world, tower)).toBe(far)
		expect(scored.sort()).toEqual([near.id, far.id].sort())
	})

	it('says who may attack whom by asking again, without losing who it was asked of', async () => {
		const world = await testWorld(game)
		const soldier = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		const archer = world.spawn('archer', ENEMY, { x: 12, z: 10 })
		const seen: string[] = []
		world.hooks.add(
			defineHook({
				hook: 'canAttack',
				id: 'onlyWhoFightsBack',
				priority: 1,
				// the soldier fights only what could fight it back: asked the other way round, in the middle of being asked
				run: (w, event) => void (event.attacker === soldier && (event.cancelled ||= !(canAttack(w, event.target, event.attacker))))
			})
		)
		world.hooks.add(
			defineHook({
				hook: 'canAttack',
				id: 'lookOn',
				priority: 2,
				run: (_, event) => void seen.push(`${event.attacker.def.id}>${event.target.def.id}`)
			})
		)
		expect(canAttack(world, soldier, archer)).toBe(true)
		// the handler after the one that asked again is told of the soldier and the archer, in that order
		expect(seen).toEqual(['archer>soldier', 'soldier>archer'])
	})

	it('decides where structures may go, for the rules and the preview of the player alike', async () => {
		const world = await worldOf({
			hooks: [
				defineHook({
					hook: 'canPlace',
					id: 'keepTheRoadFree',
					run(_, event) {
						if (event.site.x < 24) event.cancel('Keep the road free')
					}
				})
			]
		})
		const said = messages(world)
		const worker = world.spawn('worker', PLAYER, { x: 20, z: 20 })
		world.player(PLAYER).resources.gold = 1000
		world.player(PLAYER).resources.lumber = 1000
		const session = new LocalSession(world, PLAYER)
		run(world, 0.2)
		expect(session.canPlace('supply', { x: 20, z: 20 })).toBe(false)
		expect(session.canPlace('supply', { x: 25, z: 20 })).toBe(true)

		world.issue({ type: 'order', player: PLAYER, entities: [worker.id], order: { type: 'build', unitType: 'supply', point: { x: 18, z: 20 } } })
		run(world, 3)
		expect(said).toContain('Keep the road free')
		expect([...world.index.ownedBy(PLAYER)].some((entity) => entity.def.id === 'supply')).toBe(false)
	})

	it('lets a cast be called off, or cost and wait differently', async () => {
		const world = await testWorld(game)
		const said = messages(world)
		const soldier = world.spawn('soldier', PLAYER, { x: 20, z: 20 })
		const cast: string[] = []
		world.hooks.add(defineHook({ hook: 'afterCast', id: 'log', run: (_, { ability }) => void cast.push(ability.id) }))
		world.hooks.add(defineHook({ hook: 'beforeCast', id: 'quick', run: (_, event) => void (event.cooldown = 3) }))
		world.step()
		world.issue({ type: 'cast', player: PLAYER, entities: [soldier.id], ability: 'guard' })
		run(world, 0.2)
		expect(hasBuff(soldier, 'guarded')).toBe(true)
		expect(soldier.abilities[0].cooldown).toBeLessThanOrEqual(3)
		expect(cast).toEqual(['guard'])

		world.hooks.add(defineHook({ hook: 'beforeCast', id: 'quiet', run: (_, event) => Object.assign(event, { cancelled: true, reason: 'Not here' }) }))
		run(world, 3)
		removeBuff(world, soldier, 'guarded')
		world.issue({ type: 'cast', player: PLAYER, entities: [soldier.id], ability: 'guard' })
		run(world, 0.2)
		expect(hasBuff(soldier, 'guarded')).toBe(false)
		expect(said).toContain('Not here')
		expect(cast).toEqual(['guard'])
	})

	it('lets buffs be refused or changed, and tells when they come off', async () => {
		const world = await testWorld(game)
		const soldier = world.spawn('soldier', PLAYER, { x: 20, z: 20 })
		const ended: string[] = []
		world.hooks.add(
			defineHook({ hook: 'buffEnd', id: 'log', run: (_, { buff, expired }) => void ended.push(`${buff.id} ${expired ? 'ran out' : 'taken off'}`) })
		)
		world.hooks.add(defineHook({ hook: 'beforeBuff', id: 'brief', run: (_, event) => void (event.duration /= 2) }))
		world.step()
		world.issue({ type: 'cast', player: PLAYER, entities: [soldier.id], ability: 'guard' })
		run(world, 0.2)
		expect(soldier.buffs[0].remaining).toBeLessThanOrEqual(5)
		run(world, 6)
		expect(ended).toEqual(['guarded ran out'])

		world.hooks.add(defineHook({ hook: 'beforeBuff', id: 'immune', run: (_, event) => void (event.cancelled = event.buff.id === 'guarded') }))
		soldier.abilities[0].cooldown = 0
		world.issue({ type: 'cast', player: PLAYER, entities: [soldier.id], ability: 'guard' })
		run(world, 0.2)
		expect(hasBuff(soldier, 'guarded')).toBe(false)
	})

	it('lets production cost and take something else, and gives back what was paid', async () => {
		const world = await worldOf({
			hooks: [
				defineHook({
					hook: 'beforeProduce',
					id: 'dear',
					run(_, event) {
						event.cost = { gold: event.cost.gold * 2 }
						event.time = 2
					}
				})
			]
		})
		const barracks = world.spawn('barracks', PLAYER, { x: 20, z: 20 })
		const player = world.player(PLAYER)
		player.resources.gold = 1000
		world.spawn('supply', PLAYER, { x: 30, z: 30 })
		run(world, 0.1)
		world.issue({ type: 'train', player: PLAYER, building: barracks.id, unitType: 'soldier' })
		run(world, 0.1)
		expect(player.resources.gold).toBe(1000 - 100 * 2)
		run(world, 2)
		expect([...world.index.ownedBy(PLAYER)].some((entity) => entity.def.id === 'soldier')).toBe(true)

		world.issue({ type: 'train', player: PLAYER, building: barracks.id, unitType: 'soldier' })
		run(world, 0.1)
		world.issue({ type: 'cancelTrain', player: PLAYER, building: barracks.id, index: 0 })
		run(world, 0.1)
		expect(player.resources.gold).toBe(1000 - 100 * 2)
	})
})
