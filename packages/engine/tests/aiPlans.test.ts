/**
 * The build plan (AI plan B3): the tech path from what a computer player has to what it wants (a cycle refused), a
 * want of flyers making a mill, a keep and a roost; the placements (a tower at the edge towards the enemy, supply
 * behind, barracks beside barracks); a lost building built anew; the purse, one ledger: saving up for the most
 * important want, a luxury never saving, nothing promised twice, a hero's price letting the hall through and holding
 * the soldiers; a want's condition as data; a worker sent to see unexplored ground; mending; what a save keeps; and two
 * computers playing the same game twice with wants of their own. On the fixture game with a longer tech tree made
 * here: a smith after the barracks (archers need it, and it researches), a mill, a roost of flyers after the keep and
 * the mill, a castle after the keep, a healer after the keep
 */
import { constructionStarted, morphStarted, unitTrained } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import {
	type ComputerSystem,
	createWorld,
	defineHook,
	dist,
	type Rules,
	loadWorld,
	saveWorld,
	type UnitTypeDef,
	type World,
	underConstruction,
	moving
} from '@v12-engine/engine'
import {
	type Brain,
	build,
	defineBrain,
	enemyDirection,
	meleeBrain,
	type PlansOptions,
	production,
	rules,
	makerOf,
	techPath,
	techTrouble,
	type WantData,
	when
} from '@v12-engine/engine/ai'
import type { AiOptions } from '@v12-engine/engine/ai'
import { brainOf, checkDeterminism, fixtureGame, flatTerrain, run, testWorld as fixtureWorld } from '@v12-engine/engine/testing'

const NEUTRAL = 0
const PLAYER = 1
const ENEMY = 2

const fixture = fixtureGame()
const unitOf = (id: string): UnitTypeDef => fixture.units.find((def) => def.id === id)!
const building = (id: string, name: string, more: Partial<UnitTypeDef>): UnitTypeDef => ({
	id,
	name,
	kind: 'building',
	radius: 1.5,
	footprint: { w: 3, d: 3 },
	stats: { health: 1000, armor: 10 },
	sight: 9,
	cost: { gold: 100, lumber: 50 },
	buildTime: 20,
	...more
})
const changed: Record<string, Partial<UnitTypeDef>> = {
	worker: { builds: [...unitOf('worker').builds!, 'smith', 'mill', 'roost'] },
	archer: { requires: ['smith'] },
	barracks: { trains: ['soldier', 'archer', 'healer'], researches: undefined },
	keep: { upgradesTo: 'castle' }
}

/** The fixture game, its tech tree longer, the melee brain its computer */
const game: Rules = {
	...fixture,
	brains: [meleeBrain],
	units: [
		...fixture.units.map((def) => ({ ...def, ...changed[def.id] })),
		{ ...unitOf('keep'), id: 'castle', name: 'Castle', stats: { health: 2500, armor: 10 }, provides: ['hall', 'keep'], upgradesTo: undefined },
		building('smith', 'Smith', { requires: ['barracks'], researches: ['bows', 'blades', 'armour'] }),
		building('mill', 'Mill', {}),
		building('roost', 'Roost', { cost: { gold: 150, lumber: 100 }, buildTime: 25, requires: ['keep', 'mill'], trains: ['flyer'] }),
		{
			id: 'flyer',
			name: 'Flyer',
			kind: 'unit',
			radius: 0.6,
			flying: true,
			stats: { health: 200, attackDamage: 15, attackSpeed: 1, attackRange: 4, moveSpeed: 5 },
			sight: 12,
			attacks: [{ damagePoint: 0.3, acquisitionRange: 8, projectileSpeed: 15, targets: ['ground', 'air'] }],
			cost: { gold: 200, lumber: 50 },
			supply: 3,
			buildTime: 20
		},
		{
			id: 'healer',
			name: 'Healer',
			kind: 'unit',
			radius: 0.4,
			stats: { health: 100, mana: 100, manaRegen: 1, attackDamage: 5, attackSpeed: 1, attackRange: 5, moveSpeed: 4 },
			sight: 10,
			attacks: [{ damagePoint: 0.3, acquisitionRange: 7, projectileSpeed: 20 }],
			abilities: ['heal'],
			cost: { gold: 120 },
			supply: 2,
			buildTime: 15,
			requires: ['keep']
		}
	],
	upgrades: [
		{
			id: 'bows',
			name: 'Bows',
			description: '+2 damage for archers and towers',
			cost: { gold: 100, lumber: 50 },
			researchTime: 20,
			effects: [{ units: ['archer', 'tower'], stats: { attackDamage: 2 } }]
		},
		{
			id: 'blades',
			name: 'Blades',
			description: '+2 damage for soldiers and workers',
			cost: { gold: 100, lumber: 50 },
			researchTime: 20,
			effects: [{ units: ['soldier', 'worker'], stats: { attackDamage: 2 } }]
		},
		{
			id: 'armour',
			name: 'Armour',
			description: '+10 armor for soldiers',
			cost: { gold: 100, lumber: 50 },
			researchTime: 20,
			effects: [{ units: ['soldier'], stats: { armor: 10 } }]
		}
	]
}

/** A world of the game, 96 a side unless said */
const testWorld = (terrain = flatTerrain(96)) => fixtureWorld(game, { terrain })

/** The world's map unexplored for its players */
function unexplored(world: World): World {
	world.fog.exploreFromStart(false)
	return world
}

const count = (world: World, owner: number, type: string) =>
	[...world.entities.values()].filter((entity) => entity.alive && entity.owner === owner && entity.def.id === type).length

async function base(world: World, at = { x: 70, z: 70 }, workers = 5) {
	world.spawn('hall', ENEMY, at)
	world.spawn('mine', NEUTRAL, { x: at.x + 12, z: at.z })
	world.spawn('supply', ENEMY, { x: at.x - 8, z: at.z + 6 })
	world.spawn('supply', ENEMY, { x: at.x - 8, z: at.z + 9 })
	for (let i = 0; i < workers; i++) world.spawn('worker', ENEMY, { x: at.x + 2 + i * 1.3, z: at.z + 5 })
	world.player(ENEMY).resources.gold = 5000
	world.player(ENEMY).resources.lumber = 5000
}

