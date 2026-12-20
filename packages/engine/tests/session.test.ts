import { describe, expect, it } from 'vitest'
import {
	applyBuff,
	createRegistry,
	defineComponent,
	createWorld,
	decodeSave,
	encodeSave,
	type EntityState,
	footprintOf,
	loadWorld,
	LocalSession,
	placementCells,
	saveWorld,
	siteOf,
	type Snapshot
} from '@v12-engine/engine'
import { endSharedCaptures, shareCaptures } from '#engine/session/local'
import { fixtureGame, flatTerrain, run, testWorld as worldOf, worldHash } from '@v12-engine/engine/testing'

const NEUTRAL = 0
const PLAYER = 1
const ENEMY = 2
const game = fixtureGame()
const testWorld = () => worldOf(game)

describe('session', () => {
	it('only tells a player what their team can see', async () => {
		const world = await testWorld()
		const mine = world.spawn('soldier', PLAYER, { x: 8, z: 8 })
		const near = world.spawn('soldier', ENEMY, { x: 12, z: 8 })
		const far = world.spawn('soldier', ENEMY, { x: 40, z: 40 })
		const session = new LocalSession(world, PLAYER)
		world.issue({ type: 'order', player: ENEMY, entities: [near.id, far.id], order: { type: 'hold' } })
		world.issue({ type: 'order', player: PLAYER, entities: [mine.id], order: { type: 'hold' } })
		run(world, 0.5)

		const snapshot = session.snapshot()
		const ids = snapshot.entities.map((entity) => entity.id)
		expect(ids).toContain(mine.id)
		expect(ids).toContain(near.id)
		expect(ids).not.toContain(far.id)

		// orders, queues and the like are for the owner only
		expect(snapshot.entities.find((entity) => entity.id === mine.id)!.own?.order).toBe('hold')
		expect(snapshot.entities.find((entity) => entity.id === near.id)!.own).toBeUndefined()
		expect(snapshot.players.find((player) => player.id === PLAYER)!.own?.resources.gold).toBe(1000)
		expect(snapshot.players.find((player) => player.id === ENEMY)!.own).toBeUndefined()
		expect(JSON.stringify(snapshot)).not.toContain(`"id":${far.id},`)
	})

	it('tells the owner where its queued orders go, and nothing for a unit with none queued (RV87)', async () => {
		const world = await testWorld()
		const walker = world.spawn('soldier', PLAYER, { x: 8, z: 8 })
		const idle = world.spawn('soldier', PLAYER, { x: 8, z: 12 })
		const session = new LocalSession(world, PLAYER)
		world.issue({ type: 'order', player: PLAYER, entities: [walker.id], order: { type: 'move', point: { x: 30, z: 8 } } })
		world.issue({ type: 'order', player: PLAYER, entities: [walker.id], order: { type: 'move', point: { x: 30, z: 30 } }, queue: true })
		world.issue({ type: 'order', player: PLAYER, entities: [walker.id], order: { type: 'move', point: { x: 8, z: 30 } }, queue: true })
		run(world, 0.2)
		const own = (id: number) => session.snapshot().entities.find((entity) => entity.id === id)!.own!
		expect(own(walker.id).waypoints).toEqual([
			{ x: 30, z: 30 },
			{ x: 8, z: 30 }
		])
		expect(own(walker.id).goal).toBeDefined()
		expect(own(idle.id)).not.toHaveProperty('waypoints')
	})

	it('says which cells of a building’s ground are in the way, row by row from its corner (RV88)', async () => {
		const world = await testWorld()
		const session = new LocalSession(world, PLAYER)
		const barracks = world.registry.unit('barracks')
		const { w, d } = footprintOf(barracks)
		const point = { x: 20, z: 20 }
		const site = siteOf(barracks, point)
		// ground the player has seen: unexplored ground is in the way for the preview
		world.fog.reveal(world.player(PLAYER).team, 20, 20, 12)
		expect(session.placeCells(barracks.id, point)).toEqual(Array.from({ length: w * d }, () => false))
		// a supply depot on the ground by its corner: its corner cell in the way, its far one not
		world.spawn('supply', PLAYER, { x: site.cellX - 0.5, z: site.cellZ - 0.5 })
		run(world, 0.1)
		const blocked = session.placeCells(barracks.id, point)!
		expect(blocked).toHaveLength(w * d)
		expect(blocked[0]).toBe(true)
		expect(blocked.at(-1)).toBe(false)
		expect(session.canPlace(barracks.id, point)).toBe(false)
		// the same, worked out from what is given
		expect(placementCells(barracks, point, () => true)).toEqual(Array.from({ length: w * d }, () => false))
		expect(
			placementCells(
				barracks,
				point,
				() => true,
				(x, z) => x !== site.cellX + 1 || z !== site.cellZ
			)!.indexOf(true)
		).toBe(1)
		expect(placementCells({ ...barracks, builtOn: 'gold' }, point, () => true)).toBeUndefined()
	})

	it('describes what everyone is told of an entity once between the seats of a host, each player’s own on a copy (FH2)', async () => {
		const world = await testWorld()
		const mine = world.spawn('soldier', PLAYER, { x: 8, z: 8 })
		const theirs = world.spawn('soldier', ENEMY, { x: 12, z: 8 })
		const player = new LocalSession(world, PLAYER)
		const enemy = new LocalSession(world, ENEMY)
		world.issue({ type: 'order', player: ENEMY, entities: [theirs.id], order: { type: 'hold' } })
		run(world, 0.5)
		const of = (snapshot: Snapshot, id: number): EntityState => snapshot.entities.find((entity) => entity.id === id)!
		// apart, each session describes for itself
		expect(of(player.snapshot(), theirs.id)).not.toBe(of(enemy.snapshot(), theirs.id))
		// a host's round: the one the player does not own is the very object the enemy's copy was made from
		shareCaptures(world)
		try {
			const seen = of(player.snapshot(), theirs.id)
			const owned = of(enemy.snapshot(), theirs.id)
			expect(seen.own).toBeUndefined()
			expect(owned.own?.order).toBe('hold')
			expect(owned).not.toBe(seen)
			const { own: _own, components: _components, ...rest } = owned
			expect(rest).toEqual({ ...seen, components: undefined, stock: undefined })
			// the shared object was not changed by the owner's copy
			expect(seen.own).toBeUndefined()
			// and the owner's own unit for its other seat too
			expect(of(enemy.snapshot(), mine.id).own).toBeUndefined()
			expect(of(player.snapshot(), mine.id).own).toBeDefined()
		} finally {
			endSharedCaptures(world)
		}
		// the round over: a change in the same tick is seen
		theirs.health -= 10
		expect(of(player.snapshot(), theirs.id).health).toBe(theirs.health)
	})

	it('remembers buildings the way they were last seen', async () => {
		const world = await testWorld()
		const scout = world.spawn('soldier', PLAYER, { x: 30, z: 30 })
		const farm = world.spawn('supply', ENEMY, { x: 34, z: 30 })
		const session = new LocalSession(world, PLAYER)
		run(world, 0.5)
		expect(session.snapshot().entities.find((entity) => entity.id === farm.id)?.visible).toBe(true)

		world.issue({ type: 'order', player: PLAYER, entities: [scout.id], order: { type: 'move', point: { x: 6, z: 6 } } })
		run(world, 12, () => {
			session.snapshot()
			return false
		})
		world.damage(farm, 200)
		const remembered = session.snapshot().entities.find((entity) => entity.id === farm.id)!
		expect(remembered.visible).toBe(false)
		expect(remembered.health).toBe(farm.def.stats.health)

		// torn down while nobody was looking: it stays on the map until someone comes back
		world.kill(farm)
		run(world, 0.5)
		expect(session.snapshot().entities.some((entity) => entity.id === farm.id)).toBe(true)
		world.issue({ type: 'order', player: PLAYER, entities: [scout.id], order: { type: 'move', point: { x: 30, z: 30 } } })
		run(world, 12)
		expect(session.snapshot().entities.some((entity) => entity.id === farm.id)).toBe(false)
	})

	it('forgets, when the fog comes back, what was seen only while it was lifted', async () => {
		const world = await testWorld()
		const scout = world.spawn('soldier', PLAYER, { x: 30, z: 30 })
		const scouted = world.spawn('supply', ENEMY, { x: 34, z: 30 })
		const unexplored = world.spawn('supply', ENEMY, { x: 44, z: 44 })
		const session = new LocalSession(world, PLAYER)
		world.issue({ type: 'order', player: PLAYER, entities: [scout.id], order: { type: 'hold' } })
		run(world, 0.5)
		const known = () => session.snapshot().entities.map((entity) => entity.id)
		expect(known()).not.toContain(unexplored.id)

		world.fog.setRevealed(world.player(PLAYER).team, true)
		run(world, 0.5)
		expect(known()).toContain(unexplored.id)

		world.fog.setRevealed(world.player(PLAYER).team, false)
		run(world, 0.5)
		// what the scout saw stays as it was last seen; what only the lifted fog showed is gone
		expect(known()).toContain(scouted.id)
		expect(known()).not.toContain(unexplored.id)
	})

	it('reports what happened in sight, and nothing else', async () => {
		const world = await testWorld()
		world.spawn('soldier', PLAYER, { x: 8, z: 8 })
		const seen = world.spawn('worker', ENEMY, { x: 10, z: 8 })
		const unseen = world.spawn('worker', ENEMY, { x: 40, z: 40 })
		const session = new LocalSession(world, PLAYER)
		session.update(0.5)
		world.kill(seen)
		world.kill(unseen)
		const events = session.update(0.1).flatMap((snapshot) => snapshot.events)
		expect(events).toContainEqual(expect.objectContaining({ type: 'death', id: seen.id }))
		expect(events).not.toContainEqual(expect.objectContaining({ type: 'death', id: unseen.id }))
	})

	it('speaks for its own player only', async () => {
		const world = await testWorld()
		const theirs = world.spawn('soldier', ENEMY, { x: 10, z: 10 })
		const mine = world.spawn('soldier', PLAYER, { x: 12, z: 10 })
		const session = new LocalSession(world, PLAYER)
		// claiming to be someone else changes nothing
		session.send({ type: 'order', entities: [theirs.id], order: { type: 'move', point: { x: 30, z: 30 } }, player: ENEMY } as never)
		session.send({ type: 'order', entities: [mine.id], order: { type: 'hold' } })
		session.update(0.2)
		expect(theirs.orders).toHaveLength(0)
		expect(mine.orders[0].type).toBe('hold')
	})

	it('ignores commands that point at things the player cannot know', async () => {
		const world = await testWorld()
		const mine = world.spawn('soldier', PLAYER, { x: 8, z: 8 })
		const hidden = world.spawn('soldier', ENEMY, { x: 40, z: 40 })
		const session = new LocalSession(world, PLAYER)
		session.update(0.5)
		session.send({ type: 'order', entities: [mine.id], order: { type: 'attack', target: hidden.id } })
		session.update(0.2)
		expect(mine.orders).toHaveLength(0)

		// a right-click on it is a right-click on the ground
		session.send({ type: 'smart', entities: [mine.id], point: { x: 20, z: 8 }, target: hidden.id })
		session.update(0.2)
		expect(mine.orders[0].type).toBe('move')
		expect(mine.orders[0].init.target).toBeUndefined()
	})

	it('resolves a right-click per unit', async () => {
		const world = await testWorld()
		world.spawn('hall', PLAYER, { x: 12, z: 24 })
		const mine = world.spawn('mine', 0, { x: 24, z: 24 })
		const worker = world.spawn('worker', PLAYER, { x: 18, z: 22 })
		const soldier = world.spawn('soldier', PLAYER, { x: 18, z: 26 })
		const session = new LocalSession(world, PLAYER)
		session.update(0.5)
		session.send({ type: 'smart', entities: [worker.id, soldier.id], point: mine.pos, target: mine.id })
		session.update(0.2)
		expect(worker.orders[0].type).toBe('harvest')
		expect(soldier.orders[0].type).toBe('move')
	})
})

