import { expect, it } from 'vitest'
import { FIGHTERS, type Folk, RACES, units, unitsOf } from '../src'
import { USES } from '../src/uses'

it('every one that is trained says what it is good for, in a line that fits its tooltip', () => {
	const trained = Object.keys(RACES)
		.flatMap((race) => unitsOf(race as keyof typeof RACES))
		.filter((id) => !['hero', 'called'].includes(FIGHTERS[id].role))
	expect(trained.filter((id) => !USES[id])).toEqual([])
	for (const id of Object.keys(USES) as Folk[]) {
		expect(USES[id]!.length, id).toBeLessThanOrEqual(125)
		expect(units.find((unit) => unit.id === id)?.description, id).toBe(USES[id])
	}
})

it('nobody is said to see the unseen, to fly or to miss what flies who does not', () => {
	for (const [id, says] of Object.entries(USES) as [Folk, string][]) {
		const { sees, flying, splash, role } = FIGHTERS[id]
		expect([id, says.includes('the unseen')]).toEqual([id, !!sees])
		expect([id, says.startsWith('Flies')]).toEqual([id, !!flying])
		if (role === 'siege' && splash) expect([id, says.includes('Cannot hit what flies')]).toEqual([id, true])
	}
})
