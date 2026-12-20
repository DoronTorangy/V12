/**
 * The default items (items-and-spells plan, phase 5): choosing the set in code and in a `data.json` (all, all but some,
 * only some, with and changing some, none), the checks of a build tree, the default tree passing all of them, and each
 * legendary's unique, the intermediates' and the relics' passives, on a melee map's units and on a lanes map's
 * (minions and towers, matched as what they are, a creep and a structure, never by name)
 */
import { describe, expect, it } from 'vitest'
import {
	type AbilityDef,
	attacksCounted,
	checkRules,
	createItem,
	damaged,
	healed,
	createRegistry,
	DEFAULT_ITEMS,
	defaultItems,
	defaultItemSet,
	type Entity,
	giveItem,
	type ItemDef,
	layData,
	learn,
	MOBA_STATS,
	type Rules,
	slotsOf,
	statsOf,
	type UnitTypeDef,
	useDefaults
} from '@v12-engine/engine'
import { fixtureGame, order, run, testWorld } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2

const fixture = fixtureGame()
const soldier = fixture.units.find((def) => def.id === 'soldier')!
const tower = fixture.units.find((def) => def.id === 'tower')!

/** A spell to hurt with, and a hero spell that Wildheart quickens */
const bolt: AbilityDef = { id: 'bolt', name: 'Bolt', target: 'unit', range: 8, cooldown: 6, effects: [{ type: 'damage', amount: 40, damageType: 'magic' }] }
const reap: AbilityDef = { id: 'reap', name: 'Reap', target: 'unit', range: 2, cooldown: 30, effects: [{ type: 'damage', amount: 100, damageType: 'true' }] }

/** A lanes map's: a minion of a side, a tower of a side. Nothing of the items names them: they are a creep and a structure */
const minion: UnitTypeDef = { ...soldier, id: 'minion', name: 'Minion', tags: ['minion'], cost: undefined }
const laneTower: UnitTypeDef = { ...tower, id: 'laneTower', name: 'Lane Tower', tags: ['tower'], attacks: [], stats: { health: 500, armor: 10 } }

const base: Rules = {
	...fixture,
	abilities: [...(fixture.abilities ?? []), bolt, reap],
	units: [
		...fixture.units.map((def) => (def.id === 'hero' ? { ...def, abilities: ['reap'], hero: { ...def.hero!, learns: [...def.hero!.learns, 'bolt'] } } : def)),
		minion,
		laneTower,
		// a shop of every item that is sold, and a creep that leaves the relics behind
		{ id: 'shop', name: 'Shop', kind: 'building', radius: 1.5, footprint: { w: 3, d: 3 }, stats: { health: 1000 }, sight: 9, sells: defaultItems.filter((item) => item.tier !== 'relic').map((item) => item.id) },
		{
			...fixture.units.find((def) => def.id === 'creep')!,
			id: 'boss',
			name: 'Boss',
			drops: [
				{ item: 'emberIdol', chance: 0.1 },
				{ item: 'ringOfTheOldKing', chance: 0.1 },
				{ item: 'wolfhideCharm', chance: 0.1 }
			]
		}
	]
}
const game = useDefaults(base, [defaultItemSet])

const setIds = (rules: Rules) => (rules.items ?? []).map((item) => item.id).filter((id) => defaultItems.some((item) => item.id === id))

