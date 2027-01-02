/** The shop of The Red Centuries: what is shown and said in it, and what its buttons ask of the game */
import type { HeroPanelInfo } from '@v12-engine/client'
import { testHudClient, type TestHudClient } from '@v12-engine/client/testing'
import { render } from 'solid-js/web'
import { afterEach, describe, expect, it } from 'vitest'
import { waysOf } from '../src/centuries/brain'
import { items } from '../src/centuries/items'
import { doesOf, givesOf, itemOf, madeOf, priceFor, whyFor } from '../src/centuries/look/item'
import { openShop, Shop, shopIsOpen, toggleShop } from '../src/centuries/look/shop'
import { game } from './centuriesMatch'

let gone: (() => void) | undefined
afterEach(() => {
	gone?.()
	document.body.innerHTML = ''
})

const ME = 'p1'
/** The shop, open, of Ilka with so much gold, carrying these, at home or not */
function shop(gold: number, carried: string[] = [], { home = true, alive = true, hero = 'skyquiver', waits = false } = {}) {
	const registry = { items: { find: (id: string) => items.find((item) => item.id === id) }, settings: { items: { groups: {} } } }
	const client: TestHudClient = testHudClient({ session: { playerId: ME, registry, send: (command: object) => client.done.push({ what: 'send', args: [command] }) } as never })
	const bag = Array.from({ length: 6 }, (_, i) =>
		carried[i] ? { id: i + 1, item: carried[i], name: itemOf(carried[i]).name, description: '', charges: 1, sells: 70, usable: false } : null
	)
	client.hud.scale = () => 1
	client.ui.setResources({ amounts: [{ id: 'gold', name: 'Gold', amount: gold }] } as never)
	client.ui.setSlot('match', { heroes: [{ player: ME, hero, id: 7 }], ...(waits && { down: { shop: 3, bag } }) } as never)
	if (alive) client.ui.setSlot('hero', { id: 7, items: bag, shop: home } as unknown as HeroPanelInfo)
	if (home && alive) client.ui.setSlot('shop', { shop: 1, hero: 7 } as never)
	const target = document.createElement('div')
	document.body.append(target)
	gone = render(() => <Shop client={client} />, target)
	if (!shopIsOpen()) toggleShop(client)
	client.done.length = 0
	return client
}
const one = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!
const ware = (id: string) => one(`.rc-boards [data-item="${id}"]`)
const why = () => document.querySelector('[data-rc-why]')?.textContent ?? ''

