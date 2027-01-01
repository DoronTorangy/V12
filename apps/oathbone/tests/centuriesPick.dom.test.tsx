/** The client before a match of The Red Centuries: everybody is there and said in whole sentences, what was picked is kept, and who is seen is who plays */
import { render } from 'solid-js/web'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { askedFor } from '../src/centuries/client/app'
import { everybody, seatOf } from '../src/centuries/client/draft'
import { keep, kept, kitOf, numbersOf, partOf, placeOf } from '../src/centuries/client/kit'
import { LORE } from '../src/centuries/client/lore'
import { setupNow } from '../src/centuries/client/playing'
import { Armory } from '../src/centuries/client/screens/armory'
import { Gallery } from '../src/centuries/client/screens/gallery'
import { Vigil } from '../src/centuries/client/screens/vigil'
import { HEROES } from '../src/centuries/heroes/index'
import { items } from '../src/centuries/items'
import { SIDES } from '../src/centuries/numbers'

const IDS = HEROES.map(({ unit }) => unit.id)
let gone: (() => void) | undefined
const show = (screen: () => unknown) => {
	const target = document.createElement('div')
	document.body.append(target)
	gone = render(screen as never, target)
}
const one = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!
const press = (selector: string) => one(selector).click()
const key = (name: string) => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }))
const silent = () => {}

beforeEach(() => void vi.useFakeTimers())
afterEach(() => {
	gone?.()
	gone = undefined
	document.body.innerHTML = ''
	localStorage.clear()
	vi.useRealTimers()
})

describe('who they are', () => {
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
	it('tells of all twenty-five, and names only heroes there are', () => {
		expect(Object.keys(LORE).sort()).toEqual([...IDS].sort())
		for (const [id, { story, beside, trouble, bars, said }] of Object.entries(LORE)) {
			expect(story.length, id).toBeGreaterThan(1)
			for (const each of [...story, said]) expect(each, id).toMatch(/[.!?…]$/)
			for (const other of [...beside, ...trouble]) {
				expect(IDS, id).toContain(other)
				expect(other).not.toBe(id)
			}
			for (const bar of bars) expect([1, 2, 3, 4, 5]).toContain(bar)
		}
	})
	it('has numbers that grow with the level', () => {
		const health = (level: number) => Number(numbersOf(partOf('tidesworn'), level).find(({ id }) => id === 'health')!.says)
		expect(health(1)).toBe(partOf('tidesworn').unit.stats.health)
		expect(health(15)).toBeGreaterThan(health(1))
	})
	it('sits a hero in the seat of their place', () => {
		expect(['tidesworn', 'krakenbride', 'glazemother', undefined].map(placeOf)).toEqual([0, 2, 4, 0])
	})
})

describe('the draw', () => {
	it('has nobody twice on a side, and the player in the seat of their place', () => {
		for (const hero of IDS) {
			const mine = { hero, vow: 'rc.slip' }
			const picks = everybody(mine)
			expect(picks[seatOf(hero)]).toEqual(mine)
			for (const { seats } of Object.values(SIDES)) expect(new Set(seats.map((seat) => picks[seat]?.hero)).size).toBe(5)
		}
	})
})

describe('the addresses', () => {
	it('open on the first screen, unless they say what to play', () => {
		expect(askedFor('')).toBeUndefined()
		expect(askedFor('?heroes')).toBeUndefined()
		expect(askedFor('?hero=skyquiver&vow=rc.mend')).toMatchObject({ map: 'tithefield', me: seatOf('skyquiver') })
		expect(askedFor('?map=lane&hero=skyquiver&against=aldrec')).toMatchObject({
			map: 'lane',
			me: SIDES.sworn.seats[0],
			picks: { [SIDES.sworn.seats[0]]: { hero: 'skyquiver' }, [SIDES.forsworn.seats[0]]: { hero: 'aldrec' } }
		})
		expect(askedFor('?delay=80&jitter=5')).toMatchObject({ line: { delay: 80, jitter: 5 } })
		expect(askedFor('?alone')).toMatchObject({ alone: true })
		expect(askedFor('?server=ws://localhost:8787')?.online).toBeDefined()
	})
})

describe('the Vigil', () => {
	const open = (kind = {}) => {
		const went: string[] = []
		show(() => <Vigil kind={kind} goTo={((to: { id: string }) => went.push(to.id)) as never} sound={silent} />)
		return went
	}
	it('keeps who was sworn in as, and plays those who stand there', () => {
		const went = open()
		expect(document.querySelectorAll('[data-hero]')).toHaveLength(25)
		press('[data-hero="glazemother"]')
		press('[data-vow="rc.mend"]')
		press('[data-swear]')
		expect(went).toEqual(['match'])
		expect(kept()).toEqual({ hero: 'glazemother', vow: 'rc.mend' })
		const { me, picks } = setupNow()
		expect(me).toBe(seatOf('glazemother'))
		expect(picks[me]).toEqual({ hero: 'glazemother', vow: 'rc.mend' })
		vi.advanceTimersByTime(3000)
		const seen = [...document.querySelectorAll('.rcc-against li')].map((each) => each.textContent)
		expect(seen).toEqual(SIDES.forsworn.seats.map((seat) => partOf(picks[seat]!.hero!).unit.name))
	})
	it('shows those of one place, and goes in by a key alone', async () => {
		const went = open()
		press('[data-place="bottom"]')
		expect(document.querySelectorAll('[data-hero]')).toHaveLength(5)
		const first = one('[data-hero][aria-pressed="true"]').dataset.hero
		key('ArrowRight')
		expect(one('[data-hero][aria-pressed="true"]').dataset.hero).not.toBe(first)
		key('Enter')
		expect(went).toEqual(['match'])
		// (seen enough of the other side)
		let on = false
		void setupNow().gate!.then(() => (on = true))
		key('Enter')
		await Promise.resolve()
		expect(on).toBe(true)
	})
	it('is one against one on the one lane', () => {
		open({ map: 'lane' })
		press('[data-swear]')
		expect(setupNow()).toMatchObject({ map: 'lane', me: SIDES.sworn.seats[0] })
		expect(Object.keys(setupNow().picks)).toHaveLength(2)
	})
	it('goes back on Escape', () => {
		const went = open()
		key('Escape')
		expect(went).toEqual(['home'])
	})
})

it('opens one section of a hero at a time, and goes through them by the arrows', () => {
	keep({ hero: 'tidesworn', vow: 'rc.slip' })
	show(() => <Gallery context={{ goTo: silent as never }} sound={silent} />)
	expect(one('.rcc-open').dataset.section).toBe('Type')
	press('[data-section="Lore"] button')
	expect(document.querySelectorAll('.rcc-open')).toHaveLength(1)
	expect(one('.rcc-open').textContent).toContain(LORE.tidesworn.story[1])
	key('ArrowRight')
	expect(one('h1').textContent).not.toBe(partOf('tidesworn').unit.name)
})

it('has every item in the armory once, and opens what one is made of', () => {
	show(() => <Armory back={silent} sound={silent} />)
	expect([...document.querySelectorAll<HTMLElement>('[data-item]')].map(({ dataset }) => dataset.item).sort()).toEqual(
		items.map(({ id }) => id).sort()
	)
	const made = items.find(({ from }) => from?.length)!
	press(`[data-item="${made.id}"]`)
	expect(one('[data-rc-item]').dataset.rcItem).toBe(made.id)
	press('[data-rc-item] .rc-item-tree button')
	expect(one('[data-rc-item]').dataset.rcItem).toBe(made.from![0])
})
