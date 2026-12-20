/**
 * One `when` across a chain of effects (E2E-PLAN LB9): an effect that waits for a missile's hit, a pull's arrival, a
 * dash's landing or a missile's or zone's end, said beside it in the list rather than inside it. The nested shapes
 * (`missile.effects`, `pull.effects`, `dash.effects`, `onEnd`) and the chain are one thing as they run (`lowerChain`)
 */
import { afterEach, describe, expect, it } from 'vitest'
import {
	type AbilityDef,
	checkRules,
	dashing,
	defineEffect,
	dist,
	type EffectDef,
	effectFields,
	type Entity,
	type Rules,
	lowerChain,
	type UnitTypeDef,
	type Vec2,
	type World
} from '@v12-engine/engine'
import { checkDeterminism, run, testWorld } from '@v12-engine/engine/testing'

declare module '@v12-engine/engine' {
	interface EffectTypes {
		chainTestNote: object
	}
}

const PLAYER = 1
const ENEMY = 2

const unit = (id: string, abilities: string[]): UnitTypeDef => ({
	id,
	name: id,
	kind: 'unit',
	radius: 0.5,
	stats: { health: 500, mana: 500, attackDamage: 20, attackSpeed: 1, attackRange: 0.6, moveSpeed: 4 },
	sight: 12,
	attacks: [{ damagePoint: 0.3, acquisitionRange: 0 }],
	abilities
})

const notes: Vec2[] = []
const note = defineEffect({ type: 'chainTestNote', run: ({ point }) => void notes.push({ x: point.x, z: point.z }) })

/** pull.test's grab, nested: a missile that stops at the first, pulls it in, hurts it as it arrives, and comes back */
const missile = { type: 'missile', speed: 28, distance: 9, radius: 0.6, pierce: false, returns: true } as const
const nestedGrab: EffectDef[] = [
	{
		...missile,
		effects: [{ type: 'pull', seconds: 0.6, effects: [{ type: 'damage', amount: 100, damageType: 'true' }] }],
		onEnd: [{ type: 'chainTestNote' }]
	}
]
/** The same as a chain */
const chainedGrab: EffectDef[] = [
	missile,
	{ type: 'pull', seconds: 0.6, when: 'hit' },
	{ type: 'damage', amount: 100, damageType: 'true', when: 'arrived' },
	{ type: 'chainTestNote', when: 'end' }
]

const gameOf = (grab: EffectDef[]): Rules => ({
	id: 'chains',
	name: 'Chains',
	units: [unit('golem', ['grab', 'slam', 'hook', 'storm']), unit('runner', [])],
	abilities: [{ id: 'grab', name: 'Grab', target: 'direction', range: 9, effects: grab }, ...abilities],
	effects: [note]
})

/** A leap that, as it lands, throws a hook from where it came down: what the hook hits is pulled in and hurt on arrival */
const slam: EffectDef[] = [
	{ type: 'dash', distance: 4, speed: 20 },
	{ type: 'damage', amount: 30, radius: 2, damageType: 'true', when: 'landed' },
	// off from where it came down, the way the caster faces
	{ type: 'missile', speed: 28, distance: 12, radius: 0.6, pierce: false, when: 'landed' },
	{ type: 'pull', seconds: 0.4, when: 'hit' },
	{ type: 'damage', amount: 50, damageType: 'true', when: 'arrived' },
	{ type: 'chainTestNote', when: 'end' }
]

/** A missile written nested with one more on its hit said beside it: the nested first, then the chain's */
const hook: EffectDef[] = [
	{ type: 'missile', speed: 28, distance: 12, radius: 0.6, pierce: false, effects: [{ type: 'damage', amount: 10, damageType: 'true' }] },
	{ type: 'damage', amount: 5, damageType: 'true', when: 'hit' }
]

/** A zone, and what happens as it ends */
const storm: EffectDef[] = [
	{ type: 'zone', duration: 1, radius: 2, effects: [] },
	{ type: 'damage', amount: 40, radius: 2, damageType: 'true', when: 'end' }
]

