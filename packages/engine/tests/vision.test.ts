/**
 * Vision (E2E-PLAN AB18), the vision pack (`visionPack`): a unit revealed for a time wherever it goes (Hunter's mark,
 * Stalker's Prowl, `revealUnit`), camouflage seen only from near (Harpooner's Deepwater Dive, Stalker), and true
 * sight that finds the invisible and the camouflaged (a Sentry Ward against a Wind Walk, a Seer Lens). What the rules
 * see, each player's snapshot and the fog agree
 */
import { afterEach, describe, expect, it } from 'vitest'
import {
	type AbilityDef,
	applyBuff,
	type BuffDef,
	camouflageOf,
	checkRules,
	concealmentPack,
	defineCellLayer,
	editableFields,
	effectFields,
	type Entity,
	LocalSession,

	revealUnit,
	type Rules,
	type UnitTypeDef,
	visionPack,
	type World
} from '@v12-engine/engine'
import { checkDeterminism, order, run, testWorld } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2
const US = 1
const THEM = 2

const unit = (id: string, abilities: string[], more: Partial<UnitTypeDef> = {}): UnitTypeDef => ({
	id,
	name: id,
	kind: 'unit',
	radius: 0.5,
	stats: { health: 1000, mana: 1000, attackDamage: 20, attackSpeed: 1, attackRange: 1, moveSpeed: 4 },
	sight: 10,
	attacks: [{ damagePoint: 0.3, acquisitionRange: 0 }],
	abilities,
	...more
})

const buffs: BuffDef[] = [
	// Hunter's mark: the hunted is seen by the hunters wherever it goes
	{ id: 'hunted', name: 'Quarry Mark', harmful: true, duration: 3, revealed: true },
	// Harpooner's Deepwater Dive, Stalker's Prowl: seen only from near
	{ id: 'ghostwater', name: 'Deepwater Dive', duration: 8, camouflage: 4 },
	{ id: 'thrill', name: 'Prowl', duration: 6, camouflage: (_world, carrier) => (carrier.health < carrier.maxHealth ? 6 : 3) },
	// Wind Walk, and a Seer Lens that sees through it
	{ id: 'windWalk', name: 'Wind Walk', duration: 10, invisible: true },
	{ id: 'lens', name: 'Seer Lens', duration: 10, trueSight: 6 }
]

const abilities: AbilityDef[] = [
	{ id: 'mark', name: 'Quarry Mark', target: 'unit', range: 12, targets: { enemies: true }, effects: [{ type: 'buff', buff: 'hunted' }] },
	{ id: 'ghostwaterDive', name: 'Deepwater Dive', target: 'none', effects: [{ type: 'buff', buff: 'ghostwater', on: 'caster' }] },
	{
		id: 'thrillOfTheHunt',
		name: 'Prowl',
		target: 'none',
		effects: [
			{ type: 'buff', buff: 'thrill', on: 'caster' },
			{ type: 'revealUnit', radius: 25, duration: 4 }
		]
	},
	{ id: 'windWalk', name: 'Wind Walk', target: 'none', effects: [{ type: 'buff', buff: 'windWalk', on: 'caster' }] },
	{ id: 'sweep', name: 'Seer Lens', target: 'none', effects: [{ type: 'buff', buff: 'lens', on: 'caster' }] }
]

const game: Rules = {
	id: 'vision',
	name: 'Vision',
	units: [
		unit('hero', ['mark', 'ghostwaterDive', 'thrillOfTheHunt', 'windWalk', 'sweep']),
		// a Sentry Ward: finds what hides near it
		unit('sentry', [], { radius: 0.3, sight: 8, trueSight: 7, stats: { health: 50 } })
	],
	buffs,
	abilities,
	cellLayers: [defineCellLayer({ id: 'bush', name: 'Bushes' })],
	packs: [concealmentPack({ layer: 'bush' }), visionPack()]
}

const worlds: World[] = []
afterEach(() => {
	for (const world of worlds.splice(0)) world.dispose()
})

async function made(rules = game): Promise<World> {
	const world = await testWorld(rules, { size: 64 })
	worlds.push(world)
	return world
}

const cast = (world: World, caster: Entity, ability: string, target?: Entity) =>
	world.issue({ type: 'cast', player: caster.owner, entities: [caster.id], ability, ...(target && { target: target.id }) })

