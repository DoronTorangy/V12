/**
 * Rules and words from the game (AI plan B2): each data condition, one test each, and the function form; a rule that
 * fires as its condition turns true, `once`, `every`, `priority`; a told rule that takes its word with its data; the
 * words every brain may be told (attack, defend, retreat, hold, pause, resume), the army the word's for a while and
 * the goals' again after; what the rules remember through a save; and two rules on the melee brain (a camp that builds
 * and trains comes for the hero as it nears, and runs back to the hall when it is hit). The Red Hand as a mission
 * brain, which builds nothing, is in `aiMission.test.ts` (D4)
 */
import { describe, expect, it } from 'vitest'
import {
	type ComputerSystem,
	createMap,
	createWorld,
	createWorldFromMap,
	defineComponent,
	type Rules,
	loadWorld,
	saveWorld,
	type World
} from '@v12-engine/engine'
import { type AiCondition, type AiOptions, type Brain, type BrainDef, defineBrain, evaluate, meleeBrain, rules, when } from '@v12-engine/engine/ai'
import { checkDeterminism, brainOf, fixtureGame, flatTerrain, run, testWorld as engineWorld } from '@v12-engine/engine/testing'

/** The fixture game, with the melee brain for its computers */
const fixture: Rules = { ...fixtureGame(), brains: [meleeBrain], ai: {} }
const NEUTRAL = 0
const PLAYER = 1
const ENEMY = 2
const testWorld = (terrain = flatTerrain()) => engineWorld(fixture, { terrain })

const players = [
	{ id: NEUTRAL, name: 'Neutral', team: 0, color: [1, 1, 0] as [number, number, number], neutral: true },
	{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] as [number, number, number], resources: { gold: 1000, lumber: 1000 } },
	{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] as [number, number, number], resources: { gold: 1000, lumber: 1000 } }
]

const worldOf = (game: Rules, size = 64) => createWorld({ terrain: flatTerrain(size), rules: game, seed: 7, players })

/** A brain of nothing but what a test gives it: the conditions are asked of it */
const bare = defineBrain({ id: 'test.bare', modules: [] })

/** The computer at the enemy's seat, thought once: what the conditions are asked of */
function seat(world: World, brain: BrainDef = bare, options: AiOptions = {}): Brain {
	const system = world.computers.seat(ENEMY, { every: 1, ...options, brain }) as ComputerSystem<Brain>
	run(world, 1.2)
	return system.computer
}

const yes = (ai: Brain, condition: AiCondition) => expect(evaluate(condition, ai), JSON.stringify(condition)).toBe(true)
const no = (ai: Brain, condition: AiCondition) => expect(evaluate(condition, ai), JSON.stringify(condition)).toBe(false)

/** So many footmen for a player in a row from a point */
function row(world: World, owner: number, count: number, from: { x: number; z: number }, type = 'soldier'): number[] {
	const ids: number[] = []
	for (let i = 0; i < count; i++) ids.push(world.spawn(type, owner, { x: from.x + (i % 4) * 1.5, z: from.z + Math.floor(i / 4) * 1.5 }).id)
	return ids
}

