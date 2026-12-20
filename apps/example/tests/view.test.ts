/**
 * The computer player's view (AI plan A2): the snapshot indexed once and asked as sets, every query checked against
 * walking the snapshot by hand on a random picture; what is in sight against what is remembered; the roles of unit
 * types, declared and inferred, narrowed to a player's own; bases, mines, regions, names, the game's own data and
 * events; the view a brain hands its modules; and two computers playing the same game twice
 */
import { describe, expect, it } from 'vitest'
import {
	createMap,
	createWorldFromMap,
	defineComponent,
	defineEvent,
	type EntityState,
	LocalSession,
	type PlayerInit,
	Rng,
	type World,
	builtSoFar
} from '@v12-engine/engine'
import { AiView, defineBrain, inferRoles, type RoleTable, UnitSet } from '@v12-engine/engine/ai'
import { checkDeterminism, flatTerrain, run, testWorld as engineWorld } from '@v12-engine/engine/testing'
import { melee } from '#example/games/melee/index'
import { ENEMY, NEUTRAL, PLAYER, testWorld } from './helpers'

const ALLY = 3
const CREEPS = 4

/** Five players: the neutral one, the player and an ally on one team, an enemy, and the creeps */
const PLAYERS: PlayerInit[] = [
	{ id: NEUTRAL, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
	{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1], resources: { gold: 500, lumber: 200 } },
	{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0], resources: { gold: 500, lumber: 200 } },
	{ id: ALLY, name: 'Ally', team: 1, color: [0, 1, 0], resources: { gold: 500, lumber: 200 } },
	{ id: CREEPS, name: 'Creeps', team: 1000, color: [0.4, 0.4, 0.3], creeps: true }
]

/** A world with everyone in it, and nothing on the ground yet */
const fiveSided = (size = 96) => engineWorld(melee, { terrain: flatTerrain(size), players: PLAYERS })

/** The view of a player's seat, as a brain would take it: a session of its own, one picture */
function look(world: World, player = PLAYER, before?: AiView): { session: LocalSession; view: AiView } {
	const session = before?.session instanceof LocalSession ? before.session : new LocalSession(world, player)
	return { session, view: new AiView(session.snapshot(), session, { before }) }
}

const ids = (entities: Iterable<EntityState>) => [...entities].map((entity) => entity.id)

/**
 * A crowded picture: the player's base and army, an ally's, an enemy's near enough to be in sight, creeps and mines
 * and trees about, placed by a seeded die so that the picture is the same every run and still arbitrary
 */
async function crowded(): Promise<World> {
	const world = await fiveSided(128)
	const rng = new Rng(5)
	const spot = (around: { x: number; z: number }, spread: number) => ({
		x: around.x + rng.range(-spread, spread),
		z: around.z + rng.range(-spread, spread)
	})
	const home = { x: 40, z: 40 }
	world.spawn('townhall', PLAYER, home)
	world.spawn('keep', PLAYER, { x: 40, z: 60 })
	for (let i = 0; i < 3; i++) world.spawn('farm', PLAYER, spot(home, 12))
	world.spawn('barracks', PLAYER, { x: 52, z: 44 })
	world.spawn('tower', PLAYER, { x: 46, z: 30 })
	for (let i = 0; i < 8; i++) world.spawn('peasant', PLAYER, spot(home, 10))
	for (let i = 0; i < 10; i++) world.spawn('footman', PLAYER, spot({ x: 60, z: 40 }, 8))
	for (let i = 0; i < 6; i++) world.spawn('rifleman', PLAYER, spot({ x: 60, z: 40 }, 8))
	world.spawn('catapult', PLAYER, { x: 58, z: 48 })
	world.spawn('gryphon', PLAYER, { x: 62, z: 36 })
	world.spawn('priest', PLAYER, { x: 56, z: 42 })
	world.spawn('oathbreaker', PLAYER, { x: 60, z: 44 })
	world.spawn('goldmine', NEUTRAL, { x: 28, z: 40 })
	world.spawn('goldmine', NEUTRAL, { x: 100, z: 100 })
	for (let i = 0; i < 12; i++) world.spawn('tree', NEUTRAL, spot({ x: 40, z: 24 }, 6))
	world.spawn('townhall', ALLY, { x: 40, z: 90 })
	for (let i = 0; i < 4; i++) world.spawn('footman', ALLY, spot({ x: 48, z: 90 }, 4))
	// the enemy's camp is in sight of the army, its hall is not
	world.spawn('townhall', ENEMY, { x: 110, z: 20 })
	for (let i = 0; i < 6; i++) world.spawn('footman', ENEMY, spot({ x: 76, z: 40 }, 4))
	world.spawn('barracks', ENEMY, { x: 72, z: 48 })
	for (let i = 0; i < 3; i++) world.spawn('gnoll', CREEPS, spot({ x: 68, z: 46 }, 2))
	world.spawn('gnoll', CREEPS, { x: 120, z: 120 })
	// a farm under construction, and a few with nothing to do
	world.spawn('farm', PLAYER, { x: 30, z: 52 }, { underConstruction: true })
	world.step()
	return world
}

