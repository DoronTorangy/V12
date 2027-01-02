/** The interface inside a match of The Red Centuries: what is under the pointer stays itself while the match goes on, and what is called out comes in order */
import type { AbilitySlot, HeroPanelInfo } from '@v12-engine/client'
import { testHudClient } from '@v12-engine/client/testing'
import type { JSX } from 'solid-js'
import { render } from 'solid-js/web'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { HeroBar } from '../src/centuries/look/bar'
import { Channel, channels } from '../src/centuries/look/channel'
import { Feed, Titles } from '../src/centuries/look/callouts'
import { Scores } from '../src/centuries/look/scores'
import { Top } from '../src/centuries/look/top'
import { SIDES } from '../src/centuries/numbers'
import type { MatchTold } from '../src/centuries/report'

let gone: (() => void) | undefined
afterEach(() => {
	gone?.()
	gone = undefined
	document.body.innerHTML = ''
	vi.useRealTimers()
})

const ME = SIDES.sworn.seats[0]
const FOE = SIDES.forsworn.seats[0]
const registry = {
	units: { has: () => false },
	ability: (id: string) => ({ name: id })
}
function shown(part: (client: ReturnType<typeof testHudClient>) => JSX.Element) {
	const play = vi.fn()
	const client = testHudClient({ session: { playerId: ME, registry } as never, sounds: { play } as never, abilityTip: () => undefined })
	const target = document.createElement('div')
	document.body.append(target)
	gone = render(() => part(client), target)
	return { client, play }
}

const slot = (id: string, more: Partial<AbilitySlot> = {}) =>
	({ id, name: id, key: 'Q', caster: 7, level: 1, maxLevel: 4, cooldown: 0, seconds: 0, disabled: false, passive: false, ...more }) as AbilitySlot
const hero = (seconds: number) =>
	({
		id: 7,
		typeId: 'skyquiver',
		name: 'Ilka',
		level: 3,
		xp: 0.4,
		health: 500 - seconds,
		maxHealth: 600,
		shield: 0,
		mana: 200,
		maxMana: 300,
		regen: {},
		buffs: [],
		abilities: [slot('fanquill', { cooldown: seconds / 10, seconds }), slot('longshot')],
		innate: [slot('rc.mend', { maxLevel: 1, cooldown: seconds / 200, seconds })],
		items: [{ id: 1, item: 'rc.oxheart', name: 'Ox Heart', description: '', usable: false }, null, null, null, null, null],
		money: { amount: 500 + seconds },
		stats: [],
		shop: false
	}) as unknown as HeroPanelInfo
const told = (time: number, more: Partial<MatchTold> = {}) =>
	({
		time,
		kills: { sworn: 2, forsworn: 1 },
		towers: { sworn: 1, forsworn: 0 },
		heroes: [
			{
				player: ME,
				side: 'sworn',
				hero: 'skyquiver',
				name: 'Me',
				level: 3,
				kills: 1,
				deaths: 0,
				assists: 2,
				minions: 40,
				back: 0,
				vow: 'rc.mend',
				gold: 2400
			},
			{ player: FOE, side: 'forsworn', hero: 'tidesworn', name: 'Foe', level: 4, kills: 0, deaths: 1, assists: 0, minions: 31, back: 12 }
		],
		next: { what: 'night', in: 240 - time },
		bones: { sworn: [], forsworn: [] },
		news: [],
		...more
	}) as unknown as MatchTold
const texts = (selector: string) => [...document.querySelectorAll(selector)].map(({ textContent }) => textContent)

