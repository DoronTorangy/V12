/**
 * What the HUD shows, as `HudModel` puts it together from the game and the player's hands: the resources in the game's
 * order with what its look hides, formats and chips them, supply, the allies to give to, a watcher's lines for every
 * player; a lone unit's whole sheet, a crowd's brief lines with the card's type marked; idle workers; control groups; a
 * hero's panel with its abilities, their keys and what can be learned
 */
import { HUD_WORDS, hudWords } from '#client/client/hudWords'
import type { HudDescribeContext } from '#client/client/viewPack'
import { heroesViewPack } from '#client/client/hands/heroesHud'
import { describe, expect, it } from 'vitest'
import {
	type AbilityDef,
	applyBuff,
	createWorld,
	type Rules,
	grantXp,
	learn,
	LocalSession,
	setHeroLevel,
	type UnitTypeDef,
	mobaStatsPack
} from '@v12-engine/engine'
import { GameState } from '#client/client/GameState'
import type { PlayerController } from '#client/client/PlayerController'
import { Hands } from '#client/client/hands/hands'
import { createUi } from '#client/client/ui'
import type { GameView } from '#client/client/view'
import { fixtureGame } from '@v12-engine/engine/testing'
import { flatTerrain, run } from './helpers'

/** A view that draws nothing of its own */
// a game with heroes: its view opts into what the HUD says of them, as its rules into `heroesPack`
const plainView: GameView = {
	units: { looks: {} },
	packs: [heroesViewPack()]
}

const PLAYER = 1
const ALLY = 2
const ENEMY = 3

async function setup(view: GameView = plainView, observer = false) {
	const world = await createWorld({
		terrain: flatTerrain(),
		// the seconds left of a buff told to whoever sees it, as melee has it for its heroes
		rules: { ...fixtureGame(), packs: [...fixtureGame().packs!, mobaStatsPack()], settings: { hud: { shareBuffTimes: true } } },
		players: [
			{ id: 0, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
			{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1], resources: { gold: 1234.7, lumber: 56 } },
			{ id: ALLY, name: 'Ally', team: 1, color: [0, 1, 0], resources: { gold: 10, lumber: 10 } },
			{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0], resources: { gold: 20, lumber: 20 } }
		]
	})
	const worker = world.spawn('worker', PLAYER, { x: 20, z: 20 })
	const soldier = world.spawn('soldier', PLAYER, { x: 22, z: 20 })
	const second = world.spawn('soldier', PLAYER, { x: 24, z: 20 })
	world.spawn('supply', PLAYER, { x: 30, z: 30 })
	run(world, 0.2)
	const session = new LocalSession(world, observer ? 0 : PLAYER, { observer })
	const state = new GameState(world.registry, observer ? 0 : PLAYER, world.player(PLAYER).team)
	state.apply(session.snapshot())
	const ui = createUi()
	const controller = new Hands(session, state, ui, view)
	return { world, controller, ui, worker, soldier, second, session, state }
}