describe('choosing the default items', () => {
	it('takes all of it, with what its items use and the packs they need', () => {
		expect(setIds(game)).toHaveLength(50)
		expect(game.items!.filter((item) => item.tier === 'legendary')).toHaveLength(12)
		expect(game.abilities!.some((ability) => ability.id === 'rallyingHorn')).toBe(true)
		expect(game.buffs!.some((buff) => buff.id === 'dawnStasis')).toBe(true)
		expect(game.units.some((unit) => unit.id === 'spiritWolf')).toBe(true)
		expect(game.tags!.map((tag) => tag.id)).toContain('anti-heal')
		expect(game.packs!.map((pack) => pack.id)).toEqual(expect.arrayContaining([MOBA_STATS, DEFAULT_ITEMS]))
		expect(() => createRegistry(game)).not.toThrow()
	})

	it('takes all but some, and what only they used goes with them, off the shops too', () => {
		const some = useDefaults(base, [defaultItemSet], { items: { except: ['oathhorn', 'wolfhideCharm'] } })
		expect(setIds(some)).toHaveLength(48)
		expect(some.abilities!.some((ability) => ability.id === 'rallyingHorn')).toBe(false)
		expect(some.buffs!.some((buff) => buff.id === 'oathhornRallied')).toBe(false)
		expect(some.units.some((unit) => unit.id === 'spiritWolf')).toBe(false)
		expect(some.units.find((unit) => unit.id === 'shop')!.sells).not.toContain('oathhorn')
		expect(some.units.find((unit) => unit.id === 'boss')!.drops).toHaveLength(2)
		expect(checkRules(some).filter((problem) => problem.level === 'error')).toEqual([])
	})

	it('takes only some, with their parts named by nothing else taken', () => {
		const only = useDefaults(base, [defaultItemSet], { items: { only: ['boots', 'healingDraught'] } })
		expect(setIds(only)).toEqual(['healingDraught', 'boots'])
		expect(only.abilities!.map((ability) => ability.id)).toContain('drinkHealingDraught')
		expect(only.abilities!.map((ability) => ability.id)).not.toContain('stoneheartThornhide')
	})

	it('takes it with items of the game’s, one of them in the place of the set’s, and some changed', () => {
		const mine: ItemDef = { id: 'boots', name: 'Clogs', cost: { gold: 10 }, group: 'boots' }
		const extra: ItemDef = { id: 'pebble', name: 'Pebble', cost: { gold: 5 } }
		const changed = useDefaults(base, [defaultItemSet], {
			items: {
				with: [mine, extra],
				change: {
					stoneheart: { cost: { gold: 3000 }, bonus: { stats: { armor: 80 } } },
					nightfang: (def: ItemDef) => ({ ...def, name: 'Night Fang' })
				}
			}
		})
		const item = (id: string) => changed.items!.find((each) => each.id === id)!
		expect(item('boots').name).toBe('Clogs')
		expect(item('pebble')).toBe(extra)
		expect(item('stoneheart').cost.gold).toBe(3000)
		// laid over in depth: what it does not say stays
		expect(item('stoneheart').bonus!.stats).toEqual({ health: 400, armor: 80 })
		expect(item('nightfang').name).toBe('Night Fang')
	})

	it('lets the game’s own of an id come first', () => {
		const own: Rules = { ...base, items: [...(base.items ?? []), { id: 'boots', name: 'Own Boots', cost: { gold: 1 } }] }
		const taken = useDefaults(own, [defaultItemSet])
		expect(taken.items!.filter((item) => item.id === 'boots')).toEqual([{ id: 'boots', name: 'Own Boots', cost: { gold: 1 } }])
	})

	it('takes none of it, and no pack for it', () => {
		const none = useDefaults(base, [defaultItemSet], { items: 'none' })
		expect(setIds(none)).toEqual([])
		expect((none.packs ?? []).map((pack) => pack.id)).not.toContain(DEFAULT_ITEMS)
		expect(none.units.find((unit) => unit.id === 'shop')!.sells).toEqual([])
	})

	it('chooses again, from the code or a data.json, over what was chosen', () => {
		const code = useDefaults({ ...base, editable: 'all' }, [defaultItemSet], { items: { except: ['oathhorn'], change: { boots: { name: 'Sandals' } } } })
		// the data takes it all: the horn is back, the code's change stays, and the shop sells it again
		const all = layData(code, { defaults: { items: 'all' } })
		expect(setIds(all)).toHaveLength(50)
		expect(all.items!.find((item) => item.id === 'boots')!.name).toBe('Sandals')
		expect(all.units.find((unit) => unit.id === 'shop')!.sells).toContain('oathhorn')
		// none, and only: and a value of an item it took, laid after
		expect(setIds(layData(code, { defaults: { items: 'none' } }))).toEqual([])
		const only = layData(code, { defaults: { items: { only: ['boots', 'ironSword'] } }, items: { boots: { cost: { gold: 250 } } } })
		expect(setIds(only)).toEqual(['ironSword', 'boots'])
		expect(only.items!.find((item) => item.id === 'boots')).toMatchObject({ name: 'Sandals', cost: { gold: 250 } })
		// a set the game took none of in code is said, and left
		const plain = layData(base, { defaults: { items: 'all' } })
		expect(setIds(plain)).toEqual([])
		// called again: chosen again
		expect(setIds(useDefaults(code, [], { items: 'none' }))).toEqual([])
	})
})

