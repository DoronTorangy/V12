/**
 * The hero loop of the heroes pack (items-and-spells plan, phase 4): assists by damage and by help, shared experience
 * and gold, counted in the score; kill streaks and the shutdown gold that ends one; buyback's price and cooldown; and
 * a hero's innate (`HeroDef.innate`), from level 1 for no point, growing with it
 */
import { describe, expect, it } from 'vitest'
import {
	applyBuff,
	type BuffDef,
	buybackRefusal,
	checkRules,
	editableFields,
	type Entity,
	heroAssisted,
	heroAssists,
	heroesPack,
	heroOf,
	heroShutdown,
	type HeroSettings,
	heroTally,
	killStreak,
	presetScore,
	respawnPack,
	respawning,
	type Rules,
	setHeroLevel,
	grantXp,
	type World
} from '@v12-engine/engine'
import { checkDeterminism, fixtureGame, run, testWorld } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2
const FRIEND = 3

const PLAYERS = [
	{ id: 0, name: 'Neutral', team: 0, color: [1, 1, 0] as [number, number, number], neutral: true },
	{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] as [number, number, number] },
	{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] as [number, number, number] },
	{ id: FRIEND, name: 'Friend', team: 1, color: [0, 1, 0] as [number, number, number] }
]

const buffs: BuffDef[] = [{ id: 'blessing', name: 'Blessing', duration: 5, stats: { armor: 5 } }]

/** The fixture, its heroes not fighting by themselves: who kills whom is the test's */
function rules(heroes: Partial<HeroSettings> = {}, extra: Partial<Rules> = {}): Rules {
	const game = fixtureGame()
	delete game.units.find((def) => def.id === 'hero')!.attacks
	return {
		...game,
		buffs: [...(game.buffs ?? []), ...buffs],
		packs: [heroesPack({ maxHeroes: 10, ...heroes }), respawnPack({ time: () => 60 })],
		settings: { score: presetScore() },
		...extra
	}
}

const gold = (world: World, player: number) => world.player(player).resources.gold

async function arena(game = rules()) {
	const world = await testWorld(game, { players: PLAYERS.map((player) => ({ ...player })) })
	const spawn = (owner: number, x: number) => world.spawn('hero', owner, { x, z: 30 })
	return { world, spawn }
}

/** Kills a hero at once, in `killer`'s name */
const kill = (world: World, victim: Entity, killer: Entity) => world.damage(victim, 100000, killer, { damageType: 'true' })

describe('assists', () => {
	it('by damage: who hurt the victim in the last 10 s shares the kill, its experience and half its worth', async () => {
		const { world, spawn } = await arena()
		// far from the kill: out of the range experience is shared in
		const helper = spawn(PLAYER, 60)
		const killer = spawn(PLAYER, 22)
		const late = spawn(FRIEND, 24)
		const victim = spawn(ENEMY, 26)
		world.damage(victim, 10, late)
		run(world, 11)
		world.damage(victim, 10, helper)
		const before = gold(world, PLAYER)
		const told: number[] = []
		world.events.on(heroAssisted, ({ hero }) => told.push(hero))
		expect(heroAssists(world, victim, killer).map((hero) => hero.id)).toEqual([helper.id])
		kill(world, victim, killer)
		run(world, 0.1)
		expect(told).toEqual([helper.id])
		// a level 1 hero is worth 125: half of it to the one who assisted
		expect(gold(world, PLAYER) - before).toBe(63)
		expect(helper.get(heroTally)).toMatchObject({ assists: 1, kills: 0 })
		expect(killer.get(heroTally)).toMatchObject({ kills: 1, streak: 1 })
		expect(victim.get(heroTally)).toMatchObject({ deaths: 1, streak: 0 })
		// the experience is the helper's too, though it stands far: 100 a level of the victim, between the three (the
		// late one shares it as the kill's neighbour, not as an assist)
		expect(heroOf(helper)!.xp).toBeCloseTo(100 / 3, 6)
		expect(heroOf(killer)!.xp).toBeCloseTo(100 / 3, 6)
		expect(heroOf(late)!.xp).toBeCloseTo(100 / 3, 6)
		expect(late.get(heroTally)?.assists ?? 0).toBe(0)
		expect(world.score.get(PLAYER, 'heroAssists')).toBe(1)
		world.dispose()
	})

	it('by help: who healed, shielded or buffed the killer of an ally’s side counts, an enemy’s buff does not', async () => {
		const { world, spawn } = await arena()
		const killer = spawn(PLAYER, 20)
		const healer = spawn(FRIEND, 21)
		const buffer = spawn(FRIEND, 22)
		const victim = spawn(ENEMY, 26)
		const foe = spawn(ENEMY, 27)
		killer.health -= 50
		world.heal(killer, 30, healer)
		applyBuff(world, killer, 'blessing', undefined, buffer)
		// a buff of an enemy's on him helps nobody to an assist
		applyBuff(world, killer, 'blessing', undefined, foe)
		expect(heroAssists(world, victim, killer).map((hero) => hero.id)).toEqual([healer.id, buffer.id])
		const before = gold(world, FRIEND)
		kill(world, victim, killer)
		run(world, 0.1)
		expect(gold(world, FRIEND) - before).toBe(2 * Math.round(125 / 2 / 2))
		expect(world.score.get(FRIEND, 'heroAssists')).toBe(2)
		world.dispose()
	})

	it('are the game’s to change: none at all, or by its own rule and gold', async () => {
		const none = await arena(rules({ assistTime: 0 }))
		const [a, b, v] = [none.spawn(PLAYER, 20), none.spawn(PLAYER, 22), none.spawn(ENEMY, 24)]
		none.world.damage(v, 10, a)
		expect(heroAssists(none.world, v, b)).toEqual([])
		none.world.dispose()

		const own = await arena(rules({ assists: (_world, _victim, _killer, found) => found.slice(0, 1), assistGold: () => 7 }))
		const [x, y, k, w] = [own.spawn(PLAYER, 20), own.spawn(PLAYER, 21), own.spawn(PLAYER, 22), own.spawn(ENEMY, 24)]
		own.world.damage(w, 10, x)
		own.world.damage(w, 10, y)
		const before = gold(own.world, PLAYER)
		kill(own.world, w, k)
		run(own.world, 0.1)
		expect(gold(own.world, PLAYER) - before).toBe(7)
		expect(y.get(heroTally)?.assists ?? 0).toBe(0)
		own.world.dispose()
	})
})

