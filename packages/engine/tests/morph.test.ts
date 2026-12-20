/**
 * The `morph` effect and a hero's forms (E2E-PLAN LB2, LB6): a hero turned into another unit type where it stands and
 * back, by its ability cast again, its time or its death; what it is keeps (level, items, buffs, the shares of health
 * and mana, its orders); what it learns in the form is at its own levels slot by slot, or by id as the form says, and
 * what of its own the form keeps stays as it is
 */
import { describe, expect, it } from 'vitest'
import {
	type AbilityDef,
	applyBuff,
	createItem,
	decodeSave,
	dist,
	encodeSave,
	entityMorphed,
	type Entity,
	form,
	formOf,
	type Rules,
	giveItem,
	hasBuff,
	heroOf,
	learn,
	learnsOf,
	loadWorld,
	morphedBack,
	saveWorld,
	setHeroLevel,
	slotsOf,
	statsOf,
	takeForm,
	type UnitTypeDef,
	heroesPack,
	type World
} from '@v12-engine/engine'
import { checkDeterminism, order, run, testWorld, worldHash } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2

const plain = (id: string, extra: Partial<AbilityDef> = {}): AbilityDef => ({
	id,
	name: id,
	target: 'none',
	manaCost: 10,
	cooldown: 6,
	effects: [{ type: 'damage', amount: [10, 20, 30], radius: 3 }],
	...extra
})

const shift = (id: string, effect: object): AbilityDef => ({
	id,
	name: id,
	target: 'none',
	cooldown: 1,
	effects: [{ type: 'morph', into: 'bear', ...effect }]
})

const druid: UnitTypeDef = {
	id: 'druid',
	name: 'Druid',
	kind: 'unit',
	radius: 0.5,
	inventory: 2,
	stats: { health: 400, mana: 200, attackDamage: 10, attackSpeed: 1, attackRange: 0.6, moveSpeed: 3 },
	sight: 12,
	attacks: [{ damagePoint: 0.3, acquisitionRange: 6 }],
	hero: {
		growth: { stats: { health: 50 } },
		learns: ['bolt', 'roar', 'brew', 'shift'],
		forms: { bear: { learns: ['maul', 'rend', 'charge', 'shift'] } }
	}
}
/**
 * A druid whose bear is said by id (LB6): maul at bolt's level, charge at 1, rend learned in the form; the ultimate and
 * the sense it was born with kept as they are, and the shift (it made the form) kept unsaid
 */
const shaman: UnitTypeDef = {
	...druid,
	id: 'shaman',
	abilities: ['sense'],
	hero: {
		...druid.hero!,
		learns: ['bolt', 'roar', 'shift', 'stand'],
		forms: { bear: { learns: ['maul', 'rend', 'charge'], levels: { maul: 'bolt', charge: 1 }, keeps: ['stand', 'sense'] } }
	}
}
/** A druid per way its bear treats cooldowns (LB10): maul takes the place of bolt, at its level */
const cooled = (how?: 'keep' | 'reset' | 'shared'): UnitTypeDef => ({
	...druid,
	id: `cooled${how ?? 'Default'}`,
	hero: { ...druid.hero!, learns: ['bolt', 'roar', 'shift'], forms: { bear: { learns: ['maul', 'rend'], levels: { maul: 'bolt' }, ...(how && { cooldowns: how }) } } }
})
const cooledTypes = (['keep', 'reset', 'shared', undefined] as const).map(cooled)
/** The same druid with a bear form that lasts a while, and one that outlives its death */
const timed: UnitTypeDef = { ...druid, id: 'timedDruid', hero: { ...druid.hero!, learns: ['bolt', 'roar', 'brew', 'timedShift', 'stayShift'] } }
const bear: UnitTypeDef = {
	id: 'bear',
	name: 'Bear',
	kind: 'unit',
	radius: 0.7,
	inventory: 2,
	stats: { health: 800, mana: 100, attackDamage: 30, attackSpeed: 1, attackRange: 0.6, moveSpeed: 5 },
	sight: 10,
	attacks: [{ damagePoint: 0.3, acquisitionRange: 6 }],
	// what it learns is the druid's to say (`HeroDef.forms`)
	hero: { growth: { stats: { health: 80 } }, learns: [] }
}
const target: UnitTypeDef = { id: 'target', name: 'Target', kind: 'unit', radius: 0.5, stats: { health: 1000, moveSpeed: 3 }, sight: 6 }