describe('session and scenery', () => {
	const ids = (session: LocalSession) => new Map(session.snapshot().entities.map((entity) => [entity.id, entity.visible]))

	it('shows trees in sight, and the ones out of sight as they were last seen', async () => {
		// (on a map explored from the start every tree is known from the first moment: `fogRules.test`)
		const world = await testWorld()
		const scout = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		const near = world.spawn('tree', NEUTRAL, { x: 12.5, z: 10.5 })
		const far = world.spawn('tree', NEUTRAL, { x: 40.5, z: 40.5 })
		const session = new LocalSession(world, PLAYER)
		run(world, 0.2)
		expect(ids(session).get(near.id)).toBe(true)
		expect(ids(session).has(far.id)).toBe(false)

		order(world, scout, { x: 38, z: 38 })
		run(world, 12, () => ids(session).get(far.id) === true)
		expect(ids(session).get(near.id)).toBe(false)

		// felled while nobody looks: still there for the player until someone does
		world.kill(near)
		run(world, 0.2)
		expect(ids(session).get(near.id)).toBe(false)
		order(world, scout, { x: 10, z: 10 })
		run(world, 12, () => !ids(session).has(near.id))
		expect(ids(session).has(near.id)).toBe(false)
	})

	it('shows a tree planted in sight at once, not at the next look around', async () => {
		const world = await testWorld()
		world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		const session = new LocalSession(world, PLAYER)
		run(world, 0.2)
		// right after the fog was worked out: the next time is ticks away
		run(world, 1, () => world.tick % 3 === 1)
		const tree = world.spawn('tree', NEUTRAL, { x: 12.5, z: 10.5 })
		expect(ids(session).get(tree.id)).toBe(true)
	})
})

