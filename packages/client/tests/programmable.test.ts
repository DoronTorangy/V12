/**
 * What rts-features F1–F9 declare, decided in code too: every field that is data has a function, a hook or an API
 * for a game to decide it itself (the rule of `docs/making-a-game.md`, "nothing is only declarative")
 */
import { describe, expect, it } from 'vitest'
import {
	applyBuff,
	avoids,
	canAttack,
	corpses,
	createWorld,
	defineHook,
	dispelBuffs,
	type Rules,
	hasBuff,
	LocalSession,
	type SessionEvent,
	statsOf,
	type World
} from '@v12-engine/engine'
import { type EntityView, UnderAttack } from '@v12-engine/client'
import { fixtureGame } from '@v12-engine/engine/testing'
import { ENEMY, flatTerrain, NEUTRAL, PLAYER, run } from './helpers'

const ALLY = 3

/** The fixture game with what a test changes, and a player, an ally and an enemy */
function world(change: (game: Rules) => Rules = (game) => game): Promise<World> {
	return createWorld({
		terrain: flatTerrain(),
		rules: change(fixtureGame()),
		seed: 7,
		players: [
			{ id: NEUTRAL, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
			{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1], resources: { gold: 500 } },
			{ id: ALLY, name: 'Ally', team: 1, color: [0, 1, 0], resources: { gold: 0 } },
			{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] }
		]
	})
}

const told = (session: LocalSession, type: SessionEvent['type']) =>
	session.update(1 / 30).flatMap((snapshot) => snapshot.events.filter((event) => event.type === type))

const unit = (game: Rules, id: string) => game.units.find((def) => def.id === id)!
const withUnit = (game: Rules, id: string, change: object): Rules => ({
	...game,
	units: game.units.map((def) => (def.id === id ? { ...def, ...change } : def))
})
const withBuff = (game: Rules, id: string, change: object): Rules => ({
	...game,
	buffs: (game.buffs ?? []).map((def) => (def.id === id ? { ...def, ...change } : def))
})

describe('talk, in code', () => {
	it('is the hook’s to mute, filter and send elsewhere, with the kinds and limits of the game’s rules', async () => {
		const game = await world((base) => ({
			...base,
			settings: { ...base.settings, talk: { pings: { most: 1, within: 5, kinds: ['look', 'gold'] }, lines: { most: 9, within: 5, length: 20 } } },
			hooks: [
				...(base.hooks ?? []),
				defineHook({
					hook: 'beforeTalk',
					id: 'test.talk',
					run(_world, event) {
						if (event.player === ALLY) event.cancelled = true
						if (event.text) event.text = event.text.replace('darn', '****')
					}
				})
			]
		}))
		const me = new LocalSession(game, PLAYER)
		new LocalSession(game, ALLY).send({ type: 'chat', text: 'muted' })
		me.send({ type: 'chat', text: 'darn it, a very long line indeed' })
		expect((told(me, 'chat') as { text: string }[]).map((line) => line.text)).toEqual(['**** it, a very long'])
		me.send({ type: 'ping', point: { x: 5, z: 5 }, kind: 'gold' })
		me.send({ type: 'ping', point: { x: 5, z: 5 }, kind: 'gold' })
		expect(told(me, 'ping')).toEqual([{ type: 'ping', player: PLAYER, x: 5, z: 5, kind: 'gold', to: 'allies' }])
	})
})

describe('trading, in code', () => {
	it('is the hook’s to refuse, or to change what arrives', async () => {
		const game = await world((base) => ({
			...base,
			hooks: [
				...(base.hooks ?? []),
				defineHook({
					hook: 'beforeTrade',
					id: 'test.trade',
					run(_world, trade) {
						if (trade.sent > 200) trade.cancelled = true
						else trade.received = trade.sent * 2
					}
				})
			]
		}))
		game.issue({ type: 'give', player: PLAYER, to: ALLY, resource: 'gold', amount: 300 })
		game.issue({ type: 'give', player: PLAYER, to: ALLY, resource: 'gold', amount: 100 })
		run(game, 0.05)
		expect([game.player(PLAYER).resources.gold, game.player(ALLY).resources.gold]).toEqual([400, 200])
	})
})

describe('corpses, in code', () => {
	it('are decided for each death: none, or for as long as the code says', async () => {
		const game = await world((base) =>
			withUnit(base, 'soldier', { corpse: (_w: World, entity: { owner: number }) => (entity.owner === ENEMY ? 5 : false) })
		)
		game.kill(game.spawn('soldier', PLAYER, { x: 10, z: 10 }))
		game.kill(game.spawn('soldier', ENEMY, { x: 12, z: 10 }))
		run(game, 0.1)
		expect(game.state(corpses).map((corpse) => corpse.owner)).toEqual([ENEMY])
		run(game, 6)
		expect(game.state(corpses)).toEqual([])
	})
})