describe('the data conditions', () => {
	it('all, any, not, and a function', async () => {
		const ai = seat(await testWorld(flatTerrain(48)))
		yes(ai, { all: [{ time: { after: 0 } }, () => true] })
		no(ai, { all: [{ time: { after: 0 } }, () => false] })
		yes(ai, { any: [() => false, { time: { after: 0 } }] })
		no(ai, { any: [] })
		yes(ai, { not: () => false })
		yes(ai, { all: [] })
	})

	it('resource: how much of one it has', async () => {
		const ai = seat(await testWorld(flatTerrain(48)))
		yes(ai, { resource: { id: 'gold', min: 1000 } })
		no(ai, { resource: { id: 'gold', min: 1001 } })
		yes(ai, { resource: { id: 'lumber', max: 1000 } })
		yes(ai, { resource: { id: 'nothing', max: 0 } })
	})

	it('units: of a type, a role, a tag, whose, near a place, finished, remembered', async () => {
		const world = await testWorld(flatTerrain(64))
		row(world, ENEMY, 3, { x: 40, z: 40 })
		world.spawn('hall', ENEMY, { x: 50, z: 50 }, { name: 'camp hall' })
		world.spawn('supply', ENEMY, { x: 30, z: 50 }, { underConstruction: true })
		world.spawn('soldier', PLAYER, { x: 44, z: 44 })
		const ai = seat(world)
		yes(ai, { units: { type: 'soldier' } })
		yes(ai, { units: { type: 'soldier', min: 3, max: 3 } })
		no(ai, { units: { type: 'soldier', min: 4 } })
		yes(ai, { units: { role: 'hall' } })
		yes(ai, { units: { role: 'soldier', of: 'enemy' } })
		no(ai, { units: { role: 'hall', of: 'enemy' } })
		no(ai, { units: { type: 'soldier', of: 'ally' } })
		yes(ai, { units: { type: 'soldier', near: 'camp hall', within: 16 } })
		no(ai, { units: { type: 'soldier', near: 'camp hall', within: 4 } })
		yes(ai, { units: { type: 'soldier', near: { x: 40, z: 40 }, within: 2 } })
		yes(ai, { units: { type: 'supply' } })
		no(ai, { units: { type: 'supply', finished: true } })
		// a tag of the kit's
		yes(ai, { units: { tag: 'melee', min: 3 } })
		no(ai, { units: { tag: 'ranged', type: 'soldier' } })
	})

	it('units known: the rivals’ buildings remembered out of sight', async () => {
		const world = await testWorld(flatTerrain(96))
		world.spawn('hall', ENEMY, { x: 80, z: 80 })
		const farm = world.spawn('supply', PLAYER, { x: 70, z: 70 })
		const looker = world.spawn('soldier', ENEMY, { x: 72, z: 72 })
		const ai = seat(world)
		yes(ai, { units: { type: 'supply', of: 'enemy' } })
		// the looker leaves: the farm is out of sight, and remembered
		world.issue({ type: 'order', player: ENEMY, entities: [looker.id], order: { type: 'move', point: { x: 90, z: 90 } } })
		run(world, 6)
		expect(world.entities.get(farm.id)).toBeDefined()
		no(ai, { units: { type: 'supply', of: 'enemy' } })
		yes(ai, { units: { type: 'supply', of: 'enemy', known: true } })
	})

	it('supply: free, used, cap', async () => {
		const world = await testWorld(flatTerrain(48))
		world.spawn('hall', ENEMY, { x: 30, z: 30 })
		row(world, ENEMY, 2, { x: 20, z: 20 })
		const ai = seat(world)
		const { supplyUsed, supplyCap } = ai.view.me
		expect(supplyCap).toBeGreaterThan(supplyUsed)
		yes(ai, { supply: { used: { min: supplyUsed, max: supplyUsed }, cap: { min: supplyCap } } })
		yes(ai, { supply: { free: { min: supplyCap - supplyUsed } } })
		no(ai, { supply: { free: { min: supplyCap - supplyUsed + 1 } } })
	})

	it('time: after and before, in seconds of the game', async () => {
		const world = await testWorld(flatTerrain(48))
		const ai = seat(world)
		yes(ai, { time: { after: 0.5, before: 2 } })
		no(ai, { time: { after: 2 } })
		run(world, 2)
		yes(ai, { time: { after: 2 } })
		no(ai, { time: { before: 2 } })
	})

	it('underAttack: its own hit lately, anywhere or near a place', async () => {
		const world = await testWorld(flatTerrain(64))
		world.spawn('hall', ENEMY, { x: 20, z: 20 }, { name: 'camp hall' })
		world.spawn('soldier', ENEMY, { x: 50, z: 50 })
		const ai = seat(world)
		no(ai, { underAttack: true })
		row(world, PLAYER, 3, { x: 51, z: 51 })
		run(world, 3)
		yes(ai, { underAttack: true })
		yes(ai, { underAttack: { near: { x: 50, z: 50 }, reach: 6 } })
		no(ai, { underAttack: { near: 'camp hall' } })
	})

	it('seen: a rival’s type or role, ever or lately', async () => {
		const world = await testWorld(flatTerrain(64))
		world.spawn('soldier', ENEMY, { x: 30, z: 30 })
		const rifle = world.spawn('archer', PLAYER, { x: 32, z: 32 })
		const ai = seat(world)
		yes(ai, { seen: { type: 'archer' } })
		yes(ai, { seen: { role: 'soldier', within: 5 } })
		no(ai, { seen: { type: 'knight' } })
		world.kill(rifle)
		run(world, 10)
		yes(ai, { seen: { type: 'archer' } })
		no(ai, { seen: { type: 'archer', within: 5 } })
	})

	it('difficulty: one, or any of a list', async () => {
		const ai = seat(await testWorld(flatTerrain(48)), bare, { difficulty: 'hard' })
		yes(ai, { difficulty: 'hard' })
		yes(ai, { difficulty: ['easy', 'hard'] })
		no(ai, { difficulty: 'normal' })
		const normal = seat(await testWorld(flatTerrain(48)))
		yes(normal, { difficulty: 'normal' })
	})

	it('told: a word not yet taken', async () => {
		const world = await testWorld(flatTerrain(48))
		const ai = seat(world)
		no(ai, { told: 'raid' })
		world.computers.tell(ENEMY, 'raid', { at: { x: 1, z: 1 } })
		yes(ai, { told: 'raid' })
		// reading takes nothing
		yes(ai, { told: 'raid' })
		expect(ai.told('raid')).toHaveLength(1)
		ai.takeTold('raid')
		no(ai, { told: 'raid' })
	})

	it('chance: by the brain’s own numbers, as often as it says, the same each game', async () => {
		const draws = async () => {
			const ai = seat(await testWorld(flatTerrain(48)))
			return Array.from({ length: 200 }, () => evaluate({ chance: 0.3 }, ai))
		}
		const first = await draws()
		expect(await draws()).toEqual(first)
		const yeses = first.filter(Boolean).length
		expect(yeses).toBeGreaterThan(40)
		expect(yeses).toBeLessThan(80)
		const ai = seat(await testWorld(flatTerrain(48)))
		no(ai, { chance: 0 })
		yes(ai, { chance: 1 })
	})

	it('hero: of a type, alive, of a level', async () => {
		const world = await testWorld(flatTerrain(48))
		const ai = seat(world)
		no(ai, { hero: {} })
		const hero = world.spawn('hero', ENEMY, { x: 20, z: 20 })
		run(world, 1)
		yes(ai, { hero: {} })
		yes(ai, { hero: { type: 'hero', alive: true, level: { min: 1, max: 1 } } })
		no(ai, { hero: { level: { min: 2 } } })
		no(ai, { hero: { type: 'mage' } })
		world.kill(hero)
		run(world, 1)
		yes(ai, { hero: { alive: false } })
		no(ai, { hero: { alive: true } })
	})

	it('wave: how many attacks it sent', async () => {
		const ai = seat(await testWorld(flatTerrain(48)))
		yes(ai, { wave: { max: 0 } })
		ai.knowledge.own.attackSent({ x: 1, z: 1 }, 6)
		ai.knowledge.own.attackSent({ x: 1, z: 1 }, 8)
		yes(ai, { wave: { min: 2 } })
		no(ai, { wave: { min: 3 } })
	})

	it('objective: one of its own, in a status', async () => {
		const world = await testWorld(flatTerrain(48))
		world.objectives.add(ENEMY, { id: 'test.hold', text: 'test.hold' })
		const ai = seat(world)
		yes(ai, { objective: { id: 'test.hold', status: 'open' } })
		no(ai, { objective: { id: 'test.hold', status: 'done' } })
		world.objectives.complete(ENEMY, 'test.hold')
		run(world, 1)
		yes(ai, { objective: { id: 'test.hold', status: ['done', 'failed'] } })
		no(ai, { objective: { id: 'test.other', status: 'open' } })
	})

	it('report: a value of the game’s report to the player, by path', async () => {
		const game: Rules = { ...fixture, id: 'reporting', report: () => ({ waves: { next: 3, boss: 'giant' } }) }
		const ai = seat(await worldOf(game))
		yes(ai, { report: { path: 'waves.next', min: 3, max: 3 } })
		no(ai, { report: { path: 'waves.next', min: 4 } })
		yes(ai, { report: { path: 'waves.boss', equals: 'giant' } })
		no(ai, { report: { path: 'waves.nothing', min: 0 } })
	})

	it('component: a replicated value on a named entity or one of its own of a type', async () => {
		const charge = defineComponent<{ level: number; state: string }>({ id: 'test.charge', replicate: 'everyone' })
		const world = await worldOf({ ...fixture, id: 'charging', components: [...(fixture.components ?? []), charge] })
		const tower = world.spawn('supply', ENEMY, { x: 20, z: 20 }, { name: 'the tower' })
		tower.set(charge, { level: 4, state: 'charging' })
		const ai = seat(world)
		yes(ai, { component: { id: 'test.charge', entity: 'the tower', path: 'level', min: 3 } })
		yes(ai, { component: { id: 'test.charge', type: 'supply', path: 'state', equals: 'charging' } })
		no(ai, { component: { id: 'test.charge', entity: 'the tower', path: 'level', min: 5 } })
		no(ai, { component: { id: 'test.charge', entity: 'nobody', path: 'level', min: 0 } })
	})

	it('region: how many of whose are in a region of the map', async () => {
		const map = createMap({ width: 64, depth: 64 })
		map.regions.push({ id: 1, name: 'ford', shape: { kind: 'rect', x: 40, z: 40, width: 10, depth: 10 } })
		const world = await createWorldFromMap({ map, rules: fixture, seed: 1 })
		row(world, ENEMY, 2, { x: 38, z: 38 })
		world.spawn('soldier', ENEMY, { x: 10, z: 10 })
		const ai = seat(world)
		yes(ai, { region: { name: 'ford', min: 2, max: 2 } })
		yes(ai, { region: { name: 'ford', type: 'soldier' } })
		no(ai, { region: { name: 'ford', of: 'enemy' } })
		no(ai, { region: { name: 'nowhere' } })
		yes(ai, { units: { type: 'soldier', near: 'ford', min: 2, max: 2 } })
	})

	it('is: a condition of the game’s own, with its arguments; one not defined is no, said once', async () => {
		const game: Rules = { ...fixture, ai: { conditions: { 'test.more': (ai, args) => ai.view.mine.length > (args.than as number) } } }
		const world = await engineWorld(game, { terrain: flatTerrain(48) })
		row(world, ENEMY, 2, { x: 20, z: 20 })
		const ai = seat(world)
		yes(ai, { is: 'test.more', args: { than: 1 } })
		no(ai, { is: 'test.more', args: { than: 2 } })
		no(ai, { is: 'test.undefined' })
		no(ai, { nonsense: true } as unknown as AiCondition)
	})

	it('is: a brain’s own condition, over the game’s of the same id', async () => {
		const game: Rules = { ...fixture, ai: { conditions: { 'test.mine': () => false } } }
		const world = await engineWorld(game, { terrain: flatTerrain(48) })
		const own = defineBrain({ id: 'test.own', modules: [], conditions: { 'test.mine': () => true } })
		const ai = seat(world, own)
		yes(ai, { is: 'test.mine' })
		const other = await engineWorld(game, { terrain: flatTerrain(48) })
		no(seat(other), { is: 'test.mine' })
	})
})