/** A brain of the build plan alone, with its wants and options */
const planning = (plans: PlansOptions, id = 'test.plans') => defineBrain({ id, modules: [build()], settings: { plans: plans } })

/** A brain of both plans: what is built, and what is trained and researched */
const producing = (plans: PlansOptions, id = 'test.producing') => defineBrain({ id, modules: [build(), production()], settings: { plans: plans } })

const trainedBy = (world: World, owner: number) => {
	const trained: string[] = []
	world.events.on(unitTrained, ({ unit }) => unit.owner === owner && trained.push(unit.def.id))
	return trained
}

const seat = (world: World, plans: PlansOptions, options: AiOptions = {}): Brain =>
	(world.computers.seat(ENEMY, { every: 1, ...options, brain: planning(plans) }) as ComputerSystem<Brain>).computer

/** What was started for a player, in order: buildings begun, halls turned */
function started(world: World, owner: number) {
	const made: string[] = []
	world.events.on(constructionStarted, (entity) => entity.owner === owner && made.push(entity.def.id))
	world.events.on(morphStarted, ({ entity, into }) => entity.owner === owner && made.push(`${entity.def.id}→${into}`))
	return made
}

describe('the tech path', () => {
	it('walks requires, trains, builds, upgradesTo and provides from what it has to what it wants', async () => {
		const world = await testWorld()
		await base(world)
		const ai = seat(world, {})
		run(world, 2)
		const steps = (type: string) =>
			techPath(ai.view, type).steps.map((step) => `${step.how} ${step.type}${step.how === 'morph' ? ` from ${step.from}` : ''}`)
		// nothing to do for what it can make now
		expect(steps('worker')).toEqual([])
		expect(steps('supply')).toEqual([])
		// a soldier needs a barracks; a archer a smith, which needs the barracks first
		expect(steps('soldier')).toEqual(['build barracks'])
		expect(steps('archer')).toEqual(['build barracks', 'build smith'])
		// a flyer: a roost, which needs a keep (the hall turned) and a mill
		expect(steps('flyer')).toEqual(['morph keep from hall', 'build mill', 'build roost'])
		// a castle: the keep first, then the castle, each a morph; a healer needs a keep and a barracks
		expect(steps('castle')).toEqual(['morph keep from hall'])
		expect(techPath(ai.view, 'castle').steps.at(-1)).toMatchObject({ type: 'keep', for: 'castle' })
		expect(steps('healer')).toEqual(['morph keep from hall', 'build barracks'])
		// what nothing of its own makes
		expect(techTrouble(techPath(ai.view, 'creep'))).toMatch(/nothing of its own makes creep/)
		expect(techTrouble(techPath(ai.view, 'no-such-type'))).toMatch(/nothing of its own makes/)
	})

	it('counts what stands, what is under construction and what is on its way as had, and provides as the thing', async () => {
		const world = await testWorld()
		await base(world)
		world.spawn('keep', ENEMY, { x: 56, z: 70 })
		const ai = seat(world, {})
		run(world, 2)
		// the keep provides a town hall and is a keep: a flyer now wants a mill and a roost only
		expect(techPath(ai.view, 'flyer').steps.map((step) => step.type)).toEqual(['mill', 'roost'])
		// a barracks on its way (a builder sent) is had: a soldier has no steps left
		const worker = [...world.entities.values()].find((entity) => entity.owner === ENEMY && entity.def.id === 'worker')!
		world.issue({ type: 'order', player: ENEMY, entities: [worker.id], order: { type: 'build', unitType: 'barracks', point: { x: 60, z: 60 } } })
		run(world, 1)
		expect(ai.plans.build.onItsWay('barracks') + ai.plans.build.have('barracks')).toBe(1)
		expect(techPath(ai.view, 'soldier', (type) => ai.plans.build.onItsWay(type) > 0).steps).toEqual([])
	})

	it('takes a keep that may turn into a castle or a citadel: the morph into the one it wants (GP6)', async () => {
		const castle = game.units.find((def) => def.id === 'castle')!
		const forked: Rules = {
			...game,
			units: [
				...game.units.map((def) => (def.id === 'keep' ? { ...def, upgradesTo: ['castle', 'citadel'] } : def)),
				{ ...castle, id: 'citadel', name: 'Citadel', buildTime: 20 }
			]
		}
		const world = await fixtureWorld(forked, { terrain: flatTerrain(96) })
		await base(world)
		const made = started(world, ENEMY)
		const ai = seat(world, { build: { wants: [{ id: 'citadel', type: 'citadel' }] } })
		run(world, 1)
		expect(techPath(ai.view, 'citadel').steps.map((step) => `${step.how} ${step.type}`)).toEqual(['morph keep'])
		expect(makerOf(ai.view, 'citadel')).toEqual({ how: 'morph', from: 'keep' })
		run(world, 120, () => count(world, ENEMY, 'citadel') > 0)
		expect(made).toEqual(['hall→keep', 'keep→citadel'])
		expect(count(world, ENEMY, 'castle')).toBe(0)
	})

	it('refuses a cycle in the definitions, naming it', async () => {
		const unit = (id: string) => game.units.find((def) => def.id === id)!
		const twisted = {
			...game,
			units: game.units.map((def) =>
				def.id === 'smith' ? { ...def, requires: ['mill'] } : def.id === 'mill' ? { ...def, requires: ['smith'] } : def
			)
		}
		expect(unit('smith').requires).toEqual(['barracks'])
		const world = await createWorld({
			terrain: flatTerrain(96),
			rules: twisted,
			seed: 7,
			players: [
				{ id: NEUTRAL, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
				{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] }
			]
		})
		await base(world)
		const ai = seat(world, { build: { wants: [{ type: 'archer' }] } })
		run(world, 2)
		const path = techPath(ai.view, 'archer')
		expect(path.cycle).toEqual(['smith', 'mill', 'smith'])
		expect(techTrouble(path)).toMatch(/^each needs another it does not have.*smith → mill → smith/)
		// the want says so, and the plan does not try
		const want = ai.report().plans.build.wants.find((each) => each.type === 'archer')!
		expect(want.status).toMatch(/^blocked: each needs another/)
	})
})

