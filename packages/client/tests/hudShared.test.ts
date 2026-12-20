/**
 * What others see of a unit (indicators-plan U3): the plates on every screen show what the simulation sends there and
 * nothing else. The game's rules share more of a unit than its health, mana, level and buffs (`RuleSettings.hud`: the
 * seconds left of its buffs, its abilities, a hero's experience), each to whom they say and no further; a game's own
 * data goes in a component with `replicate`, and a plate on another seat reads it with `hudData`. What
 * `client.plates.set` changes stays on its own screen
 */
import { describe, expect, it } from 'vitest'
import {
	applyBuff,
	createWorld,
	defineComponent,
	type EntityState,
	type Rules,
	type RuleSettings,
	learn,
	LocalSession,
	quantize,
	type World,
	heroOf,
	heroOfState
} from '@v12-engine/engine'
import { GameState } from '#client/client/GameState'
import { type DrawOp, hudData, UnitHudLayer, type UnitHudSource } from '#client/client/game/unitHud'
import { fixtureGame } from '@v12-engine/engine/testing'
import { ENEMY, flatTerrain, NEUTRAL, PLAYER } from './helpers'

const ALLY = 3

/** A fury of the game's own: kept by the rules, sent to everyone who sees the unit */
const fury = defineComponent<{ value: number; max: number }>({ id: 'hudShared.fury', replicate: 'everyone' })
/** A plan only its side is told */
const plan = defineComponent<string>({ id: 'hudShared.plan', replicate: 'allies' })

/** The fixture game with a slow, an aura its hero can learn, and the components of its own the recipe sets */
function game(hud: RuleSettings['hud']): Rules {
	const fixture = fixtureGame()
	const hero = fixture.units.find((def) => def.id === 'hero')!
	hero.hero!.learns = [...hero.hero!.learns, 'aura']
	return {
		...fixture,
		components: [fury, plan],
		settings: { ...fixture.settings, hud },
		buffs: [
			...(fixture.buffs ?? []),
			{ id: 'slow', name: 'Slow', harmful: true, duration: 10, percent: { moveSpeed: -0.5 } },
			{ id: 'devotion', name: 'Devotion', stats: { armor: 5 } }
		],
		abilities: [
			...(fixture.abilities ?? []),
			{ id: 'aura', name: 'Aura', target: 'passive', effects: [{ type: 'aura', buff: 'devotion', radius: 9 }] }
		]
	}
}

/** The fixture game with the rules' `hud` as a test says (none: the engine's, nothing shared) */
function world(hud: RuleSettings['hud'] = {}): Promise<World> {
	return createWorld({
		terrain: flatTerrain(),
		rules: game(hud),
		seed: 7,
		players: [
			{ id: NEUTRAL, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
			{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] },
			{ id: ALLY, name: 'Ally', team: 1, color: [0, 1, 0] },
			{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] }
		]
	})
}

/** A hero of the player's with Heal learned and a buff of 8 s on it, an enemy soldier beside it */
async function setup(hud?: RuleSettings['hud']) {
	const game = await world(hud)
	const hero = game.spawn('hero', PLAYER, { x: 20, z: 20 })
	const soldier = game.spawn('soldier', ENEMY, { x: 24, z: 20 })
	learn(game, hero, 'heal')
	applyBuff(game, hero, 'guarded', 8)
	game.step()
	return { game, hero, soldier }
}

/** What a seat is told of an entity now */
const told = (game: World, player: number, id: number): EntityState | undefined => {
	const session = new LocalSession(game, player)
	return session.snapshot().entities.find((entity) => entity.id === id)
}

describe('the rules share nothing more when they say nothing', () => {
	it('an enemy is told the buffs, not their time; no abilities, no experience', async () => {
		const { game, hero } = await setup()
		const seen = told(game, ENEMY, hero.id)!
		expect(seen.buffs).toContain('guarded')
		expect(seen.buffTimes).toBeUndefined()
		expect(seen.abilities).toBeUndefined()
		expect(heroOfState(seen)?.xp).toBeUndefined()
		expect(seen.own).toBeUndefined()
		// its side has its abilities in `own` and its experience in the hero's component, not twice
		const mine = told(game, PLAYER, hero.id)!
		expect(mine.own?.abilities?.length).toBeGreaterThan(0)
		expect(heroOfState(mine)?.xp?.xp).toBe(0)
		expect(mine.buffTimes).toBeUndefined()
		expect(mine.abilities).toBeUndefined()
	})
})