describe('what a hero pays with, and what they are always', () => {
	const barOf = (more: Partial<HeroPanelInfo>) => {
		const { client } = shown((client) => <HeroBar client={client} />)
		client.ui.setSlot('match', told(10))
		client.ui.setSlot('hero', { ...hero(1), ...more } as HeroPanelInfo)
		return client
	}
	const strip = () => document.querySelector<HTMLElement>('[data-rc-resource]')!
	it('is blue mana, yellow energy, heat that says when it is enough, shells, or nothing at all', () => {
		barOf({})
		expect([strip().dataset.rcResource, strip().textContent]).toEqual(['mana', '200 / 300'])
		gone?.()
		barOf({ typeId: 'veildancer', mana: 0, maxMana: 0, pools: [{ id: 'energy', name: 'Energy', value: 140, max: 200, color: '#e3c53a' }] })
		expect([strip().dataset.rcResource, strip().textContent]).toEqual(['energy', '140 / 200Energy'])
		gone?.()
		const client = barOf({ typeId: 'cinderhart', mana: 0, maxMana: 0, pools: [{ id: 'heat', name: 'Heat', value: 40, max: 100 }] })
		expect(strip().classList.contains('rc-ready')).toBe(false)
		client.ui.setSlot('hero', { ...hero(1), typeId: 'cinderhart', pools: [{ id: 'heat', name: 'Heat', value: 50, max: 100 }] } as HeroPanelInfo)
		expect(strip().classList.contains('rc-ready')).toBe(true)
		gone?.()
		barOf({ typeId: 'slagbarrel', mana: 0, maxMana: 0, meter: { name: 'Two Barrels', value: 1, max: 4 } })
		expect([strip().dataset.rcResource, strip().querySelectorAll('.rc-full').length]).toEqual(['shells', 1])
		expect(document.querySelector('[data-rc-meter]')).toBeNull()
		gone?.()
		barOf({ typeId: 'aldrec', mana: 0, maxMana: 0 })
		expect([strip().dataset.rcResource, strip().textContent]).toEqual(['none', ''])
	})
	it('is a key of its own with its word under it, its count, and lit when it is about to do it', () => {
		const curtain = (stacks?: number) =>
			({
				typeId: 'veildancer',
				innate: [slot('curtain', { passive: true, maxLevel: 1, key: '' })],
				buffs: stacks ? [{ id: 'rc.curtain', name: 'Curtain', harmful: false, ...(stacks > 1 && { stacks }) }] : []
			}) as Partial<HeroPanelInfo>
		const client = barOf(curtain(1))
		const key = () => document.querySelector<HTMLElement>('[data-rc-passive=curtain]')!
		expect(key().textContent).toContain('Passive')
		expect(key().textContent).toContain('1')
		expect(key().dataset.lit).toBeUndefined()
		client.ui.setSlot('hero', { ...hero(1), ...curtain(2) } as HeroPanelInfo)
		expect(key().textContent).toContain('2')
		expect(key().dataset.lit).toBe('true')
		// (the key tells of it, and not the row of buffs as well)
		expect(document.querySelector('.rc-buffs')!.textContent).toBe('')
	})
	it('sweeps over the key of one that has to wait', () => {
		barOf({
			typeId: 'deepcaller',
			innate: [slot('lurelight', { passive: true, maxLevel: 1, key: '' })],
			buffs: [{ id: 'rc.lurerests', name: 'Lure Light', harmful: false, seconds: 4 }]
		})
		expect(document.querySelector('[data-rc-passive=lurelight]')!.textContent).toContain('4')
	})
})

describe('the bar', () => {
	it('keeps every key itself as the numbers change, so that what is told of it stays', () => {
		const { client } = shown((client) => <HeroBar client={client} />)
		client.ui.setSlot('match', told(10))
		client.ui.setSlot('hero', hero(9))
		const keys = [...document.querySelectorAll('.rc-keys button, .rc-items button')]
		expect(keys.length).toBeGreaterThanOrEqual(4)
		for (let left = 8; left > 0; left--) client.ui.setSlot('hero', hero(left))
		expect([...document.querySelectorAll('.rc-keys button, .rc-items button')]).toEqual(keys)
		expect(keys.every((key) => key.isConnected)).toBe(true)
	})
	it('has the hero’s face with their level, and the seconds until they are back', () => {
		const { client } = shown((client) => <HeroBar client={client} />)
		client.ui.setSlot('match', told(10))
		client.ui.setSlot('hero', hero(1))
		expect(document.querySelector('[data-rc-portrait] img')!.getAttribute('src')).toBe('/images/folk/skyquiver.webp')
		expect(texts('[data-rc-level]')).toEqual(['3'])
		const { heroes } = told(20)
		client.ui.setSlot('match', told(20, { heroes: heroes.map((one) => ({ ...one, back: 9 })) }))
		client.ui.setSlot('hero', undefined)
		expect(texts('[data-rc-portrait] strong')).toEqual(['9'])
	})
})