describe('the build plan', () => {
	it('a want of flyers from a fresh base makes a mill, turns the hall into a keep, then a roost', async () => {
		const world = await testWorld()
		await base(world)
		const made = started(world, ENEMY)
		const ai = seat(world, { build: { wants: [{ id: 'flyers', type: 'flyer', count: 2 }] } })
		run(world, 150, () => count(world, ENEMY, 'roost') > 0)
		// the two prerequisites at once (both can be paid), then the roost once both stand
		expect(made.slice(0, 2).sort()).toEqual(['hall→keep', 'mill'])
		expect(made[2]).toBe('roost')
		const roost = [...world.entities.values()].find((entity) => entity.owner === ENEMY && entity.def.id === 'roost')!
		run(world, 60, () => !underConstruction(roost))
		run(world, 1)
		// the want reports its steps and where it stands: its buildings up, the flyers to be trained (the production plan's)
		const want = ai.report().plans.build.wants.find((each) => each.id === 'flyers')!
		expect(want).toMatchObject({ type: 'flyer', count: 2, have: 0, keep: true })
		expect(want.steps).toEqual(['train flyer'])
		expect(want.status).toBe('to be trained')
		// with the production plan beside it, the flyers are trained, and the want is met
		const world2 = await testWorld()
		await base(world2)
		const trained = trainedBy(world2, ENEMY)
		const both = (
			world2.computers.seat(ENEMY, {
				every: 1,
				brain: producing({ build: { wants: [{ id: 'flyers', type: 'flyer', count: 2 }] } })
			}) as ComputerSystem<Brain>
		).computer
		run(world2, 400, () => trained.filter((id) => id === 'flyer').length >= 2)
		expect(trained.filter((id) => id === 'flyer')).toHaveLength(2)
		run(world2, 1)
		expect(both.report().plans.build.wants.find((each) => each.id === 'flyers')).toMatchObject({ status: 'met', have: 2 })
		expect(both.decisions.list().some((each) => /trains a flyer: wanted/.test(each.line))).toBe(true)
		// what the plan decided is in the log
		const lines = ai.decisions.list().map((each) => each.line)
		expect(lines.some((line) => /builds a mill at \(\d+, \d+\).*on the way to flyer/.test(line))).toBe(true)
		expect(lines.some((line) => /turns its hall into a keep/.test(line))).toBe(true)
	})

	it('puts a tower at the edge towards the enemy, supply behind the hall, and barracks beside barracks', async () => {
		const world = await testWorld(flatTerrain(128))
		await base(world, { x: 80, z: 80 })
		world.spawn('barracks', ENEMY, { x: 70, z: 86 })
		const ai = seat(
			world,
			{
				build: {
					wants: [
						{ id: 'guard', type: 'tower', count: 1, priority: 5 },
						{ id: 'more', type: 'supply', count: 4, priority: 4 },
						{ id: 'second', type: 'barracks', count: 2, priority: 3 }
					],
					// a second barracks goes beside the first; the tower and the supplies by their roles' defaults
					placement: { barracks: 'cluster' }
				}
			},
			{ enemyBases: [{ x: 20, z: 20 }] }
		)
		run(world, 2)
		const towards = enemyDirection(ai, { x: 80, z: 80 })!
		expect(towards.x).toBeCloseTo(-Math.SQRT1_2, 3)
		expect(towards.z).toBeCloseTo(-Math.SQRT1_2, 3)
		run(world, 60, () => count(world, ENEMY, 'tower') > 0 && count(world, ENEMY, 'supply') >= 4 && count(world, ENEMY, 'barracks') >= 2)
		const of = (type: string) => [...world.entities.values()].filter((entity) => entity.owner === ENEMY && entity.alive && entity.def.id === type)
		const tower = of('tower')[0]
		expect(tower).toBeDefined()
		// on the enemy's side: towards (20, 20) from the hall, and no nearer the hall than its other buildings
		expect(tower.pos.x).toBeLessThanOrEqual(80.5)
		expect(tower.pos.z).toBeLessThanOrEqual(80.5)
		expect(tower.pos.x + tower.pos.z).toBeLessThan(160 - 8)
		expect(dist(tower.pos, { x: 80, z: 80 })).toBeGreaterThanOrEqual(8)
		// the new supplies behind the hall: away from the enemy
		const supplies = of('supply').filter((supply) => supply.pos.x !== 72)
		expect(supplies.length).toBeGreaterThanOrEqual(2)
		for (const supply of supplies) expect(supply.pos.x + supply.pos.z, `supply at ${supply.pos.x}, ${supply.pos.z}`).toBeGreaterThan(160)
		// the second barracks beside the first
		const barracks = of('barracks')
		expect(barracks).toHaveLength(2)
		expect(dist(barracks[0].pos, barracks[1].pos)).toBeLessThan(12)
	})

	it('leaves a lane an army walks through round what it builds, and never sends two builders to one spot', async () => {
		const world = await testWorld(flatTerrain(128))
		await base(world, { x: 80, z: 80 })
		Object.assign(world.player(ENEMY).resources, { gold: 9000, lumber: 9000 })
		const ai = seat(world, { build: { wants: [{ id: 'many', type: 'barracks', count: 6 }] } })
		run(world, 240, () => count(world, ENEMY, 'barracks') >= 6)
		const spots = [...world.entities.values()].filter((entity) => entity.owner === ENEMY && entity.alive && entity.def.id === 'barracks')
		expect(spots).toHaveLength(6)
		for (const one of spots)
			for (const other of spots)
				if (one !== other) expect(Math.max(Math.abs(one.pos.x - other.pos.x), Math.abs(one.pos.z - other.pos.z))).toBeGreaterThanOrEqual(5)
		// each spot sent for once: no builder came to find it taken
		const sent = ai.decisions.list().flatMap(({ line }) => /^builds a barracks at (\(\d+, \d+\))/.exec(line)?.[1] ?? [])
		expect(new Set(sent).size).toBe(sent.length)
	})

	it('puts nothing where no worker walks: not across the wood at the edge of its base, where the rings would look first (B1)', async () => {
		const world = await testWorld()
		await base(world)
		// a wood two deep from edge to edge, just west of the hall: all that is beyond it is free ground and in the rings
		for (let z = 1; z < world.terrain.depth - 1; z++) for (const x of [66, 67]) world.spawn('tree', NEUTRAL, { x: x + 0.5, z: z + 0.5 })
		world.step()
		const ai = seat(world, { build: { wants: [] } })
		run(world, 1)
		const mill = world.registry.unit('mill')
		const sites = Array.from({ length: 24 }, (_, ordinal) => ai.plans.build.site(mill, { near: { x: 70, z: 70 }, within: 24, ordinal }))
		expect(sites.every((site) => site !== undefined)).toBe(true)
		for (const site of sites) expect(site!.x, `a mill at ${site!.x}, ${site!.z}`).toBeGreaterThan(67)
		// nor where only the far side of the wood is painted for it, the second look of `onLayer`
		const blight = world.terrain.cellLayer('blight')
		for (let z = 60; z < 80; z++) for (let x = 40; x < 60; x++) blight[z * world.terrain.width + x] = 1
		expect(ai.plans.build.site(mill, { near: { x: 70, z: 70 }, within: 24, ordinal: 0 }, 'onLayer:blight')).toBeUndefined()
	})

	it('puts what goes up on a layer of cells (onLayer:blight) where the whole footprint is on it, and says so where it is nowhere', async () => {
		/** Blight painted round a point, so many cells out: what an undead hall spreads */
		const paint = (world: World, at: { x: number; z: number }, radius: number) => {
			const blight = world.terrain.cellLayer('blight')
			for (let z = 0; z < world.terrain.depth; z++)
				for (let x = 0; x < world.terrain.width; x++)
					if ((x + 0.5 - at.x) ** 2 + (z + 0.5 - at.z) ** 2 <= radius * radius) blight[z * world.terrain.width + x] = 1
		}
		const wants: WantData[] = [{ id: 'crypt', type: 'mill', count: 1, placement: 'onLayer:blight' }]
		const world = await testWorld()
		await base(world)
		paint(world, { x: 70, z: 70 }, 9)
		const ai = seat(world, { build: { wants } })
		run(world, 2)
		const line = ai.decisions.list().find((each) => /builds a mill at/.test(each.line))
		expect(line, 'a spot in one think').toBeDefined()
		const [, x, z] = /at \((\d+), (\d+)\)/.exec(line!.line)!.map(Number)
		// the footprint (3 by 3 round the spot) all on blight: its middle and its corners
		for (const [dx, dz] of [
			[0, 0],
			[-1, -1],
			[1, -1],
			[-1, 1],
			[1, 1]
		])
			expect(world.terrain.cellAt('blight', x + dx, z + dz)).toBe(1)

		// blight only far from home (on ground explored): the rings find none, the painted cells nearest home do
		const far = await testWorld()
		far.fog.exploreFromStart(true)
		await base(far)
		paint(far, { x: 30, z: 30 }, 4)
		const farAi = seat(far, { build: { wants } })
		run(far, 2)
		expect(farAi.decisions.list().some((each) => /builds a mill at/.test(each.line))).toBe(true)

		// no blight anywhere: no spot, and the want says why
		const bare = await testWorld()
		await base(bare)
		const bareAi = seat(bare, { build: { wants } })
		run(bare, 2)
		expect(count(bare, ENEMY, 'mill')).toBe(0)
		expect(bareAi.report().plans.build.wants.find((each) => each.id === 'crypt')?.status).toBe('no spot for a mill')
	})

	it('builds anew what is lost, where the want stands and rebuilds; not where it does not', async () => {
		const world = await testWorld()
		await base(world)
		seat(world, {
			build: {
				wants: [
					{ id: 'soldiers', type: 'barracks', count: 1 },
					{ id: 'smith', type: 'smith', count: 1, rebuild: false }
				]
			}
		})
		run(world, 120, () => count(world, ENEMY, 'smith') > 0)
		expect(count(world, ENEMY, 'barracks')).toBe(1)
		expect(count(world, ENEMY, 'smith')).toBe(1)
		for (const entity of [...world.entities.values()])
			if (entity.owner === ENEMY && (entity.def.id === 'barracks' || entity.def.id === 'smith')) world.kill(entity)
		run(world, 90, () => count(world, ENEMY, 'barracks') > 0)
		expect(count(world, ENEMY, 'barracks')).toBe(1)
		expect(count(world, ENEMY, 'smith')).toBe(0)
	})

	it('saves up for the most important want it cannot pay for, lets a luxury wait, and never promises the same gold twice', async () => {
		const world = await testWorld()
		await base(world)
		world.player(ENEMY).resources.gold = 100
		world.player(ENEMY).resources.lumber = 1000
		const made = started(world, ENEMY)
		const ai = seat(world, {
			build: {
				wants: [
					{ id: 'soldiers', type: 'barracks', count: 1, priority: 50 },
					{ id: 'more', type: 'supply', count: 3, priority: 10 },
					// a luxury: a tower with 300 gold to spare, which never holds anything
					{ id: 'guard', type: 'tower', count: 1, priority: 60, spare: 300 }
				]
			}
		})
		run(world, 1)
		// the barracks holds its price: the supply, though affordable, waits; the tower holds nothing
		let report = ai.report().plans
		expect(report.build.saving).toBe('soldiers')
		expect(report.build.wants.find((each) => each.id === 'soldiers')).toMatchObject({
			status: 'saving for a barracks',
			holds: { gold: 150, lumber: 50 }
		})
		expect(report.build.wants.find((each) => each.id === 'more')!.status).toBe('waits for the money for a supply')
		// the tower needs the barracks first, and waits for gold to spare for it
		expect(report.build.wants.find((each) => each.id === 'guard')!.status).toBe('waits for 300 gold to spare for a barracks')
		expect(report.build.wants.find((each) => each.id === 'guard')!.holds).toBeUndefined()
		expect(report.purse.held).toEqual({ soldiers: { cost: { gold: 150, lumber: 50 }, priority: 50 } })
		expect(made).toEqual([])
		// with the gold for both at once, both go the same think: each paid once out of the one purse
		world.player(ENEMY).resources.gold = 210
		// the think after the gold came: both orders out at once (the brain's picture is a tick behind its orders)
		run(world, 1, () => [...world.entities.values()].filter((entity) => entity.owner === ENEMY && entity.orders[0]?.type === 'build').length > 0)
		const sent = [...world.entities.values()].filter((entity) => entity.owner === ENEMY && entity.orders[0]?.type === 'build')
		expect(sent.map((entity) => entity.orders[0].init.unitType).sort()).toEqual(['barracks', 'supply'])
		// what the builders on their way will pay is promised, not free, until they get there
		run(world, 1)
		report = ai.report().plans
		expect(report.purse.promised.gold).toBeGreaterThan(0)
		expect(report.purse.free.gold).toBeLessThan(report.purse.promised.gold)
		run(world, 10)
		expect(made.sort()).toEqual(['barracks', 'supply'])
		expect(ai.decisions.list().some((each) => /builds a barracks/.test(each.line))).toBe(true)
	})

	it('spends what less important holders hold, and not what more important ones do', async () => {
		const world = await testWorld()
		await base(world)
		const ai = seat(world, {})
		run(world, 1)
		const { purse } = ai
		purse.begin(ai.view)
		expect(purse.free.gold).toBe(5000)
		purse.reserve('hero', { gold: 4900 }, 35)
		expect(purse.free.gold).toBe(100)
		// the soldiers (0) cannot touch the hero's gold; the hall (100) can
		expect(purse.affords({ gold: 500 })).toBe(false)
		expect(purse.affords({ gold: 500 }, 0, 100)).toBe(true)
		expect(purse.spend({ gold: 500 }, 100)).toBe(true)
		// the hold is less by what the hall took past what was free
		expect(purse.free.gold).toBe(0)
		expect(purse.reservation('hero')).toEqual({ gold: 4500 })
		expect(purse.reserved()).toEqual({ gold: 4500 })
		purse.release('hero')
		expect(purse.free.gold).toBe(4500)
		// a hold under the same name replaces the first
		purse.reserve('a', { gold: 100 })
		purse.reserve('a', { gold: 200 })
		expect(purse.free.gold).toBe(4300)
		expect(purse.shortOf({ gold: 4400 })).toBe('gold')
		expect(purse.spend({ gold: 4400 })).toBe(false)
	})

	it('a want waits for its condition, as data, and goes when it holds; priority ranks the wants', async () => {
		const world = await testWorld()
		await base(world)
		const made = started(world, ENEMY)
		const ai = seat(world, {
			build: {
				wants: [
					{ id: 'later', type: 'mill', count: 1, when: { time: { after: 20 } }, priority: 90 },
					{ id: 'now', type: 'barracks', count: 1, priority: 1 }
				]
			}
		})
		run(world, 3)
		expect(made).toEqual(['barracks'])
		expect(ai.plans.build.status('later')).toBe('waits for its condition')
		run(world, 30, () => count(world, ENEMY, 'mill') > 0)
		expect(made).toEqual(['barracks', 'mill'])
		// the wants as the plan lists them, and one taken out
		expect(ai.plans.build.list().map((each) => each.id)).toEqual(['later', 'now'])
		expect(ai.plans.build.get('now')).toMatchObject({ type: 'barracks', keep: true })
		expect(ai.plans.drop('now')).toBe(true)
		expect(ai.plans.drop('now')).toBe(false)
		expect(ai.plans.build.list().map((each) => each.id)).toEqual(['later'])
	})

	it('sends a worker to see the ground where a want goes that nobody has looked at, and builds once it is known', async () => {
		const world = unexplored(await testWorld(flatTerrain(128)))
		await base(world, { x: 90, z: 90 })
		const ai = seat(world, { build: { wants: [{ id: 'outpost', type: 'supply', count: 3, near: { x: 30, z: 30 }, within: 8 }] } })
		run(world, 2)
		// no spot in the fog: a worker goes, and the want says so
		expect(ai.plans.build.status('outpost')).toBe('no ground known at (30, 30), a worker sent to look')
		expect(ai.decisions.list().some((each) => /sends a worker to see the ground at \(30, 30\), for a supply/.test(each.line))).toBe(true)
		const walking = [...world.entities.values()].find(
			(entity) => entity.owner === ENEMY && entity.def.id === 'worker' && entity.get(moving)?.status === 'moving'
		)
		expect(walking).toBeDefined()
		run(world, 120, () => count(world, ENEMY, 'supply') >= 3)
		const outpost = [...world.entities.values()].find(
			(entity) => entity.owner === ENEMY && entity.def.id === 'supply' && dist(entity.pos, { x: 30, z: 30 }) < 12
		)
		expect(outpost).toBeDefined()
	})

	it('gives up a want that does not stand when there is no spot for it for long enough', async () => {
		const world = await testWorld()
		await base(world)
		const ai = seat(world, { build: { siteTimeout: 3 } })
		run(world, 1)
		// a hall right on the mine: nowhere in reach of the point that is free of it
		const id = ai.plans.want({ type: 'hall', count: 2, near: { x: 82, z: 70 }, within: 1 })
		run(world, 6)
		expect(ai.plans.build.get(id)).toBeUndefined()
		expect(ai.decisions.list().some((each) => /gives up on a hall: no spot for it in 3 s/.test(each.line))).toBe(true)
	})

	it('mends a damaged building when no enemy reaches it, paying as the rules say; not when told not to', async () => {
		const play = async (repair: boolean) => {
			const world = await testWorld()
			await base(world)
			const supply = [...world.entities.values()].find((entity) => entity.owner === ENEMY && entity.def.id === 'supply')!
			supply.health = Math.round(supply.maxHealth * 0.4)
			const ai = seat(world, { build: { repair } })
			run(world, 20)
			return { supply, ai, world }
		}
		const mended = await play(true)
		expect(mended.supply.health).toBeGreaterThan(mended.supply.maxHealth * 0.4)
		expect(mended.ai.decisions.list().some((each) => /mends its supply at \(\d+, \d+\): 60% gone/.test(each.line))).toBe(true)
		expect(mended.world.player(ENEMY).resources.gold).toBeLessThan(5000)
		const left = await play(false)
		expect(left.supply.health).toBe(Math.round(left.supply.maxHealth * 0.4))
	})

	it('a rule adds a want as data, and a save keeps it with every want’s memory', async () => {
		const brain = defineBrain({
			id: 'test.ruled',
			modules: [
				rules([
					when({ time: { after: 2 } })
						.once()
						.do((ai) => ai.plans.want({ id: 'guard', type: 'tower', count: 2, by: 'rule' }))
				]),
				build()
			],
			settings: { plans: { build: { wants: [{ id: 'soldiers', type: 'barracks', count: 1 }] } } }
		})
		const ruled = { ...game, brains: [brain] }
		const world = await createWorld({
			terrain: flatTerrain(96),
			rules: ruled,
			seed: 7,
			players: [
				{ id: NEUTRAL, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
				{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] }
			]
		})
		await base(world)
		world.computers.seat(ENEMY, { every: 1, brain })
		run(world, 5)
		const before = brainOf(world, ENEMY)!
		expect(before.plans.build.get('guard')).toMatchObject({ type: 'tower', count: 2, by: 'rule' })
		const memory = before.save()
		expect(memory.areas!.plans?.build?.wants.map((each) => each.id)).toEqual(['soldiers', 'guard'])
		expect(memory.areas!.plans?.build?.wants.find((each) => each.id === 'guard')?.data).toMatchObject({ type: 'tower', count: 2 })
		// the standing want is code's to give again: not in the save as data, its memory is
		expect(memory.areas!.plans?.build?.wants.find((each) => each.id === 'soldiers')?.data).toBeUndefined()
		expect(memory.areas!.plans?.build?.wants.find((each) => each.id === 'soldiers')?.memory.made).toBe(1)

		const loaded = await loadWorld(saveWorld(world), { rules: ruled })
		const after = brainOf(loaded, ENEMY)!
		expect(after.plans.build.get('guard')).toMatchObject({ type: 'tower', count: 2, by: 'rule' })
		expect(after.plans.build.list().map((each) => each.id)).toEqual(['soldiers', 'guard'])
		run(loaded, 120, () => count(loaded, ENEMY, 'tower') >= 2)
		expect(count(loaded, ENEMY, 'tower')).toBe(2)
		// the rule fired once, before the save: not again
		expect(after.decisions.list().filter((each) => /rule "rule 1" fires/.test(each.line))).toHaveLength(1)
	})

	it('forgets what a save remembered of a want dropped before it is asked for again (bug 13)', async () => {
		const world = await testWorld()
		world.computers.seat(ENEMY, { every: 1, brain: defineBrain({ id: 'test.dropped', modules: [build()] }) })
		const plan = brainOf(world, ENEMY)!.plans.build
		plan.restore({ v: 1, wants: [{ id: 'later', memory: { since: 0, order: 0, made: 3 } }], added: 10 })
		expect(plan.drop('later')).toBe(true)
		plan.want({ id: 'later', type: 'tower' })
		const memory = plan.save().wants.find((each) => each.id === 'later')!.memory
		expect(memory.made).toBe(0)
		expect(memory.order).toBeGreaterThanOrEqual(10)
	})

	it('what the seat is told it wants, and where things go, is data the seat keeps; the brain’s table is under it', async () => {
		const world = await testWorld()
		await base(world)
		const wants: WantData[] = [{ id: 'guard', type: 'tower', count: 1 }]
		const ai = (
			world.computers.seat(ENEMY, {
				every: 1,
				settings: { plans: { build: { wants, placement: { tower: 'behind' }, rebuild: false, repair: false } } },
				brain: planning({ build: { placement: { tower: 'nearHome', supply: 'cluster' } } }, 'test.told')
			}) as ComputerSystem<Brain>
		).computer
		run(world, 1)
		expect(ai.plans.build.settings).toMatchObject({ placement: { tower: 'behind', supply: 'cluster' }, rebuild: false, repair: false })
		expect(ai.plans.build.get('guard')).toMatchObject({ type: 'tower', keep: true })
		expect(ai.report().profile).toMatchObject({
			settings: { plans: { build: { wants, placement: { tower: 'behind' }, rebuild: false, repair: false } } }
		})
		expect(saveWorld(world).state['core.computers']).toMatchObject({
			[ENEMY]: { options: { settings: { plans: { build: { wants, placement: { tower: 'behind' } } } } } }
		})
	})
})