describe('shareBuffTimes', () => {
	it('true: everyone who sees it is told the seconds left of each buff, in their order', async () => {
		const { game, hero } = await setup({ shareBuffTimes: true })
		const seen = told(game, ENEMY, hero.id)!
		const at = seen.buffs!.indexOf('guarded')
		expect(seen.buffTimes).toHaveLength(seen.buffs!.length)
		expect(seen.buffTimes![at]).toBeGreaterThan(7.8)
		expect(seen.buffTimes![at]).toBeLessThanOrEqual(8)
		expect(told(game, PLAYER, hero.id)!.buffTimes).toEqual(seen.buffTimes)
	})

	it("'allies': its side alone", async () => {
		const { game, hero } = await setup({ shareBuffTimes: 'allies' })
		expect(told(game, PLAYER, hero.id)!.buffTimes).toBeDefined()
		expect(told(game, ALLY, hero.id)!.buffTimes).toBeDefined()
		expect(told(game, ENEMY, hero.id)!.buffTimes).toBeUndefined()
		expect(new LocalSession(game, ENEMY, { observer: true }).snapshot().entities.find((e) => e.id === hero.id)!.buffTimes).toBeDefined()
	})

	it('a function decides it for each unit: here a hero’s alone', async () => {
		const { game, hero } = await setup({ shareBuffTimes: (_world, entity) => heroOf(entity) !== undefined })
		const soldier = game.spawn('soldier', PLAYER, { x: 21, z: 21 })
		applyBuff(game, soldier, 'guarded', 8)
		game.step()
		expect(told(game, ENEMY, hero.id)!.buffTimes).toBeDefined()
		expect(told(game, ENEMY, soldier.id)!.buffs).toContain('guarded')
		expect(told(game, ENEMY, soldier.id)!.buffTimes).toBeUndefined()
	})

	it('-1 for a buff with no end, and up to the whole second on the wire', async () => {
		const { game, hero } = await setup({ shareBuffTimes: true })
		applyBuff(game, hero, 'slow')
		hero.buffs.find((buff) => buff.id === 'slow')!.remaining = Infinity
		const seen = told(game, ENEMY, hero.id)!
		expect(seen.buffTimes![seen.buffs!.indexOf('slow')]).toBe(-1)
		// an aura's: there while the hero keeps it up, not for a time
		heroOf(hero)!.points += 1
		expect(learn(game, hero, 'aura')).toBe(true)
		for (let i = 0; i < 30; i++) game.step()
		const aura = told(game, ENEMY, hero.id)!
		expect(aura.buffTimes![aura.buffs!.indexOf('devotion')]).toBe(-1)
		expect(aura.buffTimes![aura.buffs!.indexOf('guarded')]).toBeGreaterThan(6)
		const sent = quantize({ ...seen, buffTimes: [7.81, -1, 0.04, 3] })
		expect(sent.buffTimes).toEqual([8, -1, 1, 3])
	})
})

describe('shareAbilities', () => {
	it("'icons': what it has learned and their levels, to everyone who sees it", async () => {
		const { game, hero } = await setup({ shareAbilities: 'icons' })
		hero.abilities.find((ability) => ability.id === 'heal')!.cooldown = 4.42
		game.step()
		const shared = told(game, ENEMY, hero.id)!.abilities!
		expect(shared).toContainEqual({ id: 'heal', level: 1 })
		// those it has not learned are not told (the hero's other four), every one learned is
		const learned = hero.abilities.filter((ability) => ability.level >= 1)
		expect(shared.map((ability) => ability.id)).toEqual(learned.map((ability) => ability.id))
		expect(shared.map((ability) => ability.id)).not.toContain('guard')
	})

	it("'cooldowns': with the cooldown left, up to the whole second on the wire", async () => {
		const { game, hero } = await setup({ shareAbilities: 'cooldowns' })
		hero.abilities.find((ability) => ability.id === 'heal')!.cooldown = 4.42
		const seen = told(game, ENEMY, hero.id)!
		expect(seen.abilities![0]).toEqual({ id: 'heal', level: 1, cooldown: 4.42 })
		expect(seen.abilities!.slice(1).every((ability) => ability.cooldown === 0)).toBe(true)
		expect(quantize(seen).abilities![0]).toEqual({ id: 'heal', level: 1, cooldown: 5 })
	})
})

describe('shareXp', () => {
	it("a hero's experience to everyone who sees it, as its side has it", async () => {
		const { game, hero, soldier } = await setup({ shareXp: true })
		heroOf(hero)!.xp = 120
		const seen = told(game, ENEMY, hero.id)!
		const own = heroOfState(told(game, PLAYER, hero.id)!)!.xp!
		expect(heroOfState(seen)?.xp).toEqual({ xp: 120, levelXp: own.levelXp, nextXp: own.nextXp })
		expect(heroOfState(told(game, PLAYER, soldier.id)!)?.xp).toBeUndefined()
	})
})

/** Where something is on the screen is where it is on the map, for these */
const projectTo = (x: number, _y: number, z: number, out: { x: number; y: number }) => {
	out.x = x * 20
	out.y = z * 20
	return true
}
const ofKind = <K extends DrawOp['kind']>(ops: DrawOp[], kind: K) => ops.filter((op): op is Extract<DrawOp, { kind: K }> => op.kind === kind)

/** The plates a seat draws over a world with these plates */
function plates(game: World, player: number, plate: UnitHudSource, now = () => 0) {
	const session = new LocalSession(game, player)
	const state = new GameState(game.registry, player, game.player(player).team)
	state.apply(session.snapshot())
	const layer = new UnitHudLayer(state, game.terrain, () => 2, { game: plate, now })
	return {
		state,
		draw: () => {
			const ops = layer.collect(1, new Set(), undefined, false, projectTo)
			return ops.items.slice(0, ops.count)
		}
	}
}

