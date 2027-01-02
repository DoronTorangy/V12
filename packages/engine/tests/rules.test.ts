/**
 * The numbers of a game that are not about any one unit (`Rules.rules`, and its heroes pack's, `heroesPack`): a
 * game that changes all of them gets every one of them, and a game that changes none plays by the engine's.
 */
import { messageSent, supplyOf } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import {
	applyBuff,
	baseStats,
	createWorld,
	defaultHeroSettings,
	defaultSettings,
	type RuleSettings,
	type RuleSettingsInit,
	type HeroSettings,
	heroesPack,
	mobaStatsPack,
	type GamePack,
	grantXp,
	LocalSession,
	reviveCost,
	resolveSettings,
	statsOf,
	spawnCamp,
	cooldownOf,
	shopStock,
	slotsOf,
	underConstruction,
	productionOf,
	heroOf
} from '@v12-engine/engine'
import { fixtureGame, flatTerrain, order, run } from '@v12-engine/engine/testing'

/** The fixture game with a day, a shop that sells its items, and a second type of hero */
const fixture = fixtureGame()
const heroDef = fixture.units.find((def) => def.id === 'hero')!
const game = {
	...fixture,
	day: { length: 480, start: 8, dawn: 6, dusk: 18 },
	units: [
		...fixture.units.map((def) => (def.id === 'altar' ? { ...def, trains: ['hero', 'mage'] } : def)),
		{ ...heroDef, id: 'mage', name: 'Mage' },
		{ ...fixture.units.find((def) => def.id === 'supply')!, id: 'shop', name: 'Shop', supplyGiven: 0, sells: ['sword', 'potion'] }
	]
}

const PLAYER = 1
const CREEPS = 3

/** Every rule, none of them what the engine has: the heroes' are the pack's (`heroesChanged`) */
const changed: Omit<RuleSettings, 'heroes'> = {
	supply: { max: 9, pools: undefined, of: (_world, entity) => supplyOf(entity.def) },
	production: { queue: 1, cancelRefund: 0.5, constructionHealth: 0.5, buildRate: () => 1 },
	economy: { sellPrice: 0.5, repairCost: 1, tradeTax: 0.1, upkeep: () => ({ tier: 0, name: 'None', income: 1 }) },
	items: { groups: { boots: 2 }, unique: false, mayCarry: () => undefined },
	shop: { undo: 3 },
	combat: {
		// every hit a critical one, of twice the damage
		critical: () => 2,
		// half of everything gets through, whatever the defences
		mitigation: () => 0.5,
		// and a tenth more on top, whoever deals it; heals a third less
		damageScale: () => 1.1,
		healingScale: () => 2 / 3,
		// the engine's limits, and armor no higher than 5
		clampStats(stats, rules) {
			defaultSettings.combat.clampStats(stats, rules)
			stats.armor = Math.min(stats.armor, 5)
		},
		cooldown: (seconds) => seconds * 2,
		attackSpeedLimits: [0.1, 1.5],
		slowTaken: (_stats, slow) => slow / 2,
		healPower: () => 3,
		// nobody cleaves, and everything an attack sets off goes off, whatever its slot
		cleave: () => undefined,
		attackModifiers: (_world, _attacker, _target, modifiers) => modifiers,
		corpseTime: 0,
		// never wide, splash spares nobody and hits all the same, and units look for enemies only close by
		missChance: () => 0,
		splash: () => 1,
		acquisitionRange: () => 3,
		// the engine's pick of an attack, as weapons.test changes it
		pickAttack: (world, attacker, target) => defaultSettings.combat.pickAttack(world, attacker, target),
		engageLayer: () => 'ground',
		engageRoom: () => 2,
		giveUpChase: () => 2,
		queueDistance: () => 6,
		recoveryCancels: () => true,
		// nobody comes to the help of an ally
		helpRange: () => 0,
		stopStands: () => true,
		straightIn: () => true,
		swingCommit: (_world, _attacker, windup) => windup / 2,
		swingSlack: () => 2
	},
	movement: {
		makesWay: () => false,
		lookAhead: () => 3,
		goesAround: () => true,
		formation: () => 'rows',
		moveSpeed: (_world, _entity, speed) => speed,
		turnRate: 12,
		toNearest: () => true,
		marches: () => true,
		nimble: () => true
	},
	fog: { nightSight: 0.5, explored: 'nothing', startExplored: true, mask: 'dim' },
	talk: {
		pings: { most: 4, within: 5, kinds: ['look'], meanings: {} },
		lines: { most: 5, within: 5, length: 160 },
		pauses: { each: 1, seconds: 30 }
	},
	hud: {},
	score: undefined,
	camps: { leash: 5, chaseTime: 3, resetAfter: 2, helpAtOnce: false, sleep: false, respawn: 30 },
	mayCommand: (_world, player, entity) => entity.owner === player
}