describe('rules', () => {
	/** A brain of rules that count what they did */
	function counting(list: Parameters<typeof rules>[0]) {
		return defineBrain({ id: 'test.counting', modules: [rules(list)] })
	}

	it('fire as their condition turns true, not on every think it holds; once; every so often; by priority', async () => {
		const world = await testWorld(flatTerrain(48))
		let on = false
		const fired: string[] = []
		const brain = counting([
			when(() => on)
				.named('turns')
				.do(() => fired.push('turns')),
			when(() => on)
				.once()
				.named('once')
				.do(() => fired.push('once')),
			when(() => on)
				.every(2)
				.named('every')
				.do(() => fired.push('every')),
			when(() => on)
				.priority(5)
				.named('first')
				.do(() => fired.push('first'))
		])
		const ai = seat(world, brain)
		expect(fired).toEqual([])
		on = true
		run(world, 1)
		// by priority, then as given
		expect(fired).toEqual(['first', 'turns', 'once', 'every'])
		fired.length = 0
		run(world, 1)
		expect(fired).toEqual([])
		run(world, 1)
		expect(fired).toEqual(['every'])
		fired.length = 0
		on = false
		run(world, 1)
		on = true
		run(world, 1)
		// turned true again: all but the `once`
		expect(fired).toEqual(['first', 'turns', 'every'])
		expect(ai.decisions.list().some((line) => line.line === 'rule "once" fires')).toBe(true)
		expect(ai.report().sections.rules).toMatchObject({
			rules: [{ id: 'first', priority: 5, holds: true, count: 2 }, { id: 'turns' }, { id: 'once', count: 1 }, { id: 'every' }]
		})
	})

	it('take each word told with its data, oldest first; a `once` the first only', async () => {
		const world = await testWorld(flatTerrain(48))
		const heard: unknown[] = []
		const firsts: unknown[] = []
		const ai = seat(
			world,
			counting([
				when.told('raid').do((_ai, data) => heard.push(data)),
				when
					.told('greet')
					.once()
					.do((_ai, data) => firsts.push(data))
			])
		)
		world.computers.tell(ENEMY, 'raid', { n: 1 })
		world.computers.tell(ENEMY, 'raid', { n: 2 })
		world.computers.tell(ENEMY, 'greet', 'hello')
		world.computers.tell(ENEMY, 'greet', 'again')
		world.computers.tell(ENEMY, 'other')
		run(world, 1)
		expect(heard).toEqual([{ n: 1 }, { n: 2 }])
		expect(firsts).toEqual(['hello'])
		// what no rule took stays, the second greeting too: a `once` rule is done
		expect(ai.told().map((told) => told.word)).toEqual(['greet', 'other'])
	})

	it('are named in their module or by place, never twice', async () => {
		const world = await testWorld(flatTerrain(48))
		expect(() =>
			seat(
				world,
				counting([
					when(() => true)
						.named('a')
						.do(() => {}),
					when(() => true)
						.named('a')
						.do(() => {})
				])
			)
		).toThrow(/two rules called "a"/)
		const ai = seat(await testWorld(flatTerrain(48)), counting([when(() => true).do(() => {}), when(() => false).do(() => {})]))
		expect((ai.report().sections.rules as { rules: { id: string }[] }).rules.map((rule) => rule.id)).toEqual(['rule 1', 'rule 2'])
	})

	it('remember through a save what fired and what held: a `once` does not fire again in the loaded game', async () => {
		let fires = 0
		const brain = defineBrain({
			id: 'test.kept',
			modules: [
				rules([
					when({ time: { after: 1 } })
						.once()
						.named('late')
						.do(() => void fires++)
				])
			]
		})
		const game = { ...fixture, brains: [brain] }
		const world = await worldOf(game)
		seat(world, brain)
		run(world, 2)
		expect(fires).toBe(1)
		world.computers.tell(ENEMY, 'unheard', 3)
		const loaded = await loadWorld(saveWorld(world), { rules: game })
		run(loaded, 3)
		expect(fires).toBe(1)
		const ai = brainOf(loaded, ENEMY)!
		expect(ai.told('unheard')).toEqual([{ word: 'unheard', data: 3, tick: expect.any(Number) }])
	})
})