const order = (world: Awaited<ReturnType<typeof testWorld>>, unit: { id: number; owner: number }, point: { x: number; z: number }) =>
	world.issue({ type: 'order', player: unit.owner, entities: [unit.id], order: { type: 'move', point } })

describe('what a game reports', () => {
	it("goes into each player's snapshot, for that player", async () => {
		const world = await createWorld({
			terrain: flatTerrain(),
			rules: { ...fixtureGame(), report: (w, player) => ({ wave: Math.floor(w.time), mine: player }) },
			players: [
				{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] },
				{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] }
			]
		})
		run(world, 2.1)
		expect(new LocalSession(world, PLAYER).snapshot().report).toEqual({ wave: 2, mine: PLAYER })
		expect(new LocalSession(world, ENEMY).snapshot().report).toEqual({ wave: 2, mine: ENEMY })
		// a game that reports nothing sends nothing
		expect(createRegistry(fixtureGame()).report).toBe(null)
	})
})

describe('what a player is told of reveals (L7)', () => {
	it('is its own, and the enemy’s only where it sees', async () => {
		const world = await testWorld()
		world.spawn('soldier', PLAYER, { x: 8, z: 8 })
		world.spawn('soldier', ENEMY, { x: 40, z: 40 })
		const enemyTeam = world.player(ENEMY).team
		const ours = world.reveal(world.player(PLAYER).team, { x: 30, z: 30 }, 4, 10)
		// where the enemy's scouting spell looks: once sent to everyone
		const theirs = world.reveal(enemyTeam, { x: 20, z: 40 }, 4, 10)
		const onUs = world.reveal(enemyTeam, { x: 8, z: 8 }, 4, 10)
		world.step()
		const told = new LocalSession(world, PLAYER).snapshot().reveals.map((reveal) => reveal.id)
		expect(told).toContain(ours.id)
		expect(told).toContain(onUs.id)
		expect(told).not.toContain(theirs.id)
		const watching = new LocalSession(world, PLAYER, { observer: true }).snapshot().reveals.map((reveal) => reveal.id)
		expect(watching).toEqual(expect.arrayContaining([ours.id, theirs.id, onUs.id]))
	})
})

