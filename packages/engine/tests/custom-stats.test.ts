/**
 * Stats of a game's own: defined by the module, next to the engine's, and changed and used like any other.
 */
import { describe, expect, it } from 'vitest'
import { applyBuff, baseStats, changedStats, createRegistry, createWorld, type Rules, scaled, statsOf } from '@v12-engine/engine'
import { fixtureGame, flatTerrain, run } from '@v12-engine/engine/testing'

const PLAYER = 1

/** The fixture game, with a stat of its own: spell power, which every unit has 5 of, and nobody more than 60 */
const withSpellPower: Rules = {
	...fixtureGame(),
	stats: [{ id: 'spellPower', name: 'Spell power', description: 'Makes spells hit harder', default: 5, max: 60 }],
	units: fixtureGame().units.map((unit) => (unit.id === 'hero' ? { ...unit, stats: { ...unit.stats, spellPower: 20 } } : unit)),
	buffs: [...(fixtureGame().buffs ?? []), { id: 'inspired', name: 'Inspired', stats: { spellPower: 10 }, percent: { spellPower: 0.5 } }],
	upgrades: [
		...(fixtureGame().upgrades ?? []),
		{ id: 'arcana', name: 'Arcana', cost: {}, researchTime: 10, maxLevel: 5, effects: [{ stats: { spellPower: 4 } }] }
	]
}

const world = () =>
	createWorld({
		terrain: flatTerrain(),
		rules: withSpellPower,
		players: [{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] }]
	})

describe('a stat of the game', () => {
	it('is there on every unit: what its type says, or the default', async () => {
		const w = await world()
		const hero = w.spawn('hero', PLAYER, { x: 10, z: 10 })
		const soldier = w.spawn('soldier', PLAYER, { x: 14, z: 10 })
		expect(statsOf(w, hero).spellPower).toBe(20)
		expect(statsOf(w, soldier).spellPower).toBe(5)
		expect(baseStats(soldier.def, w.registry).spellPower).toBe(5)
	})

	it('is changed by buffs and research, by a number and by a part, and kept within its bounds', async () => {
		const w = await world()
		const hero = w.spawn('hero', PLAYER, { x: 10, z: 10 })
		w.player(PLAYER).setUpgrade('arcana', 1)
		expect(statsOf(w, hero).spellPower).toBe(24)
		applyBuff(w, hero, 'inspired')
		// (20 + 4 + 10) and half of that again
		expect(statsOf(w, hero).spellPower).toBe(51)
		// (20 + 20 + 10) and half of that again would be 75: no more than 60
		w.player(PLAYER).setUpgrade('arcana', 5)
		expect(statsOf(w, hero).spellPower).toBe(60)
		// and what changed is what a player's screen is told
		expect(changedStats(w, hero)?.spellPower).toBe(statsOf(w, hero).spellPower)
	})

	it('is what abilities can scale with', async () => {
		const w = await world()
		const hero = w.spawn('hero', PLAYER, { x: 10, z: 10 })
		run(w, 0.1)
		expect(scaled(w, hero, 10, { spellPower: 2 }, 1)).toBe(50)
	})
})

describe('stats a game does not have', () => {
	it('are a mistake it is told about when it is built, wherever they are', () => {
		const game = fixtureGame()
		const soldier = game.units.find((unit) => unit.id === 'soldier')!
		const broken = (changes: Partial<Rules>) => () => createRegistry({ ...game, ...changes })
		expect(
			broken({ units: [...game.units.filter((unit) => unit !== soldier), { ...soldier, stats: { ...soldier.stats, atackDamage: 3 } }] })
		).toThrow(/Unit type "soldier" has the stat "atackDamage"/)
		expect(broken({ buffs: [{ id: 'oops', name: 'Oops', percent: { spellPower: 0.1 } }] })).toThrow(/Buff "oops" has the stat "spellPower"/)
		expect(
			broken({
				abilities: [
					...(game.abilities ?? []),
					{ id: 'zap', name: 'Zap', target: 'unit', effects: [{ type: 'damage', amount: 10, scaling: { spellPowr: 1 } }] }
				]
			})
		).toThrow(/Ability "zap" has the stat "spellPowr"/)
		// and a stat of the game's own cannot take the name of one of the engine's
		expect(broken({ stats: [{ id: 'armor', name: 'Armor' }] })).toThrow(/"armor" is there twice, or is one of the engine's/)
	})
})
