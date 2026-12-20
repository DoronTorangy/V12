/**
 * The stat sheet of a unit as the panels show it (`describeStats`): which stats, how each is put (percent, a distance
 * in the scale players of hero arena games know, a decimal), whether it went up or down from its base, and the game's own stats after the engine's
 */
import { baseStats, createRegistry, type Rules, type StatKey, type UnitTypeDef, mobaStatsPack } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { describeStats } from '#client/client/hands/statSheet'
import type { EntityView } from '#client/client/GameState'

const knight: UnitTypeDef = {
	id: 'knight',
	name: 'Knight',
	kind: 'unit',
	radius: 0.5,
	stats: { health: 400, attackDamage: 30, attackSpeed: 1.25, attackRange: 0.6, moveSpeed: 4, armor: 5, critChance: 0.2 },
	sight: 10,
	attacks: [{ damagePoint: 0.4, acquisitionRange: 8 }]
}

/** A game with the MOBA stats (`mobaStatsPack`): crits, power, penetration and the rest are lines of the sheet */
const game = (extra: Partial<Rules> = {}): Rules => ({ id: 'sheet', name: 'Sheet', units: [knight], packs: [mobaStatsPack()], ...extra })

/** As much of a unit on the screen as the sheet reads: its definition, the game, and the stats it has now */
function view(module: Rules, stats: Partial<Record<string, number>> = {}, def: UnitTypeDef = knight): EntityView {
	const registry = createRegistry(module)
	return { def, game: registry, isUnit: true, stats: { ...baseStats(def, registry), ...stats } } as EntityView
}

const line = (lines: ReturnType<typeof describeStats>, id: string) => lines.find((each) => each.id === id)

describe('the stat sheet', () => {
	it('shows what the unit has, each as its kind says: whole, a decimal, a percent, a distance of 80 to a unit', () => {
		const lines = describeStats(view(game()))
		expect(line(lines, 'attackDamage')?.value).toBe('30')
		expect(line(lines, 'attackSpeed')?.value).toBe('1.25')
		expect(line(lines, 'critChance')?.value).toBe('20%')
		expect(line(lines, 'attackRange')?.value).toBe('48')
		expect(line(lines, 'moveSpeed')?.value).toBe('320')
		expect(line(lines, 'armor')?.value).toBe('5')
	})

	it('leaves out what it has nothing of, but armor and magic resist of a unit, always', () => {
		const ids = describeStats(view(game())).map((each) => each.id)
		expect(ids).not.toContain('lifeSteal')
		expect(ids).not.toContain('abilityPower')
		expect(ids).toContain('magicResist')
		expect(ids).toContain('armor')
	})

	it('marks a stat that went up or down from its base, and none that is as it was', () => {
		const lines = describeStats(view(game(), { attackDamage: 45, moveSpeed: 3, armor: 5 }))
		expect(line(lines, 'attackDamage')?.change).toBe('up')
		expect(line(lines, 'moveSpeed')?.change).toBe('down')
		expect(line(lines, 'armor')?.change).toBeUndefined()
	})

	it('shows damage and healing made more or less as a part, only where something changes them', () => {
		expect(describeStats(view(game())).map((each) => each.id)).not.toContain('incomingDamage')
		const lines = describeStats(view(game(), { incomingDamage: -0.3, incomingMagicDamage: 0.1, outgoingDamage: -0.35, incomingHealing: -0.4 }))
		expect(line(lines, 'incomingDamage')?.value).toBe('-30%')
		expect(line(lines, 'incomingMagicDamage')?.value).toBe('10%')
		expect(line(lines, 'outgoingDamage')?.value).toBe('-35%')
		expect(line(lines, 'incomingHealing')?.value).toBe('-40%')
		expect(line(lines, 'incomingHealing')?.change).toBe('down')
	})

	it('says what gets through armor by the game’s formula', () => {
		const lines = describeStats(view(game()))
		expect(line(lines, 'armor')?.hint).toMatch(/Takes \d+% of it/)
	})

	it('has a line for a second weapon after the first’s damage: its own damage, what it hits, how fast and far', () => {
		const archer: UnitTypeDef = {
			...knight,
			id: 'archer',
			stats: { ...knight.stats, bowDamage: 12, bowSpeed: 1.5, bowRange: 6 },
			attacks: [
				knight.attacks![0],
				{
					damagePoint: 0.3,
					acquisitionRange: 9,
					targets: ['air'],
					stats: { damage: 'bowDamage', speed: 'bowSpeed', range: 'bowRange' }
				}
			]
		}
		const module = game({
			units: [archer],
			stats: [
				{ id: 'bowDamage', name: 'Bow damage' },
				{ id: 'bowSpeed', name: 'Bow speed' },
				{ id: 'bowRange', name: 'Bow range' }
			]
		})
		const lines = describeStats(view(module, { bowDamage: 15 }, archer))
		const ids = lines.map((each) => each.id)
		expect(ids.indexOf('attack2')).toBe(ids.indexOf('attackDamage') + 1)
		expect(line(lines, 'attack2')).toMatchObject({ label: 'Attack 2', value: '15', change: 'up' })
		expect(line(lines, 'attack2')?.hint).toContain('at air, 1.5 times a second, as far as 480')
		// one weapon, no such line
		expect(describeStats(view(game())).map((each) => each.id)).not.toContain('attack2')
	})

	it('has a Windup / Recovery line after the attack speed, shorter as it attacks faster (GF6)', () => {
		const lines = describeStats(view(game()))
		const ids = lines.map((each) => each.id)
		expect(ids.indexOf('attackTiming')).toBe(ids.indexOf('attackSpeed') + 1)
		// 0.4 s at the speed it starts with, none after
		expect(line(lines, 'attackTiming')).toMatchObject({ label: 'Windup / Recovery', value: '0.4 / 0 s', change: undefined })
		const held: UnitTypeDef = { ...knight, attacks: [{ ...knight.attacks![0], recovery: 0.2 }] }
		const faster = line(describeStats(view(game({ units: [held] }), { attackSpeed: 2.5 }, held)), 'attackTiming')
		expect(faster).toMatchObject({ value: '0.2 / 0.1 s', change: 'up' })
		// what does not attack has none
		expect(describeStats(view(game(), {}, { ...knight, attacks: undefined })).map((each) => each.id)).not.toContain('attackTiming')
	})

	it('shows only the stats asked for, whether it has any of them or not', () => {
		const lines = describeStats(view(game()), ['lifeSteal', 'armor'] as StatKey[])
		expect(lines.map((each) => each.id)).toEqual(['lifeSteal', 'armor'])
		expect(line(lines, 'lifeSteal')?.value).toBe('0%')
	})

	it('goes on with the game’s own stats, when there is anything of them, put as they say', () => {
		const module = game({ stats: [{ id: 'morale', name: 'Morale', description: 'How steady it stands', format: 'percent' }] })
		const lines = describeStats(view(module, { morale: 0.75 }))
		expect(lines.at(-1)).toMatchObject({ id: 'morale', label: 'Morale', value: '75%', hint: 'How steady it stands' })
		expect(describeStats(view(module, { morale: 0 })).map((each) => each.id)).not.toContain('morale')
	})
})