const abilities: AbilityDef[] = [
	{ id: 'slam', name: 'Slam', target: 'point', range: 4, effects: slam },
	{ id: 'hook', name: 'Hook', target: 'direction', range: 12, effects: hook },
	{ id: 'storm', name: 'Storm', target: 'point', range: 10, effects: storm }
]

const worlds: World[] = []
afterEach(() => {
	for (const world of worlds.splice(0)) world.dispose()
	notes.length = 0
})

async function made(game: Rules, gap = 6): Promise<{ world: World; golem: Entity; runner: Entity }> {
	const world = await testWorld(game)
	worlds.push(world)
	const golem = world.spawn('golem', PLAYER, { x: 10, z: 20 })
	const runner = world.spawn('runner', ENEMY, { x: 10 + gap, z: 20 })
	world.step()
	return { world, golem, runner }
}

const cast = (world: World, caster: Entity, ability: string, point: Vec2) =>
	world.issue({ type: 'cast', player: caster.owner, entities: [caster.id], ability, point })

describe('lowerChain', () => {
	it('gives the nested shape for a chain, and the list itself when nothing in it waits', () => {
		expect(lowerChain(chainedGrab)).toEqual(nestedGrab)
		expect(lowerChain(nestedGrab)).toBe(nestedGrab)
		// what the list was is left as it was
		expect(chainedGrab[1]).toEqual({ type: 'pull', seconds: 0.6, when: 'hit' })
	})

	it('puts what waits on what waits into it, and after what was nested already', () => {
		expect(lowerChain(slam)).toEqual([
			{
				type: 'dash',
				distance: 4,
				speed: 20,
				effects: [
					{ type: 'damage', amount: 30, radius: 2, damageType: 'true' },
					{
						type: 'missile',
						speed: 28,
						distance: 12,
						radius: 0.6,
						pierce: false,
						effects: [{ type: 'pull', seconds: 0.4, effects: [{ type: 'damage', amount: 50, damageType: 'true' }] }],
						onEnd: [{ type: 'chainTestNote' }]
					}
				]
			}
		])
		expect(lowerChain(hook)[0]).toMatchObject({ effects: [{ amount: 10 }, { amount: 5 }] })
	})

	it('drops what has nothing before it to wait on, and says which', () => {
		const orphans: number[] = []
		const list: EffectDef[] = [
			{ type: 'damage', amount: 1, when: 'hit' },
			{ type: 'missile' },
			{ type: 'damage', amount: 2, when: 'landed' },
			{ type: 'damage', amount: 3, when: 'hit' }
		]
		expect(lowerChain(list, (index) => orphans.push(index))).toEqual([{ type: 'missile', effects: [{ type: 'damage', amount: 3 }] }])
		expect(orphans).toEqual([0, 2])
	})
})

