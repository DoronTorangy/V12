/**
 * The shop window (items-and-spells plan, phase 6) drawn on a `testHudClient` in the DOM: the wares by tier with what
 * suits the hero first, searched by name, stat and `#tag` with the letters that matched lit, narrowed by tags and
 * callings, the picked item's whole build tree and what it builds into, each ware's tags in its tooltip, what the
 * buyer can afford lit, why a buy is refused said before it is tried, the undo of a purchase, and the keys: typing
 * goes into the search, Escape empties it and then closes
 */
import { afterEach, describe, expect, it } from 'vitest'
import { createSignal } from 'solid-js'
import { render } from 'solid-js/web'
import { callingsOf, callingStrength, createRegistry, defaultItemSet, type Registry, type Rules, useDefaults } from '@v12-engine/engine'
import { fixtureGame } from '@v12-engine/engine/testing'
import { testHudClient } from '#client/api/testing'
import type { CallingTag, ShopInfo, ShopItem } from '#client/client/ui'
import { markOf, ShopWindow } from '#client/ui/HeroHud.tsx'

const wait = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms))

let undo: (() => void)[] = []
afterEach(() => {
	for (const each of undo) each()
	undo = []
	document.body.replaceChildren()
})

/** The fixture with the default items, and a hero of the ranger's calling */
const rules: Rules = useDefaults(fixtureGame(), [defaultItemSet])
const registry: Registry = createRegistry(rules)
const RANGER = { ranger: 3, roamer: 1 } as const

/** A shop that sells every default item but the relics, as `ShopController.describe` would tell of it, for a hero with these callings */
function shopOf(options: { gold?: number; carried?: string[]; callings?: Record<string, 1 | 2 | 3>; undo?: ShopInfo['undo']; blocked?: Record<string, string> } = {}): ShopInfo {
	const gold = options.gold ?? 100000
	const carried = options.carried ?? []
	const callings = options.callings ?? RANGER
	const known = new Map<string, CallingTag>(callingsOf(registry).map((calling) => [calling.id, { ...calling, strength: 0 }]))
	const tagOf = (id: string) => {
		const def = registry.tags.find(id)
		return { id, name: def?.name ?? id, ...(def?.color && { color: def.color }), ...(def?.description && { description: def.description }) }
	}
	const sold = registry.items.all().filter((item) => item.tier !== 'relic')
	const items: ShopItem[] = sold.map((def) => {
		const price = def.cost.gold ?? 0
		return {
			id: def.id,
			name: def.name,
			description: def.description,
			tier: def.tier ?? 'basic',
			total: price,
			price,
			from: def.from ?? [],
			into: sold.filter((other) => other.from?.includes(def.id)).map((other) => other.id),
			owned: carried.filter((item) => item === def.id).length,
			blocked: options.blocked?.[def.id] ?? (price > gold ? 'Not enough gold' : undefined),
			tags: (def.tags ?? []).map(tagOf),
			suits: (def.suits ?? []).map((id) => known.get(id) ?? { id, name: id, strength: 0 }),
			affordable: price <= gold,
			carried: [],
			suited: (def.suits ?? []).reduce((sum, calling) => sum + callingStrength({ hero: { growth: {}, learns: [], callings } }, calling), 0)
		}
	})
	const own = Object.entries(callings)
		.sort((a, b) => b[1] - a[1])
		.map(([id, strength]) => ({ ...known.get(id)!, strength }))
	return {
		shop: 1,
		hero: 2,
		heroName: 'Gale Hunter',
		callings: own,
		money: { id: 'gold', name: 'Gold', amount: gold },
		items,
		filters: registry.tags
			.all()
			.filter((tag) => tag.filter)
			.map((tag) => tagOf(tag.id)),
		allCallings: [...known.values()],
		carried: [null, null, null, null, null, null],
		undo: options.undo
	}
}

function show(shop: () => ShopInfo) {
	const client = testHudClient({
		session: { registry } as never,
		layout: { get: () => ({ dx: 0, dy: 0 }), set: () => {}, keep: () => {} } as never
	})
	const page = document.createElement('div')
	document.body.append(page)
	undo.push(render(() => <ShopWindow client={client} shop={shop()} />, page))
	return { client, page }
}

