/**
 * What each event floats (indicators-plan F3): the client's own set when the game says nothing (crits, misses,
 * bounties, denies, snores as before), the ready-made set a game takes (damage dealt and taken told apart by whose
 * unit it is, a crit in place of the damage it is, healing, experience, mana, a level, a buff's name, a game's pool, a
 * game event), the game's set and its function of the client's, `floating` first, a kind changed in code, and a def
 * that throws turned off
 */
import { describe, expect, it } from 'vitest'
import { LocalSession, type SessionEvent } from '@v12-engine/engine'
import { presetFloats } from '@v12-engine/client'
import { FloatingText } from '#client/client/game/floatingText'
import { GameState } from '#client/client/GameState'
import { ENEMY, PLAYER, testWorld } from './helpers'

const projectTo = (x: number, y: number, _z: number, out: { x: number; y: number }) => {
	out.x = x
	out.y = -y
	return true
}

async function setup() {
	const world = await testWorld()
	const mine = world.spawn('soldier', PLAYER, { x: 20, z: 20 })
	const theirs = world.spawn('soldier', ENEMY, { x: 22, z: 20 })
	world.step()
	const session = new LocalSession(world, PLAYER)
	const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
	state.apply(session.snapshot())
	return { world, session, state, mine: mine.id, theirs: theirs.id }
}

const damage = (id: number, amount: number, more: Partial<Extract<SessionEvent, { type: 'damage' }>> = {}) =>
	({ type: 'damage', id, amount, damageType: 'normal', attack: true, crit: false, ...more }) as SessionEvent

/** The words up, as kinds and words */
const up = (floating: FloatingText) => floating.shown.map((float) => `${float.kind}:${float.text}`)

describe('a game that says nothing', () => {
	it('floats nothing: no number, no word, no snore', async () => {
		const { session, state, mine, theirs } = await setup()
		const floating = new FloatingText(state, session.terrain)
		floating.add(damage(theirs, 12))
		floating.add(damage(theirs, 30.4, { crit: true }))
		floating.add({ type: 'heal', id: mine, amount: 5 })
		floating.add({ type: 'miss', x: 1, z: 1 })
		floating.add({ type: 'bounty', x: 1, z: 1, amount: 25 })
		floating.update(5, projectTo)
		expect(floating.shown).toEqual([])
		expect(floating.kinds).toEqual([])
	})
})

describe('the ready-made floats', () => {
	it('tell damage dealt from damage taken by whose unit was hit, and put a crit in place of either', async () => {
		const { session, state, mine, theirs } = await setup()
		// (no spread to the side: the middle of it)
		const floating = new FloatingText(state, session.terrain, { set: presetFloats(), random: () => 0.5 })
		floating.add(damage(theirs, 12))
		floating.add(damage(mine, 7))
		floating.add(damage(mine, 40, { crit: true }))
		expect(up(floating)).toEqual(['damage:12', 'damageTaken:-7', 'crit:40!'])
		// the crit event of the session is not a second number: the damage it came with is
		floating.add({ type: 'crit', id: mine, amount: 40 })
		expect(floating.shown).toHaveLength(3)
		const drawn = floating.update(0.3, projectTo)
		const at = (text: string) => drawn.items.slice(0, drawn.count).find((item) => item.text === text)!
		// dealt rises straight up from over the unit; taken drifts aside
		expect(at('12').x).toBeCloseTo(state.get(theirs)!.pos.x, 0)
		expect(at('-7').x).toBeLessThan(state.get(mine)!.pos.x - 5)
	})

	it('merge a stream of hits into one number counted up, and keep healing apart from them', async () => {
		const { session, state, theirs } = await setup()
		const floating = new FloatingText(state, session.terrain, { set: presetFloats() })
		for (let i = 0; i < 5; i++) {
			floating.add(damage(theirs, 10))
			floating.update(0.1, projectTo)
		}
		floating.add({ type: 'heal', id: theirs, amount: 8 })
		floating.update(0.9, projectTo)
		expect(up(floating)).toEqual(['damage:50', 'heal:+8'])
	})

	it('float experience, mana with its sign, a level, a buff by its name and a game’s pool by its kind', async () => {
		const { world, session, state, mine } = await setup()
		const floating = new FloatingText(state, session.terrain, { set: presetFloats() })
		floating.add({ type: 'xp', id: mine, amount: 30, level: 2 })
		floating.add({ type: 'mana', id: mine, amount: -35, ability: 'guard' })
		floating.add({ type: 'mana', id: mine, amount: 20 })
		floating.add({ type: 'levelUp', id: mine, level: 3 })
		const buff = 'guarded'
		floating.add({ type: 'buff', id: mine, buff, on: true })
		floating.add({ type: 'buff', id: mine, buff, on: false })
		floating.add({ type: 'resource', id: mine, kind: 'rage', amount: 12 })
		const name = world.registry.buff(buff).name
		expect(up(floating)).toEqual(['xp:+30 xp', 'mana:-35', 'mana:+20', 'levelUp:Level 3', `buff:${name}`, 'resource:+12 rage'])
	})

	it('are taken by the kinds named, with the game’s own fields over them', async () => {
		const set = presetFloats(['damage', 'heal'], { damage: { style: { color: '#ffe' } } })
		expect(Object.keys(set)).toEqual(['damage', 'heal'])
		expect(set.damage?.style?.color).toBe('#ffe')
		expect(set.damage?.merge).toBeDefined()
	})
})