describe('a chain as it runs', () => {
	it('a chain and the nested shape come out the same, tick by tick', async () => {
		const nested = await made(gameOf(nestedGrab))
		const chained = await made(gameOf(chainedGrab))
		const behind = [nested, chained].map(({ world }) => world.spawn('runner', ENEMY, { x: 18, z: 20 }))
		for (const each of [nested, chained]) cast(each.world, each.golem, 'grab', { x: 30, z: 20 })
		const state = ({ world, runner }: typeof nested, other: Entity) => ({
			tick: world.tick,
			runner: [runner.pos.x, runner.pos.z, runner.health, !!runner.get(dashing)],
			behind: other.health,
			missiles: world.missiles.map((each) => [each.x, each.z, each.returning])
		})
		let arrived: number | undefined
		for (let tick = 0; tick < 90; tick++) {
			const dragged = !!chained.runner.get(dashing)
			nested.world.step()
			chained.world.step()
			expect(state(chained, behind[1])).toEqual(state(nested, behind[0]))
			if (dragged && !chained.runner.get(dashing)) arrived ??= chained.runner.health
			if (arrived === undefined) expect(dist(chained.runner.pos, chained.golem.pos)).toBeGreaterThan(0.9)
		}
		// hurt as it arrived at the golem's edge, not before
		expect(arrived).toBe(400)
		// both ends noted, one a world
		expect(notes).toHaveLength(2)
	})

	it('a chain mixing them: a leap that lands, a hook from where it landed, a pull on its hit, damage on the arrival', async () => {
		const { world, golem, runner } = await made(gameOf(nestedGrab), 9)
		const near = world.spawn('runner', ENEMY, { x: 15, z: 21.8 })
		world.step()
		cast(world, golem, 'slam', { x: 14, z: 20 })
		// on the way: nothing yet
		run(world, 0.1)
		expect(near.health).toBe(500)
		run(world, 0.5, () => !golem.get(dashing))
		// landed at 14: what is around it hurt, the hook off from there
		expect(golem.pos.x).toBeCloseTo(14, 0)
		expect(near.health).toBe(470)
		expect(world.missiles).toHaveLength(1)
		expect(world.missiles[0].x).toBeCloseTo(golem.pos.x, 0)
		run(world, 2, () => runner.health < 500 && !runner.get(dashing))
		// the hook took the first in its way (the near one is off its line) and pulled it to the golem's edge
		expect(runner.health).toBe(450)
		expect(dist(runner.pos, golem.pos)).toBeCloseTo(1, 1)
		expect(near.health).toBe(470)
		// used up by it, so no end: the note is for a hook that hits nothing
		expect(notes).toHaveLength(0)
	})

	it('what is said beside a nested missile happens on its hit, after the nested', async () => {
		const { world, golem, runner } = await made(gameOf(nestedGrab))
		cast(world, golem, 'hook', { x: 30, z: 20 })
		run(world, 1, () => runner.health < 500)
		expect(runner.health).toBe(485)
	})

	it('a zone’s end', async () => {
		const { world, golem, runner } = await made(gameOf(nestedGrab))
		cast(world, golem, 'storm', { x: 16, z: 20 })
		run(world, 0.5)
		expect(runner.health).toBe(500)
		run(world, 1.5)
		expect(runner.health).toBe(460)
	})

	it('comes out the same twice and from a save in the middle of the leap and the hook', async () => {
		const game = gameOf(nestedGrab)
		const make = async () => {
			const world = await testWorld(game)
			worlds.push(world)
			const golem = world.spawn('golem', PLAYER, { x: 10, z: 20 })
			world.spawn('runner', ENEMY, { x: 19, z: 20 })
			world.issue({ type: 'cast', player: PLAYER, entities: [golem.id], ability: 'slam', point: { x: 14, z: 20 } })
			return world
		}
		// at the tick it is saved, the hook is on its way: a lowered missile, kept by a copy
		const look = await make()
		const start = look.tick
		while (!look.missiles.length && look.tick < start + 100) look.step()
		look.step()
		expect(look.missiles.map((each) => each.effect.effects?.map((effect) => effect.type))).toEqual([['pull']])
		const report = await checkDeterminism(make, { ticks: 120, from: look.tick, rules: game })
		expect(report).toEqual({ twice: null, fromSave: null })
	})
})

describe('checkRules on a chain', () => {
	it('an effect with nothing before it to wait on is an error, and so is a moment that is none', () => {
		const game = gameOf([
			{ type: 'damage', amount: 1, when: 'hit' },
			{ type: 'missile', effects: [{ type: 'damage', amount: 1, when: 'landed' }] },
			{ type: 'damage', amount: 1, when: 'soon' as 'hit' }
		])
		const problems = checkRules(game).filter((problem) => problem.where.endsWith('.when'))
		expect(problems.map((problem) => [problem.level, problem.where])).toEqual([
			['error', 'abilities.grab.effects[0].when'],
			['error', 'abilities.grab.effects[2].when'],
			['error', 'abilities.grab.effects[1].effects[0].when']
		])
		expect(problems[0].message).toContain('missile')
		expect(problems[1].message).toContain('no moment')
	})

	it('a whole chain is no problem', () => {
		expect(checkRules(gameOf(chainedGrab)).filter((problem) => problem.where.endsWith('.when'))).toEqual([])
	})
})

describe('the Data panel', () => {
	it('offers When on a row of every type, its four moments', () => {
		for (const type of ['damage', 'pull', 'chainTestNote'])
			expect(effectFields(gameOf(chainedGrab), type).find((field) => field.path === 'when')).toMatchObject({
				options: ['hit', 'arrived', 'landed', 'end']
			})
	})
})