describe('streaks and shutdowns', () => {
	it('a hero’s kills in a row make its death worth more: 100 from the third, 50 more each, 500 at most', async () => {
		const { world, spawn } = await arena()
		const slayer = spawn(PLAYER, 20)
		const streaks: number[] = []
		world.events.on(killStreak, ({ streak }) => streaks.push(streak))
		for (let i = 0; i < 4; i++) kill(world, spawn(ENEMY, 25 + i), slayer)
		run(world, 0.1)
		expect(streaks).toEqual([1, 2, 3, 4])
		expect(slayer.get(heroTally)?.streak).toBe(4)
		const ender = spawn(ENEMY, 30)
		const ended: { gold: number; streak: number }[] = []
		world.events.on(heroShutdown, ({ gold, streak }) => ended.push({ gold, streak }))
		const before = gold(world, ENEMY)
		kill(world, slayer, ender)
		run(world, 0.1)
		expect(ended).toEqual([{ gold: 150, streak: 4 }])
		expect(gold(world, ENEMY) - before).toBe(150)
		expect(slayer.get(heroTally)?.streak).toBe(0)
		expect(world.score.get(PLAYER, 'longestKillStreak')).toBe(4)
		world.dispose()
	})

	it('of the game’s own curve and cap', async () => {
		const { world, spawn } = await arena(rules({ shutdownGold: (_world, _victim, streak) => Math.min(streak * 10, 15) }))
		const slayer = spawn(PLAYER, 20)
		kill(world, spawn(ENEMY, 25), slayer)
		kill(world, spawn(ENEMY, 26), slayer)
		const before = gold(world, ENEMY)
		kill(world, slayer, spawn(ENEMY, 27))
		run(world, 0.1)
		expect(gold(world, ENEMY) - before).toBe(15)
		world.dispose()
	})
})