describe('the recipe: a game’s own data on every plate it is meant for', () => {
	const furyPlate: UnitHudSource = {
		plates: {
			show: 'always',
			items: [
				{ bar: (entity) => (hudData(entity, fury) ? hudData(entity, fury)!.value / hudData(entity, fury)!.max : 0), color: '#ff7a00' },
				{ text: (entity) => hudData(entity, plan) ?? '' }
			]
		},
		fade: 0
	}

	it('is read by the plate on the other seat; what is the side’s alone is not', async () => {
		const { game, hero } = await setup()
		hero.set(fury, { value: 30, max: 120 })
		hero.set(plan, 'push mid')
		game.step()
		const theirs = plates(game, ENEMY, furyPlate)
		const seen = theirs.state.entities.get(hero.id)!
		expect(hudData(seen, fury)).toEqual({ value: 30, max: 120 })
		expect(hudData<string>(seen, 'hudShared.plan')).toBeUndefined()
		const bar = ofKind(theirs.draw(), 'rect').find((op) => op.entity === hero.id && op.color === '#ff7a00')!
		// the bar's back, a pixel round it
		const back = ofKind(theirs.draw(), 'rect').find((op) => op.x === bar.x - 1 && op.y === bar.y - 1)!
		expect(bar.width / (back.width - 2)).toBeCloseTo(0.25, 1)
		expect(ofKind(theirs.draw(), 'text').map((op) => op.text)).not.toContain('push mid')
		// its side's screen has both
		const mine = plates(game, PLAYER, furyPlate)
		expect(ofKind(mine.draw(), 'text').map((op) => op.text)).toContain('push mid')
	})
})

describe('buff timers on the plates of others', () => {
	const buffsPlate: UnitHudSource = { plates: { show: 'always', items: [{ buffs: 'all', dots: true, size: 12 }] }, fade: 0 }

	it('swept by the time left where the rules share it, with none where they do not', async () => {
		const shared = await setup({ shareBuffTimes: true })
		// half of its 8 s gone, seen from the enemy's seat: the first sight is the whole
		const theirs = plates(shared.game, ENEMY, buffsPlate)
		expect(ofKind(theirs.draw(), 'sweep').filter((op) => Math.abs(op.x - shared.hero.pos.x * 20) < 60)).toHaveLength(1)
		for (let i = 0; i < 4 / shared.game.dt; i++) shared.game.step()
		theirs.state.apply(new LocalSession(shared.game, ENEMY).snapshot())
		const [sweep] = ofKind(theirs.draw(), 'sweep')
		// the part gone: about half of what was first seen
		expect(sweep.fraction).toBeGreaterThan(0.45)
		expect(sweep.fraction).toBeLessThan(0.6)

		const plain = await setup()
		expect(ofKind(plates(plain.game, ENEMY, buffsPlate).draw(), 'sweep')).toEqual([])
	})

	it('counts down between the whole seconds a host sends', async () => {
		const { game, hero } = await setup({ shareBuffTimes: true })
		let time = 0
		const theirs = plates(game, ENEMY, buffsPlate, () => time)
		const view = theirs.state.entities.get(hero.id)!
		const at = view.state.buffs!.indexOf('guarded')
		const told = (seconds: number) => {
			const buffTimes = [...view.state.buffTimes!]
			buffTimes[at] = seconds
			view.state = { ...view.state, buffTimes }
		}
		const gone = () => ofKind(theirs.draw(), 'sweep').filter((op) => Math.abs(op.x - hero.pos.x * 20) < 60)[at].fraction
		told(8)
		expect(gone()).toBeCloseTo(0, 5)
		// half a second on, still told 8: 7.5 of 8 left
		time = 0.5
		expect(gone()).toBeCloseTo(0.5 / 8, 5)
		// never below the second under what was told: 7 at the least
		time = 3
		expect(gone()).toBeCloseTo(1 / 8, 5)
		// told 7 (drawn first at 3.25): counted down from there
		told(7)
		time = 3.25
		expect(gone()).toBeCloseTo(1 / 8, 5)
		time = 3.5
		expect(gone()).toBeCloseTo(1.25 / 8, 5)
	})

	it('the shared abilities on an enemy’s plate, from `own` where it has none', async () => {
		const { game, hero } = await setup({ shareAbilities: 'cooldowns' })
		hero.abilities.find((ability) => ability.id === 'heal')!.cooldown = 5
		game.step()
		const plate: UnitHudSource = { plates: { show: 'always', items: [{ abilities: 'own', size: 14 }] }, fade: 0 }
		const near = (op: { x: number }) => Math.abs(op.x - hero.pos.x * 20) <= 60
		const ops = plates(game, ENEMY, plate).draw()
		// one dot (no picture) for the one learned, darkened by its cooldown
		expect(ofKind(ops, 'sweep').filter(near)).toHaveLength(1)
	})
})