/** What a player is shown: whether the entity is in their snapshot, and whether their fog is lit where it stands */
function shown(world: World, player: number, entity: Entity) {
	const snapshot = new LocalSession(world, player).snapshot()
	return { inSnapshot: snapshot.entities.some((each) => each.id === entity.id), fogLit: world.fog.isVisible(world.player(player).team, entity.pos.x, entity.pos.z) }
}

describe('a unit revealed', () => {
	it("Hunter's mark: the hunted is seen wherever it goes, in the fog and in a bush, the fog lit where it stands, until the mark is gone", async () => {
		const world = await made()
		world.setCells('bush', { kind: 'rect', x: 45, z: 30, width: 4, depth: 4 }, 1)
		const hunter = world.spawn('hero', PLAYER, { x: 10, z: 30 })
		const prey = world.spawn('hero', ENEMY, { x: 16, z: 30 })
		const other = world.spawn('hero', ENEMY, { x: 45, z: 31.5 })
		world.step()
		cast(world, hunter, 'mark', prey)
		run(world, 0.5, () => prey.buffs.some((buff) => buff.id === 'hunted'))
		// into the fog, and into a bush
		world.place(prey, { x: 45, z: 30 })
		run(world, 0.2)
		expect(world.isVisibleTo(prey, US)).toBe(true)
		expect(shown(world, PLAYER, prey)).toEqual({ inSnapshot: true, fogLit: true })
		// one beside it, not marked, is not: in the fog its team sees nothing of
		expect(world.isVisibleTo(other, US)).toBe(false)
		expect(shown(world, PLAYER, other).inSnapshot).toBe(false)
		run(world, 3)
		expect(prey.buffs.some((buff) => buff.id === 'hunted')).toBe(false)
		expect(world.isVisibleTo(prey, US)).toBe(false)
		expect(shown(world, PLAYER, prey)).toEqual({ inSnapshot: false, fogLit: false })
	})

	it('revealUnit: Prowl shows every enemy within its reach for its time, one walking off and one wind-walking too', async () => {
		const world = await made()
		const stalker = world.spawn('hero', PLAYER, { x: 10, z: 30 })
		const runner = world.spawn('hero', ENEMY, { x: 30, z: 30 })
		const walker = world.spawn('hero', ENEMY, { x: 28, z: 36 })
		const far = world.spawn('hero', ENEMY, { x: 50, z: 50 })
		world.step()
		cast(world, walker, 'windWalk')
		run(world, 0.2)
		cast(world, stalker, 'thrillOfTheHunt')
		run(world, 0.2)
		order(world, [runner], { type: 'move', point: { x: 34, z: 20 } })
		run(world, 2)
		expect([world.isVisibleTo(runner, US), world.isVisibleTo(walker, US), world.isVisibleTo(far, US)]).toEqual([true, true, false])
		expect(shown(world, PLAYER, runner)).toEqual({ inSnapshot: true, fogLit: true })
		run(world, 2.2)
		expect([world.isVisibleTo(runner, US), world.isVisibleTo(walker, US)]).toEqual([false, false])
		// in code
		revealUnit(world, far, US, 1)
		run(world, 0.2)
		expect(world.isVisibleTo(far, US)).toBe(true)
	})
})