describe('the production plan', () => {
	// training towards a composition by type and by tag stays in the example's `aiPlans.test.ts`, on melee
	it('counts a key that names a type and a role at once (the fixture’s `soldier`) as the type alone (bug 16)', async () => {
		const world = await testWorld()
		await base(world)
		world.spawn('barracks', ENEMY, { x: 60, z: 62 })
		world.spawn('smith', ENEMY, { x: 76, z: 60 })
		const brain = producing({ production: { supplyAhead: false, counters: 0, composition: { soldier: 3, ranged: 1 } } })
		const ai = (world.computers.seat(ENEMY, { every: 1, brain }) as ComputerSystem<Brain>).computer
		run(world, 2)
		const target = (type: string) => ai.report().plans.production.composition.find((each) => each.type === type)?.target
		expect(target('soldier')).toBeCloseTo(0.75)
		expect(target('archer')).toBeCloseTo(0.25)
	})

	it('answers what it has seen of their army: nothing that cannot hit it, and the counters pulling the shares', async () => {
		const world = await testWorld()
		await base(world)
		world.spawn('barracks', ENEMY, { x: 60, z: 62 })
		world.spawn('smith', ENEMY, { x: 76, z: 60 })
		for (let i = 0; i < 3; i++) world.spawn('flyer', PLAYER, { x: 60 + i * 2, z: 80 })
		const trained = trainedBy(world, ENEMY)
		const ai = (world.computers.seat(ENEMY, { every: 1, brain: producing({ production: { supplyAhead: false } }) }) as ComputerSystem<Brain>).computer
		run(world, 60)
		const soldiers = trained.filter((id) => id !== 'worker')
		expect(soldiers.length).toBeGreaterThan(0)
		expect(soldiers).not.toContain('soldier')
		const soldier = ai.report().plans.production.composition.find((each) => each.type === 'soldier')!
		expect(soldier.counter).toBe(0)
		expect(soldier.urge).toBeLessThanOrEqual(0)
		// told not to mind the counters, it trains soldiers as well
		const world2 = await testWorld()
		await base(world2)
		world2.spawn('barracks', ENEMY, { x: 60, z: 62 })
		world2.spawn('smith', ENEMY, { x: 76, z: 60 })
		for (let i = 0; i < 3; i++) world2.spawn('flyer', PLAYER, { x: 60 + i * 2, z: 80 })
		const trained2 = trainedBy(world2, ENEMY)
		world2.computers.seat(ENEMY, { every: 1, brain: producing({ production: { supplyAhead: false, counters: 0 } }, 'test.blind') })
		run(world2, 60)
		expect(trained2).toContain('soldier')
	})

	it('asks no more for a while for what the game keeps refusing by a rule of its own', async () => {
		const ruled: Rules = {
			...game,
			hooks: [
				...(game.hooks ?? []),
				defineHook({
					hook: 'requirement',
					id: 'test.no-archers',
					run: (_world, event) => {
						if (event.kind === 'unit' && event.id === 'archer') event.cancel('No archers')
					}
				})
			]
		}
		const world = await fixtureWorld(ruled, { terrain: flatTerrain(96) })
		await base(world)
		world.spawn('barracks', ENEMY, { x: 60, z: 62 })
		world.spawn('smith', ENEMY, { x: 76, z: 60 })
		const brain = producing({ production: { supplyAhead: false, counters: 0, composition: { archer: 3, soldier: 1 } } })
		const ai = (world.computers.seat(ENEMY, { every: 1, brain }) as ComputerSystem<Brain>).computer
		const trained = trainedBy(world, ENEMY)
		run(world, 60)
		expect(ai.plans.production.refused('archer')).toBe(true)
		// three times, and three more every quarter of a minute: not sixty
		expect(ai.stats.refused).toBeLessThan(20)
		expect(trained).toContain('soldier')
	})

	it('keeps supply ahead of what it trains next: one more of what provides supply, wanted of the build plan', async () => {
		const world = await testWorld()
		world.spawn('hall', ENEMY, { x: 70, z: 70 })
		world.spawn('mine', NEUTRAL, { x: 82, z: 70 })
		for (let i = 0; i < 5; i++) world.spawn('worker', ENEMY, { x: 72 + i * 1.3, z: 75 })
		world.player(ENEMY).resources.gold = 5000
		world.player(ENEMY).resources.lumber = 5000
		world.spawn('barracks', ENEMY, { x: 60, z: 62 })
		const ai = (world.computers.seat(ENEMY, { every: 1, brain: producing({}) }) as ComputerSystem<Brain>).computer
		// a hall alone: 12 of supply, 5 used; a soldier takes 2, and 4 are kept free beyond it
		run(world, 60, () => ai.plans.build.get('production.supply') !== undefined)
		const supply = ai.plans.build.get('production.supply')!
		expect(supply).toMatchObject({ type: 'supply', priority: 90, by: 'supply', keep: true })
		run(world, 120)
		expect(count(world, ENEMY, 'supply')).toBeGreaterThanOrEqual(2)
		expect(world.player(ENEMY).supplyUsed).toBeGreaterThan(12)
	})

	it('trains no further into upkeep than its tier, wants no supply past it, and reads none with money lying idle (RV92)', async () => {
		const upkept = {
			...game,
			upkeep: [
				{ above: 10, name: 'Low upkeep', income: 0.7 },
				{ above: 16, name: 'High upkeep', income: 0.4 }
			]
		}
		const play = async (production: NonNullable<PlansOptions['production']>, id: string) => {
			const world = await fixtureWorld(upkept, { terrain: flatTerrain(96) })
			await base(world)
			world.spawn('barracks', ENEMY, { x: 60, z: 62 })
			const ai = (
				world.computers.seat(ENEMY, { every: 1, brain: producing({ production: { counters: 0, ...production } }, id) }) as ComputerSystem<Brain>
			).computer
			run(world, 120)
			return { used: world.player(ENEMY).supplyUsed, status: ai.report().plans.production.status, supply: ai.plans.build.get('production.supply') }
		}
		// five workers and five soldiers: the next would take it past 16, into high upkeep
		const held = await play({ upkeepSpare: 1e6 }, 'test.upkeep')
		expect(held.used).toBe(15)
		expect(held.status).toBe('holds at 16 supply: a soldier would take it into upkeep')
		expect(held.supply).toBeUndefined()
		expect((await play({ upkeepSpare: 1e6, upkeepTier: 0 }, 'test.upkeep0')).used).toBe(9)
		// told to read none, or with more than 600 free: on to the supply cap
		expect((await play({ upkeepSpare: 1e6, upkeepTier: false }, 'test.noUpkeep')).used).toBeGreaterThan(20)
		expect((await play({}, 'test.idle')).used).toBeGreaterThan(20)
	}, 60_000)

	it('researches by the list given, or what the army it has uses most, with money to spare', async () => {
		const play = async (research?: string[], gold = 5000) => {
			const world = await testWorld()
			await base(world)
			world.spawn('barracks', ENEMY, { x: 60, z: 62 })
			world.spawn('smith', ENEMY, { x: 76, z: 60 })
			for (let i = 0; i < 8; i++) world.spawn('archer', ENEMY, { x: 60 + i * 1.5, z: 80 })
			world.player(ENEMY).resources.gold = gold
			const ai = (
				world.computers.seat(ENEMY, {
					every: 1,
					brain: producing({ production: { train: false, research } }, research ? 'test.listed' : 'test.uses')
				}) as ComputerSystem<Brain>
			).computer
			run(world, 3)
			return { researched: [...world.player(ENEMY).researching], ai }
		}
		// eight archers and five workers: bows is what the most of its units use
		const own = await play()
		expect(own.researched[0]).toBe('bows')
		expect(own.ai.decisions.list().some((each) => /researches bows: money to spare/.test(each.line))).toBe(true)
		// the list: the first it can
		const listed = await play(['armour', 'blades'])
		expect(listed.researched[0]).toBe('armour')
		// a luxury: not without 200 to spare
		const poor = await play(undefined, 250)
		expect(poor.researched).toEqual([])
		expect(poor.ai.plans.production.nextResearch()?.id).toBe('bows')
	})

	it('follows the game’s build order through the plans: buildings and units, each after the last, the brain’s own wants held back', async () => {
		const world = await testWorld()
		await base(world)
		const made = started(world, ENEMY)
		const trained = trainedBy(world, ENEMY)
		const ai = (
			world.computers.seat(ENEMY, {
				every: 1,
				brain: producing(
					{
						build: { wants: [{ id: 'later', type: 'mill', priority: 500 }] },
						order: ['barracks', { type: 'soldier', count: 2 }, 'smith']
					},
					'test.ordered'
				)
			}) as ComputerSystem<Brain>
		).computer
		run(world, 1)
		expect(ai.plans.following).toBe(true)
		expect(ai.report().plans.order).toEqual({ type: 'barracks', count: 1, item: 0 })
		expect(ai.plans.build.get('order')).toMatchObject({ type: 'barracks', priority: 1000, by: 'the build order' })
		run(world, 150, () => !ai.plans.following)
		expect(ai.plans.following).toBe(false)
		// the last item on its way as the order ends: its builder arrives, the soldiers come out
		run(world, 40)
		expect(made[0]).toBe('barracks')
		expect(made).toContain('smith')
		// the two of the order, and what the brain trains for itself once the order is done
		expect(trained.filter((id) => id === 'soldier').length).toBeGreaterThanOrEqual(2)
		// the mill, though it stands with the brain, waited for the order: sent after the smith, which went after the soldiers
		const lines = ai.decisions.list().map((each) => each.line)
		const at = (start: string) => lines.findIndex((line) => line.startsWith(start))
		expect(at('builds a smith')).toBeGreaterThan(at('trains a soldier'))
		expect(at('builds a mill')).toBeGreaterThan(at('builds a smith'))
		expect(ai.plans.build.get('order')).toBeUndefined()
	})
})