const game: Rules = {
	id: 'forms',
	name: 'Forms',
	packs: [heroesPack()],
	units: [druid, timed, shaman, ...cooledTypes, bear, target],
	abilities: [
		plain('bolt'),
		plain('roar'),
		plain('brew'),
		plain('maul', { manaCost: 0, effects: [{ type: 'damage', amount: [100, 100, 100], radius: 3, byMissingHealth: 0.5 }] }),
		plain('rend', { manaCost: 0 }),
		plain('charge', { manaCost: 0 }),
		shift('shift', { toggle: true }),
		plain('stand', { ultimate: true, maxLevel: 1, cooldown: 60 }),
		plain('sense', { manaCost: 0 }),
		shift('timedShift', { duration: 5 }),
		shift('stayShift', { duration: 5, back: ['time'] })
	],
	buffs: [{ id: 'blessed', name: 'Blessed', duration: 60, stats: { armor: 5 } }],
	items: [{ id: 'ring', name: 'Ring', cost: {}, bonus: { stats: { attackDamage: 5 } } }]
}

const cast = (world: World, hero: Entity, ability: string) => world.issue({ type: 'cast', player: hero.owner, entities: [hero.id], ability })

/** A druid at (20, 20), at level 6 with bolt at 3 and the shift learned, mana full */
async function setup(type = 'druid', shifts = ['shift']): Promise<{ world: World; hero: Entity }> {
	const world = await testWorld(game)
	const hero = world.spawn(type, PLAYER, { x: 20, z: 20 })
	setHeroLevel(world, hero, 6)
	for (let i = 0; i < 3; i++) expect(learn(world, hero, 'bolt')).toBe(true)
	for (const id of shifts) expect(learn(world, hero, id)).toBe(true)
	world.step()
	return { world, hero }
}

const levels = (hero: Entity) => Object.fromEntries(hero.abilities.map((state) => [state.id, state.level]))