describe('the checks of a build tree', () => {
	const item = (id: string, over: Partial<ItemDef> = {}): ItemDef => ({ id, name: id, cost: { gold: 100 }, ...over })
	const shop: UnitTypeDef = { id: 'shop', name: 'Shop', kind: 'building', radius: 1.5, footprint: { w: 3, d: 3 }, stats: { health: 100 }, sight: 5, sells: ['a', 'b', 'c', 'd', 'e', 'shoes', 'skates'] }
	const rules: Rules = {
		...fixture,
		units: [...fixture.units, shop],
		items: [
			item('a', { from: ['b'] }),
			item('b', { from: ['a'] }),
			item('c', { from: ['nothing'] }),
			item('d', { cost: { gold: 150 }, from: ['e', 'e'] }),
			item('e'),
			item('shoes', { group: 'boots' }),
			item('skates', { cost: { gold: 500 }, group: 'boots', from: ['shoes', 'shoes'] }),
			item('lost')
		]
	}
	const problems = checkRules(rules)
	const about = (id: string) => problems.filter((problem) => problem.id === id || problem.where.startsWith(`items.${id}.`) || problem.where === `items.${id}`)

	it('finds a loop, a missing part and a recipe of more of a group than may be carried, as errors', () => {
		expect(problems.find((problem) => problem.message.includes('build tree goes round'))).toMatchObject({ level: 'error' })
		expect(about('c').find((problem) => problem.where === 'items.c.from[0]')).toMatchObject({ level: 'error' })
		expect(about('skates').find((problem) => problem.message.includes('group'))).toMatchObject({ level: 'error', at: { kind: 'items', id: 'skates', path: 'from' } })
	})

	it('says a price under its parts and an item nobody gets, as warnings', () => {
		expect(about('d').find((problem) => problem.where === 'items.d.cost')).toMatchObject({ level: 'warning' })
		expect(about('lost')).toEqual([expect.objectContaining({ level: 'warning', where: 'items.lost' })])
	})

	it('pass the default tree, every item of it, on a game that sells it and drops its relics', () => {
		const ids = new Set([
			...defaultItemSet.defs.map((def) => def.id),
			...(defaultItemSet.uses!.abilities ?? []).map((def) => def.id),
			...(defaultItemSet.uses!.buffs ?? []).map((def) => def.id),
			...(defaultItemSet.uses!.units ?? []).map((def) => def.id)
		])
		const ofTheSet = checkRules(game).filter((problem) => ids.has(problem.id) || (problem.at && ids.has(problem.at.id)))
		expect(ofTheSet.map((problem) => problem.message)).toEqual([])
		expect(checkRules(game).filter((problem) => problem.level === 'error')).toEqual([])
	})

	it('keep to the agreed prices', () => {
		const band = { basic: [250, 1000], intermediate: [900, 1600], legendary: [2500, 3500] } as Record<string, [number, number]>
		for (const def of defaultItems) {
			const range = band[def.tier ?? '']
			if (range) expect([def.id, def.cost.gold! >= range[0] && def.cost.gold! <= range[1]]).toEqual([def.id, true])
		}
	})

	it('say a calling no hero has, once a game has callings', () => {
		const withCallings = { ...game, callings: [{ id: 'vanguard' }, { id: 'ranger' }] } as Rules
		const odd = checkRules(withCallings).filter((problem) => problem.where.includes('.suits['))
		expect(odd.length).toBeGreaterThan(0)
		expect(odd.every((problem) => problem.level === 'warning')).toBe(true)
		expect(odd.some((problem) => problem.id === 'vanguard' || problem.id === 'ranger')).toBe(false)
		expect(checkRules(game).some((problem) => problem.where.includes('.suits['))).toBe(false)
	})
})

/** A world of the game: a hero of the player's with the items given, and what else the test puts down */
const setup = async (items: string[]) => {
	const world = await testWorld(game)
	const hero = world.spawn('hero', PLAYER, { x: 20, z: 24 })
	for (const item of items) giveItem(world, hero, createItem(world, item))
	world.issue({ type: 'stop', player: PLAYER, entities: [hero.id] })
	run(world, 0.2)
	return { world, hero }
}
const has = (entity: Entity, buff: string) => entity.buffs.some((instance) => instance.id === buff)

