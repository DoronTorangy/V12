/**
 * A hero's callings as the HUD has them (`callingTags`): strongest first, with the game's names, pictures and colours,
 * a calling the game has no definition of by its id
 */
import { describe, expect, it } from 'vitest'
import { createRegistry, heroesPack, type Rules, type UnitTypeDef } from '@v12-engine/engine'
import { fixtureGame } from '@v12-engine/engine/testing'
import { callingTags } from '#client/client/hands/callings'

const hero = (callings?: Record<string, 1 | 2 | 3>): Pick<UnitTypeDef, 'hero'> => ({ hero: { growth: {}, learns: [], ...(callings && { callings }) } })

describe('callingTags', () => {
	it('gives a hero’s callings strongest first, with the game’s names, pictures and colours', () => {
		const registry = createRegistry({ ...fixtureGame(), packs: [heroesPack()] } as Rules)
		expect(callingTags(registry, hero({ roamer: 2, stalker: 3 }))).toEqual([
			{ id: 'stalker', name: 'Stalker', strength: 3, description: 'Picks off one target and gets out', icon: 'stalker', color: '#b07ad9' },
			{ id: 'roamer', name: 'Roamer', strength: 2, description: 'Clears camps and moves about the map', icon: 'roamer', color: '#6cbf7a' }
		])
		expect(callingTags(registry, hero())).toBeUndefined()
		expect(callingTags(registry, { hero: undefined })).toBeUndefined()
	})

	it('takes a game’s own callings, and names one it has no definition of by its id', () => {
		const callings = [{ id: 'siege', name: 'Siege Master' }]
		const registry = createRegistry({ ...fixtureGame(), packs: [heroesPack({ callings })] } as Rules)
		expect(callingTags(registry, hero({ siege: 1, vanguard: 2 }))).toEqual([
			{ id: 'vanguard', name: 'vanguard', strength: 2 },
			{ id: 'siege', name: 'Siege Master', strength: 1 }
		])
	})
})