describe('the words every brain may be told', () => {
	const told = meleeBrain.with({ id: 'test.told' })

	/** A computer's base with six fighters at home, the player's hall far away, no attack of its own for a long while */
	async function base() {
		const world = await testWorld(flatTerrain(96))
		world.spawn('hall', ENEMY, { x: 70, z: 70 })
		world.player(ENEMY).resources.gold = 0
		const army = row(world, ENEMY, 6, { x: 60, z: 80 })
		world.spawn('hall', PLAYER, { x: 20, z: 20 }, { name: 'their hall' })
		const ai = seat(world, told, { enemyBases: [{ x: 20, z: 20 }], settings: { army: { firstAttack: 10_000 } } })
		return { world, ai, army }
	}

	it('attack: the army goes, the word’s for a while and the goals’ again after', async () => {
		const { world, ai, army } = await base()
		world.computers.tell(ENEMY, 'attack', { seconds: 10 })
		run(world, 1)
		expect(ai.goals.taken()['word:attack']?.units).toEqual(army)
		expect(army.every((id) => ai.goals.ruled(id))).toBe(true)
		// no goal claims them meanwhile, the creep goal included
		expect(Object.values(ai.goals.all()).filter((hold, i) => Object.keys(ai.goals.all())[i] !== 'word:attack' && hold.units.length)).toEqual([])
		expect(ai.decisions.last({ kind: 'word' })?.line).toBe('told "attack": the army of 6 attacks at (20, 20)')
		run(world, 4)
		const moved = army.map((id) => world.entities.get(id)!.pos)
		expect(moved.every((pos) => pos.x < 60)).toBe(true)
		run(world, 7)
		expect(ai.goals.taken()['word:attack']).toBeUndefined()
		expect(ai.decisions.list().some((line) => line.line === 'word:attack lets go of 6 units')).toBe(true)
	})

	it('attack at a named place; defend; retreat; hold: each in place of the last', async () => {
		const { world, ai, army } = await base()
		world.computers.tell(ENEMY, 'attack', { at: 'their hall' })
		run(world, 1)
		expect(ai.decisions.last({ kind: 'word' })?.line).toBe('told "attack": the army of 6 attacks at (20, 20)')
		world.computers.tell(ENEMY, 'retreat')
		run(world, 1)
		expect(ai.goals.taken()['word:attack']).toBeUndefined()
		expect(ai.goals.taken()['word:retreat']?.units).toEqual(army)
		expect(world.entities.get(army[0])!.orders[0]).toMatchObject({ type: 'move' })
		world.computers.tell(ENEMY, 'hold')
		run(world, 1)
		expect(world.entities.get(army[0])!.orders[0]).toMatchObject({ type: 'hold' })
		world.computers.tell(ENEMY, 'defend', { at: { x: 66, z: 66 } })
		run(world, 1)
		expect(ai.decisions.last({ kind: 'word' })?.line).toBe('told "defend": the army of 6 goes to fight at (66, 66)')
		expect(Object.keys(ai.goals.taken())).toEqual(['word:defend'])
	})

	it('each word puts the army in a squad on its task, the word’s hold its owner, gone with the hold', async () => {
		const { world, ai, army } = await base()
		const squad = () => ai.squads.named('word')
		world.computers.tell(ENEMY, 'attack', { seconds: 10 })
		run(world, 1)
		expect(squad()).toMatchObject({ owner: 'word:attack', data: { units: army, task: { kind: 'attack', data: { at: { x: 20, z: 20 } } } } })
		for (const [word, kind] of [
			['defend', 'defend'],
			['retreat', 'retreat'],
			['hold', 'hold']
		] as const) {
			world.computers.tell(ENEMY, word, { seconds: 5 })
			run(world, 1)
			expect(squad()).toMatchObject({ owner: `word:${word}`, data: { units: army, task: { kind } } })
			expect(ai.squads.all().squads.filter((each) => each.owner.startsWith('word:'))).toHaveLength(1)
		}
		// the hold lapses: the squad goes, and the goals have the army again
		run(world, 6)
		expect(squad()).toBeUndefined()
		expect(ai.goals.taken()['word:hold']).toBeUndefined()
	})

	it('pause and resume: it sits still until told, a paused brain answering resume itself', async () => {
		const { world, ai } = await base()
		world.computers.tell(ENEMY, 'pause')
		run(world, 1)
		expect(ai.paused).toBe(true)
		const thinks = ai.thinks
		run(world, 3)
		expect(ai.thinks).toBe(thinks)
		world.computers.tell(ENEMY, 'resume')
		expect(ai.paused).toBe(false)
		run(world, 2)
		expect(ai.thinks).toBeGreaterThan(thinks)
	})

	it('a rule’s data action: a word the brain tells itself, answered the same think', async () => {
		const brain = meleeBrain.with({
			id: 'test.saying',
			rules: [
				when({ time: { after: 2 } })
					.once()
					.do({ say: 'attack', data: { at: { x: 30, z: 30 } } })
			]
		})
		const world = await testWorld(flatTerrain(96))
		world.spawn('hall', ENEMY, { x: 70, z: 70 })
		row(world, ENEMY, 4, { x: 60, z: 80 })
		const ai = seat(world, brain, { settings: { army: { firstAttack: 10_000 } } })
		run(world, 2)
		const lines = ai.decisions.list().map((line) => line.line)
		const fired = lines.indexOf('rule "rule 1" fires')
		expect(fired).toBeGreaterThanOrEqual(0)
		expect(lines[fired + 1]).toBe('told "attack": the army of 4 attacks at (30, 30)')
		expect(ai.decisions.list()[fired].tick).toBe(ai.decisions.list()[fired + 1].tick)
	})
})