describe('the shop', () => {
	it('has every item of home’s on its boards, once, with its price and its picture', () => {
		shop(500)
		const there = [...document.querySelectorAll<HTMLElement>('.rc-boards [data-item]')]
		expect(there.map(({ dataset }) => dataset.item).sort()).toEqual(
			items
				.filter(({ tags }) => !tags?.includes('trader'))
				.map(({ id }) => id)
				.sort()
		)
		for (const each of there) {
			expect(each.querySelector('b')!.textContent).toBe(String(itemOf(each.dataset.item!).cost!.gold))
			expect(each.querySelector('img')!.getAttribute('src')).toMatch(/images\/centuries\/items\/\w+\.webp$/)
		}
	})
	it('shows first what the hero is best off with, in order, and another way', () => {
		shop(500)
		const way = () => [...document.querySelectorAll<HTMLElement>('.rc-shop-way [data-item]')].map(({ dataset }) => dataset.item)
		const [first, second] = waysOf.get('skyquiver')!
		expect(way()).toEqual(first)
		one('.rc-shop-way h3 button').click()
		expect(way()).toEqual(second)
	})
	it('buys by the button, by a double click and by the other button', () => {
		const client = shop(9000)
		ware('rc.oxheart').click()
		expect(client.done).toEqual([])
		one('[data-rc-buy]').click()
		ware('rc.nailcoat').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
		ware('rc.kingsplitter').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))
		expect(client.done.map(({ what, args }) => [what, ...args])).toEqual([
			['buy', 'rc.oxheart'],
			['buy', 'rc.nailcoat'],
			['buy', 'rc.kingsplitter']
		])
	})
	it('buys the part that can be had where the whole cannot, and not one the hero has', () => {
		const client = shop(650, ['rc.rustblade'])
		ware('rc.kingsplitter').click()
		expect(one('[data-rc-buy]').textContent).toContain('Barbed Point')
		expect(why()).toContain(`${priceFor('rc.kingsplitter', ['rc.rustblade']).price - 650} gold short`)
		one('[data-rc-buy]').click()
		expect(client.done).toEqual([{ what: 'buy', args: ['rc.barbedpoint'] }])
		expect(document.querySelectorAll('.rc-item-tree figure.rc-have')).toHaveLength(1)
	})
	it('says why nothing can be bought', () => {
		const full = ['rc.oxheart', 'rc.oxheart', 'rc.nailcoat', 'rc.mothcloak', 'rc.cinderrod', 'rc.wornboots']
		const closed = () => one<HTMLButtonElement>('[data-rc-buy]').disabled
		shop(100)
		ware('rc.rustblade').click()
		expect([why(), closed()]).toEqual(['300 gold short', true])
		gone!()
		shop(9000, full)
		ware('rc.rustblade').click()
		expect([why(), closed()]).toEqual([expect.stringContaining('slots are full'), true])
		// (what is made of what is carried needs no room)
		ware('rc.shodboots').click()
		expect([why(), closed()]).toEqual(['', false])
		gone!()
		shop(9000, [], { home: false })
		ware('rc.rustblade').click()
		expect([why(), closed()]).toEqual(['You can only buy at home', true])
		gone!()
		shop(9000, [], { alive: false })
		ware('rc.rustblade').click()
		expect([why(), closed()]).toEqual(['You can buy once you are back', true])
	})
	it('buys and sells for who is down, at home', () => {
		const client = shop(9000, ['rc.rustblade'], { alive: false, waits: true })
		ware('rc.oxheart').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))
		one('[data-slot="0"]').click()
		one('[data-rc-sell]').click()
		expect(client.done).toEqual([
			{ what: 'send', args: [{ type: 'buy', shop: 3, item: 'rc.oxheart', hero: 7 }] },
			{ what: 'send', args: [{ type: 'sell', entity: 7, item: 1 }] }
		])
	})
	it('buys by the other button wherever a thing is shown: in the row, among what is found, in the recipe', () => {
		const client = shop(9000)
		const other = (selector: string) => one(selector).dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))
		const [first] = waysOf.get('skyquiver')![0]
		other(`.rc-shop-way [data-item="${first}"]`)
		ware('rc.kingsplitter').click()
		const [part] = itemOf('rc.kingsplitter').from!
		other('.rc-item-tree button')
		expect(one('.rc-item').dataset.rcItem).toBe('rc.kingsplitter')
		other('.rc-item header')
		ware('rc.rustblade').click()
		other('.rc-item-into button')
		const input = one<HTMLInputElement>('input[type=search]')
		input.value = 'splitter'
		input.dispatchEvent(new InputEvent('input', { bubbles: true }))
		other('[data-rc-found] [data-item]')
		expect(client.done.map(({ args }) => args[0])).toEqual([first, part, 'rc.kingsplitter', madeOf('rc.rustblade')[0].id, 'rc.kingsplitter'])
	})
	it('opens from the map at home’s wares or a trader’s, and stays open where it was', () => {
		const client = shop(500)
		openShop(client, true)
		expect([shopIsOpen(), !!document.querySelector('[data-rc-wares]')]).toEqual([true, true])
		// (the click let go of the engine's window: it is asked for again)
		expect(client.done.map(({ what }) => what)).toEqual(['toggleShop'])
		openShop(client, false)
		expect(document.querySelector('[data-rc-wares]')).toBeNull()
	})
	it('is dragged by its head and not by what is pressed in it, stays on the screen, and is there again', () => {
		const client = shop(500)
		const sized = (width: number, height: number) => () => ({ width, height }) as DOMRect
		document.documentElement.getBoundingClientRect = sized(1600, 900)
		one('.rc-shop').getBoundingClientRect = sized(800, 600)
		const drag = (from: Element, x: number, y: number) => {
			const head = one('.rc-shop-head')
			head.setPointerCapture = () => {}
			from.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1, clientX: 500, clientY: 200 }))
			head.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, clientX: 500 + x, clientY: 200 + y }))
			head.dispatchEvent(new PointerEvent('lostpointercapture', { pointerId: 1 }))
		}
		const at = () => one('.rc-shop').style.transform
		drag(one('input[type=search]'), 50, 20)
		drag(one('.rc-shop-close'), 50, 20)
		expect(at()).toBe('translate(0px, 0px)')
		drag(one('h2'), 50, 20)
		expect(at()).toBe('translate(50px, 20px)')
		toggleShop(client)
		toggleShop(client)
		expect(at()).toBe('translate(50px, 20px)')
		one('.rc-shop').getBoundingClientRect = sized(800, 600)
		drag(one('h2'), -5000, 5000)
		expect(at()).toBe('translate(-400px, 150px)')
		Reflect.deleteProperty(document.documentElement, 'getBoundingClientRect')
	})
	it('sells what lies in a slot', () => {
		const client = shop(0, ['rc.rustblade', 'rc.oxheart'])
		one('[data-slot="1"]').click()
		one('[data-rc-sell]').click()
		expect(client.done).toEqual([{ what: 'sell', args: [2] }])
	})
	it('finds by a name and by what a thing does, and says where nothing is', () => {
		shop(500)
		const input = one<HTMLInputElement>('input[type=search]')
		const ask = (word: string) => {
			input.value = word
			input.dispatchEvent(new InputEvent('input', { bubbles: true }))
			return [...document.querySelectorAll<HTMLElement>('[data-rc-found] [data-item]')].map(({ dataset }) => dataset.item)
		}
		expect(ask('splitter')).toEqual(['rc.kingsplitter'])
		expect(ask('boots')).toHaveLength(5)
		expect(ask('zzz')).toEqual([])
		expect(one('[data-rc-found]').textContent).toContain('Nothing here')
	})
	it('is closed by its cross, and the engine’s window behind it', () => {
		const client = shop(500)
		one('.rc-shop-close').click()
		expect(shopIsOpen()).toBe(false)
		expect(document.querySelector('[data-rc-shop]')).toBeNull()
		expect(client.done.map(({ what }) => what)).toEqual(['toggleShop'])
	})
})

