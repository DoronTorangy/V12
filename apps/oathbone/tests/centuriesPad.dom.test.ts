import { describe, expect, it } from 'vitest'
import { OWN_BUTTONS, PAD_BUTTONS_OF } from '../src/centuries/look/padButtons'

describe('the buttons of a match', () => {
	const all = Object.entries({ ...PAD_BUTTONS_OF, ...OWN_BUTTONS }).flatMap(([id, buttons]) => buttons.map((button) => ({ id, button })))

	it('puts two things on one button only where one of them is for the fallen', () => {
		const seen = new Map<string, string[]>()
		for (const { id, button } of all) seen.set(button, [...(seen.get(button) ?? []), id])
		const shared = [...seen.values()].filter((ids) => ids.length > 1)
		expect(shared).toEqual([['hero.ability.2', 'rc.buyback']])
	})

	it('never has a press do what the same button does with another held', () => {
		// (what is held for others does nothing of its own)
		const held = new Set(all.filter(({ button }) => button.includes('+')).map(({ button }) => button.split('+')[0]))
		expect([...held].sort()).toEqual(['Pad:LT', 'Pad:Up'])
		expect(all.filter(({ button }) => held.has(button))).toEqual([])
	})
})