describe('the view', () => {
	it('sorts the picture into sets, as walking the snapshot would', async () => {
		const world = await crowded()
		const { session, view } = look(world)
		const { registry } = session
		const snapshot = view.snapshot
		const player = (id: number) => snapshot.players.find((player) => player.id === id)!
		const relation = (entity: EntityState) => player(entity.owner).relation
		const isCreep = (entity: EntityState) => !!player(entity.owner).creeps
		const isResource = (entity: EntityState) => registry.unit(entity.type).kind === 'resource'
		const walk = (keep: (entity: EntityState) => boolean) => ids(snapshot.entities.filter(keep))
		expect(ids(view.all)).toEqual(ids(snapshot.entities))
		expect(ids(view.mine)).toEqual(walk((entity) => entity.owner === PLAYER))
		expect(ids(view.allies)).toEqual(walk((entity) => relation(entity) === 'ally' && !isResource(entity)))
		expect(ids(view.enemies)).toEqual(walk((entity) => relation(entity) === 'enemy' && !isCreep(entity) && entity.visible))
		expect(ids(view.hostile)).toEqual(walk((entity) => relation(entity) === 'enemy' && entity.visible))
		expect(ids(view.creeps)).toEqual(walk((entity) => isCreep(entity) && entity.visible))
		expect(ids(view.resources)).toEqual(walk(isResource))
		expect(view.mine.length).toBeGreaterThan(30)
		expect(view.enemies.length).toBeGreaterThan(0)
		expect(view.creeps.length).toBe(3)
		expect(view.allies.length).toBe(5)
		// the hall out of sight is not in the picture at all: nothing to remember yet
		expect(
			view.enemies
				.known()
				.buildings()
				.map((entity) => entity.type)
		).toEqual(['barracks'])
		for (const entity of snapshot.entities) expect(view.byId(entity.id)).toBe(entity)
		expect(view.byId(99999)).toBeUndefined()
		expect(view.players.map((player) => player.id)).toEqual([NEUTRAL, PLAYER, ENEMY, ALLY, CREEPS])
	})

	it('answers every query as a walk over the snapshot does', async () => {
		const world = await crowded()
		const { session, view } = look(world)
		const { registry } = session
		const def = (entity: EntityState) => registry.unit(entity.type)
		const check = (set: UnitSet, walk: (entity: EntityState) => boolean) => expect(ids(set)).toEqual(ids(view.all.filter(walk)))
		expect(view.all.items).toBe(view.snapshot.entities)
		check(view.mine.ofType('townhall'), (e) => e.owner === PLAYER && (e.type === 'townhall' || !!def(e).provides?.includes('townhall')))
		expect(view.mine.ofType('townhall').map((entity) => entity.type)).toEqual(['townhall', 'keep'])
		check(view.all.withRole('worker'), (e) => e.type === 'peasant')
		check(view.all.withTag('ranged'), (e) => !!def(e).attacks?.some((attack) => attack.projectileSpeed))
		check(view.all.fighters(), (e) => def(e).kind === 'unit' && !!def(e).attacks?.length && !(def(e).harvester && def(e).builds?.length))
		check(view.mine.workers(), (e) => e.owner === PLAYER && e.type === 'peasant')
		check(view.all.buildings(), (e) => def(e).kind === 'building')
		check(view.all.units(), (e) => def(e).kind === 'unit')
		check(view.mine.heroes(), (e) => e.owner === PLAYER && !!def(e).hero)
		check(view.mine.idle(), (e) => e.owner === PLAYER && !!e.own && !e.own.order && !e.own.hidden)
		check(view.all.visible(), (e) => e.visible)
		check(view.all.alive(), (e) => e.health > 0)
		check(view.mine.finished(), (e) => e.owner === PLAYER && builtSoFar(e) === undefined)
		expect(view.mine.buildings().length - view.mine.buildings().finished().length).toBe(1)
		check(view.resources.ofResource('gold'), (e) => def(e).resource?.id === 'gold' && (e.resource ?? 0) > 0)
		check(view.resources.ofResource('lumber'), (e) => def(e).resource?.id === 'lumber' && (e.resource ?? 0) > 0)
		check(view.all.ofOwner(ALLY), (e) => e.owner === ALLY)
		check(
			view.all.where((e, d) => d.kind === 'unit' && e.health > 100),
			(e) => def(e).kind === 'unit' && e.health > 100
		)
		// near: a small set is scanned, a big one asked of the grid; both in the snapshot's order
		const near = (entities: UnitSet, at: { x: number; z: number }, radius: number) =>
			ids(entities.filter((e) => (e.x - at.x) ** 2 + (e.z - at.z) ** 2 <= radius * radius))
		expect(view.all.length).toBeGreaterThan(24)
		expect(view.creeps.length).toBeLessThanOrEqual(24)
		for (const [at, radius] of [
			[{ x: 40, z: 40 }, 12],
			[{ x: 60, z: 40 }, 9],
			[{ x: 70, z: 60 }, 4],
			[{ x: 0, z: 0 }, 50],
			[{ x: 128, z: 128 }, 30],
			[{ x: 64, z: 64 }, 200],
			[{ x: 76, z: 40 }, 0.5]
		] as const) {
			expect(ids(view.all.near(at, radius)), `all near ${at.x},${at.z} within ${radius}`).toEqual(near(view.all, at, radius))
			expect(ids(view.mine.near(at, radius)), `mine near ${at.x},${at.z}`).toEqual(near(view.mine, at, radius))
			expect(ids(view.creeps.near(at, radius)), `creeps near ${at.x},${at.z}`).toEqual(near(view.creeps, at, radius))
			expect(ids(view.all.units().near(at, radius)), `units near ${at.x},${at.z}`).toEqual(near(view.all.units(), at, radius))
		}
		// nearest and the middle
		const home = { x: 40, z: 40 }
		const byHand = [...view.resources].sort((a, b) => (a.x - home.x) ** 2 + (a.z - home.z) ** 2 - ((b.x - home.x) ** 2 + (b.z - home.z) ** 2))[0]
		expect(view.resources.nearest(home)).toBe(byHand)
		expect(new UnitSet(view).nearest(home)).toBeUndefined()
		expect(new UnitSet(view).centre()).toBeUndefined()
		const army = view.mine.fighters()
		const middle = army.centre()!
		expect(middle.x).toBeCloseTo(army.items.reduce((sum, e) => sum + e.x, 0) / army.length)
		expect(middle.z).toBeCloseTo(army.items.reduce((sum, e) => sum + e.z, 0) / army.length)
		// ids, has, and
		expect(view.mine.has(view.mine.first()!.id)).toBe(true)
		expect(view.mine.has(view.enemies.first()!.id)).toBe(false)
		expect(view.mine.at(-1)).toBe(view.mine.items[view.mine.length - 1])
		expect(ids(view.enemies.and(view.creeps))).toEqual(ids(view.all.filter((e) => view.enemies.has(e.id) || view.creeps.has(e.id))))
		expect(ids(view.mine.and(view.mine))).toEqual(ids(view.mine))
		// sets chain, and read as arrays
		const chained = view.mine.units().near(home, 10).workers().idle()
		expect(chained).toBeInstanceOf(UnitSet)
		expect(ids(chained)).toEqual(
			ids(view.mine.filter((e) => e.type === 'peasant' && (e.x - home.x) ** 2 + (e.z - home.z) ** 2 <= 100 && !e.own?.order))
		)
		expect([...chained]).toEqual(chained.items)
		let counted = 0
		chained.forEach(() => counted++)
		expect(counted).toBe(chained.length)
		expect(chained.every((e) => e.type === 'peasant')).toBe(true)
		expect(chained.some((e) => e.type === 'footman')).toBe(false)
		expect(chained.find((e) => e.type === 'peasant')).toBe(chained.first())
		// `map` and `filter` give plain arrays, as on an array; `where` a set
		expect(Array.isArray(view.mine.filter(() => true))).toBe(true)
		expect(view.mine.map((e) => e.id)).toEqual(ids(view.mine))
		expect(view.mine.where(() => true)).toBeInstanceOf(UnitSet)
	})

	it('has `enemies` as what is in sight, and `enemies.known()` with the structures remembered', async () => {
		const world = await testWorld(flatTerrain(96))
		world.spawn('townhall', PLAYER, { x: 20, z: 20 })
		const scout = world.spawn('footman', PLAYER, { x: 60, z: 60 })
		const theirs = world.spawn('barracks', ENEMY, { x: 66, z: 60 })
		const theirMan = world.spawn('footman', ENEMY, { x: 64, z: 64 })
		world.step()
		const first = look(world)
		expect(ids(first.view.enemies)).toEqual([theirs.id, theirMan.id])
		expect(first.view.enemies.known()).toBe(first.view.enemies)
		// out of sight: the building is remembered, the unit is simply gone
		world.kill(scout)
		run(world, 0.5)
		const then = look(world, PLAYER, first.view)
		expect(ids(then.view.enemies)).toEqual([])
		expect(ids(then.view.hostile)).toEqual([])
		expect(ids(then.view.enemies.known())).toEqual([theirs.id])
		expect(then.view.enemies.known().first()!.visible).toBe(false)
		expect(ids(then.view.enemies.known().buildings())).toEqual([theirs.id])
		expect(ids(then.view.hostile.known())).toEqual([theirs.id])
		// a narrowed set remembers nothing more
		expect(then.view.enemies.buildings().known()).toBe(then.view.enemies.buildings())
		expect(then.view.byId(theirs.id)?.visible).toBe(false)
	})

	it('finds what unit types are for: inferred by the rules written down, declared where the game says', async () => {
		const world = await crowded()
		const { view } = look(world)
		const { roles } = view
		const of = (type: string) => [...roles.of(type)].sort()
		expect(of('peasant')).toEqual(['gatherer', 'worker'])
		expect(of('acolyte')).toEqual(['gatherer', 'worker'])
		expect(of('townhall')).toEqual(['hall'])
		expect(of('keep')).toEqual(['hall'])
		expect(of('castle')).toEqual(['hall'])
		expect(of('gravehold')).toEqual(['hall'])
		// takes lumber, but the race has halls: not one
		expect(of('lumbermill')).toEqual([])
		expect(of('graveyard')).toEqual(['workshop'])
		expect(of('cursedMine')).toEqual(['topper'])
		expect(of('farm')).toEqual(['supply'])
		expect(of('boneSpire')).toEqual(['supply'])
		expect(of('barracks')).toEqual(['barracks'])
		expect(of('crypt')).toEqual(['barracks'])
		expect(of('altar')).toEqual(['altar'])
		expect(of('blacksmith')).toEqual(['workshop'])
		expect(of('tower')).toEqual(['tower'])
		expect(of('footman')).toEqual(['soldier'])
		expect(of('catapult')).toEqual(['siege', 'soldier'])
		expect(of('gryphon')).toContain('air')
		expect(of('priest')).toEqual(expect.arrayContaining(['caster', 'healer', 'soldier']))
		expect(of('oathbreaker')).toEqual(['hero'])
		expect(of('goldmine')).toEqual([])
		expect(of('tree')).toEqual([])
		// the Restless' ghoul, as melee declares it: both at once, and said so
		expect(of('ghoul')).toEqual(['gatherer', 'soldier'])
		expect(roles.explain('ghoul')).toBe('declared: gatherer, soldier')
		expect(roles.explain('peasant')).toContain('worker: gathers and builds')
		expect(roles.explain('nothing')).toBe('no roles')
		// the scout of a race is the fastest of its soldiers
		const speed = (unit: { stats: { moveSpeed?: number } }) => unit.stats.moveSpeed ?? 0
		const fastest = (race: string) =>
			melee.units
				.filter(
					(unit) => unit.race === race && unit.kind === 'unit' && unit.attacks?.length && !unit.hero && !(unit.harvester && unit.builds?.length)
				)
				.sort((a, b) => speed(b) - speed(a))[0].id
		expect(roles.types('scout').map((def) => def.id)).toEqual(expect.arrayContaining([fastest('human'), fastest('undead')]))
		// the tags the kit infers
		expect(roles.tags('footman')).toEqual(['melee'])
		expect(roles.tags('rifleman')).toEqual(['ranged', 'hitsAir'])
		expect(roles.hasTag('catapult', 'ranged')).toBe(true)
		// by role, in the game's order
		expect(
			roles
				.types('hall')
				.map((def) => def.id)
				.slice(0, 3)
		).toEqual(['townhall', 'keep', 'castle'])
		expect(roles.types('hall').map((def) => def.id)).toEqual(expect.arrayContaining(['gravehold', 'hallOfBones', 'duskCitadel']))
		expect(roles.report().topper).toEqual(['cursedMine'])
		expect(roles.hints('ghoul')).toEqual({ role: ['gatherer', 'soldier'] })
		expect(roles.hints('footman')).toBeUndefined()
		// what is the player's own: the humans', not the Restless', the first of a kind first
		expect(view.typesOf('hall').map((def) => def.id)).toEqual(['townhall', 'keep', 'castle'])
		expect(view.typesOf('worker').map((def) => def.id)).toEqual(['peasant'])
		expect(view.typesOf('topper')).toEqual([])
		expect(view.typesOf('barracks').map((def) => def.id)).toEqual(['barracks', 'aviary'])
		expect(view.roleOf(view.mine.ofType('townhall').first()!)).toEqual(['hall'])
		expect(view.hasRole('ghoul', 'soldier')).toBe(true)
		expect(view.inspect()).toMatchObject({ roles: { hall: ['townhall', 'keep', 'castle'], worker: ['peasant'] } })
	})

	it('takes a game’s own roles in place of the inference, the declared ones over either, and keeps them between thinks', async () => {
		const world = await crowded()
		const session = new LocalSession(world, PLAYER)
		const own = (): RoleTable => ({ peasant: { roles: ['hero'], tags: ['serf'] }, ghoul: { roles: ['hero'], tags: [] } })
		const view = new AiView(session.snapshot(), session, { roles: own })
		expect(view.roles.of('peasant')).toEqual(['hero'])
		expect(view.roles.tags('peasant')).toEqual(['serf'])
		expect(view.roles.of('townhall')).toEqual([])
		// declared still wins over the game's finder
		expect(view.roles.of('ghoul')).toEqual(['gatherer', 'soldier'])
		expect(view.roles.explain('peasant')).toBe('declared: hero')
		// the inference alone, as a table
		const table = inferRoles(session.registry)
		expect(table.peasant.roles).toEqual(['worker', 'gatherer'])
		expect(table.ghoul.roles).toEqual(['gatherer', 'soldier'])
		expect(table.ghoul.why).toHaveLength(2)
		// the next think keeps the roles and the reach, until the player has a type it could not make
		world.step()
		const next = new AiView(session.snapshot(), session, { before: view })
		expect(next.roles).toBe(view.roles)
		expect(next.reachable).toBe(view.reachable)
		expect(next.typesOf('hall')).toBe(view.typesOf('hall'))
		world.spawn('ghoul', PLAYER, { x: 44, z: 44 })
		world.step()
		const given = new AiView(session.snapshot(), session, { before: next })
		expect(given.roles).toBe(view.roles)
		expect(given.reachable).not.toBe(view.reachable)
		expect(given.reachable.has('ghoul')).toBe(true)
		expect(view.reachable.has('ghoul')).toBe(false)
		// the game's table knows no barracks; the ghoul, declared a soldier, is the player's own now
		expect(given.typesOf('barracks')).toEqual([])
		expect(given.typesOf('soldier').map((def) => def.id)).toEqual(['ghoul'])
		expect(view.typesOf('soldier')).toEqual([])
	})

	it('reads the player’s own state, mutable for the think, and the game’s facts', async () => {
		const world = await crowded()
		const { session, view } = look(world)
		const own = view.snapshot.players.find((player) => player.id === PLAYER)!.own!
		expect(view.me).toMatchObject({ id: PLAYER, name: 'Player', team: 1, defeated: false })
		expect(view.me.resources).toEqual(own.resources)
		expect(view.me.supplyUsed).toBe(own.supplyUsed)
		expect(view.me.supplyCap).toBe(own.supplyCap)
		expect(view.me.tech).toEqual(own.tech)
		expect(view.me.heroes.map((hero) => hero.type)).toEqual(['oathbreaker'])
		expect(view.me.objectives).toEqual([])
		view.me.supplyUsed += 2
		expect(view.me.supplyUsed).toBe(own.supplyUsed + 2)
		expect(view.has(['barracks'])).toBe(true)
		expect(view.has(['castle'])).toBe(false)
		expect(view.has(undefined)).toBe(true)
		expect(view.tick).toBe(world.tick)
		expect(view.time).toBeCloseTo(world.tick / world.tickRate)
		expect(view.registry).toBe(session.registry)
		expect(view.playerId).toBe(PLAYER)
		expect(view.def(view.mine.first()!)).toBe(session.registry.unit(view.mine.first()!.type))
		expect(view.player(ENEMY)?.relation).toBe('enemy')
		const creep = view.creeps.first()!
		expect(view.relation(creep)).toBe('enemy')
		expect(view.isHostile(creep)).toBe(true)
		expect(view.isCreep(creep)).toBe(true)
		expect(view.isCreep(view.enemies.first()!)).toBe(false)
		expect(view.isFriendly(view.allies.first()!)).toBe(true)
		expect(view.isFriendly(view.mine.first()!)).toBe(true)
		expect(view.isFriendly(view.enemies.first()!)).toBe(false)
		expect(view.items).toEqual([])
		// melee reports its capture points (`capturePack`): none on this map
		expect(view.report).toEqual({ captures: [] })
		expect(view.camps()).toEqual(session.camps())
		expect(view.mines().map((mine) => [mine.x, mine.z])).toEqual([
			[28, 40],
			[100, 100]
		])
		expect(view.canPlace('farm', { x: 40, z: 40 })).toBe(false)
		expect(view.canPlace('farm', { x: 44, z: 48 })).toBe(session.canPlace('farm', { x: 44, z: 48 }))
		expect(view.findPath({ x: 40, z: 44 }, { x: 60, z: 44 })).not.toBeNull()
	})

	it('knows home and the bases: around what takes deposits, home first, a far building a base of its own', async () => {
		const world = await testWorld(flatTerrain(128))
		const hall = world.spawn('townhall', PLAYER, { x: 30, z: 30 })
		const farm = world.spawn('farm', PLAYER, { x: 36, z: 24 })
		const barracks = world.spawn('barracks', PLAYER, { x: 24, z: 38 })
		const mill = world.spawn('lumbermill', PLAYER, { x: 40, z: 36 })
		const expansion = world.spawn('townhall', PLAYER, { x: 100, z: 100 })
		const outpost = world.spawn('farm', PLAYER, { x: 106, z: 94 })
		const lone = world.spawn('tower', PLAYER, { x: 60, z: 110 })
		world.spawn('goldmine', NEUTRAL, { x: 112, z: 100 })
		world.step()
		const { view } = look(world)
		expect(view.home()?.id).toBe(hall.id)
		const bases = view.bases()
		expect(bases.map((base) => base.centre.id)).toEqual([hall.id, expansion.id, lone.id])
		expect(bases[0].at).toEqual({ x: 30, z: 30 })
		// the mill takes deposits too, but it is of home's base, not one of its own
		expect(ids(bases[0].buildings).sort()).toEqual([hall.id, farm.id, barracks.id, mill.id].sort())
		expect(ids(bases[1].buildings).sort()).toEqual([expansion.id, outpost.id].sort())
		expect(ids(bases[2].buildings)).toEqual([lone.id])
		expect(view.bases()).toBe(bases)
		expect(view.resourcesNear(bases[1]).map((mine) => mine.type)).toEqual(['goldmine'])
		expect(view.resourcesNear(bases[0]).length).toBe(0)
		expect(view.resourcesNear({ x: 112, z: 100 }, 1)).toHaveLength(1)
		// with nothing that takes deposits, around any building
		const bare = await testWorld(flatTerrain(96))
		const first = bare.spawn('tower', PLAYER, { x: 20, z: 20 })
		bare.spawn('tower', PLAYER, { x: 26, z: 20 })
		const far = bare.spawn('barracks', PLAYER, { x: 70, z: 70 })
		bare.step()
		const bareView = look(bare).view
		expect(bareView.home()?.id).toBe(first.id)
		expect(bareView.bases().map((base) => [base.centre.id, base.buildings.length])).toEqual([
			[first.id, 2],
			[far.id, 1]
		])
		const nothing = await testWorld(flatTerrain(48))
		nothing.spawn('footman', PLAYER, { x: 20, z: 20 })
		nothing.step()
		expect(look(nothing).view.home()).toBeUndefined()
		expect(look(nothing).view.bases()).toEqual([])
	})

	it('answers by the map’s regions and by name, for what the player knows of', async () => {
		const map = createMap({ width: 64, depth: 64 })
		map.regions.push({ id: 1, name: 'gate', shape: { kind: 'circle', x: 40, z: 40, radius: 6 } })
		map.regions.push({ id: 2, name: 'yard', shape: { kind: 'rect', x: 10, z: 10, width: 8, depth: 4 } })
		const world = await createWorldFromMap({ map, rules: melee, seed: 1 })
		const hall = world.spawn('townhall', PLAYER, { x: 20, z: 20 }, { name: 'keep' })
		const watcher = world.spawn('footman', PLAYER, { x: 36, z: 40 })
		const theirs = world.spawn('tower', ENEMY, { x: 42, z: 40 }, { name: 'gate' })
		world.spawn('footman', ENEMY, { x: 60, z: 60 }, { name: 'far' })
		world.step()
		const { view } = look(world)
		expect(view.regions.map((region) => region.name)).toEqual(['gate', 'yard'])
		expect(view.region('gate')?.shape).toEqual({ kind: 'circle', x: 40, z: 40, radius: 6 })
		expect(view.inRegion('gate', { x: 42, z: 40 })).toBe(true)
		expect(view.inRegion('gate', { x: 50, z: 40 })).toBe(false)
		expect(view.inRegion('yard', { x: 13, z: 11 })).toBe(true)
		expect(view.inRegion('yard', { x: 13, z: 13 })).toBe(false)
		expect(view.inRegion('nowhere', { x: 40, z: 40 })).toBe(false)
		expect(view.named('keep')?.id).toBe(hall.id)
		expect(view.named('gate')?.id).toBe(theirs.id)
		expect(view.named('gate')?.name).toBe('gate')
		// what it has not seen it does not know of, by name or at all
		expect(view.named('far')).toBeUndefined()
		expect(view.byId(hall.id)?.name).toBe('keep')
		expect(view.mine.find((entity) => entity.name === undefined && entity.id === watcher.id)).toBeDefined()
		// a structure remembered out of sight keeps its name; a name given later is known at the next look
		world.kill(watcher)
		world.setName(hall, 'home')
		run(world, 0.5)
		const then = look(world, PLAYER, view).view
		expect(then.named('gate')?.visible).toBe(false)
		expect(then.named('home')?.id).toBe(hall.id)
		expect(then.named('keep')).toBeUndefined()
		// the other side knows the names of what it sees
		const theirView = look(world, ENEMY).view
		expect(theirView.named('far')).toBeDefined()
		expect(theirView.named('keep')).toBeUndefined()
	})

	it('reads what the game replicates to the player: components, its own events, the engine’s events', async () => {
		const glow = defineComponent<{ color: string }>({ id: 'test.viewGlow', replicate: 'everyone' })
		const secret = defineComponent<number>({ id: 'test.viewSecret', replicate: 'owner' })
		const horn = defineEvent<{ at: number }>({ id: 'test.viewHorn', replicate: 'everyone' })
		// the game's own, listed in it
		const game = { ...melee, components: [...(melee.components ?? []), glow, secret], events: [...(melee.events ?? []), horn] }
		const world = await testWorld(flatTerrain(64), { game })
		const mine = world.spawn('footman', PLAYER, { x: 20, z: 20 })
		const theirs = world.spawn('footman', ENEMY, { x: 24, z: 20 })
		mine.set(glow, { color: 'blue' })
		mine.set(secret, 7)
		theirs.set(glow, { color: 'red' })
		theirs.set(secret, 9)
		world.addSystem({ name: 'test.horn', update: (world) => world.events.emit(horn, { at: world.tick }) })
		// the seat is there before the tick: a session is told the events of the ticks it sits through
		const session = new LocalSession(world, PLAYER)
		world.step()
		const view = new AiView(session.snapshot(), session)
		expect(view.component(view.byId(mine.id)!, glow)).toEqual({ color: 'blue' })
		expect(view.component(view.byId(mine.id)!, secret)).toBe(7)
		expect(view.component(view.byId(theirs.id)!, glow)).toEqual({ color: 'red' })
		expect(view.component(view.byId(theirs.id)!, secret)).toBeUndefined()
		// emitted during the tick, which the picture is of the end of
		expect(view.events.game(horn)).toEqual([{ at: world.tick - 1 }])
		expect(view.events.of('game')).toHaveLength(1)
		expect(view.events.of('death')).toEqual([])
		expect(view.events.all).toBe(view.snapshot.events)
		world.kill(theirs)
		world.step()
		const then = look(world, PLAYER, view).view
		expect(then.events.of('death').map((event) => event.id)).toEqual([theirs.id])
		expect(then.events.game(horn)).toHaveLength(1)
	})

	it('is what a brain hands its modules: one reading of the one picture, roles in the report', async () => {
		const world = await testWorld(flatTerrain(64))
		world.spawn('townhall', ENEMY, { x: 40, z: 40 })
		world.spawn('peasant', ENEMY, { x: 44, z: 44 })
		const seen: { same: boolean; tick: number; workers: number }[] = []
		const brain = defineBrain({
			id: 'test.viewing',
			modules: [
				{
					id: 'look',
					think(ai) {
						seen.push({ same: ai.view.snapshot === ai.snapshot && ai.view.tick === ai.tick, tick: ai.tick, workers: ai.view.mine.workers().length })
					}
				}
			]
		})
		const seat = world.computers.seat(ENEMY, { every: 1, brain })
		run(world, 3)
		expect(seen.length).toBeGreaterThanOrEqual(2)
		expect(seen.every((look) => look.same && look.workers === 1)).toBe(true)
		expect(new Set(seen.map((look) => look.tick)).size).toBe(seen.length)
		const computer = (seat as unknown as { computer: { inspect(): Record<string, unknown>; view: AiView } }).computer
		expect(computer.inspect()).toMatchObject({ brain: 'test.viewing', roles: { hall: ['townhall', 'keep', 'castle'], worker: ['peasant'] } })
		expect(computer.view.roles).toBeDefined()
	})

	it('plays the same game twice, read through the view by two computers', async () => {
		const make = async () => {
			const world = await testWorld(flatTerrain(96))
			world.spawn('townhall', PLAYER, { x: 14, z: 14 })
			world.spawn('goldmine', NEUTRAL, { x: 26, z: 14 })
			for (let i = 0; i < 4; i++) world.spawn('peasant', PLAYER, { x: 16 + i * 1.3, z: 19 })
			world.spawn('townhall', ENEMY, { x: 80, z: 80 })
			world.spawn('goldmine', NEUTRAL, { x: 68, z: 80 })
			for (let i = 0; i < 4; i++) world.spawn('peasant', ENEMY, { x: 78 - i * 1.3, z: 75 })
			world.computers.seat(PLAYER, { enemyBases: [{ x: 80, z: 80 }], settings: { army: { firstAttack: 5, waveSize: 2 } } })
			world.computers.seat(ENEMY, { enemyBases: [{ x: 14, z: 14 }], settings: { army: { firstAttack: 5, waveSize: 2 } } })
			return world
		}
		expect(await checkDeterminism(make, { ticks: 600, from: 150, rules: melee })).toEqual({ twice: null, fromSave: null })
	}, 120_000)
})