describe('the game’s set', () => {
	it('floats a kind by its def, by a function of what is floated, or nothing for null', async () => {
		const { session, state, mine, theirs } = await setup()
		const floating = new FloatingText(state, session.terrain, {
			set: {
				...presetFloats(['bounty']),
				miss: null,
				// a big hit in another colour, the small ones none
				damage: ({ amount }) => (amount! > 20 ? { style: { color: '#f0f' } } : null),
				heal: ({ entity }) => (entity?.id === mine ? { text: 'mine' } : undefined)
			}
		})
		floating.add({ type: 'miss', x: 1, z: 1 })
		floating.add({ type: 'bounty', x: 1, z: 1, amount: 3 })
		floating.add(damage(theirs, 50))
		floating.add(damage(theirs, 5))
		floating.add({ type: 'heal', id: mine, amount: 3 })
		floating.add({ type: 'heal', id: theirs, amount: 3 })
		expect(floating.shown.map((float) => `${float.kind}:${float.text}:${float.color}`)).toEqual([
			'bounty:+3:#ffd23c',
			'damage:50:#f0f',
			'heal:mine:#ffffff'
		])
	})

	it('floats a game event by its id, over the entity its payload names, a pool by its own kind first', async () => {
		const { session, state, mine } = await setup()
		const floating = new FloatingText(state, session.terrain, {
			set: { 'td.poison': { text: ({ amount }) => `☠${amount}` }, 'resource.rage': { text: 'RAGE' }, resource: { text: 'pool' } }
		})
		floating.add({ type: 'game', event: 'td.poison', payload: { id: mine, amount: 4 } })
		floating.add({ type: 'game', event: 'td.other', payload: { id: mine } })
		floating.add({ type: 'resource', id: mine, kind: 'rage', amount: 1 })
		floating.add({ type: 'resource', id: mine, kind: 'energy', amount: 1 })
		expect(up(floating)).toEqual(['td.poison:☠4', 'resource:RAGE', 'resource:pool'])
	})

	it('is changed in code while the game plays, and put back', async () => {
		const { session, state } = await setup()
		const floating = new FloatingText(state, session.terrain, { set: presetFloats(['miss', 'bounty']) })
		floating.set('miss', { text: 'whiff' })
		floating.add({ type: 'miss', x: 1, z: 1 })
		floating.set('miss', undefined)
		floating.add({ type: 'miss', x: 1, z: 1 })
		floating.set('bounty', null)
		floating.add({ type: 'bounty', x: 1, z: 1, amount: 3 })
		expect(up(floating)).toEqual(['miss:whiff', 'miss:miss'])
		expect(floating.def('bounty')).toBeNull()
		expect(floating.kinds).toEqual(['miss', 'bounty'])
	})

	it('has a kind whose code throws turned off and said once, the others floated on', async () => {
		const { session, state, theirs } = await setup()
		const failed: string[] = []
		const floating = new FloatingText(state, session.terrain, {
			fail: (part) => failed.push(part),
			set: {
				...presetFloats(['heal']),
				damage: {
					text: () => {
						throw new Error('bad words')
					}
				},
				miss: { motion: { custom: () => ({ x: Number.NaN, up: (null as unknown as { up: number }).up }) } }
			}
		})
		floating.add(damage(theirs, 1))
		floating.add(damage(theirs, 1))
		floating.add({ type: 'miss', x: 1, z: 1 })
		floating.update(0.1, projectTo)
		floating.update(0.1, projectTo)
		floating.add({ type: 'heal', id: theirs, amount: 2 })
		expect(failed).toEqual(['floats.damage', 'floats.miss'])
		expect(up(floating)).toEqual(['heal:+2'])
	})
})