describe('the resources on the HUD', () => {
	it('are the game’s, in its order, whole numbers', async () => {
		const { controller, ui } = await setup()
		controller.sync()
		expect(ui.resources().amounts.map((amount) => [amount.id, amount.name, amount.amount])).toEqual([
			['gold', 'Gold', 1234],
			['lumber', 'Lumber', 56]
		])
	})

	it('leave out what the game’s look hides, and are put in the game’s words where its look says how', async () => {
		const { controller, ui } = await setup({
			...plainView,
			hud: {
				...plainView?.hud,
				resources: { lumber: { hidden: true }, gold: { format: (amount: number) => `${Math.floor(amount / 100) / 10}k`, chip: 'coin' } }
			}
		} as GameView)
		controller.sync()
		const { amounts } = ui.resources()
		expect(amounts.map((amount) => amount.id)).toEqual(['gold'])
		expect(amounts[0]).toMatchObject({ text: '1.2k', chip: 'coin' })
	})

	it('say the supply used and the most, and the allies there are to give to', async () => {
		const { controller, ui } = await setup()
		controller.sync()
		const { supply, supplyUsed, supplyCap, allies } = ui.resources()
		expect(supply).toBe(true)
		expect(supplyUsed).toBeGreaterThan(0)
		expect(supplyCap).toBeGreaterThan(0)
		expect(allies?.map((ally) => ally.name)).toEqual(['Ally'])
		expect(allies?.[0].color).toMatch(/^rgb\(/)
	})

	it('are every player’s for a watcher, a line each, and no allies to give to', async () => {
		const { controller, ui } = await setup(plainView, true)
		controller.sync()
		const { players, allies } = ui.resources()
		expect(players?.map((player) => player.name)).toEqual(['Player', 'Ally', 'Enemy'])
		expect(players?.[0].amounts.find((amount) => amount.id === 'gold')?.amount).toBe(1234)
		expect(allies).toBeUndefined()
	})
})

describe('the selection on the HUD', () => {
	it('is the whole sheet for one unit alone, with its stats', async () => {
		const { controller, ui, soldier } = await setup()
		controller.select([soldier.id])
		controller.sync()
		const [item] = ui.selection()
		expect(item).toMatchObject({ id: soldier.id, typeId: 'soldier', own: true, active: true })
		expect(item.stats.length).toBeGreaterThan(2)
		expect(item.health).toBe(item.maxHealth)
	})

	it('heads a building’s queue by what it does first: training, or researching (RV29)', async () => {
		const { world, controller, ui, session, state } = await setup()
		world.player(PLAYER).resources.gold = 5000
		world.player(PLAYER).resources.lumber = 5000
		const researcher = world.spawn('barracks', PLAYER, { x: 40, z: 40 })
		const trainer = world.spawn('barracks', PLAYER, { x: 50, z: 40 })
		world.issue({ type: 'research', player: PLAYER, buildings: [researcher.id], upgrade: 'armour' })
		world.issue({ type: 'train', player: PLAYER, buildings: [trainer.id], unitType: 'soldier' })
		run(world, 0.2)
		// and a soldier after the research: the first of the queue still says
		world.issue({ type: 'train', player: PLAYER, buildings: [researcher.id], unitType: 'soldier' })
		run(world, 0.2)
		state.apply(session.snapshot())
		const headed = (id: number) => {
			controller.select([id])
			controller.sync()
			return ui.selection()[0]!
		}
		expect(headed(researcher.id)).toMatchObject({ queueTitle: 'Researching' })
		expect(headed(researcher.id).queue).toHaveLength(2)
		expect(headed(trainer.id)).toMatchObject({ queueTitle: 'Training' })
	})

	it('is a brief line each for several, the type the card is about marked', async () => {
		const { controller, ui, worker, soldier, second } = await setup()
		controller.select([worker.id, soldier.id, second.id])
		controller.sync()
		const items = ui.selection()
		expect(items.map((item) => item.id).sort()).toEqual([worker.id, soldier.id, second.id].sort())
		expect(items.every((item) => item.stats.length === 0)).toBe(true)
		const active = new Set(items.filter((item) => item.active).map((item) => item.typeId))
		expect(active.size).toBe(1)
	})

	it('counts the workers with nothing to do, and not one sent somewhere', async () => {
		const { world, controller, ui, worker } = await setup()
		controller.sync()
		expect(ui.idleWorkers()).toBe(1)
		controller.select([worker.id])
		controller.press('move')
		controller.confirmTarget({ x: 40, z: 20 }, undefined, false)
		// the game takes the order and the screen is told
		run(world, 0.3)
		const hands = controller as unknown as { session: LocalSession; state: GameState }
		for (const snapshot of hands.session.update(world.dt * 10)) hands.state.apply(snapshot)
		controller.sync()
		expect(ui.idleWorkers()).toBe(0)
	})

	it('names the control groups made', async () => {
		const { controller, ui, soldier, second } = await setup()
		controller.select([soldier.id, second.id])
		controller.assignGroup(3)
		controller.sync()
		expect(ui.groups().some((group) => group.number === 3 && group.count === 2)).toBe(true)
		controller.deleteGroup(3)
		controller.sync()
		expect(ui.groups().some((group) => group.number === 3)).toBe(false)
	})
})

describe('a hero’s panel', () => {
	it('is up for the hero selected alone, with its abilities, their keys and a point to put where one can go', async () => {
		const { world, controller, ui } = await setup()
		const hero = world.spawn('hero', PLAYER, { x: 26, z: 22 })
		grantXp(world, hero, world.settings.heroes.xpForLevel(2))
		run(world, 0.2)
		const session = controller as unknown as { session: LocalSession; state: GameState }
		for (const snapshot of session.session.update(world.dt)) session.state.apply(snapshot)
		controller.select([hero.id])
		controller.sync()
		const panel = ui.slot('hero')!
		expect(panel).toMatchObject({ id: hero.id, typeId: 'hero' })
		expect(panel.level).toBeGreaterThanOrEqual(2)
		expect(panel.points).toBeGreaterThan(0)
		expect(panel.abilities.length).toBeGreaterThan(0)
		expect(panel.abilities.some((ability) => ability.learnable)).toBe(true)
		expect(panel.abilities.every((ability) => ability.caster === hero.id)).toBe(true)
	})
})

describe('a hero in a form (E2E-PLAN LB2)', () => {
	const fixture = fixtureGame()
	const ability = (id: string, extra: Partial<AbilityDef> = {}): AbilityDef => ({ id, name: id, target: 'none', cooldown: 5, effects: [], ...extra })
	const base = fixture.units.find((def) => def.id === 'hero')!
	// the hero learns a shift into a bear, whose abilities are its own in the form, slot by slot
	const druid: UnitTypeDef = {
		...base,
		hero: { ...base.hero!, learns: ['heal', 'guard', 'shift'], forms: { bear: { learns: ['maul', 'roar', 'shift'] } } }
	}
	const bear: UnitTypeDef = {
		...base,
		id: 'bear',
		name: 'Bear',
		radius: 0.7,
		stats: { ...base.stats, health: 600 },
		hero: { ...base.hero!, learns: [] }
	}
	const game: Rules = {
		...fixture,
		units: [...fixture.units.filter((def) => def.id !== 'hero'), druid, bear],
		abilities: [
			...fixture.abilities!,
			ability('shift', { cooldown: 1, effects: [{ type: 'morph', into: 'bear', toggle: true }] }),
			ability('maul'),
			ability('roar')
		]
	}

	it('shows the form’s abilities on the card and the panel, at the hero’s levels slot by slot, with its keys, and marks the form', async () => {
		const world = await createWorld({ terrain: flatTerrain(), rules: game, players: [{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] }] })
		const hero = world.spawn('hero', PLAYER, { x: 20, z: 20 })
		setHeroLevel(world, hero, 4)
		learn(world, hero, 'heal')
		learn(world, hero, 'shift')
		const session = new LocalSession(world, PLAYER)
		const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
		state.apply(session.snapshot())
		const ui = createUi()
		const hands = new Hands(session, state, ui, plainView)
		const catchUp = () => {
			run(world, 0.1)
			for (const snapshot of session.update(world.dt)) state.apply(snapshot)
			hands.sync()
		}
		catchUp()
		hands.select([hero.id])
		catchUp()
		const abilities = () => ui.commands().filter((command) => command.id.startsWith('ability:'))
		expect(abilities().map((command) => command.id)).toEqual(['ability:heal', 'ability:shift'])
		const keys = abilities().map((command) => command.action)
		expect(ui.slot('hero')).toMatchObject({ typeId: 'hero' })
		expect(ui.slot('hero')!.form).toBeUndefined()
		world.issue({ type: 'cast', player: PLAYER, entities: [hero.id], ability: 'shift' })
		catchUp()
		expect(hero.def.id).toBe('bear')
		// the card: the bear's, at the keys of the hero's slots (roar, at guard's 0, not there until a point goes into it)
		expect(abilities().map((command) => command.id)).toEqual(['ability:maul', 'ability:shift'])
		expect(abilities().map((command) => command.action)).toEqual(keys)
		// the panel: the bear's name, its abilities at the hero's levels by slot, and what it is as itself
		const panel = ui.slot('hero')!
		expect(panel).toMatchObject({ id: hero.id, typeId: 'bear', typeName: 'Bear', form: { from: 'hero', fromName: 'Hero' } })
		expect(panel.abilities.map((slot) => [slot.id, slot.level])).toEqual([
			['maul', 1],
			['roar', 0],
			['shift', 1]
		])
		// and back
		run(world, 1)
		world.issue({ type: 'cast', player: PLAYER, entities: [hero.id], ability: 'shift' })
		catchUp()
		expect(abilities().map((command) => command.id)).toEqual(['ability:heal', 'ability:shift'])
		expect(ui.slot('hero')).toMatchObject({ typeId: 'hero' })
		expect(ui.slot('hero')!.form).toBeUndefined()
	})
})