describe('a point put into an ability', () => {
	const at = (level: number, more: Partial<AbilitySlot> = {}) =>
		({ ...hero(0), abilities: [slot('fanquill', { level, ...more }), slot('longshot')] }) as HeroPanelInfo
	it('is seen on its key and heard once, and not for what was learned before or as the hero comes back', () => {
		vi.useFakeTimers()
		const { client, play } = shown((client) => <HeroBar client={client} />)
		client.ui.setSlot('match', told(10))
		client.ui.setSlot('hero', at(1, { learnable: true }))
		expect(document.querySelectorAll('.rc-can-learn')).toHaveLength(1)
		client.ui.setSlot('hero', undefined)
		client.ui.setSlot('hero', at(1))
		expect(play).not.toHaveBeenCalled()
		client.ui.setSlot('hero', at(2))
		expect(play.mock.calls).toEqual([['ability-upgrade', undefined, expect.any(Number), 0, 'interface']])
		expect(document.querySelectorAll('[data-rc-grew]')).toHaveLength(1)
		vi.advanceTimersByTime(1100)
		expect(document.querySelectorAll('[data-rc-grew]')).toHaveLength(0)
		// (another ability in its place, further on)
		client.ui.setSlot('hero', { ...at(2), abilities: [slot('other', { level: 4 }), slot('longshot')] } as HeroPanelInfo)
		expect(play).toHaveBeenCalledTimes(1)
	})
})

describe('the numbers and what is carried', () => {
	it('keeps the numbers there or away, and shows them while the key is held', () => {
		const { client } = shown((client) => <HeroBar client={client} />)
		client.ui.setSlot('match', told(10))
		const stats = [{ id: 'armor', label: 'Armor', value: '30', hint: 'Holds off physical damage' }]
		client.ui.setSlot('hero', { ...hero(0), stats } as HeroPanelInfo)
		const pin = document.querySelector<HTMLElement>('[data-rc-stats-pin]')!
		expect(texts('[data-rc-stat] b')).toEqual(['30'])
		expect(document.querySelector<HTMLElement>('[data-rc-stat]')!.dataset.tip).toBe('Armor: holds off physical damage')
		pin.click()
		expect(document.querySelector('[data-rc-stats]')).toBeNull()
		pin.click()
		expect(document.querySelector('[data-rc-stats]')).toBeTruthy()
	})
	it('moves an item dragged onto another slot, and uses one that is only clicked', () => {
		const { client } = shown((client) => <HeroBar client={client} />)
		client.ui.setSlot('match', told(10))
		const items = [{ id: 41, item: 'rc.oxheart', name: 'Ox Heart', usable: true }, null, null, null, null, null]
		client.ui.setSlot('hero', { ...hero(0), items } as unknown as HeroPanelInfo)
		const slots = [...document.querySelectorAll<HTMLElement>('[data-rc-slot]')]
		const key = slots[0].querySelector('button')!
		const mouse = (target: EventTarget, type: string, x: number) =>
			target.dispatchEvent(new MouseEvent(type, { bubbles: true, button: 0, clientX: x, clientY: 0 }))
		document.elementFromPoint = (x) => slots[Math.floor(x / 40)] ?? null
		mouse(key, 'pointerdown', 10)
		mouse(window, 'pointermove', 12)
		mouse(window, 'pointerup', 12)
		key.click()
		expect(client.done.at(-1)).toEqual({ what: 'useItem', args: [41] })
		mouse(key, 'pointerdown', 10)
		mouse(window, 'pointermove', 130)
		expect(document.querySelector('.rc-onto')).toBe(slots[3])
		expect(document.querySelector('[data-rc-held]')).toBeTruthy()
		mouse(window, 'pointerup', 130)
		key.click()
		expect(client.done.at(-1)).toEqual({ what: 'moveItem', args: [7, 41, 3] })
		expect(document.querySelector('[data-rc-held]')).toBeNull()
	})
})

