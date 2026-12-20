/**
 * How strong things are, to a computer player (AI plan A4): a unit's and a group's strength, the odds of one force
 * against another (a mirror at one half, soldiers under flyers at nothing, numbers counting twice), what a seen
 * unit's own stats and health change, what a game declares (counters, a type's strength) and the formula replaced;
 * the threat map (a raid at an expansion hot while the main is quiet, the layers, remembered towers, allies, nothing
 * off the map); the knowledge's sightings carrying strength; and two computers playing the same game twice
 */
import { describe, expect, it } from 'vitest'
import {
	type ComputerSystem,
	type EntityState,
	type Rules,
	heroState,
	LocalSession,
	type PlayerInit,
	type UnitTypeDef,
	type World
} from '@v12-engine/engine'
import { type AiOptions, AiView, type Brain, defineBrain, meleeBrain } from '@v12-engine/engine/ai'
import { checkDeterminism, fixtureGame, flatTerrain, run, testWorld as engineWorld } from '@v12-engine/engine/testing'

const NEUTRAL = 0
const PLAYER = 1
const ENEMY = 2

/**
 * The fixture game with the melee brain for its computers, and what strength is measured against besides: a flyer (strong, out of a soldier's reach, hitting
 * the ground), and a mage (a second kind that hits the air)
 */
const base = fixtureGame()
const archer = base.units.find((def) => def.id === 'archer')!
const flyer: UnitTypeDef = {
	...structuredClone(archer),
	id: 'flyer',
	name: 'Flyer',
	flying: true,
	stats: { health: 400, attackDamage: 20, attackSpeed: 1, attackRange: 3, armor: 10, moveSpeed: 5 }
}
const mage: UnitTypeDef = { ...structuredClone(archer), id: 'mage', name: 'Mage', stats: { ...archer.stats, health: 120, attackDamage: 8 } }
const fixture: Rules = { ...base, units: [...base.units, flyer, mage], brains: [meleeBrain], ai: {} }
const testWorld = (terrain = flatTerrain()) => engineWorld(fixture, { terrain })
const ALLY = 3

const PLAYERS: PlayerInit[] = [
	{ id: NEUTRAL, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
	{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] },
	{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] },
	{ id: ALLY, name: 'Ally', team: 1, color: [0, 1, 0] }
]

/** A flyer declared good against archers, and a drake whose strength the game declares: the fixture and those */
const hawk: UnitTypeDef = { ...flyer, id: 'hawk', name: 'Hawk Rider', ai: { counters: ['archer'] } }
const drake: UnitTypeDef = { ...flyer, id: 'drake', name: 'Drake', ai: { strength: 1000 } }
const sniper: UnitTypeDef = { ...archer, id: 'sniper', name: 'Sniper', ai: { counters: [{ target: 'air', weight: 2 }] } }
const declaring: Rules = { ...fixture, id: 'declaring', units: [...fixture.units!, hawk, drake, sniper] }

/** The view of a player's seat, one picture, once the fog has been brought up to date (every third tick) */
function look(world: World, player = PLAYER): { session: LocalSession; view: AiView } {
	run(world, 3 / world.tickRate)
	const session = new LocalSession(world, player)
	return { session, view: new AiView(session.snapshot(), session) }
}

/** A brain that only looks: no modules */
const looking = defineBrain({ id: 'test.looking', modules: [] })

const seat = (world: World, player = PLAYER, brain = looking, options: AiOptions = {}): Brain =>
	(world.computers.seat(player, { ...options, brain }) as ComputerSystem<Brain>).computer

/** So many of a type for a player in a row from a point, close enough to be in each other's sight */
function row(world: World, type: string, owner: number, count: number, from: { x: number; z: number }): void {
	for (let i = 0; i < count; i++) world.spawn(type, owner, { x: from.x + (i % 4) * 1.5, z: from.z + Math.floor(i / 4) * 1.5 })
}