describe('what the new HUD shows (HUD plan H3)', () => {
	/** The game's newest state on the screen */
	const catchUp = (world: Awaited<ReturnType<typeof setup>>['world'], controller: PlayerController) => {
		const hands = controller as unknown as { session: LocalSession; state: GameState }
		for (const snapshot of hands.session.update(world.dt)) hands.state.apply(snapshot)
	}

	it('gives the selection by type, in its order, with counts, the one the card is about, and their pictures', async () => {
		const icons = { units: { soldier: 'soldier.png' } }
		const { controller, ui, worker, soldier, second } = await setup({
			...plainView,
			hud: {
				...plainView?.hud,
				icons
			}
		} as GameView)
		controller.select([worker.id, soldier.id, second.id])
		controller.sync()
		const groups = ui.subgroups()
		expect(groups.map((group) => [group.id, group.count])).toEqual(
			expect.arrayContaining([
				['worker', 1],
				['soldier', 2]
			])
		)
		expect(groups.filter((group) => group.active)).toHaveLength(1)
		expect(groups.find((group) => group.id === 'soldier')).toMatchObject({ icon: 'soldier.png', first: expect.any(Number) })
		expect(ui.selection().find((item) => item.typeId === 'soldier')?.icon).toBe('soldier.png')
		// Tab: the card is about the next type, and the chips say so
		const before = groups.find((group) => group.active)!.id
		controller.cycleSubgroup()
		controller.sync()
		expect(ui.subgroups().find((group) => group.active)!.id).not.toBe(before)
		// one alone has none
		controller.select([worker.id])
		controller.sync()
		expect(ui.subgroups()).toEqual([])
	})

	it("gives a hero's panel the eight stats in their order, with short names and tones, its type's name, and its buffs' seconds", async () => {
		const { world, controller, ui } = await setup()
		const hero = world.spawn('hero', PLAYER, { x: 26, z: 22 })
		world.setName(hero, 'Aldric')
		run(world, 0.2)
		catchUp(world, controller)
		controller.select([hero.id])
		controller.sync()
		const panel = ui.slot('hero')!
		expect(panel).toMatchObject({ name: 'Aldric', typeName: world.registry.unit('hero').name })
		expect(panel.stats.map((line) => line.short)).toEqual(['AD', 'AP', 'ARM', 'MR', 'AS', 'CRIT', 'MS', 'RNG'])
		expect(panel.stats.find((line) => line.id === 'abilityPower')?.tone).toBe('magic')
		// a buff with a time of its own says the seconds left
		const timed = world.registry.buffs.all().find((buff) => !buff.harmful)
		if (timed) {
			applyBuff(world, hero, timed.id, 7, hero)
			run(world, 0.1)
			catchUp(world, controller)
			controller.sync()
			const shown = ui.slot('hero')!.buffs.find((buff) => buff.id === timed.id)
			expect(shown?.seconds).toBeGreaterThan(0)
			expect(shown?.seconds).toBeLessThanOrEqual(7)
		}
	})

	it("keeps the game's own stats when it names them", async () => {
		const { world, controller, ui } = await setup({ ...plainView, hud: { heroStats: ['armor', 'attackDamage'] } })
		const hero = world.spawn('hero', PLAYER, { x: 26, z: 22 })
		run(world, 0.2)
		catchUp(world, controller)
		controller.select([hero.id])
		controller.sync()
		expect(ui.slot('hero')!.stats.map((line) => line.id)).toEqual(['armor', 'attackDamage'])
	})
})

