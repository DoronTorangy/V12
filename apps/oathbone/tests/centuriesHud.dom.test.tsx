/** The interface inside a match of The Red Centuries: what is under the pointer stays itself while the match goes on, and what is called out comes in order */
import type { AbilitySlot, HeroPanelInfo } from '@v12-engine/client'
import { testHudClient } from '@v12-engine/client/testing'
import type { JSX } from 'solid-js'
import { render } from 'solid-js/web'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { HeroBar } from '../src/centuries/look/bar'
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