describe('buyback', () => {
	it('brings a fallen hero back at once, for gold growing with its level, then waits its cooldown', async () => {
		const { world, spawn } = await arena()
		const hero = spawn(PLAYER, 20)
		setHeroLevel(world, hero, 5)
		kill(world, hero, spawn(ENEMY, 25))
		run(world, 0.1)
		expect(hero.alive).toBe(false)
		expect(hero.has(respawning)).toBe(true)
		const before = gold(world, PLAYER)
		world.issue({ type: 'buyback', player: PLAYER, hero: hero.id })
		run(world, 0.1)
		expect(hero.alive).toBe(true)
		expect(before - gold(world, PLAYER)).toBe(100 + 40 * 5)
		expect(hero.has(respawning)).toBe(false)
		expect(world.score.get(PLAYER, 'buybacks')).toBe(1)
		// dead again at once: not for another 120 s
		kill(world, hero, spawn(ENEMY, 26))
		run(world, 0.1)
		expect(buybackRefusal(world, hero)?.key).toBe('buybackNotReady')
		world.issue({ type: 'buyback', player: PLAYER, hero: hero.id })
		run(world, 0.1)
		expect(hero.alive).toBe(false)
		world.dispose()
	})

	it('is refused to a player short of its price, to another’s hero, and where the game has none', async () => {
		const { world, spawn } = await arena()
		const hero = spawn(PLAYER, 20)
		kill(world, hero, spawn(ENEMY, 25))
		run(world, 0.1)
		world.issue({ type: 'buyback', player: ENEMY, hero: hero.id })
		run(world, 0.1)
		expect(hero.alive).toBe(false)
		world.player(PLAYER).resources.gold = 10
		expect(buybackRefusal(world, hero)?.key).toBe('notEnough')
		world.dispose()

		const none = await arena(rules({ buybackCost: () => undefined }))
		const other = none.spawn(PLAYER, 20)
		kill(none.world, other, none.spawn(ENEMY, 25))
		run(none.world, 0.1)
		expect(buybackRefusal(none.world, other)?.key).toBe('noBuyback')
		none.world.dispose()
	})
})

describe('the innate', () => {
	const innateRules = (innateLevels?: number[]): Rules => {
		const game = rules()
		game.abilities = [
			...(game.abilities ?? []),
			{ id: 'harvest', name: 'Harvest', target: 'passive', maxLevel: 4, effects: [{ type: 'buff', buff: 'blessing' }] }
		]
		const hero = game.units.find((def) => def.id === 'hero')!
		hero.hero = { ...hero.hero!, innate: 'harvest', ...(innateLevels && { innateLevels }) }
		return game
	}

	it('is had from level 1, for no point, and grows with the hero up to its own most', async () => {
		const { world, spawn } = await arena(innateRules())
		const hero = spawn(PLAYER, 20)
		const innate = () => hero.abilities.find((state) => state.id === 'harvest')?.level
		expect(innate()).toBe(1)
		expect(heroOf(hero)!.points).toBe(1)
		grantXp(world, hero, 500)
		expect(heroOf(hero)!.level).toBe(3)
		expect(innate()).toBe(3)
		setHeroLevel(world, hero, 8)
		expect(innate()).toBe(4)
		run(world, 0.5)
		// a passive's buff, kept up as any learned one's
		expect(hero.buffs.some((instance) => instance.id === 'blessing')).toBe(true)
		world.dispose()
	})

	it('goes up at the hero levels the game says', async () => {
		const { world, spawn } = await arena(innateRules([1, 6, 11]))
		const hero = spawn(PLAYER, 20)
		const innate = () => hero.abilities.find((state) => state.id === 'harvest')?.level
		setHeroLevel(world, hero, 5)
		expect(innate()).toBe(1)
		setHeroLevel(world, hero, 6)
		expect(innate()).toBe(2)
		world.dispose()
	})

	it('is offered by the Data panel as an ability of the game’s', () => {
		const game = { ...innateRules(), editable: 'all' as const }
		const field = editableFields(game, 'units', game.units.find((def) => def.id === 'hero')!).find((each) => each.path === 'hero.innate')
		expect(field).toMatchObject({ kind: 'id', of: 'abilities' })
	})

	it('names an ability the rules have', () => {
		const game = innateRules()
		game.units.find((def) => def.id === 'hero')!.hero!.innate = 'harvst'
		expect(checkRules(game).find((problem) => problem.where === 'units.hero.hero.innate')?.message).toMatch(/Did you mean "harvest"/)
	})
})

describe('the hero loop', () => {
	it('is the same game twice and from a save, heroes fighting it out', async () => {
		// the heroes fight here, as the fixture's do: hurt, killed, assisted
		const game = { ...rules({ shutdownGold: (_world, _victim, streak) => streak * 10 }), units: fixtureGame().units }
		const make = async () => {
			const world = await testWorld(game, { players: PLAYERS.map((player) => ({ ...player })) })
			world.spawn('hero', PLAYER, { x: 20, z: 30 })
			world.spawn('hero', PLAYER, { x: 21, z: 30 })
			world.spawn('hero', ENEMY, { x: 23, z: 30 })
			world.spawn('hero', ENEMY, { x: 24, z: 30 })
			return world
		}
		let assisted = 0
		const counting = async () => {
			const world = await make()
			world.events.on(heroAssisted, () => assisted++)
			return world
		}
		expect(await checkDeterminism(counting, { ticks: 900, from: 200, rules: game })).toEqual({ twice: null, fromSave: null })
		expect(assisted).toBeGreaterThan(0)
	})
})