describe('the way home', () => {
	it('tells how long it still takes, until it is over or broken off', () => {
		const own = { id: 7, owner: ME, health: 500, def: { hero: {} } }
		const state = { playerId: ME, tick: 100, get: (id: number) => (id === 7 ? own : undefined) }
		const session = { playerId: ME, registry, tickRate: 20, alpha: 0 }
		const client = testHudClient({ session: session as never, state: state as never })
		const target = document.body.appendChild(document.createElement('div'))
		gone = render(() => <Channel client={client} />, target)
		const { sync } = channels({ state } as never)
		const hears = (...events: object[]) => sync?.({ events } as never)
		hears({ type: 'channel', id: 8, ability: 'recall', on: true, duration: 6 })
		expect(document.querySelector('[data-rc-channel]')).toBeNull()
		hears({ type: 'channel', id: 7, ability: 'recall', on: true, duration: 6 })
		expect(texts('[data-rc-channel] b')).toEqual(['6.0'])
		hears({ type: 'channel', id: 7, ability: 'recall', on: false, interrupted: true })
		expect(document.querySelector('[data-rc-channel]')).toBeNull()
		hears({ type: 'channel', id: 7, ability: 'recall', on: true, duration: 6 })
		own.health = 0
		hears()
		expect(document.querySelector('[data-rc-channel]')).toBeNull()
	})
})

describe('what is called out', () => {
	const fell = (id: number, more = {}) => ({
		id,
		at: 10,
		victim: { type: 'tidesworn', player: FOE },
		killer: { type: 'skyquiver', player: ME },
		...more
	})
	it('comes one after the other in the order it happened, each with its sound', () => {
		vi.useFakeTimers()
		const { client, play } = shown((client) => [<Titles client={client} />, <Feed client={client} />])
		client.ui.setSlot('match', told(10))
		expect(texts('.rc-title strong')).toEqual([])
		client.ui.setSlot('match', told(11, { news: [fell(1, { first: true }), fell(2, { row: 2 })] }))
		expect(texts('.rc-title strong')).toEqual(['First blood'])
		expect(document.querySelectorAll('.rc-title .rc-face-big img')).toHaveLength(2)
		expect(document.querySelectorAll('[data-rc-news] li')).toHaveLength(2)
		vi.advanceTimersByTime(1700)
		expect(texts('.rc-title strong')).toEqual(['Double kill'])
		vi.advanceTimersByTime(3100)
		expect(texts('.rc-title strong')).toEqual([])
		expect(play).toHaveBeenCalledTimes(2)
	})
})

describe('the top and the scores', () => {
	it('tells the time, the hour, and what comes next', () => {
		const { client } = shown((client) => <Top client={client} />)
		client.ui.setSlot('match', told(75))
		expect(texts('.rc-hour strong')).toEqual(['1:15'])
		expect(document.querySelector('[data-rc-hour="day"]')).toBeTruthy()
		expect(texts('[data-rc-objective] b')).toEqual(['2:45', '4:45', '9:05', '24:45'])
		const chip = document.querySelector('[data-rc-objective]')
		client.ui.setSlot('match', told(76))
		expect(document.querySelector('[data-rc-objective]')).toBe(chip)
	})
	it('puts one’s own side at the left and who they stand against beside them', () => {
		const { client } = shown((client) => <Scores client={client} />)
		client.ui.setSlot('match', told(75))
		const [first] = document.querySelectorAll('.rc-pair')
		expect([...first.querySelectorAll<HTMLElement>('[data-rc-player]')].map(({ dataset }) => Number(dataset.rcPlayer))).toEqual([ME, FOE])
		expect(first.querySelector('.rc-player-vow img')!.getAttribute('src')).toMatch(/mend\.webp$/)
		expect(texts('.rc-total-gold')).toEqual([' 2.4k'])
	})
})