/** Each kind of game's enemy, as its units are made: a melee map's soldier, a lanes map's minion */
const KINDS = [
	['a melee map', 'soldier'],
	['a lanes map', 'minion']
] as const

describe('the legendaries’ uniques', () => {
	it.each(KINDS)('Stoneheart: who strikes it on %s is hurt and heals less', async (_kind, type) => {
		const { world, hero } = await setup(['stoneheart'])
		const foe = world.spawn(type, ENEMY, { x: 21, z: 24 })
		order(world, [foe], { type: 'attack', target: hero.id })
		run(world, 1.5)
		expect(foe.health).toBeLessThan(foe.maxHealth)
		expect(has(foe, 'stoneheartWound')).toBe(true)
		expect(statsOf(world, foe).incomingHealing).toBeCloseTo(-0.4)
	})

	it('Oathhorn: allies near run faster and take less', async () => {
		const { world, hero } = await setup(['oathhorn'])
		const ally = world.spawn('soldier', PLAYER, { x: 22, z: 24 })
		const far = world.spawn('soldier', PLAYER, { x: 40, z: 40 })
		const speed = statsOf(world, ally).moveSpeed
		run(world, 0.1)
		world.issue({ type: 'order', player: PLAYER, entities: [hero.id], order: { type: 'cast', item: slotsOf(hero)!.find((slot) => slot?.item === 'oathhorn')!.id } })
		run(world, 0.3)
		expect(has(ally, 'oathhornRallied')).toBe(true)
		expect(has(far, 'oathhornRallied')).toBe(false)
		expect(statsOf(world, ally).moveSpeed).toBeGreaterThan(speed)
		expect(statsOf(world, ally).incomingDamage).toBeCloseTo(-0.15)
	})

	it.each(KINDS)('Dawnmender: an ally near about to die is held in stasis instead, once a while (%s)', async (_kind, type) => {
		const { world, hero } = await setup(['dawnmender'])
		const first = world.spawn('soldier', PLAYER, { x: 22, z: 24 })
		const second = world.spawn('soldier', PLAYER, { x: 21, z: 26 })
		const foe = world.spawn(type, ENEMY, { x: 30, z: 30 })
		run(world, 0.5)
		expect(has(first, 'secondDawnWard')).toBe(true)
		world.damage(first, 10000, foe)
		expect(first.alive).toBe(true)
		expect(has(first, 'dawnStasis')).toBe(true)
		expect(has(hero, 'secondDawnSpent')).toBe(true)
		// spent: the next one near dies
		world.damage(second, 10000, foe)
		expect(second.alive).toBe(false)
		// and in stasis nothing reaches it
		const health = first.health
		world.damage(first, 50, foe)
		expect(first.health).toBe(health)
	})

	it('Rimecaller: harmful spells slow', async () => {
		const { world, hero } = await setup(['rimecaller'])
		const foe = world.spawn('soldier', ENEMY, { x: 24, z: 24 })
		const speed = statsOf(world, foe).moveSpeed
		world.damage(foe, 40, hero, { damageType: 'magic', ability: 'bolt' })
		expect(has(foe, 'rimeChill')).toBe(true)
		expect(statsOf(world, foe).moveSpeed).toBeCloseTo(speed * 0.8)
	})

	it('Bloodreaver: the lower its health, the faster it attacks', async () => {
		const { world, hero } = await setup(['bloodreaver'])
		run(world, 0.5)
		const full = statsOf(world, hero).attackSpeed
		hero.health = hero.maxHealth * 0.2
		run(world, 0.5)
		expect(statsOf(world, hero).attackSpeed).toBeGreaterThan(full * 1.3)
	})

	it.each(KINDS)('Nightfang: a hero killed makes its abilities ready again, a %s unit does not', async (_kind, type) => {
		const { world, hero } = await setup(['nightfang'])
		expect(learn(world, hero, 'bolt')).toBe(true)
		const bolting = hero.abilities.find((each) => each.id === 'bolt')!
		bolting.cooldown = 5
		const unit = world.spawn(type, ENEMY, { x: 21, z: 24 })
		world.kill(unit, hero, true)
		expect(bolting.cooldown).toBe(5)
		const foe = world.spawn('hero', ENEMY, { x: 21, z: 25 })
		world.kill(foe, hero, true)
		expect(bolting.cooldown).toBe(0)
	})

	it('Shadowveil: unseen and walking through units for a while', async () => {
		const { world, hero } = await setup(['shadowveil'])
		world.issue({ type: 'order', player: PLAYER, entities: [hero.id], order: { type: 'cast', item: slotsOf(hero)!.find((slot) => slot?.item === 'shadowveil')!.id } })
		run(world, 0.3)
		expect(has(hero, 'shadowveilVeiled')).toBe(true)
		const def = world.registry.buff('shadowveilVeiled')
		expect(def).toMatchObject({ phasing: true, invisible: true })
		run(world, 2.5)
		expect(has(hero, 'shadowveilVeiled')).toBe(false)
	})

	it.each(KINDS)('Kingsedge: attacks finish a %s unit under a tenth of its health, never a structure', async (_kind, type) => {
		const { world, hero } = await setup(['kingsedge'])
		const foe = world.spawn(type, ENEMY, { x: 21, z: 24 })
		foe.health = foe.maxHealth * 0.09 + 25
		order(world, [hero], { type: 'attack', target: foe.id })
		run(world, 3, () => !foe.alive)
		expect(foe.alive).toBe(false)
		const keep = world.spawn('laneTower', ENEMY, { x: 30, z: 24 })
		keep.health = keep.maxHealth * 0.09 + 200
		order(world, [hero], { type: 'attack', target: keep.id })
		run(world, 4)
		expect(keep.alive).toBe(true)
	})

	it.each(KINDS)('Galeshot: every third attack on a %s unit strikes again', async (_kind, type) => {
		const { world, hero } = await setup(['galeshot'])
		const foe = world.spawn(type, ENEMY, { x: 21, z: 24 })
		foe.health = foe.maxHealth = 100000
		const blows: boolean[] = []
		world.events.on(damaged, (event) => event.source === hero && event.target === foe && blows.push(event.attack))
		order(world, [hero], { type: 'attack', target: foe.id })
		run(world, 6, () => blows.filter((attack) => attack).length >= 3)
		run(world, 0.05)
		// three attacks, and a fourth blow that is no attack of its own, after the third
		expect(blows.slice(0, 4)).toEqual([true, true, true, false])
		expect(attacksCounted(hero, 'galeshotVolley', 0, 'item')).toBe(0)
	})

	it('Embercrown: spells burn, and who they burn heals less', async () => {
		const { world, hero } = await setup(['embercrown'])
		const foe = world.spawn('minion', ENEMY, { x: 24, z: 24 })
		world.damage(foe, 40, hero, { damageType: 'magic', ability: 'bolt' })
		expect(foe.health).toBeLessThan(foe.maxHealth - 40)
		expect(has(foe, 'emberBurn')).toBe(true)
		expect(statsOf(world, foe).incomingHealing).toBeCloseTo(-0.4)
	})

	it('Voidglass: spells sunder, more magic damage taken', async () => {
		const { world, hero } = await setup(['voidglass'])
		const foe = world.spawn('soldier', ENEMY, { x: 24, z: 24 })
		world.damage(foe, 40, hero, { damageType: 'magic', ability: 'bolt' })
		expect(has(foe, 'voidglassSundered')).toBe(true)
		expect(statsOf(world, foe).incomingMagicDamage).toBeCloseTo(0.1)
	})

	it.each(KINDS)('Wildheart: attacks hurt a %s unit more than a hero, and Reap cools faster', async (_kind, type) => {
		const blow = async (items: string[], target: string) => {
			const { world, hero } = await setup(items)
			const foe = world.spawn(target, ENEMY, { x: 21, z: 24 })
			foe.health = foe.maxHealth = 5000
			order(world, [hero], { type: 'attack', target: foe.id })
			run(world, 1.2)
			return 5000 - foe.health
		}
		const onCreep = await blow(['wildheart'], type)
		const onHero = await blow(['wildheart'], 'hero')
		expect(onCreep).toBeGreaterThan(0)
		expect(onHero).toBeGreaterThan(0)
		// the same armour: the creep takes 40% of the attack more
		const plain = await blow([], type)
		expect(onCreep).toBeGreaterThan(plain + 1)
		const { world, hero } = await setup(['wildheart'])
		const state = hero.abilities.find((each) => each.id === 'reap')!
		state.cooldown = 30
		run(world, 4)
		expect(state.cooldown).toBeLessThan(30 - 4 - 1.5)
	})
})