describe('what is said of an item', () => {
	it('says of each what it gives or what it does', () => {
		for (const item of items) {
			const { always, use } = doesOf(item)
			expect(givesOf(item).length + Number(!!always) + Number(!!use), item.name).toBeGreaterThan(0)
			if (item.ability) expect(use, item.name).toBeTruthy()
			for (const [much, of] of givesOf(item)) expect(`${much} ${of}`).not.toMatch(/NaN|undefined|null/)
		}
	})
	it('leaves no number of an item unsaid', () => {
		for (const item of items) {
			const given = Object.keys({ ...item.bonus?.stats, ...item.bonus?.percent }).length
			if (givesOf(item).length < given) expect(Object.values(doesOf(item)).join(), `${item.name}: ${JSON.stringify(item.bonus)}`).not.toBe('')
		}
	})
	it('tells a support her own numbers, and why', () => {
		shop(500, [], { hero: 'glazemother' })
		ware('rc.kingsplitter').click()
		const told = one('.rc-item').textContent!.replace(/\s+/g, ' ')
		expect(told).toContain('+25 +50 attack')
		expect(told).toContain('Oma is a support, and makes half of what an item gives to attack.')
		ware('rc.herdhorn').click()
		expect(one('.rc-item-why').textContent).toContain('heals and shields 6% stronger')
	})
	it('gives no reason where there is nothing to explain', () => {
		shop(500)
		ware('rc.kingsplitter').click()
		expect(document.querySelector('.rc-item-why')).toBeNull()
		expect(whyFor(itemOf('rc.nailcoat'), 'glazemother')).toBeUndefined()
		expect(whyFor(itemOf('rc.cinderrod'), 'glazemother')).toBeUndefined()
		expect(whyFor(itemOf('rc.cinderrod'), 'tidesworn')).toContain('seven tenths')
	})
	it('shows every hero two ways, each of boots and five different great items', () => {
		for (const [hero, ways] of waysOf) {
			expect(ways.length, hero).toBe(2)
			for (const way of ways) {
				expect(new Set(way).size, hero).toBe(6)
				expect(way.map((id) => itemOf(id).tier)).toEqual(Array(6).fill('legendary'))
			}
		}
	})
	it('counts parts as the game does', () => {
		expect(priceFor('rc.kingsplitter', [])).toMatchObject({ price: 3000 })
		expect(priceFor('rc.kingsplitter', ['rc.rustblade', 'rc.barbedpoint']).price).toBe(2000)
		expect(game.items!.length).toBeGreaterThanOrEqual(items.length)
	})
})