describe('morph', () => {
	it('turns the hero into the form where it stands, and back when it is cast again', async () => {
		const { world, hero } = await setup()
		const morphs: string[] = []
		const backs: string[] = []
		world.events.on(entityMorphed, ({ entity, from }) => void morphs.push(`${from}>${entity.def.id}`))
		world.events.on(morphedBack, ({ form, why }) => void backs.push(`${form}:${why}`))
		const { id, owner } = hero
		const at = { ...hero.pos }
		cast(world, hero, 'shift')
		world.step()
		expect(hero.def.id).toBe('bear')
		expect(world.get(id)).toBe(hero)
		expect(hero.owner).toBe(owner)
		expect(dist(hero.pos, at)).toBeLessThan(0.1)
		expect(formOf(hero)).toMatchObject({ from: 'druid', by: 'shift', back: ['ability', 'time', 'death'] })
		expect(learnsOf(hero)).toEqual(['maul', 'rend', 'charge', 'shift'])
		// cast again, once its cooldown is over
		run(world, 1.1)
		cast(world, hero, 'shift')
		world.step()
		expect(hero.def.id).toBe('druid')
		expect(formOf(hero)).toBeUndefined()
		expect(learnsOf(hero)).toEqual(['bolt', 'roar', 'brew', 'shift'])
		expect(morphs).toEqual(['druid>bear', 'bear>druid'])
		expect(backs).toEqual(['bear:ability'])
	})

	it('learns the form at its own levels, slot by slot, and a point in the form goes to its own too', async () => {
		const { world, hero } = await setup()
		expect(levels(hero)).toMatchObject({ bolt: 3, roar: 0, brew: 0, shift: 1 })
		const boltCooldown = (hero.abilities.find((state) => state.id === 'bolt')!.cooldown = 4)
		cast(world, hero, 'shift')
		world.step()
		// Q is Q: maul at bolt's 3; rend at roar's 0, not usable; the shift is the very same
		expect(levels(hero)).toEqual({ maul: 3, rend: 0, charge: 0, shift: 1 })
		expect(hero.abilities.find((state) => state.id === 'shift')!.cooldown).toBeGreaterThan(0)
		expect(learn(world, hero, 'rend')).toBe(true)
		expect(levels(hero)).toMatchObject({ rend: 1 })
		run(world, 2)
		cast(world, hero, 'shift')
		world.step()
		// what it put away is back, at the point it put into the form, its cooldown run down meanwhile
		expect(levels(hero)).toEqual({ bolt: 3, roar: 1, brew: 0, shift: 1 })
		const bolt = hero.abilities.find((state) => state.id === 'bolt')!
		expect(bolt.cooldown).toBeLessThan(boltCooldown - 1.9)
	})

	it('learns a form said by id at the levels it says, and keeps what it says of its own as it is (LB6)', async () => {
		const { world, hero } = await setup('shaman', ['shift', 'stand'])
		expect(levels(hero)).toEqual({ sense: 1, bolt: 3, roar: 0, shift: 1, stand: 1 })
		const stand = hero.abilities.find((state) => state.id === 'stand')!
		stand.cooldown = 30
		cast(world, hero, 'shift')
		world.step()
		expect(hero.def.id).toBe('bear')
		// maul at bolt's 3, rend learned in the form, charge at 1; the ultimate and the sense the very same, the shift too
		expect(levels(hero)).toEqual({ maul: 3, rend: 0, charge: 1, stand: 1, sense: 1, shift: 1 })
		expect(hero.abilities.find((state) => state.id === 'stand')).toBe(stand)
		expect(stand.cooldown).toBeGreaterThan(29)
		// the card: what it learns there, then what it keeps of what it learns as itself, in its own order
		expect(learnsOf(hero)).toEqual(['maul', 'rend', 'charge', 'shift', 'stand'])
		expect(formOf(hero)?.linked).toEqual({ maul: 'bolt' })
		// a point into rend is the form's alone
		expect(learn(world, hero, 'rend')).toBe(true)
		run(world, 1.1)
		cast(world, hero, 'shift')
		world.step()
		expect(hero.def.id).toBe('shaman')
		expect(levels(hero)).toEqual({ sense: 1, bolt: 3, roar: 0, shift: 1, stand: 1 })
		expect(hero.abilities.find((state) => state.id === 'stand')).toBe(stand)
	})

	it('a point into what has the level of its own goes to its own too (LB6)', async () => {
		const world = await testWorld(game)
		const hero = world.spawn('shaman', PLAYER, { x: 20, z: 20 })
		setHeroLevel(world, hero, 6)
		expect(learn(world, hero, 'bolt')).toBe(true)
		expect(learn(world, hero, 'shift')).toBe(true)
		world.step()
		cast(world, hero, 'shift')
		world.step()
		expect(levels(hero)).toMatchObject({ maul: 1 })
		expect(learn(world, hero, 'maul')).toBe(true)
		run(world, 1.1)
		cast(world, hero, 'shift')
		world.step()
		expect(levels(hero)).toMatchObject({ bolt: 2 })
	})

	it('takes options by id over what the type says of the form (takeForm with levels and keeps)', async () => {
		const { world, hero } = await setup('shaman', ['shift', 'stand'])
		takeForm(world, hero, 'bear', { learns: ['maul', 'roar'], levels: { maul: 2 }, keeps: ['stand'], duration: 3 })
		// roar is its own: the very same; nothing of the type's form (rend, charge, the sense) is mixed in
		expect(levels(hero)).toEqual({ maul: 2, roar: 0, stand: 1 })
		expect(learnsOf(hero)).toEqual(['maul', 'roar', 'stand'])
		run(world, 3.1)
		expect(levels(hero)).toEqual({ sense: 1, bolt: 3, roar: 0, shift: 1, stand: 1 })
	})

	describe('cooldowns going in and out of a form (LB10)', () => {
		const state = (hero: Entity, id: string) => hero.abilities.find((each) => each.id === id)!
		/** Goes in with bolt at 10 s, and out again after 2 s (the shift's own 1 s is over) */
		async function through(type: string) {
			const { world, hero } = await setup(type)
			state(hero, 'bolt').cooldown = 10
			cast(world, hero, 'shift')
			world.step()
			expect(hero.def.id).toBe('bear')
			return { world, hero }
		}
		const leave = (world: World, hero: Entity) => {
			run(world, 2)
			cast(world, hero, 'shift')
			world.step()
			expect(formOf(hero)).toBeUndefined()
		}

		it('run down by the time away when left out: the form brings its own ready', async () => {
			const { world, hero } = await through('cooledDefault')
			expect(state(hero, 'maul').cooldown).toBe(0)
			leave(world, hero)
			expect(state(hero, 'bolt').cooldown).toBeGreaterThan(7.5)
			expect(state(hero, 'bolt').cooldown).toBeLessThan(8.1)
			expect(formOf(hero)).toBeUndefined()
		})

		it("'keep' gives them back as they were left, the time away not counted", async () => {
			const { world, hero } = await through('cooledkeep')
			expect(formOf(hero)?.cooldowns).toBe('keep')
			const left = formOf(hero)!.kept.find((each) => each.id === 'bolt')!.cooldown
			expect(left).toBeCloseTo(10, 1)
			leave(world, hero)
			expect(state(hero, 'bolt').cooldown).toBeCloseTo(left, 1)
			// and a form taken and left within one cooldown is no way to wait it out
			run(world, 1.1)
			const before = state(hero, 'bolt').cooldown
			cast(world, hero, 'shift')
			world.step()
			run(world, 1.1)
			cast(world, hero, 'shift')
			world.step()
			expect(hero.def.id).toBe('cooledkeep')
			expect(state(hero, 'bolt').cooldown).toBeCloseTo(before, 1)
		})

		it("'reset' gives them back ready, and a form left within one cooldown is a way to have them", async () => {
			const { world, hero } = await through('cooledreset')
			leave(world, hero)
			expect(state(hero, 'bolt').cooldown).toBe(0)
			expect(hero.def.id).toBe('cooledreset')
		})

		it("'shared' makes the ability that takes its place one cooldown with it, going in and coming out", async () => {
			const { world, hero } = await through('cooledshared')
			// it starts with the cooldown of bolt, maul's level its own
			expect(state(hero, 'maul').cooldown).toBeCloseTo(10, 1)
			expect(formOf(hero)?.linked).toEqual({ maul: 'bolt' })
			run(world, 1.1)
			state(hero, 'maul').cooldown = 4
			cast(world, hero, 'shift')
			world.step()
			expect(hero.def.id).toBe('cooledshared')
			// what maul had by then is what bolt has: not what bolt would have run down to
			expect(state(hero, 'bolt').cooldown).toBeCloseTo(4, 1)
			// taken again within that cooldown, maul starts with it, where left out it would be ready
			run(world, 1.1)
			const left = state(hero, 'bolt').cooldown
			cast(world, hero, 'shift')
			world.step()
			expect(state(hero, 'maul').cooldown).toBeCloseTo(left, 1)
			expect(left).toBeGreaterThan(2.5)
		})

		it('are the same with a form left out of the data as before: the default, saved and loaded', async () => {
			const { world, hero } = await through('cooledshared')
			const loaded = await loadWorld(decodeSave(encodeSave(saveWorld(world))), { rules: game })
			const same = loaded.get(hero.id)!
			expect(formOf(same)?.cooldowns).toBe('shared')
			expect(formOf(same)?.linked).toEqual({ maul: 'bolt' })
		})
	})

	it('keeps its level, experience, items, buffs and the shares of its health and mana', async () => {
		const { world, hero } = await setup()
		const { level, xp } = heroOf(hero)!
		const ring = createItem(world, 'ring')
		expect(giveItem(world, hero, ring)).toBe(true)
		applyBuff(world, hero, 'blessed')
		world.step()
		hero.health = hero.maxHealth / 2
		hero.mana = hero.maxMana / 4
		const druidMax = hero.maxHealth
		cast(world, hero, 'shift')
		world.step()
		expect(hero.def.id).toBe('bear')
		// the bear's own health, with what its level, the ring and the buff give
		expect(hero.maxHealth).toBe(statsOf(world, hero).health)
		expect(hero.maxHealth).toBe(800 + 80 * 5)
		expect(druidMax).toBe(400 + 50 * 5)
		expect(hero.health / hero.maxHealth).toBeCloseTo(0.5, 2)
		expect(hero.mana / hero.maxMana).toBeCloseTo(0.25, 1)
		expect(heroOf(hero)).toMatchObject({ level, xp })
		expect(slotsOf(hero)![0]).toBe(ring)
		expect(hasBuff(hero, 'blessed')).toBe(true)
		run(world, 1.1)
		cast(world, hero, 'shift')
		world.step()
		expect(hero.maxHealth).toBe(druidMax)
		expect(hero.health / hero.maxHealth).toBeCloseTo(0.5, 2)
		expect(slotsOf(hero)![0]).toBe(ring)
		expect(hasBuff(hero, 'blessed')).toBe(true)
	})

	it('goes on with what it was told, as the form', async () => {
		const { world, hero } = await setup()
		order(world, [hero], { type: 'move', point: { x: 20, z: 45 } })
		run(world, 1)
		const before = hero.pos.z
		cast(world, hero, 'shift')
		world.step()
		expect(hero.def.id).toBe('bear')
		expect(hero.orders[0]?.type).toBe('move')
		run(world, 1)
		// faster as a bear
		expect(hero.pos.z - before).toBeGreaterThan(4)
		run(world, 6)
		expect(dist(hero.pos, { x: 20, z: 45 })).toBeLessThan(1.5)
	})

	it('turns back when its time is up, and cast again starts its time over where the ability does not turn it back', async () => {
		const { world, hero } = await setup('timedDruid', ['timedShift', 'stayShift'])
		const backs: string[] = []
		world.events.on(morphedBack, ({ why }) => void backs.push(why!))
		cast(world, hero, 'timedShift')
		world.step()
		expect(hero.def.id).toBe('bear')
		run(world, 4.8)
		expect(hero.def.id).toBe('bear')
		run(world, 0.4)
		expect(hero.def.id).toBe('timedDruid')
		expect(backs).toEqual(['time'])
	})

	it('dies as itself: dying in the form is dying, and it is brought back as itself', async () => {
		const { world, hero } = await setup()
		const backs: string[] = []
		world.events.on(morphedBack, ({ why }) => void backs.push(why!))
		cast(world, hero, 'shift')
		world.step()
		world.kill(hero)
		expect(hero.alive).toBe(false)
		expect(hero.def.id).toBe('druid')
		expect(formOf(hero)).toBeUndefined()
		expect(backs).toEqual(['death'])
		expect(levels(hero)).toMatchObject({ bolt: 3, shift: 1 })
	})

	it('a form that does not end with death falls as the form', async () => {
		const { world, hero } = await setup('timedDruid', ['stayShift'])
		cast(world, hero, 'stayShift')
		world.step()
		world.kill(hero)
		expect(hero.alive).toBe(false)
		expect(hero.def.id).toBe('bear')
		expect(formOf(hero)?.back).toEqual(['time'])
	})

	it('takes another hero’s abilities at the levels it is given (takeForm, as a possession would)', async () => {
		const { world, hero } = await setup()
		takeForm(world, hero, 'bear', { learns: ['maul', 'rend', 'bolt'], levels: [2, 1, 0], duration: 3 })
		expect(hero.def.id).toBe('bear')
		// bolt it has: the very same, at its own level
		expect(levels(hero)).toEqual({ maul: 2, rend: 1, bolt: 3 })
		expect(formOf(hero)).toMatchObject({ back: ['time', 'death'] })
		// given levels: none of its own goes up with a point in the form
		expect(formOf(hero)?.linked).toBeUndefined()
		run(world, 3.1)
		expect(hero.def.id).toBe('druid')
		expect(levels(hero)).toEqual({ bolt: 3, roar: 0, brew: 0, shift: 1 })
	})

	it('hurts by the missing health of what it hits (`byMissingHealth`)', async () => {
		const { world, hero } = await setup()
		const foe = world.spawn('target', ENEMY, { x: 21.5, z: 20 })
		world.step()
		foe.health = 600
		cast(world, hero, 'shift')
		world.step()
		hero.mana = 1000
		cast(world, hero, 'maul')
		run(world, 0.2)
		// 100 at level 3, and half of the 400 it lacks: magic, against no resistance
		expect(foe.health).toBeCloseTo(600 - 300, 0)
	})

	it('is kept by a save, and turns back on its time as the world saved does', async () => {
		const { world, hero } = await setup('timedDruid', ['timedShift'])
		cast(world, hero, 'timedShift')
		run(world, 2)
		expect(hero.def.id).toBe('bear')
		const loaded = await loadWorld(decodeSave(encodeSave(saveWorld(world))), { rules: game })
		expect(worldHash(loaded)).toBe(worldHash(world))
		const again = loaded.get(hero.id)!
		expect(again.def.id).toBe('bear')
		expect(again.get(form)).toEqual(hero.get(form))
		expect(levels(again)).toEqual(levels(hero))
		for (let i = 0; i < 120; i++) (world.step(), loaded.step())
		expect(hero.def.id).toBe('timedDruid')
		expect(again.def.id).toBe('timedDruid')
		expect(levels(again)).toEqual(levels(hero))
		expect(worldHash(loaded)).toBe(worldHash(world))
	})

	it('comes out the same twice and from a save', async () => {
		const report = await checkDeterminism(async () => {
				const made = await testWorld(game)
				const hero = made.spawn('timedDruid', PLAYER, { x: 20, z: 20 })
				setHeroLevel(made, hero, 6)
				learn(made, hero, 'bolt')
				learn(made, hero, 'timedShift')
				made.spawn('target', ENEMY, { x: 24, z: 20 })
				order(made, [hero], { type: 'move', point: { x: 20, z: 40 } })
				cast(made, hero, 'timedShift')
				return made
			}, { ticks: 240, from: 60, rules: game })
		expect(report.twice).toBeNull()
		expect(report.fromSave ?? null).toBeNull()
	})
})