describe('strength', () => {
	it('adds up over a group, from the stats, with the health left; nothing for what does not fight', async () => {
		const world = await testWorld(flatTerrain(64))
		world.spawn('hall', PLAYER, { x: 20, z: 20 })
		world.spawn('supply', PLAYER, { x: 28, z: 20 })
		world.spawn('tower', PLAYER, { x: 20, z: 28 })
		row(world, 'soldier', PLAYER, 4, { x: 30, z: 30 })
		const hurt = world.spawn('soldier', PLAYER, { x: 36, z: 36 })
		hurt.health = hurt.maxHealth / 4
		const { view } = look(world)
		const { strength } = view
		const soldier = strength.of('soldier')
		expect(soldier).toBeGreaterThan(0)
		expect(strength.of('supply')).toBe(0)
		expect(strength.of('hall')).toBe(0)
		expect(strength.of('tower')).toBeGreaterThan(soldier)
		// archers shoot farther, soldiers take more: close, neither twice the other
		expect(strength.of('archer') / soldier).toBeGreaterThan(0.5)
		expect(strength.of('archer') / soldier).toBeLessThan(2)
		// a unit at full health is its type; one at a quarter is half (what it can take, under the square root)
		const seen = view.byId(hurt.id)!
		expect(strength.of(seen)).toBeCloseTo(soldier / 2, 6)
		expect(view.mine.fighters().strength()).toBeCloseTo(soldier * 4.5, 6)
		expect(view.mine.strength()).toBeCloseTo(soldier * 4.5 + strength.of('tower'), 6)
		expect(view.mine.buildings().strength()).toBe(strength.of('tower'))
		// a type's strength by its definition, and by a count of them
		expect(strength.of(world.registry.unit('soldier'))).toBe(soldier)
		expect(strength.sum({ soldier: 3, supply: 2 })).toBeCloseTo(soldier * 3, 6)
		// a hero is worth more than its numbers, and more as it levels
		const hero = view.registry.unit('hero')
		const level1 = strength.of('hero')
		const grown = {
			id: 1,
			type: 'hero',
			owner: PLAYER,
			x: 0,
			z: 0,
			facing: 0,
			health: hero.stats.health!,
			visible: true,
			components: { [heroState.id]: { level: 5 } }
		} as EntityState
		expect(level1).toBeGreaterThan(0)
		expect(strength.of(grown)).toBeGreaterThan(level1)
		// a seen unit's own stats count: a soldier with swords
		const upgraded = { ...seen, health: hurt.maxHealth, stats: { attackDamage: 20 } } as EntityState
		expect(strength.of(upgraded)).toBeGreaterThan(soldier)
		expect(strength.statsOf(upgraded).attackDamage).toBe(20)
	})

	it('gives even odds to a mirror, counts numbers twice, and says who would win by what each can hit', async () => {
		const world = await testWorld(flatTerrain(96))
		row(world, 'soldier', PLAYER, 8, { x: 30, z: 30 })
		row(world, 'soldier', ENEMY, 8, { x: 38, z: 30 })
		row(world, 'flyer', ENEMY, 3, { x: 38, z: 40 })
		row(world, 'archer', PLAYER, 6, { x: 30, z: 40 })
		const { view } = look(world)
		const { strength } = view
		const soldiers = view.mine.ofType('soldier')
		const theirs = view.enemies.ofType('soldier')
		const flyers = view.enemies.ofType('flyer')
		const archers = view.mine.ofType('archer')
		// the mirror
		expect(strength.odds(soldiers, theirs)).toBe(0.5)
		expect(strength.odds({ soldier: 8 }, { soldier: 8 })).toBe(0.5)
		expect(strength.matchup(soldiers, theirs)).toMatchObject({ count: 8 })
		expect(strength.matchup(soldiers, theirs).strength).toBeCloseTo(strength.matchup(theirs, soldiers).strength, 6)
		// numbers count twice: twice the soldiers are four to one (Lanchester)
		expect(strength.odds({ soldier: 8 }, { soldier: 4 })).toBeCloseTo(0.8, 6)
		expect(strength.odds(soldiers, { soldier: 4 })).toBeCloseTo(0.8, 6)
		// soldiers cannot hit the air: nothing against flyers, and the flyers everything
		expect(strength.odds(soldiers, flyers)).toBeLessThan(0.3)
		expect(strength.matchup(soldiers, flyers).strength).toBe(0)
		expect(strength.odds(flyers, soldiers)).toBeGreaterThan(0.7)
		// archers shoot the air: a fight, where soldiers against flyers is none
		const riflesVsAir = strength.odds(archers, flyers)
		expect(riflesVsAir).toBeGreaterThan(0.3)
		expect(riflesVsAir).toBeLessThan(0.8)
		expect(strength.odds(archers, flyers)).toBeGreaterThan(strength.odds(soldiers, flyers))
		// nothing against nothing, and against nothing at all, is even
		expect(strength.odds({}, {})).toBe(0.5)
		expect(strength.odds(soldiers, {})).toBe(1)
		// a sighting's types, as the knowledge keeps an army it saw, are a force
		expect(strength.odds(soldiers, { soldier: 8, flyer: 3 })).toBeLessThan(0.5)
		// every number finite
		for (const value of [strength.odds(soldiers, flyers), strength.matchup(flyers, soldiers).strength, soldiers.strength()])
			expect(Number.isFinite(value)).toBe(true)
	})

	it('ranks what answers a force, and takes what the game declares: counters, with a weight, and a type’s strength', async () => {
		const world = await engineWorld(declaring, { terrain: flatTerrain(96) })
		row(world, 'soldier', PLAYER, 6, { x: 30, z: 30 })
		row(world, 'flyer', ENEMY, 3, { x: 38, z: 30 })
		row(world, 'hawk', ENEMY, 3, { x: 38, z: 36 })
		const { view } = look(world)
		const { strength } = view
		// against flyers: what hits the air, soldiers useless
		const against = strength.counterFor({ flyer: 3 }, ['soldier', 'archer', 'mage'])
		expect(against.map((each) => each.def.id)).toEqual(expect.arrayContaining(['archer', 'mage', 'soldier']))
		expect(against.at(-1)).toMatchObject({ def: { id: 'soldier' }, score: 0 })
		expect(against[0].score).toBeGreaterThan(0.8)
		// against soldiers, all three do about as well as against anyone; against nothing, all one; a supply answers nothing
		for (const { score } of strength.counterFor({ soldier: 6 }, ['soldier', 'archer', 'mage'])) {
			expect(score).toBeGreaterThan(0.8)
			expect(score).toBeLessThan(1.2)
		}
		expect(strength.counterFor({}, ['soldier', 'supply']).map((each) => each.score)).toEqual([1, 0])
		// a declared counter weighs a type up against what it names: hawks over flyers against archers, and only there
		// (named by type: `soldier` is also the kit's role of every fighter, which would name them all)
		const soldiers = view.mine.ofType('soldier')
		expect(strength.matchup(view.enemies.ofType('hawk'), { archer: 6 }).strength).toBeGreaterThan(
			strength.matchup(view.enemies.ofType('flyer'), { archer: 6 }).strength
		)
		expect(strength.matchup(view.enemies.ofType('hawk'), soldiers).strength).toBeCloseTo(
			strength.matchup(view.enemies.ofType('flyer'), soldiers).strength,
			6
		)
		expect(strength.countersOf('hawk')).toEqual([{ target: 'archer', weight: 0.5 }])
		// with a weight, by a tag: snipers against the air, twice over
		expect(strength.countersOf('sniper')).toEqual([{ target: 'air', weight: 2 }])
		expect(strength.counterFor({ flyer: 3 }, ['archer', 'sniper'])[0].def.id).toBe('sniper')
		expect(strength.counterFor({ flyer: 3 }, ['sniper'])[0].score).toBeCloseTo(strength.counterFor({ flyer: 3 }, ['archer'])[0].score * 3, 6)
		// a declared strength is the type's, whatever its numbers, scaled by the health left
		expect(strength.of('drake')).toBe(1000)
		expect(strength.of('flyer')).not.toBe(1000)
		expect(strength.sum({ drake: 2 })).toBe(2000)
	})

	it('takes a game’s own formula: on the view, on the seat, on the brain; the declared strength over any', async () => {
		const world = await engineWorld(declaring, { terrain: flatTerrain(64) })
		row(world, 'soldier', PLAYER, 3, { x: 30, z: 30 })
		world.spawn('drake', PLAYER, { x: 36, z: 36 })
		const { session, view } = look(world)
		const ones = new AiView(session.snapshot(), session, { strength: () => 1 })
		expect(ones.mine.fighters().strength()).toBe(1003)
		expect(ones.strength.of('soldier')).toBe(1)
		expect(view.strength.of('soldier')).not.toBe(1)
		// the formula is kept with its numbers between thinks, and found anew when the formula changes
		const again = new AiView(session.snapshot(), session, { before: ones, strength: ones.strength.formula })
		expect(again.strength).toBe(ones.strength)
		expect(new AiView(session.snapshot(), session, { before: ones, strength: () => 2 }).strength.of('soldier')).toBe(2)
		// the seat's option, and the brain's own under it
		const twos = defineBrain({ id: 'test.twos', modules: [], strength: () => 2 })
		expect(seat(world, PLAYER, twos).strength.of('soldier')).toBe(2)
		world.computers.unseat(PLAYER)
		const brain = seat(world, PLAYER, twos, { strength: () => 3 })
		expect(brain.strength.of('soldier')).toBe(3)
		expect(brain.strength).toBe(brain.view.strength)
		run(world, 2)
		expect(brain.strength.of('soldier')).toBe(3)
		expect(brain.view.mine.fighters().strength()).toBe(1009)
		// a formula that gives nonsense is made 0
		expect(new AiView(session.snapshot(), session, { strength: () => NaN }).strength.of('soldier')).toBe(0)
		expect(new AiView(session.snapshot(), session, { strength: () => -5 }).strength.of('soldier')).toBe(0)
	})
})