/** Every rule of the heroes pack, none of them what the engine has */
const heroesChanged: HeroSettings = {
	maxHeroes: 1,
	maxHeroLevel: 3,
	xpRange: 40,
	xpForLevel: (level) => (level - 1) * 10,
	killXp: () => 7,
	revive: () => ({ cost: { gold: 1 }, time: 2 }),
	pointsForLevel: () => 1,
	fallenFor: 4,
	assistTime: 5,
	assists: () => [],
	assistGold: () => 3,
	shutdownGold: () => 9,
	buybackCost: () => ({ gold: 2 }),
	buybackCooldown: 30,
	callings: [{ id: 'hunter', name: 'Hunter' }]
}

const world = async (rules: RuleSettingsInit = changed, heroes: Partial<HeroSettings> = heroesChanged, packs: GamePack[] = []) => {
	const w = await createWorld({
		terrain: flatTerrain(64),
		rules: { ...game, settings: rules, packs: [heroesPack(heroes), ...packs] },
		seed: 3,
		players: [
			{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1], resources: { gold: 1000, lumber: 1000 } },
			{ id: CREEPS, name: 'Creeps', team: 3, color: [0.4, 0.3, 0.2], creeps: true }
		]
	})
	const said: string[] = []
	w.events.on(messageSent, (m) => said.push(m.message.key))
	return { w, said }
}

