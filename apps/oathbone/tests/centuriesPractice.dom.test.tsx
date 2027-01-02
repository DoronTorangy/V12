/** The panel of the practice field: what each of its buttons asks for, and that no match has it */
import { testHudClient } from '@v12-engine/client/testing'
import { render } from 'solid-js/web'
import { afterEach, describe, expect, it } from 'vitest'
import { HERO_IDS } from '../src/centuries/heroes/index'
import { Practice } from '../src/centuries/look/practice'
import type { PracticeTold } from '../src/centuries/practice'

let gone: (() => void) | undefined
afterEach(() => {
	gone?.()
	document.body.innerHTML = ''
})
const TOLD: PracticeTold = {
	waves: false,
	noCooldowns: false,
	noManaCosts: false,
	invulnerable: false,
	speed: 1,
	night: false,
	dummies: 0,
	guests: 0,
	dealt: { total: 120, second: 60 }
}
function panel(practice: Partial<PracticeTold> | undefined) {
	const sent: Record<string, unknown>[] = []
	const registry = { units: { find: (id: string) => ({ name: id }) } }
	const client = testHudClient({ session: { playerId: 3, registry, send: (command: Record<string, unknown>) => sent.push(command) } as never })
	client.ui.setSlot('match', {
		heroes: [{ player: 3, hero: 'skyquiver', level: 6, vow: 'rc.mend' }],
		...(practice && { practice: { ...TOLD, ...practice } })
	} as never)
	const target = document.createElement('div')
	document.body.append(target)
	gone = render(() => <Practice client={client} />, target)
	return sent
}
const press = (selector: string) => document.querySelector<HTMLElement>(selector)!.click()
const settled = () => new Promise((done) => setTimeout(done, 0))

describe('the practice panel', () => {
	it('is not there in a match', () => {
		panel(undefined)
		expect(document.querySelector('[data-rc-practice]')).toBeNull()
	})

	it('asks for another hero, from all there are', async () => {
		const sent = panel({})
		press('[data-practice=hero]')
		expect([...document.querySelectorAll<HTMLElement>('[data-hero]')].map(({ dataset }) => dataset.hero).sort()).toEqual([...HERO_IDS].sort())
		press('[data-hero=motherrend]')
		await settled()
		expect(sent).toMatchObject([{ type: 'rc.practice.as', hero: 'motherrend' }])
		expect(document.querySelector('[data-hero]')).toBeNull()
	})

	it('calls a hero of the side and the manners asked for', async () => {
		const sent = panel({})
		for (const id of ['guest', 'friend', 'fights']) press(`[data-practice=${id}]`)
		press('[data-hero=tidesworn]')
		await settled()
		expect(sent).toMatchObject([{ type: 'rc.practice.guest', hero: 'tidesworn', side: 'friend', fights: true }])
	})

	it('switches what costs nothing on, with all ready at once, and off again', () => {
		const on = panel({})
		press('[data-practice=noCooldowns]')
		expect(on).toMatchObject([{ type: 'debug.cheat', cheat: 'noCooldowns', on: true }, { type: 'rc.practice.whole' }])
		gone!()
		const off = panel({ noCooldowns: true })
		expect(document.querySelector('[data-practice=noCooldowns]')!.getAttribute('aria-checked')).toBe('true')
		press('[data-practice=noCooldowns]')
		expect(off).toMatchObject([{ type: 'debug.cheat', cheat: 'noCooldowns', on: false }])
	})

	it('folds up to one line, which still says what the blows came to', () => {
		panel({})
		press('[data-practice=fold]')
		expect(document.querySelector('[data-practice=dummy]')).toBeNull()
		expect(document.querySelector('[data-practice-dealt]')!.textContent).toBe('120')
		press('[data-practice=fold]')
		expect(document.querySelector('[data-practice=dummy]')).not.toBeNull()
	})
})
