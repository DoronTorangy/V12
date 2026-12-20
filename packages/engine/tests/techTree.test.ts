/** The tech tree of a game's rules (master plan OH13, `techTree`): what makes what, what needs what, each on a tier */
import { describe, expect, it } from 'vitest'
import { createRegistry, type Rules, techTree, type UnitTypeDef } from '@v12-engine/engine'

const building = (id: string, more: Partial<UnitTypeDef> = {}): UnitTypeDef =>
	({ id, name: id, kind: 'building', radius: 1, footprint: { w: 2, d: 2 }, stats: { health: 500 }, sight: 4, ...more }) as UnitTypeDef
const unit = (id: string, more: Partial<UnitTypeDef> = {}): UnitTypeDef =>
	({ id, name: id, kind: 'unit', radius: 0.4, stats: { health: 100, moveSpeed: 3 }, sight: 8, ...more }) as UnitTypeDef

const game: Rules = {
	id: 'tech',
	name: 'Tech',
	units: [
		building('hall', { trains: ['worker'], upgradesTo: 'keep' }),
		building('keep', { trains: ['worker'] }),
		unit('worker', { builds: ['hall', 'barracks', 'smith'] }),
		building('barracks', { trains: ['footman', 'knight'] }),
		building('smith', { researches: ['swords'], requires: ['keep'] }),
		unit('footman'),
		unit('knight', { requires: ['smith'] }),
		unit('sheep')
	],
	resources: [{ id: 'gold', name: 'Gold' }],
	upgrades: [{ id: 'swords', name: 'Swords', cost: { gold: 100 }, researchTime: 30, effects: [] }]
}

describe('the tech tree', () => {
	it('has what makes what and what needs what, each thing on a tier after what makes it and what it needs', () => {
		const { nodes, edges } = techTree(createRegistry(game))
		const tier = Object.fromEntries(nodes.map((node) => [node.id, node.tier]))
		// a hall and its workers make each other: what requires nothing starts
		expect(tier.hall).toBe(0)
		expect(tier.worker).toBe(1)
		expect(tier.barracks).toBe(2)
		expect(tier.footman).toBe(3)
		// the smith requires the keep, which the hall upgrades to: after it
		expect(tier.keep).toBe(1)
		expect(tier.smith).toBeGreaterThan(tier.keep)
		expect(tier.knight).toBeGreaterThan(tier.smith)
		expect(tier.swords).toBeGreaterThan(tier.smith)
		// a sheep is in no tree
		expect(nodes.some((node) => node.id === 'sheep')).toBe(false)
		expect(nodes.find((node) => node.id === 'swords')?.kind).toBe('upgrade')
		expect(edges).toContainEqual({ from: 'smith', to: 'knight', kind: 'requires' })
		expect(edges).toContainEqual({ from: 'hall', to: 'keep', kind: 'upgradesTo' })
		expect(edges).toContainEqual({ from: 'smith', to: 'swords', kind: 'researches' })
	})

	it('has an edge to each of what a building may turn into (GP6)', () => {
		const forked: Rules = {
			...game,
			units: game.units.map((def) => (def.id === 'hall' ? { ...def, upgradesTo: ['keep', 'tower'] } : def)).concat(building('tower'))
		}
		const { nodes, edges } = techTree(createRegistry(forked))
		expect(edges.filter((edge) => edge.kind === 'upgradesTo')).toEqual([
			{ from: 'hall', to: 'keep', kind: 'upgradesTo' },
			{ from: 'hall', to: 'tower', kind: 'upgradesTo' }
		])
		expect(nodes.find((node) => node.id === 'tower')?.tier).toBe(1)
	})

	it('starts from the hall still where a neutral building nothing makes hires something (a shipyard)', () => {
		const withShipyard: Rules = { ...game, units: [...game.units, building('shipyard', { hires: ['ship'] }), unit('ship')] }
		const tier = Object.fromEntries(techTree(createRegistry(withShipyard)).nodes.map((node) => [node.id, node.tier]))
		expect(tier.shipyard).toBe(0)
		expect(tier.ship).toBe(1)
		expect(tier.hall).toBe(0)
		expect(tier.worker).toBe(1)
		expect(tier.footman).toBe(3)
	})
})