describe('camouflage', () => {
	it("Deepwater Dive: Harpooner is seen by enemies only from within 4, by his own always, and by the one he hits for a moment", async () => {
		const world = await made()
		const harpooner = world.spawn('hero', PLAYER, { x: 20, z: 30 })
		const foe = world.spawn('hero', ENEMY, { x: 27, z: 30 })
		world.step()
		cast(world, harpooner, 'ghostwaterDive')
		run(world, 0.2)
		expect(camouflageOf(world, harpooner)).toBe(4)
		// the foe sees where he stands: not him
		expect(world.fog.isVisible(THEM, harpooner.pos.x, harpooner.pos.z)).toBe(true)
		expect(world.isVisibleTo(harpooner, THEM)).toBe(false)
		expect(shown(world, ENEMY, harpooner).inSnapshot).toBe(false)
		expect(world.isVisibleTo(harpooner, US)).toBe(true)
		// his own screen draws him faded, as it does one invisible
		expect(new LocalSession(world, PLAYER).snapshot().entities.find((each) => each.id === harpooner.id)?.unseen).toBe(true)
		world.place(harpooner, { x: 23.5, z: 30 })
		run(world, 0.1)
		expect(world.isVisibleTo(harpooner, THEM)).toBe(true)
		expect(shown(world, ENEMY, harpooner).inSnapshot).toBe(true)
		world.place(harpooner, { x: 20, z: 30 })
		run(world, 0.1)
		expect(world.isVisibleTo(harpooner, THEM)).toBe(false)
		// he attacks: seen by whom he hits, for a moment
		world.issue({ type: 'order', player: PLAYER, entities: [harpooner.id], order: { type: 'attack', target: foe.id } })
		run(world, 3, () => foe.health < foe.maxHealth)
		// and off out of the foe's 4, still seen for a moment
		world.place(harpooner, { x: 18, z: 30 })
		order(world, [harpooner], { type: 'move', point: { x: 12, z: 30 } })
		run(world, 0.5)
		expect(Math.hypot(harpooner.pos.x - foe.pos.x, harpooner.pos.z - foe.pos.z)).toBeGreaterThan(5)
		expect(world.isVisibleTo(harpooner, THEM)).toBe(true)
		run(world, 2)
		expect(world.isVisibleTo(harpooner, THEM)).toBe(false)
		// his time up, he is plain to see, where the foe sees
		run(world, 6)
		world.place(harpooner, { x: 19, z: 30 })
		run(world, 0.2)
		expect(camouflageOf(world, harpooner)).toBeUndefined()
		expect(world.isVisibleTo(harpooner, THEM)).toBe(true)
	})

	it('Prowl: camouflage worked out in code, nearer while hurt', async () => {
		const world = await made()
		const stalker = world.spawn('hero', PLAYER, { x: 20, z: 30 })
		world.spawn('hero', ENEMY, { x: 25, z: 30 })
		world.step()
		cast(world, stalker, 'thrillOfTheHunt')
		run(world, 0.2)
		expect(world.isVisibleTo(stalker, THEM)).toBe(false)
		world.damage(stalker, 10)
		run(world, 0.1)
		expect(camouflageOf(world, stalker)).toBe(6)
		expect(world.isVisibleTo(stalker, THEM)).toBe(true)
	})
})

describe('true sight', () => {
	it('a Sentry Ward finds a Wind Walk and a dive within its reach, for its team, and not beyond', async () => {
		const world = await made()
		const blademaster = world.spawn('hero', ENEMY, { x: 30, z: 30 })
		const harpooner = world.spawn('hero', ENEMY, { x: 30, z: 36 })
		world.spawn('hero', PLAYER, { x: 20, z: 33 })
		world.step()
		cast(world, blademaster, 'windWalk')
		cast(world, harpooner, 'ghostwaterDive')
		run(world, 0.2)
		expect([world.isVisibleTo(blademaster, US), world.isVisibleTo(harpooner, US)]).toEqual([false, false])
		const ward = world.spawn('sentry', PLAYER, { x: 26, z: 30 })
		run(world, 0.2)
		// the Wind Walk within 7 of it, the dive not (10.8 away)
		expect([world.isVisibleTo(blademaster, US), world.isVisibleTo(harpooner, US)]).toEqual([true, false])
		expect(shown(world, PLAYER, blademaster)).toEqual({ inSnapshot: true, fogLit: true })
		// not for the other team's eyes: theirs as ever
		expect(world.isVisibleTo(ward, THEM)).toBe(true)
		world.kill(ward)
		run(world, 0.2)
		expect(world.isVisibleTo(blademaster, US)).toBe(false)
	})

	it("a Seer Lens on a hero finds what hides near it while it lasts", async () => {
		const world = await made()
		const hero = world.spawn('hero', PLAYER, { x: 20, z: 30 })
		const shaco = world.spawn('hero', ENEMY, { x: 25, z: 30 })
		world.step()
		cast(world, shaco, 'windWalk')
		run(world, 0.2)
		expect(world.isVisibleTo(shaco, US)).toBe(false)
		applyBuff(world, hero, 'lens', 1, hero)
		run(world, 0.2)
		expect(world.isVisibleTo(shaco, US)).toBe(true)
		run(world, 1)
		expect(world.isVisibleTo(shaco, US)).toBe(false)
	})
})