describe('spell immunity and dispels, in code', () => {
	it('are what the code of a unit, a buff and an ability decide', async () => {
		const game = await world((base) => {
			let next = withUnit(base, 'soldier', { spellImmune: (_w: World, entity: { health: number; maxHealth: number }) => entity.health < entity.maxHealth / 2 })
			next = withBuff(next, 'guarded', { spellImmune: (_w: World, carrier: { owner: number }) => carrier.owner === ENEMY })
			return {
				...next,
				buffs: [
					...(next.buffs ?? []),
					{
						id: 'slow',
						name: 'Slow',
						harmful: true,
						percent: { moveSpeed: -0.5 },
						dispellable: (_w: World, _carrier: unknown, _instance: unknown, by: { owner: number }) => by.owner !== PLAYER
					}
				],
				abilities: [
					...(next.abilities ?? []),
					{ id: 'blast', name: 'Blast', target: 'point', effects: [{ type: 'damage', amount: 45, radius: 2.5 }] },
					{
						id: 'flame',
						name: 'Flame',
						target: 'point',
						effects: [{ type: 'damage', amount: 90, radius: 3 }],
						piercesImmunity: (_w: World, target: { def: { id: string } }) => target.def.id === 'soldier'
					}
				]
			}
		})
		const flame = game.registry.ability('flame')
		const blast = game.registry.ability('blast')
		const soldier = game.spawn('soldier', ENEMY, { x: 10, z: 10 })
		expect(avoids(game, soldier, blast)).toBe(false)
		soldier.health = 10
		expect(avoids(game, soldier, blast)).toBe(true)
		expect(avoids(game, soldier, flame)).toBe(false)
		const archer = game.spawn('archer', ENEMY, { x: 14, z: 10 })
		applyBuff(game, archer, 'guarded', 30, archer)
		expect(avoids(game, archer, blast)).toBe(true)

		const friend = game.spawn('soldier', PLAYER, { x: 20, z: 10 })
		const mine = game.spawn('worker', PLAYER, { x: 20, z: 12 })
		const other = game.spawn('worker', ALLY, { x: 20, z: 14 })
		applyBuff(game, friend, 'slow', 30, soldier)
		dispelBuffs(game, friend, mine)
		expect(hasBuff(friend, 'slow')).toBe(true)
		dispelBuffs(game, friend, other)
		expect(hasBuff(friend, 'slow')).toBe(false)
	})
})

describe('garrisons and disarming, in code', () => {
	it('are what the code of a building and a buff decide', async () => {
		const game = await world((base) => {
			// a supply that takes workers in, and shoots as hard as its code says
			let next = withUnit(base, 'supply', {
				stats: { ...unit(base, 'supply').stats, attackSpeed: 1, attackRange: 7 },
				attacks: [{ damagePoint: 0.3, acquisitionRange: 7, projectileSpeed: 24, targets: ['ground', 'air'] }],
				transport: {
					capacity: 4,
					takes: (def: { id: string }) => def.id === 'worker',
					armed: (_w: World, _b: unknown, inside: unknown[]) => 5 + inside.length * 10
				}
			})
			next = {
				...next,
				buffs: [
					...(next.buffs ?? []),
					{ id: 'burrowed', name: 'Burrowed', root: true, disarm: (_w: World, carrier: { health: number; maxHealth: number }) => carrier.health < carrier.maxHealth }
				]
			}
			return next
		})
		const supply = game.spawn('supply', PLAYER, { x: 20, z: 20 })
		const worker = game.spawn('worker', PLAYER, { x: 23, z: 20 })
		game.issue({ type: 'order', player: PLAYER, entities: [worker.id], order: { type: 'board', target: supply.id } })
		run(game, 3)
		expect(statsOf(game, supply).attackDamage).toBe(15)

		const burrower = game.spawn('soldier', PLAYER, { x: 10, z: 10 })
		const foe = game.spawn('soldier', ENEMY, { x: 12, z: 10 })
		applyBuff(game, burrower, 'burrowed', Infinity, burrower)
		// disarmed only while hurt, as its code says
		expect(canAttack(game, burrower, foe)).toBe(true)
		burrower.health = 20
		expect(canAttack(game, burrower, foe)).toBe(false)
	})
})

describe('alerts, in code', () => {
	it('keep quiet for as long, and within as far, as the game’s view says', () => {
		const at = (id: number, x: number) => ({ id, owner: 1, pos: { x, z: 0 }, isUnit: false, isBuilding: true, def: {} }) as EntityView
		const alerts = new UnderAttack(
			(entity) => entity.owner === 1,
			() => false,
			{ seconds: 2, cells: 5 }
		)
		expect(alerts.damaged(at(1, 0), 0)).toBeDefined()
		expect(alerts.damaged(at(2, 8), 100)).toBeDefined()
		expect(alerts.damaged(at(3, 1), 1000)).toBeUndefined()
		expect(alerts.damaged(at(3, 1), 2500)).toBeDefined()
	})
})