describe('what a team remembers of the map (L12)', () => {
	/** A player who scouted the enemy's hall, and whose scout is gone: the hall is out of sight */
	async function scouted() {
		const world = await testWorld()
		const scout = world.spawn('soldier', PLAYER, { x: 30, z: 26 })
		const hall = world.spawn('hall', ENEMY, { x: 30, z: 30 })
		world.step()
		const first = new LocalSession(world, PLAYER)
		expect(first.snapshot().entities.some((entity) => entity.id === hall.id && entity.visible)).toBe(true)
		world.kill(scout)
		run(world, 0.5)
		return { world, hall, first }
	}

	it('stays with a player who comes back, as it was last seen', async () => {
		const { world, hall, first } = await scouted()
		first.dispose()
		// a new connection, as the page was loaded again
		const back = new LocalSession(world, PLAYER)
		const remembered = back.snapshot().entities.find((entity) => entity.id === hall.id)
		expect(remembered).toMatchObject({ visible: false })
	})

	it('comes back with a save', async () => {
		const { world, hall } = await scouted()
		const loaded = await loadWorld(decodeSave(encodeSave(saveWorld(world))), { rules: game })
		expect(new LocalSession(loaded, PLAYER).snapshot().entities.some((entity) => entity.id === hall.id && !entity.visible)).toBe(true)
	})

	it('is no team’s that only an observer saw', async () => {
		const world = await testWorld()
		const hall = world.spawn('hall', ENEMY, { x: 30, z: 30 })
		world.step()
		new LocalSession(world, PLAYER, { observer: true }).snapshot()
		expect(new LocalSession(world, PLAYER).snapshot().entities.some((entity) => entity.id === hall.id)).toBe(false)
	})
})