describe('determinism, the checks and the Data panel', () => {
	it('a seat is told what goes unseen before its eyes and what comes back, and nothing of what it never saw', async () => {
		const world = await testWorld(game)
		world.spawn('hero', PLAYER, { x: 20, z: 20 })
		const walker = world.spawn('hero', ENEMY, { x: 24, z: 20 })
		const far = world.spawn('hero', ENEMY, { x: 55, z: 55 })
		const session = new LocalSession(world, PLAYER)
		const theirs = new LocalSession(world, ENEMY)
		const told = (seat: LocalSession) => seat.snapshot().events.filter((event) => event.type === 'unseen')
		run(world, 0.2)
		expect(told(session)).toEqual([])
		applyBuff(world, walker, 'windWalk')
		applyBuff(world, far, 'windWalk')
		run(world, 0.2)
		// (its own side has it said by the unit itself: `EntityState.unseen`)
		expect(told(theirs)).toEqual([])
		expect(told(session)).toEqual([{ type: 'unseen', id: walker.id, on: true }])
		expect(told(session)).toEqual([])
		run(world, 10.2)
		expect(told(session)).toEqual([{ type: 'unseen', id: walker.id, on: false }])
		expect(session.snapshot().entities.some((each) => each.id === walker.id)).toBe(true)
	})

	it('comes out the same twice and from a save with a mark, a dive and a ward about', async () => {
		const make = async () => {
			const world = await made()
			const hunter = world.spawn('hero', PLAYER, { x: 10, z: 30 })
			const prey = world.spawn('hero', ENEMY, { x: 16, z: 30 })
			const harpooner = world.spawn('hero', ENEMY, { x: 18, z: 36 })
			world.spawn('sentry', PLAYER, { x: 14, z: 36 })
			world.step()
			cast(world, hunter, 'mark', prey)
			cast(world, harpooner, 'ghostwaterDive')
			order(world, [prey], { type: 'move', point: { x: 40, z: 30 } })
			order(world, [harpooner], { type: 'move', point: { x: 5, z: 36 } })
			return world
		}
		expect(await checkDeterminism(make, { ticks: 40, from: 0, rules: game })).toEqual({ twice: null, fromSave: null })
		expect(await checkDeterminism(make, { ticks: 40, from: 10, rules: game })).toEqual({ twice: null, fromSave: null })
	})

	it('checkRules: the fields without the pack, a camouflage under 0, revealUnit with no one to do it', () => {
		const without = checkRules({ ...game, packs: [concealmentPack({ layer: 'bush' })] })
		expect(without).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ level: 'warning', where: 'buffs.hunted.revealed' }),
				expect.objectContaining({ level: 'warning', where: 'buffs.ghostwater.camouflage' }),
				expect.objectContaining({ level: 'warning', where: 'buffs.lens.trueSight' }),
				expect.objectContaining({ level: 'warning', where: 'units.sentry.trueSight' }),
				expect.objectContaining({ level: 'error', where: 'abilities.thrillOfTheHunt.effects[1].type' })
			])
		)
		const under = checkRules({ ...game, buffs: [...buffs, { id: 'odd', name: 'Odd', camouflage: -1 }] })
		expect(under).toEqual(expect.arrayContaining([expect.objectContaining({ level: 'warning', where: 'buffs.odd.camouflage' })]))
		expect(checkRules(game).filter((problem) => problem.level === 'error')).toEqual([])
	})

	it('the Data panel offers, in a game with the pack, a buff what it reveals, hides and finds, a ward its true sight, and revealUnit its time', () => {
		const buffPaths = editableFields({ ...game, editable: 'all' }, 'buffs', buffs[0]).map((field) => field.path)
		expect(buffPaths).toEqual(expect.arrayContaining(['revealed', 'camouflage', 'trueSight']))
		expect(editableFields({ editable: 'all' }, 'buffs', { id: 'x', name: 'X' }).map((field) => field.path)).not.toContain('revealed')
		const unitPaths = editableFields({ ...game, editable: 'all' }, 'units', game.units[1]).map((field) => field.path)
		expect(unitPaths).toContain('trueSight')
		expect(effectFields(game, 'revealUnit').map((field) => field.path)).toContain('duration')
	})
})
