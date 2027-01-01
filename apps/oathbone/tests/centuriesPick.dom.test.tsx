/** Who to play, before a match of The Red Centuries: everybody is there, said in whole sentences, and what was picked is kept */
import { afterEach, expect, it } from 'vitest'
import { HEROES } from '../src/centuries/heroes/index'
import { askWho, kitOf, placeOf } from '../src/centuries/look/pick'

afterEach(() => {
	document.body.innerHTML = ''
	localStorage.clear()
})
const press = (selector: string) => document.querySelector<HTMLElement>(selector)!.click()
function ask() {
	const target = document.createElement('div')
	document.body.append(target)
	return askWho(target)
}

it('says the passive and the four abilities of every hero, with no number left out', () => {
	for (const part of HEROES) {
		const kit = kitOf(part)
		expect(kit, part.unit.id).toHaveLength(5)
		for (const { name, says } of kit) {
			expect(says, `${part.unit.name}: ${name}`).not.toMatch(/[{}]|NaN|undefined/)
			expect(says.length, `${part.unit.name}: ${name}`).toBeGreaterThan(10)
		}
	}
})

it('gives back who was picked, goes away, and has them picked the next time', async () => {
	const asked = ask()
	expect(document.querySelectorAll('[data-hero]')).toHaveLength(25)
	press('[data-hero="glazemother"]')
	press('[data-vow="rc.mend"]')
	press('[data-play]')
	expect(await asked).toEqual({ hero: 'glazemother', vow: 'rc.mend' })
	expect(document.querySelector('[data-rc-pick]')).toBeNull()
	void ask()
	expect(document.querySelector('[data-hero][aria-pressed="true"]')?.getAttribute('data-hero')).toBe('glazemother')
})

it('sits a hero in the seat of their place', () => {
	expect(['tidesworn', 'krakenbride', 'glazemother', undefined].map(placeOf)).toEqual([0, 2, 4, 0])
})