describe('game rules', () => {
	it('are the engine’s where a game says nothing', async () => {
		const { w } = await world({}, {})
		expect(w.settings).toEqual(defaultSettings)
		expect(w.settings.heroes).toEqual(defaultHeroSettings)
		// and the same for a client, which has the registry and not the world
		expect(new LocalSession(w, PLAYER).registry.settings).toBe(w.settings)
	})

	it('will not take a rule that does not exist', () => {
		expect(() => resolveSettings({ maxSuply: 5 } as RuleSettingsInit)).toThrow(/maxSuply/)
		expect(() => heroesPack({ maxHeros: 5 } as Partial<HeroSettings>)).toThrow(/maxHeros/)
	})

	it('cap supply', async () => {
		const { w } = await world()
		for (let i = 0; i < 3; i++) w.spawn('supply', PLAYER, { x: 10 + i * 4, z: 10 })
		run(w, 0.2)
		expect(w.player(PLAYER).supplyCap).toBe(9)
	})

	it('decide how many heroes a player may have', async () => {
		const { w, said } = await world()
		const altar = w.spawn('altar', PLAYER, { x: 20, z: 20 })
		w.spawn('supply', PLAYER, { x: 10, z: 10 })
		w.spawn('hero', PLAYER, { x: 30, z: 30 })
		run(w, 0.2)
		w.issue({ type: 'train', player: PLAYER, building: altar.id, unitType: 'mage' })
		run(w, 0.2)
		expect(productionOf(altar)!.queue).toHaveLength(0)
		expect(said).toContain('tooManyHeroes')
	})

	it('make the experience curve, the level cap, what kills are worth and how far that is shared', async () => {
		const { w } = await world()
		const hero = w.spawn('hero', PLAYER, { x: 20, z: 20 })
		grantXp(w, hero, 10)
		expect(heroOf(hero)!.level).toBe(2)
		grantXp(w, hero, 1000)
		expect(heroOf(hero)!.level).toBe(3)

		const mage = w.spawn('mage', PLAYER, { x: 50, z: 20 })
		// a type that does not say what it is worth, unlike the creeps
		const enemy = w.spawn('soldier', CREEPS, { x: 50, z: 50 })
		// thirty away: further than the engine shares it, closer than these rules do
		w.kill(enemy, hero)
		expect(heroOf(mage)!.xp).toBe(7)
	})

	it('price bringing a hero back', async () => {
		const { w } = await world()
		const hero = w.spawn('hero', PLAYER, { x: 30, z: 30 })
		expect(reviveCost(w, hero)).toEqual({ cost: { gold: 1 }, time: 2 })
	})

	it('make the production queue as long as they say', async () => {
		const { w, said } = await world()
		const barracks = w.spawn('barracks', PLAYER, { x: 20, z: 20 })
		w.spawn('supply', PLAYER, { x: 10, z: 10 })
		run(w, 0.2)
		for (let i = 0; i < 2; i++) w.issue({ type: 'train', player: PLAYER, building: barracks.id, unitType: 'soldier' })
		run(w, 0.1)
		expect(productionOf(barracks)!.queue).toHaveLength(1)
		expect(said).toContain('queueFull')
	})

	it('give back that much of a building called off, and start one with that much health', async () => {
		const { w } = await world()
		const supply = w.spawn('supply', PLAYER, { x: 20, z: 20 }, { underConstruction: true })
		expect(supply.health).toBe(Math.round(supply.maxHealth * 0.5))
		// and gains the rest while being built: whole when it is done
		const worker = w.spawn('worker', PLAYER, { x: 18, z: 18 })
		const site = w.spawn('supply', PLAYER, { x: 30, z: 30 }, { underConstruction: true })
		run(w, 0.1)
		w.issue({ type: 'order', player: PLAYER, entities: [worker.id], order: { type: 'construct', target: site.id } })
		// part of the way: half its health to start with, and the other half as it goes up
		run(w, 30, () => (underConstruction(site)?.progress ?? 1) >= 0.4)
		const { progress } = underConstruction(site)!
		expect(site.health / site.maxHealth).toBeCloseTo(0.5 + 0.5 * progress, 2)
		run(w, 60, () => !underConstruction(site))
		expect(underConstruction(site)).toBeUndefined()
		expect(site.health).toBe(site.maxHealth)
		w.issue({ type: 'cancelConstruction', player: PLAYER, building: supply.id })
		run(w, 0.1)
		expect(w.player(PLAYER).resources.gold).toBe(1000 + Math.floor(supply.def.cost!.gold * 0.5))
	})

	it('pay that part of the price for what is sold', async () => {
		const { w } = await world()
		w.spawn('shop', PLAYER, { x: 24, z: 24 })
		const hero = w.spawn('hero', PLAYER, { x: 24, z: 28 })
		w.issue({ type: 'stop', player: PLAYER, entities: [hero.id] })
		w.issue({ type: 'buy', player: PLAYER, shop: w.index.with(shopStock).values().next().value!.id, item: 'potion' })
		run(w, 0.2)
		const potion = slotsOf(hero)!.find((item) => item)!
		const gold = w.player(PLAYER).resources.gold
		w.issue({ type: 'sell', player: PLAYER, entity: hero.id, item: potion.id })
		run(w, 0.1)
		expect(w.player(PLAYER).resources.gold - gold).toBe(Math.round(w.registry.item('potion').cost!.gold * 0.5))
	})

	it('make mending cost that part of what the building did', async () => {
		const { w } = await world()
		const barracks = w.spawn('barracks', PLAYER, { x: 24, z: 24 })
		const worker = w.spawn('worker', PLAYER, { x: 30, z: 24 })
		run(w, 0.1)
		barracks.health = barracks.maxHealth / 2
		order(w, [worker], { type: 'repair', target: barracks.id })
		run(w, 90, () => barracks.health === barracks.maxHealth)
		expect(barracks.health).toBe(barracks.maxHealth)
		expect(1000 - w.player(PLAYER).resources.gold).toBe(Math.floor(barracks.def.cost!.gold * 0.5))
	})

	it('set what the stats of units start from and are kept within', async () => {
		// the MOBA stats' own numbers, which the pack is made with: the rest of the rules are the game's
		const { w } = await world(changed, heroesChanged, [mobaStatsPack({ critDamage: 3, maxTenacity: 0.2 })])
		const soldier = w.spawn('soldier', PLAYER, { x: 20, z: 20 })
		expect(statsOf(w, soldier).critDamage).toBe(3)
		expect(baseStats(soldier.def, w.registry, true).sight).toBe(Math.round(soldier.def.sight * 0.5))
		w.clock.setHour(23)
		run(w, 0.1)
		expect(statsOf(w, soldier).sight).toBe(Math.round(soldier.def.sight * 0.5))

		w.registry.buffs.define({ id: 'frenzy', name: 'Frenzy', stats: { tenacity: 0.9 }, percent: { attackSpeed: 5 } })
		applyBuff(w, soldier, 'frenzy')
		expect(statsOf(w, soldier).attackSpeed).toBe(1.5)
		expect(statsOf(w, soldier).tenacity).toBe(0.2)
		expect(statsOf(w, soldier).armor).toBe(5)
		expect(cooldownOf(w, soldier, 10)).toBe(20)
	})

	it('decide what gets through the defences of a unit', async () => {
		const { w } = await world()
		const soldier = w.spawn('soldier', PLAYER, { x: 20, z: 20 })
		const archer = w.spawn('archer', CREEPS, { x: 22, z: 20 })
		w.damage(soldier, 100, archer)
		expect(soldier.maxHealth - soldier.health).toBeCloseTo(55, 6)
		// and how much of a heal it gets
		w.heal(soldier, 30)
		expect(soldier.maxHealth - soldier.health).toBeCloseTo(35, 6)
	})

	it('decide how far creeps chase, and whether they sleep at night', async () => {
		const { w } = await world()
		const camp = spawnCamp(w, CREEPS, { x: 30, z: 30 }, ['creep', 'creep'])
		expect(camp.leash).toBe(5)
		w.clock.setHour(22)
		run(w, 0.5)
		expect(camp.members.some((id) => w.get(id)!.asleep)).toBe(false)
	})
})