describe('a session run on until something holds (EQ2, Play to)', () => {
	it('runs tick by tick to the moment asked, as the game at its pace does, and stops there', async () => {
		const ran = await testWorld()
		const paced = await testWorld()
		for (const world of [ran, paced]) {
			const walker = world.spawn('soldier', PLAYER, { x: 8, z: 8 })
			world.issue({ type: 'order', player: PLAYER, entities: [walker.id], order: { type: 'move', point: { x: 30, z: 20 } } })
		}
		const fast = new LocalSession(ran, PLAYER)
		fast.speed = 0
		const result = fast.runUntil((world) => world.tick >= 90)
		expect(result).toEqual({ ticks: 90, reached: true, over: false })
		expect(ran.tick).toBe(90)
		const slow = new LocalSession(paced, PLAYER)
		while (paced.tick < 90) slow.update(paced.dt)
		expect(worldHash(ran)).toBe(worldHash(paced))
		// what holds already runs nothing; what happened is in the next snapshot, paused as it is
		expect(fast.runUntil((world) => world.tick >= 10).ticks).toBe(0)
		expect(fast.update(0.1)).toHaveLength(1)
	})

	it('stops at most so many ticks, at a deadline, and with the game over', async () => {
		const world = await testWorld()
		const session = new LocalSession(world, PLAYER)
		expect(session.runUntil(() => false, { most: 12 })).toEqual({ ticks: 12, reached: false, over: false })
		expect(session.runUntil(() => false, { deadline: -1 }).ticks).toBe(7)
		world.winner = PLAYER
		expect(session.runUntil(() => false)).toEqual({ ticks: 0, reached: false, over: true })
	})
})