const wares = (root: ParentNode) => [...root.querySelectorAll<HTMLElement>('[data-ware]')].map((ware) => ware.dataset.ware)
/** The wares of one level of a build tree: each part's own, not those of its parts under it */
const levelWares = (level: Element) => [...level.children].map((part) => part.querySelector<HTMLElement>('[data-ware]')!.dataset.ware)
const search = (page: HTMLElement) => page.querySelector<HTMLInputElement>('[data-shop-search] input, input[data-shop-search]')!
const type = (input: HTMLInputElement, value: string) => {
	input.value = value
	input.dispatchEvent(new Event('input', { bubbles: true }))
}
const chip = (page: HTMLElement, id: string) => page.querySelector<HTMLButtonElement>(`[data-filter="${id}"]`)!

describe('the shop window', () => {
	it('shows the wares by tier, and first what suits the hero, the best suited and the dearest first', async () => {
		const { page } = show(() => shopOf())
		await wait()
		expect(page.textContent).toContain('Gale Hunter')
		const tiers = [...page.querySelectorAll<HTMLElement>('[data-shop-tier]')].map((tier) => tier.dataset.shopTier)
		expect(tiers).toEqual(['Consumables', 'Starter', 'Basic', 'Intermediate', 'Legendary'])
		const recommended = wares(page.querySelector('[data-shop-recommended]')!)
		// what suits both the ranger and the roamer (4) first, then the ranger's legendaries (3), the dearer first, then the roamer's (1)
		expect(recommended.slice(0, 3)).toEqual(['squiresBlade', 'kingsedge', 'galeshot'])
		expect(recommended).toContain('wildheart')
		expect(recommended.indexOf('wildheart')).toBeGreaterThan(recommended.indexOf('kingsedge'))
		expect(recommended).not.toContain('stoneheart')
		expect(recommended.length).toBeLessThanOrEqual(8)
		// the hero's callings in the header, strongest first
		expect([...page.querySelectorAll('header [data-calling]')].map((each) => each.getAttribute('data-calling'))).toEqual(['ranger', 'roamer'])
	})

	it('narrows the wares by the tags marked as filters and by a calling, and clears', async () => {
		const { page } = show(() => shopOf())
		await wait()
		const filters = [...page.querySelectorAll<HTMLElement>('[data-shop-filters] [data-filter]')].map((each) => each.dataset.filter)
		expect(filters).toContain('for-hero')
		expect(filters).toContain('tag:crit')
		expect(filters).toContain('calling:vanguard')
		// a tag that is no filter is no chip
		expect(filters).not.toContain('tag:early')
		chip(page, 'tag:crit').click()
		await wait()
		const shown = wares(page.querySelector('[data-shop-wares]')!)
		expect(shown).toContain('keenGlass')
		expect(shown).toContain('kingsedge')
		expect(shown).not.toContain('paddedCoat')
		expect(page.querySelector('[data-shop-recommended]')).toBeNull()
		// two tags: both
		chip(page, 'tag:attack').click()
		await wait()
		expect(wares(page.querySelector('[data-shop-wares]')!)).toContain('kingsedge')
		expect(wares(page.querySelector('[data-shop-wares]')!)).not.toContain('keenGlass')
		// a calling, on top
		chip(page, 'calling:vanguard').click()
		await wait()
		expect(wares(page.querySelector('[data-shop-wares]')!)).toEqual([])
		expect(page.querySelector('[data-shop-wares]')!.textContent).toContain('Nothing matches')
		page.querySelector<HTMLButtonElement>('[data-shop-clear]')!.click()
		await wait()
		expect(chip(page, 'calling:vanguard').getAttribute('aria-pressed')).toBe('false')
		chip(page, 'calling:vanguard').click()
		await wait()
		const vanguard = wares(page.querySelector('[data-shop-wares]')!)
		expect(vanguard).toContain('stoneheart')
		expect(vanguard).not.toContain('kingsedge')
		// what suits the hero
		chip(page, 'for-hero').click()
		await wait()
		const own = wares(page.querySelector('[data-shop-wares]')!)
		expect(own).toContain('kingsedge')
		expect(own).not.toContain('stoneheart')
	})

	it('searches names, stats and tags as typed or nearly, lighting the letters that matched; `#tag` is the tag alone', async () => {
		const { page } = show(() => shopOf())
		await wait()
		type(search(page), 'kingsedge')
		await wait()
		const found = page.querySelector('[data-shop-found]')!
		expect(wares(found)[0]).toBe('kingsedge')
		expect(found.querySelector('mark')!.textContent).toBe('Kingsedge')
		// a typo
		type(search(page), 'kngsedge')
		await wait()
		expect(wares(page.querySelector('[data-shop-found]')!)[0]).toBe('kingsedge')
		// a stat
		type(search(page), 'armor')
		await wait()
		expect(wares(page.querySelector('[data-shop-found]')!)).toContain('paddedCoat')
		// a tag alone: everything tagged crit, nothing else, and the sword (whose name has no "crit") stays out
		type(search(page), '#crit')
		await wait()
		const crit = wares(page.querySelector('[data-shop-found]')!)
		expect(crit).toContain('keenGlass')
		expect(crit).toContain('kingsedge')
		expect(crit).not.toContain('ironSword')
		// a tag with a word
		type(search(page), '#crit bow')
		await wait()
		expect(wares(page.querySelector('[data-shop-found]')!)).toEqual([])
		type(search(page), '#attack bow')
		await wait()
		expect(wares(page.querySelector('[data-shop-found]')!)).toEqual(['recurveBow'])
		// nothing found says so
		type(search(page), 'zzzzzz')
		await wait()
		expect(page.querySelector('[data-shop-found]')!.textContent).toContain('Nothing matches')
	})

	it('shows the picked item’s whole build tree, what it builds into level by level, its tags and callings, and clicks through', async () => {
		const { page, client } = show(() => shopOf())
		await wait()
		page.querySelector<HTMLButtonElement>('[data-shop-wares] [data-ware="kingsedge"]')!.click()
		await wait()
		const aside = page.querySelector<HTMLElement>('[data-shop-picked="kingsedge"]')!
		expect(aside).not.toBeNull()
		const tree = aside.querySelector('[data-shop-tree]')!
		expect(levelWares(tree.querySelector('[data-tree-level="1"]')!).sort()).toEqual(['ironSword', 'keenGlass', 'recurveBow'])
		// the bow's own parts, under it
		expect(levelWares(tree.querySelector('[data-tree-level="2"]')!)).toEqual(['quickDagger', 'quickDagger'])
		expect(aside.querySelector('[data-shop-into]')).toBeNull()
		expect([...aside.querySelectorAll('[data-tags] [data-tag]')].map((tag) => tag.getAttribute('data-tag'))).toContain('crit')
		expect([...aside.querySelectorAll('[data-suits] [data-calling]')].map((each) => each.getAttribute('data-calling'))).toEqual(['ranger'])
		expect(aside.querySelector('[data-shop-buy]')!.textContent).toContain('Buy for 3')
		// click through to a part: its own tree, and what it builds into, level by level up to the top
		tree.querySelector<HTMLButtonElement>('[data-tree-level="2"] [data-ware="quickDagger"]')!.click()
		await wait()
		const dagger = page.querySelector<HTMLElement>('[data-shop-picked="quickDagger"]')!
		expect(dagger).not.toBeNull()
		const levels = [...dagger.querySelectorAll<HTMLElement>('[data-into-level]')].map((level) => wares(level))
		// the bow, and the Galeshot the dagger goes into on its own; then what the bow builds into, none twice
		expect(levels[0]).toContain('recurveBow')
		expect(levels[0]).toContain('galeshot')
		expect(levels[1]).toContain('kingsedge')
		expect(levels[1]).not.toContain('galeshot')
		// the buy goes to the controller
		dagger.querySelector<HTMLButtonElement>('[data-shop-buy]')!.click()
		expect(client.done.at(-1)).toEqual({ what: 'buy', args: ['quickDagger'] })
	})

	it('keeps its filters to two rows: the callings by their glyphs, the tags in one line or all of them on a click', async () => {
		const { page } = show(() => shopOf())
		await wait()
		const callings = page.querySelector('[data-shop-callings]')!
		const tagLine = page.querySelector<HTMLElement>('[data-shop-tags]')!
		expect(callings.querySelector('[data-filter="calling:vanguard"]')).not.toBeNull()
		expect(tagLine.querySelector('[data-filter="tag:crit"]')).not.toBeNull()
		// a calling's name is in its tooltip, and on its chip once picked
		const vanguard = chip(page, 'calling:vanguard')
		expect(vanguard.dataset.tip).toMatch(/^Vanguard/)
		expect(vanguard.textContent).not.toContain('Vanguard')
		vanguard.click()
		await wait()
		expect(chip(page, 'calling:vanguard').textContent).toContain('Vanguard')
		// the tags in a line that does not wrap, until all of them are asked for
		expect(tagLine.className).not.toContain('flex-wrap')
		page.querySelector<HTMLButtonElement>('[data-shop-all-tags]')!.click()
		await wait()
		expect(page.querySelector<HTMLElement>('[data-shop-tags]')!.className).toContain('flex-wrap')
	})

	it('marks a ware with no picture by its letters, in its square', async () => {
		const { page } = show(() => shopOf())
		await wait()
		const marks = [...page.querySelectorAll<HTMLElement>('[data-ware] [data-mark]')].map((mark) => mark.textContent!)
		expect(marks.length).toBeGreaterThan(5)
		expect(marks.every((mark) => mark.length <= 2)).toBe(true)
		expect([markOf('Iron Treads'), markOf('Ring of Health'), markOf('Oathhorn'), markOf('Giant’s Belt')]).toEqual(['IT', 'RH', 'Oa', 'GB'])
	})

	it('lights what the player can afford, and says why a ware cannot be bought before it is tried', async () => {
		const { page } = show(() => shopOf({ gold: 500, blocked: { boots: 'You can carry only one of the boots' } }))
		await wait()
		const sword = page.querySelector<HTMLElement>('[data-shop-wares] [data-ware="ironSword"]')!
		const knife = page.querySelector<HTMLElement>('[data-shop-wares] [data-ware="huntersKnife"]')!
		expect(sword.hasAttribute('data-affordable')).toBe(true)
		expect(knife.hasAttribute('data-affordable')).toBe(false)
		expect(knife.hasAttribute('data-blocked')).toBe(true)
		knife.click()
		await wait()
		expect(page.querySelector('[data-shop-buy]')!.textContent).toBe('Not enough gold')
		page.querySelector<HTMLElement>('[data-shop-wares] [data-ware="boots"]')!.click()
		await wait()
		expect(page.querySelector('[data-shop-buy]')!.textContent).toBe('You can carry only one of the boots')
	})

	it('offers to undo the latest purchase with its seconds, and asks the controller to', async () => {
		const [shop, setShop] = createSignal(shopOf({ undo: { id: 77, item: 'ironSword', name: 'Iron Sword', seconds: 7 } }))
		const { page, client } = show(shop)
		await wait()
		const button = page.querySelector<HTMLButtonElement>('[data-shop-undo]')!
		expect(button.textContent).toBe('Undo Iron Sword (7s)')
		button.click()
		expect(client.done.at(-1)).toEqual({ what: 'undoBuy', args: [77] })
		setShop(shopOf())
		await wait()
		expect(page.querySelector('[data-shop-undo]')).toBeNull()
	})

	it('puts typing into the search, leaves the keys that open and close it alone, and Escape empties then closes', async () => {
		const { page, client } = show(() => shopOf())
		await wait()
		const input = search(page)
		expect(document.activeElement).not.toBe(input)
		document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', code: 'KeyK', bubbles: true, cancelable: true }))
		expect(document.activeElement).toBe(input)
		// Escape with words typed empties them (the field's own), with none closes the window
		type(input, 'kni')
		await wait()
		input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }))
		await wait()
		expect(input.value).toBe('')
		expect(client.done.some((call) => call.what === 'toggleShop')).toBe(false)
		input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }))
		await wait()
		expect(client.done.at(-1)).toEqual({ what: 'toggleShop', args: [] })
		// held with Ctrl, a key is not typing
		input.blur()
		document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', code: 'KeyK', ctrlKey: true, bubbles: true, cancelable: true }))
		expect(document.activeElement).not.toBe(input)
	})

	it('can be told to recommend nothing, offer no filters and leave typing alone', async () => {
		const client = testHudClient({
			session: { registry } as never,
			layout: { get: () => ({ dx: 0, dy: 0 }), set: () => {}, keep: () => {} } as never,
			view: { hud: { shop: { recommend: false, filters: false, typeToSearch: false } } }
		})
		const page = document.createElement('div')
		document.body.append(page)
		undo.push(render(() => <ShopWindow client={client} shop={shopOf()} />, page))
		await wait()
		expect(page.querySelector('[data-shop-recommended]')).toBeNull()
		expect(page.querySelector('[data-shop-filters]')).toBeNull()
		document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', code: 'KeyK', bubbles: true, cancelable: true }))
		expect(document.activeElement).not.toBe(search(page))
	})
})