describe('the intermediates’ and relics’ passives', () => {
	it.each(KINDS)('Bramble Charm burns a %s unit and heals, and not a hero', async (_kind, type) => {
		const { world, hero } = await setup(['brambleCharm'])
		const foe = world.spawn(type, ENEMY, { x: 21, z: 24 })
		const heals: number[] = []
		world.events.on(healed, (event) => event.target === hero && heals.push(event.amount))
		hero.health = 100
		order(world, [hero], { type: 'attack', target: foe.id })
		run(world, 1.2)
		expect(has(foe, 'brambleBurn')).toBe(true)
		expect(heals.length).toBeGreaterThan(0)
		const other = await setup(['brambleCharm'])
		const foeHero = other.world.spawn('hero', ENEMY, { x: 21, z: 24 })
		order(other.world, [other.hero], { type: 'attack', target: foeHero.id })
		run(other.world, 1.2)
		expect(has(foeHero, 'brambleBurn')).toBe(false)
	})

	it.each(KINDS)('Hunter’s Knife heals more on a %s unit, not on a hero', async (_kind, type) => {
		const healing = async (target: string) => {
			const { world, hero } = await setup(['huntersKnife'])
			const foe = world.spawn(target, ENEMY, { x: 21, z: 24 })
			foe.health = foe.maxHealth = 5000
			let total = 0
			world.events.on(healed, (event) => void (event.target === hero && (total += event.amount)))
			hero.health = 100
			order(world, [hero], { type: 'attack', target: foe.id })
			run(world, 2.2)
			return total
		}
		expect(await healing(type)).toBeGreaterThan((await healing('hero')) * 1.5)
	})

	it('Shadow Cowl runs faster out of fights', async () => {
		const { world, hero } = await setup(['shadowCowl'])
		run(world, 6)
		expect(has(hero, 'shadowCowlShroud')).toBe(true)
		world.damage(hero, 10, undefined)
		run(world, 0.3)
		expect(has(hero, 'shadowCowlShroud')).toBe(false)
	})

	it.each(KINDS)('Ring of the Old King pays for a %s unit dying near', async (_kind, type) => {
		const { world, hero } = await setup(['ringOfTheOldKing'])
		const foe = world.spawn(type, ENEMY, { x: 23, z: 24 })
		const far = world.spawn(type, ENEMY, { x: 44, z: 44 })
		run(world, 0.5)
		const gold = world.player(PLAYER).resources.gold
		world.kill(foe)
		world.kill(far)
		expect(world.player(PLAYER).resources.gold - gold).toBe(25)
		expect(hero.alive).toBe(true)
	})

	it('Ember Idol bursts as its carrier dies', async () => {
		const { world, hero } = await setup(['emberIdol'])
		const foe = world.spawn('minion', ENEMY, { x: 22, z: 24 })
		run(world, 0.5)
		world.kill(hero, foe)
		expect(foe.health).toBeLessThan(foe.maxHealth - 100)
	})

	it('Wolfhide Charm: a wolf at its side at night, gone by day', async () => {
		const daily = { ...game, day: { length: 480, start: 8, dawn: 6, dusk: 18 } }
		const world = await testWorld(daily)
		const hero = world.spawn('hero', PLAYER, { x: 20, z: 24 })
		giveItem(world, hero, createItem(world, 'wolfhideCharm'))
		world.clock.setHour(12)
		run(world, 0.5)
		const wolves = () => [...world.index.ownedBy(PLAYER)].filter((each) => each.alive && each.def.id === 'spiritWolf')
		expect(wolves()).toHaveLength(0)
		world.clock.setHour(22)
		run(world, 0.5)
		expect(wolves()).toHaveLength(1)
		run(world, 1)
		expect(wolves()).toHaveLength(1)
		world.clock.setHour(10)
		run(world, 0.5)
		expect(wolves()).toHaveLength(0)
	})
})