describe('rules on the melee brain: a camp that builds and trains', () => {
	/**
	 * The campaign's first mission: the Red Hand's camp builds and trains as the melee player does, comes for the hero
	 * as the hero nears its camp, and runs back to its hall when the hall is hit. Three modules, two rules
	 */
	const redHand = meleeBrain.with({
		id: 'test.redHand',
		rules: [
			when({ units: { role: 'hero', of: 'enemy', near: 'camp hall', within: 30 } })
				.once()
				.named('the hero nears')
				.do((ai) => {
					const hero = ai.view.enemies.withRole('hero').nearest(ai.view.named('camp hall')!)!
					ai.tell('attack', { at: { x: hero.x, z: hero.z }, seconds: 20 }, ai.tick)
				}),
			when({ underAttack: { near: 'camp hall', reach: 8 } })
				.every(10)
				.named('the hall is hit')
				.do({ say: 'defend', data: { at: 'camp hall' } })
		],
		// the camp's brain scouts nowhere: it knows where everything is
		without: ['scouting']
	})
	const game = { ...fixture, brains: [redHand] }

	async function homecoming() {
		const world = await worldOf(game, 128)
		world.spawn('hall', ENEMY, { x: 100, z: 100 }, { name: 'camp hall' })
		world.spawn('mine', NEUTRAL, { x: 112, z: 100 })
		world.spawn('barracks', ENEMY, { x: 92, z: 108 })
		for (let i = 0; i < 4; i++) world.spawn('worker', ENEMY, { x: 102 + i * 1.3, z: 105 })
		const camp = row(world, ENEMY, 5, { x: 96, z: 92 })
		world.spawn('hall', PLAYER, { x: 20, z: 20 })
		const hero = world.spawn('hero', PLAYER, { x: 30, z: 30 })
		world.computers.seat(ENEMY, { enemyBases: [{ x: 20, z: 20 }], settings: { army: { firstAttack: 300, waveSize: 4 } }, brain: redHand })
		return { world, camp, hero }
	}

	it('comes for the hero as the hero nears its camp, and runs back to its hall when it is hit', async () => {
		const { world, camp, hero } = await homecoming()
		const ai = brainOf(world, ENEMY)!
		expect(ai.modules.map((module) => module.id)).toEqual([
			'rules',
			'words',
			'defence',
			'team',
			'economy',
			'melee.heroes',
			'melee.build',
			'melee.production',
			'melee.army',
			'melee.surrender',
			'goals',
			'waves',
			'squads',
			'micro'
		])
		run(world, 5)
		expect(ai.goals.taken()).toEqual({})
		// the hero walks up to the camp, into its sight (a brain of these three modules sends nobody to look: no scouting)
		world.issue({ type: 'order', player: PLAYER, entities: [hero.id], order: { type: 'move', point: { x: 90, z: 88 } } })
		run(world, 40, () => ai.goals.taken()['word:attack'] !== undefined)
		const lines = ai.decisions.list().map((line) => line.line)
		expect(lines).toContain('rule "the hero nears" fires')
		expect(lines.find((line) => line.startsWith('told "attack"'))).toMatch(/^told "attack": the army of 5 attacks at/)
		expect(ai.goals.taken()['word:attack']?.units).toEqual(camp)
		// the hero is called back; raiders come at the hall from the other side
		world.issue({ type: 'order', player: PLAYER, entities: [hero.id], order: { type: 'move', point: { x: 30, z: 30 } } })
		const raiders = row(world, PLAYER, 4, { x: 104, z: 112 })
		world.issue({ type: 'attack', player: PLAYER, entities: raiders, point: { x: 100, z: 100 } })
		run(world, 20, () => ai.goals.taken()['word:defend'] !== undefined)
		expect(ai.decisions.list().map((line) => line.line)).toContain('rule "the hall is hit" fires')
		expect(ai.goals.taken()['word:attack']).toBeUndefined()
		expect(ai.goals.taken()['word:defend']?.units.length).toBeGreaterThan(0)
	}, 60_000)

	it('plays the same game twice, and from a save', async () => {
		const make = async () => {
			const { world, hero } = await homecoming()
			world.issue({ type: 'order', player: PLAYER, entities: [hero.id], order: { type: 'move', point: { x: 80, z: 80 } } })
			return world
		}
		expect(await checkDeterminism(make, { ticks: 900, from: 300, rules: game })).toEqual({ twice: null, fromSave: null })
	}, 120_000)
})
