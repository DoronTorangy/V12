/** The client before a match of The Red Centuries: everybody is there and said in whole sentences, what was picked is kept, and who is seen is who plays */
import { render } from 'solid-js/web'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { askedFor } from '../src/centuries/client/app'
import { flight } from '../src/centuries/client/flight'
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
	const seats = (at: string) => document.querySelectorAll(`.rcc-side [data-at="${at}"]`).length
	const inHand = () => one('[data-hero][aria-pressed="true"]')?.dataset.hero
	/** Until the camera is on its way */
	const allSworn = () => {
		for (let i = 0; i < 90 && one('.rcc-vigil').dataset.at === 'pick'; i++) vi.advanceTimersByTime(500)
		expect(one('.rcc-vigil').dataset.at).not.toBe('pick')
	}
	const typed = (words: string) => {
		const field = one<HTMLInputElement>('[type="search"]')
		field.value = words
		field.dispatchEvent(new InputEvent('input', { bubbles: true }))
	}

	it('puts the match up behind the pick, and plays those who were sworn in', async () => {
		keep({ hero: 'krakenbride', vow: 'rc.slip' })
		const went = open()
		expect(document.querySelectorAll('[data-hero]')).toHaveLength(25)
		vi.advanceTimersByTime(900)
		expect(went).toEqual(['match'])
		press('[data-hero="krakenbride"]')
		press('[data-vow="rc.hobble"]')
		press('[data-swear]')
		expect(kept()).toEqual({ hero: 'krakenbride', vow: 'rc.hobble' })
		// (the others make haste once the player is done)
		vi.advanceTimersByTime(12_000)
		const { me, sworn } = setupNow()
		expect(me).toBe(seatOf('krakenbride'))
		const picks = (await sworn)!
		expect(picks[me]).toEqual({ hero: 'krakenbride', vow: 'rc.hobble' })
		expect(new Set(Object.values(picks).map((pick) => pick!.hero)).size).toBe(10)
		expect(picks[SIDES.sworn.seats[1]]!.vow).toBe('rc.claim')
		const names = [...document.querySelectorAll('.rcc-plate b')].map((each) => each.textContent)
		expect(names.sort()).toEqual(
			Object.values(picks)
				.map((pick) => partOf(pick!.hero!).unit.name)
				.sort()
		)
		expect(went).toEqual(['match'])
	})
	it('has everybody choose in turn, the player last, and ends with the time at the latest', () => {
		open()
		vi.advanceTimersByTime(1600)
		expect(seats('picks')).toBe(1)
		expect(one('.rcc-theirs .rcc-turn')).toBeTruthy()
		vi.advanceTimersByTime(3300 * 9)
		expect(seats('sworn')).toBe(9)
		expect(one('.rcc-turn').classList).toContain('rcc-you')
		const taken = [...document.querySelectorAll<HTMLButtonElement>('[data-hero]:disabled')]
		expect(taken).toHaveLength(9)
		taken[0].click()
		expect(inHand()).not.toBe(taken[0].dataset.hero)
		vi.advanceTimersByTime(45_000 - 1600 - 3300 * 9)
		expect(one('.rcc-vigil').dataset.at).toBe('leaves')
	})
	it('finds heroes by their place and by their name', () => {
		open()
		press('[data-place="bottom"]')
		expect(document.querySelectorAll('[data-hero]')).toHaveLength(5)
		press('[data-place="bottom"]')
		typed('ve')
		const found = [...document.querySelectorAll('[data-hero]')].map((each) => each.textContent)
		expect(found).toContain('Vesh')
		expect(found.length).toBeLessThan(25)
		const was = inHand()
		one('[type="search"]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
		expect(inHand()).toBeDefined()
		expect(inHand()).not.toBe(was)
		// (Escape lets go of the words first)
		key('Escape')
		expect(document.querySelectorAll('[data-hero]')).toHaveLength(25)
	})
	it('is done by the keys alone, and the match may come as soon as it is there', async () => {
		const went = open()
		const first = inHand()
		key('ArrowRight')
		key('ArrowLeft')
		key('ArrowDown')
		expect(inHand()).not.toBe(first)
		key('Enter')
		allSworn()
		expect(went).toEqual(['match'])
		const { gate, tells } = setupNow()
		let on = false
		void gate!.then(() => (on = true))
		key(' ')
		await Promise.resolve()
		expect(on).toBe(false)
		tells!(1)
		key(' ')
		await Promise.resolve()
		expect(on).toBe(true)
	})
	it('lets the player have a place their hero is made for, with the vow it wants', () => {
		keep({ hero: 'tidesworn', vow: 'rc.slip' })
		open()
		press('[data-place="jungle"]')
		press('[data-hero]')
		press('[data-better]')
		vi.advanceTimersByTime(900)
		expect(setupNow().me).toBe(SIDES.sworn.seats[1])
		expect(one('[data-vow="rc.claim"]').getAttribute('aria-pressed')).toBe('true')
		expect(one('.rcc-hint').textContent).toContain('Claim')
	})
	it('is one against one on the one lane', async () => {
		open({ map: 'lane' })
		press('[data-swear]')
		allSworn()
		expect(setupNow()).toMatchObject({ map: 'lane', me: SIDES.sworn.seats[0] })
		expect(Object.keys((await setupNow().sworn)!)).toHaveLength(2)
	})
	it('asks for no match any more once the player is on the way out', () => {
		const went = open()
		vi.advanceTimersByTime(300)
		key('Escape')
		// (the screen stands until the next one has come)
		press('[data-swear]')
		vi.advanceTimersByTime(60_000)
		expect(went).toEqual(['home'])
	})
	it('goes back on Escape, and the match put up behind is told that nobody comes', async () => {
		const went = open()
		vi.advanceTimersByTime(900)
		const { sworn } = setupNow()
		key('Escape')
		expect(went).toEqual(['match', 'home'])
		gone?.()
		gone = undefined
		expect(await sworn).toBeUndefined()
	})
})

describe('the way into the ring', () => {
	it('is at each shot at its moment, and never past one on the way', () => {
		const shot = (z: number) => ({ eye: { x: 0, z, h: 2 }, look: { x: 0, z: z + 5, h: 1 }, lens: 40 })
		const fly = flight([
			{ at: 0, shot: shot(-10) },
			{ at: 1, shot: shot(-8) },
			{ at: 3, shot: shot(4) },
			{ at: 5, shot: shot(-6) }
		])
		expect([0, 1, 3, 5, 9].map((at) => Math.round(fly(at).eye.z * 1000) / 1000)).toEqual([-10, -8, 4, -6, -6])
		for (let at = 0; at < 5; at += 0.05) expect(fly(at).eye.z).toBeLessThanOrEqual(4)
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