describe('the threat map', () => {
	/** The main in one corner, an expansion up the map, both the player's; a raid at the expansion */
	async function raided(): Promise<World> {
		const world = await engineWorld(fixture, { terrain: flatTerrain(128), players: PLAYERS })
		world.spawn('hall', PLAYER, { x: 20, z: 20 })
		world.spawn('tower', PLAYER, { x: 28, z: 20 })
		row(world, 'soldier', PLAYER, 4, { x: 20, z: 30 })
		world.spawn('hall', PLAYER, { x: 20, z: 100 })
		world.spawn('worker', PLAYER, { x: 24, z: 104 })
		row(world, 'soldier', ENEMY, 4, { x: 27, z: 100 })
		return world
	}

	it('marks a raid at the expansion hot while the main is quiet', async () => {
		const world = await raided()
		const { view } = look(world)
		const { threat } = view
		expect(threat.cols).toBe(16)
		expect(threat.rows).toBe(16)
		const main = threat.at({ x: 20, z: 20 })
		expect(main.enemy).toBe(0)
		expect(main.friendly).toBeGreaterThan(0)
		expect(main.net).toBe(main.friendly)
		const expansion = threat.at({ x: 20, z: 100 })
		expect(expansion.enemy).toBeGreaterThan(0)
		expect(expansion.net).toBeLessThan(0)
		// the nearest soldiers reach the hall's cell in full, the farther ones fade: most of their strength, not all
		expect(expansion.enemy).toBeGreaterThan(view.enemies.strength() / 2)
		expect(expansion.enemy).toBeLessThan(view.enemies.strength())
		// the hottest of the cells with something of mine: where the raid is
		const hot = threat.hot()
		expect(hot.length).toBeGreaterThan(0)
		expect(Math.hypot(hot[0].at.x - 20, hot[0].at.z - 100)).toBeLessThan(12)
		// the hall's cell among them, and the worker's beside the raiders the hottest
		expect(hot.some((cell) => cell.col === 2 && cell.row === 12)).toBe(true)
		expect(hot[0]).toMatchObject({ col: 3, row: 13 })
		expect(hot.every((cell) => cell.enemy > 0)).toBe(true)
		// around a point: the worst cell near it
		expect(threat.around({ x: 10, z: 110 }, 16).enemy).toBe(hot[0].enemy)
		expect(threat.around({ x: 20, z: 20 }, 8).enemy).toBe(0)
		// what the enemy's reach fades to, a cell on
		const beside = threat.at({ x: 20, z: 90 })
		expect(beside.enemy).toBeLessThan(expansion.enemy)
		// no point, and off the map: zeros, so that a question about a base not known needs no guard
		expect(threat.at(undefined)).toEqual({ friendly: 0, enemy: 0, net: 0 })
		expect(threat.at({ x: -3, z: 5 })).toEqual({ friendly: 0, enemy: 0, net: 0 })
		expect(threat.at({ x: 500, z: 500 })).toEqual({ friendly: 0, enemy: 0, net: 0 })
		expect(threat.around(undefined, 10)).toEqual({ friendly: 0, enemy: 0, net: 0 })
		// every cell with something in it, in the grid's order
		const cells = threat.cells()
		expect(cells.length).toBeGreaterThan(2)
		expect(cells.map((cell) => cell.row * 16 + cell.col)).toEqual([...cells.map((cell) => cell.row * 16 + cell.col)].sort((a, b) => a - b))
		// made once a think, when first asked
		expect(view.threat).toBe(threat)
		expect(threat.built).toBe(true)
		expect(look(world).view.threat.built).toBe(false)
	})

	it('reads by layer: soldiers reach nothing in the air, an archer and a tower both', async () => {
		const world = await raided()
		row(world, 'flyer', PLAYER, 2, { x: 30, z: 100 })
		const { view } = look(world)
		const { threat } = view
		expect(threat.at({ x: 20, z: 100 }, { layer: 'air' }).enemy).toBe(0)
		// the flyers' strength is on the ground layer (they hit the ground) and in the air (they hit the air too)
		expect(threat.at({ x: 30, z: 100 }, { layer: 'air' }).friendly).toBeGreaterThan(0)
		expect(threat.at({ x: 30, z: 100 }).friendly).toBeGreaterThan(0)
		// a archer of theirs makes the air over the expansion a threat
		world.spawn('archer', ENEMY, { x: 27, z: 106 })
		const later = look(world).view.threat
		expect(later.at({ x: 20, z: 100 }, { layer: 'air' }).enemy).toBeGreaterThan(0)
		expect(later.at({ x: 20, z: 100 }, { layer: 'air' }).enemy).toBeLessThan(later.at({ x: 20, z: 100 }).enemy)
		// the tower reaches both layers at the main
		expect(later.at({ x: 28, z: 20 }, { layer: 'air' }).friendly).toBeGreaterThan(0)
		expect(later.hot({ layer: 'air' })[0]).toMatchObject({ col: 2, row: 12 })
	})

	it('counts allies as friendly, and an enemy tower seen before only when asked for the remembered', async () => {
		const world = await raided()
		row(world, 'soldier', ALLY, 3, { x: 60, z: 20 })
		const tower = world.spawn('tower', ENEMY, { x: 100, z: 20 })
		const scout = world.spawn('soldier', PLAYER, { x: 92, z: 20 })
		run(world, 2)
		const seen = look(world).view.threat
		expect(seen.at({ x: 60, z: 20 }).friendly).toBeGreaterThan(0)
		expect(seen.at({ x: 100, z: 20 }).enemy).toBeGreaterThan(0)
		// the scout falls: the tower is remembered, out of sight (the fallen keep their sight a moment)
		world.kill(scout)
		run(world, 4)
		const { view } = look(world)
		expect(view.byId(tower.id)?.visible).toBe(false)
		expect(view.threat.at({ x: 100, z: 20 }).enemy).toBe(0)
		expect(view.threat.at({ x: 100, z: 20 }, { remembered: true }).enemy).toBeGreaterThan(0)
		expect(view.threat.hot({ remembered: true })).toEqual(view.threat.hot())
		// what an ally holds, under threat, for the ally
		row(world, 'soldier', ENEMY, 2, { x: 64, z: 20 })
		run(world, 1)
		const allied = look(world).view.threat
		expect(allied.hot().some((cell) => cell.col === 7 && cell.row === 2)).toBe(false)
		expect(allied.hot({ owner: ALLY })[0]).toMatchObject({ col: 7, row: 2 })
	})

	it('is the brain’s, made anew each think, and the knowledge’s sightings carry strength', async () => {
		const world = await raided()
		const brain = seat(world)
		run(world, 2)
		const first = brain.threat
		expect(first).toBe(brain.view.threat)
		expect(first.at({ x: 20, z: 100 }).enemy).toBeGreaterThan(0)
		const sighting = brain.knowledge.enemy.armySeen()[0]
		expect(sighting).toMatchObject({ count: 4 })
		expect(sighting.strength).toBeCloseTo(brain.strength.of('soldier') * 4, 3)
		expect(brain.strength.odds(brain.view.mine.fighters(), sighting.types)).toBe(0.5)
		run(world, 1)
		expect(brain.threat).not.toBe(first)
	})

	it('plays the same game twice, two computers weighing each other', async () => {
		const make = async () => {
			const world = await testWorld(flatTerrain(96))
			world.spawn('hall', PLAYER, { x: 14, z: 14 })
			world.spawn('mine', NEUTRAL, { x: 26, z: 14 })
			for (let i = 0; i < 4; i++) world.spawn('worker', PLAYER, { x: 16 + i * 1.3, z: 19 })
			row(world, 'soldier', PLAYER, 3, { x: 20, z: 24 })
			world.spawn('hall', ENEMY, { x: 80, z: 80 })
			world.spawn('mine', NEUTRAL, { x: 68, z: 80 })
			for (let i = 0; i < 4; i++) world.spawn('worker', ENEMY, { x: 78 - i * 1.3, z: 75 })
			row(world, 'soldier', ENEMY, 3, { x: 70, z: 70 })
			world.computers.seat(PLAYER, { enemyBases: [{ x: 80, z: 80 }], settings: { army: { firstAttack: 5, waveSize: 2 } } })
			world.computers.seat(ENEMY, { enemyBases: [{ x: 14, z: 14 }], settings: { army: { firstAttack: 5, waveSize: 2 } } })
			return world
		}
		expect(await checkDeterminism(make, { ticks: 600, from: 150, rules: fixture })).toEqual({ twice: null, fromSave: null })
	}, 120_000)
})