describe('the melee player on the build plan', () => {
	it('reports its wants and its purse, the hero’s price held under the hall and over the soldiers', async () => {
		const world = await testWorld()
		await base(world)
		world.spawn('barracks', ENEMY, { x: 60, z: 62 })
		world.spawn('altar', ENEMY, { x: 76, z: 78 })
		world.player(ENEMY).resources.gold = 300
		const ai = (
			world.computers.seat(ENEMY, {
				enemyBases: [{ x: 10, z: 10 }],
				every: 1,
				settings: { army: { firstAttack: 10000 } },
				brain: meleeBrain
			}) as ComputerSystem<Brain>
		).computer
		run(world, 2)
		const { plans } = ai.report()
		// the hero's price is held, with its priority; the melee wants stand
		expect(plans.purse.held['melee.hero']).toMatchObject({ priority: 35 })
		const ids = plans.build.wants.map((each) => each.id)
		expect(ids).toEqual(expect.arrayContaining(['melee.hall', 'melee.barracks', 'melee.altar', 'melee.workshop', 'melee.barracks2']))
		expect(plans.build.wants.find((each) => each.id === 'melee.hall')).toMatchObject({ status: 'met', have: 1, count: 1, keep: true })
		// nothing is trained while the hero is short: the soldiers wait for it
		expect(ai.view.mine.where((entity) => entity.type === 'soldier').length).toBe(0)
		expect(plans.production.status).toMatch(/waits for the money for (a soldier|an archer|a healer)/)
		expect(ai.view.me.purse).toEqual(ai.purse.free)
	})

	it('plays the same game twice, and on from a save, two computers at it with wants of their own', async () => {
		const make = async () => {
			const world = await createWorld({
				terrain: flatTerrain(64),
				rules: game,
				seed: 7,
				players: [
					{ id: NEUTRAL, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
					{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] },
					{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] }
				]
			})
			for (const [player, at] of [
				[PLAYER, { x: 14, z: 14 }],
				[ENEMY, { x: 50, z: 50 }]
			] as const) {
				world.spawn('hall', player, at)
				world.spawn('mine', NEUTRAL, { x: at.x + 12, z: at.z })
				for (let i = 0; i < 4; i++) world.spawn('worker', player, { x: at.x + 2 + i * 1.3, z: at.z + 5 })
				world.player(player).resources.gold = 800
				world.player(player).resources.lumber = 400
			}
			const wants: WantData[] = [{ id: 'guard', type: 'tower', count: 1, when: { time: { after: 10 } } }]
			world.computers.seat(PLAYER, {
				enemyBases: [{ x: 50, z: 50 }],
				settings: { army: { firstAttack: 5, waveSize: 2 }, plans: { build: { wants, placement: { supply: 'cluster' } } } }
			})
			world.computers.seat(ENEMY, {
				enemyBases: [{ x: 14, z: 14 }],
				settings: { army: { firstAttack: 5, waveSize: 2 }, plans: { build: { wants } } }
			})
			return world
		}
		expect(await checkDeterminism(make, { ticks: 600, from: 150, rules: game })).toEqual({ twice: null, fromSave: null })
	}, 120_000)
})