describe('what a snapshot tells again (perf round 2: the snapshot)', () => {
	const of = (session: LocalSession, id: number): EntityState => session.snapshot().entities.find((entity) => entity.id === id)!

	it('hands back the very state of last time for an entity nothing happened to, a new one for each thing told that changed', async () => {
		const world = await testWorld()
		const mine = world.spawn('soldier', PLAYER, { x: 8, z: 8 })
		// in sight, too far to pick a fight
		const theirs = world.spawn('soldier', ENEMY, { x: 17, z: 8 })
		const session = new LocalSession(world, PLAYER)
		run(world, 0.2)
		let before = of(session, mine.id)
		let seen = of(session, theirs.id)
		run(world, 0.1)
		expect(of(session, mine.id)).toBe(before)
		expect(of(session, theirs.id)).toBe(seen)

		// its health
		theirs.health -= 10
		seen = of(session, theirs.id)
		expect(seen).not.toBe(before)
		expect(seen.health).toBe(theirs.health)
		// a buff on it (and the stats it brings)
		applyBuff(world, theirs, 'guarded', 5)
		expect(of(session, theirs.id)).not.toBe(seen)
		seen = of(session, theirs.id)
		expect(seen.buffs).toEqual(['guarded'])
		expect(seen.stats?.armor).toBeDefined()
		// its stats alone, by its owner's research
		world.player(ENEMY).setUpgrade('armour', 1)
		expect(of(session, theirs.id)).not.toBe(seen)
		expect(of(session, theirs.id).stats?.armor).toBeGreaterThan(seen.stats!.armor!)

		// an order of one of the player's own, standing where it is
		world.issue({ type: 'order', player: PLAYER, entities: [mine.id], order: { type: 'hold' } })
		run(world, 0.1)
		const held = of(session, mine.id)
		expect(held).not.toBe(before)
		expect(held.own?.order).toBe('hold')
		expect(held.busy).toBe(true)
		run(world, 0.1)
		expect(of(session, mine.id)).toBe(held)
		// an ability's cooldown
		mine.abilities[0].cooldown = 3
		before = of(session, mine.id)
		expect(before).not.toBe(held)
		expect(before.own?.abilities?.[0].cooldown).toBe(3)
		mine.abilities[0].cooldown = 0

		// its place: a new state each tick on its way, with its own part as it was once its goal is told
		world.issue({ type: 'order', player: PLAYER, entities: [mine.id], order: { type: 'move', point: { x: 8, z: 30 } } })
		run(world, 0.1)
		const walking = of(session, mine.id)
		expect(walking).not.toBe(before)
		expect(walking.own?.goal).toEqual({ x: 8, z: 30 })
		run(world, 0.1)
		const further = of(session, mine.id)
		expect(further).not.toBe(walking)
		expect(further.z).toBeGreaterThan(walking.z)
		expect(further.own).toBe(walking.own)
		world.dispose()
	})

	it('tells a replicated component again as the same object while its data says the same, anew once it changes', async () => {
		const mark = defineComponent<{ count: number; notes: string[] }>({ id: 'test.mark', replicate: 'everyone' })
		const world = await worldOf({ ...game, components: [mark] })
		const theirs = world.spawn('soldier', ENEMY, { x: 17, z: 8 })
		world.spawn('soldier', PLAYER, { x: 8, z: 8 })
		theirs.set(mark, { count: 1, notes: ['a'] })
		const session = new LocalSession(world, PLAYER)
		run(world, 0.1)
		const seen = of(session, theirs.id)
		expect(seen.components?.['test.mark']).toEqual({ count: 1, notes: ['a'] })
		// a copy, not the game's own
		expect(seen.components?.['test.mark']).not.toBe(theirs.get(mark))
		run(world, 0.1)
		expect(of(session, theirs.id)).toBe(seen)
		theirs.get(mark)!.notes.push('b')
		const changed = of(session, theirs.id)
		expect(changed).not.toBe(seen)
		expect(changed.components?.['test.mark']).toEqual({ count: 1, notes: ['a', 'b'] })
		world.dispose()
	})

	it('tells a unit anew for a player whose side it joined or left, and the seats of a host keep sharing their objects across rounds', async () => {
		const world = await testWorld()
		const theirs = world.spawn('soldier', ENEMY, { x: 17, z: 8 })
		world.spawn('soldier', PLAYER, { x: 8, z: 8 })
		const player = new LocalSession(world, PLAYER)
		const enemy = new LocalSession(world, ENEMY)
		run(world, 0.1)
		shareCaptures(world)
		let seen = of(player, theirs.id)
		let owned = of(enemy, theirs.id)
		endSharedCaptures(world)
		expect(seen.own).toBeUndefined()
		expect(owned.own).toBeDefined()
		run(world, 0.1)
		shareCaptures(world)
		expect(of(player, theirs.id)).toBe(seen)
		expect(of(enemy, theirs.id)).toBe(owned)
		endSharedCaptures(world)

		world.sides.setRelation(ENEMY, PLAYER, 'ally')
		world.sides.setRelation(PLAYER, ENEMY, 'ally')
		const allied = of(player, theirs.id)
		expect(allied).not.toBe(seen)
		expect(allied.own).toBeDefined()
		world.sides.setRelation(ENEMY, PLAYER, null)
		world.sides.setRelation(PLAYER, ENEMY, null)
		seen = of(player, theirs.id)
		expect(seen).not.toBe(allied)
		expect(seen.own).toBeUndefined()
		world.dispose()
	})

	it('checks what it tells again against describing it anew (debugChecks.snapshots)', async () => {
		const world = await testWorld()
		world.spawn('soldier', PLAYER, { x: 8, z: 8 })
		// another's: what everyone is told of it is what the player is told, as it is
		const theirs = world.spawn('soldier', ENEMY, { x: 17, z: 8 })
		const session = new LocalSession(world, PLAYER)
		run(world, 0.1)
		session.snapshot()
		// what nothing compares, as it never changes: a field the check would have to catch if it did
		theirs.told!.id = 999
		expect(() => session.snapshot()).toThrow(/Stale entity state: soldier#\d+ for player 1 says id 999/)
		world.dispose()
	})
})