describe('what the HUD describes, by feature (design review U12)', () => {
	/** A hero of the player's, selected alone, as its snapshot has it */
	async function heroAlone(view: GameView) {
		const { world, controller, ui } = await setup(view)
		const hero = world.spawn('hero', PLAYER, { x: 26, z: 22 })
		run(world, 0.2)
		const hands = controller as unknown as { session: LocalSession; state: GameState }
		for (const snapshot of hands.session.update(world.dt)) hands.state.apply(snapshot)
		controller.select([hero.id])
		controller.sync()
		return { world, controller, ui, hero }
	}

	it('has no hero panel, no portraits and no shop for a view without the heroes, and the sheet for a hero alone', async () => {
		const { ui, hero } = await heroAlone({
			units: { looks: {} }
		})
		expect([ui.slot('hero'), ui.slot('heroes'), ui.slot('shop')]).toEqual([undefined, undefined, undefined])
		expect(ui.selection()).toMatchObject([{ id: hero.id, name: 'Hero' }])
		expect(ui.selection()[0]!.stats.length).toBeGreaterThan(0)
	})

	it('fills a slot of the game’s own, from its view and in code, the latest over the earlier, and empties it when taken away', async () => {
		const { controller, ui } = await heroAlone({
			units: {
				looks: {}
			},
			// a slot the game declares (`HudModelSlots` merged), here without the declaration
			hud: { describe: { waves: ({ selected }: HudDescribeContext) => ({ next: selected.length }) } as never }
		})
		const slot = () => ui.slot('waves' as never) as { next: number } | undefined
		expect(slot()).toEqual({ next: 1 })
		const away = controller.describe('waves' as never, (() => ({ next: 99 })) as never)
		controller.sync()
		expect(slot()).toEqual({ next: 99 })
		away()
		controller.sync()
		expect(slot()).toEqual({ next: 1 })
		const only = controller.describe('streak' as never, (() => 3) as never)
		controller.sync()
		expect(ui.slot('streak' as never)).toBe(3)
		only()
		expect(ui.slot('streak' as never)).toBeUndefined()
	})

	it('says what a unit does in the view’s words, its packs’ under them, the client’s where neither says', async () => {
		const words = (view: GameView) =>
			setup(view).then(({ controller, ui, worker }) => {
				controller.select([worker.id])
				controller.sync()
				return { ui, worker }
			})
		const plain = await words({
			units: { looks: {} }
		})
		expect(plain.ui.selection()[0]!.activity).toBe(HUD_WORDS.idle)
		const packed = await words({
			units: { looks: {} },
			packs: [{ id: 'calm', words: { idle: 'Resting' } }],
			hud: {
				words: { orders: { move: 'Marching' } }
			}
		})
		expect(packed.ui.selection()[0]!.activity).toBe('Resting')
		const own = await words({
			units: { looks: {} },
			packs: [{ id: 'calm', words: { idle: 'Resting' } }],
			hud: {
				words: { idle: 'Waiting for orders' }
			}
		})
		expect(own.ui.selection()[0]!.activity).toBe('Waiting for orders')
		expect(hudWords([{ orders: { move: 'Marching' } }]).orders).toMatchObject({ move: 'Marching', attack: 'Attacking' })
	})
})

describe('the objectives on the HUD', () => {
	it('say how far one that counts is, from 0 to 1 and as so many of so many', async () => {
		const { world, controller, ui, session, state } = await setup()
		world.objectives.add(PLAYER, { id: 'wagons', text: 'Save the wagons', required: true }, { progress: { value: 3, max: 8 } })
		world.objectives.add(PLAYER, { id: 'hold', text: 'Hold', required: false })
		state.apply(session.snapshot())
		controller.sync()
		const [wagons, hold] = ui.objectives()
		expect(wagons).toMatchObject({ id: 'wagons', required: true, status: 'open', progress: 3 / 8, count: { value: 3, max: 8 } })
		expect(hold.count).toBeUndefined()
	})
})

