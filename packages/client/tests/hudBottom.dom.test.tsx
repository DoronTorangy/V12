/**
 * The HUD parts that had no test of their own, drawn on a `testHudClient` (C14's fake) in jsdom: the allies a player
 * gives to, the chat's lines and its input, the control groups, the hero's panel, the end of a game, and the banner of
 * a game paused
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createSignal } from 'solid-js'
import { render } from 'solid-js/web'
import { testHudClient, type TestHudClient } from '#client/api/testing'
import type { HeroPanelInfo, AbilitySlot, ItemSlot, ResourceInfo } from '#client/client/ui'
import { Allies } from '#client/ui/hud/Allies.tsx'
import { Chat } from '#client/ui/hud/Chat.tsx'
import { Groups } from '#client/ui/hud/Groups.tsx'
import { HeroPanel } from '#client/ui/hud/HeroPanel.tsx'
import { SelectionPanel } from '#client/ui/hud/SelectionPanel.tsx'
import { Bar } from '#client/ui/hud/pieces/Bar.tsx'
import { glyphOf } from '#client/ui/hud/pieces/glyphs.tsx'
import { defaultCallings } from '@v12-engine/engine'
import type { SelectionItem } from '#client/client/ui'
import { Outcome, OutcomeScreen } from '#client/ui/hud/Outcome.tsx'
import { PausedBanner } from '#client/ui/hud/Paused.tsx'

const wait = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms))

let undo: (() => void)[] = []
afterEach(() => {
	for (const each of undo) each()
	undo = []
	document.body.replaceChildren()
	vi.restoreAllMocks()
})

function show(component: () => unknown): HTMLElement {
	const page = document.createElement('div')
	document.body.append(page)
	undo.push(render(component as never, page))
	return page
}

const resources = (amounts: [string, number][], allies: ResourceInfo['allies']): ResourceInfo => ({
	amounts: amounts.map(([id, amount]) => ({ id, name: id[0]!.toUpperCase() + id.slice(1), amount })),
	upkept: [],
	supply: false,
	supplyUsed: 0,
	supplyCap: 0,
	supplies: [],
	upkeep: { tier: 0, name: '', income: 1 },
	allies
})

const buttons = (page: HTMLElement) => [...page.querySelectorAll<HTMLButtonElement>('button')]

describe('Allies', () => {
	it('draws nothing without an ally, and a button once there is one', async () => {
		const client = testHudClient()
		const page = show(() => <Allies client={client} />)
		await wait()
		expect(page.querySelector('button')).toBeNull()
		client.ui.setResources(resources([['gold', 300]], [{ id: 2, name: 'Ada', color: 'red', control: false, vision: true, team: true }]))
		await wait()
		expect(buttons(page)).toHaveLength(1)
		expect(page.querySelector('section')).toBeNull()
	})

	it('opens the list on a press: what is shared with each ally, a row for each resource with the amount typed, and a click gives', async () => {
		const client = testHudClient()
		client.ui.setResources(
			resources(
				[
					['gold', 300],
					['wood', 50]
				],
				[
					{ id: 2, name: 'Ada', color: 'red', control: false, vision: true, team: true },
					{ id: 3, name: 'Bo', color: 'blue', control: false, vision: true, team: true }
				]
			)
		)
		const page = show(() => <Allies client={client} />)
		await wait()
		buttons(page)[0]!.click()
		await wait()
		// the kit's popover, over everything (RV65): in the page's body, not the part's element
		const list = document.querySelector('section[aria-label="Allies"]')!
		expect(list.textContent).toContain('Ada')
		expect(list.textContent).toContain('Bo')
		const give = [...list.querySelectorAll<HTMLButtonElement>('button')].filter((button) => button.textContent === 'Give')
		// two allies, two resources: a Give each, of the amount typed (100 to begin with)
		expect(give).toHaveLength(4)
		// gold 300 gives 100; wood 50 does not
		expect(give.map((button) => button.disabled)).toEqual([false, true, false, true])
		expect(give[0]!.dataset.tip).toBe('Give Ada 100 gold')
		give[0]!.click()
		expect(client.done).toEqual([{ what: 'give', args: [2, 'gold', 100] }])
		// another amount (the arrow steps it as typing would set it): what is given
		const amount = list.querySelector<HTMLInputElement>('input[aria-label="How much gold to give Ada"]')!
		amount.focus()
		amount.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }))
		await wait()
		expect(give[0]!.dataset.tip).toBe('Give Ada 150 gold')
		give[0]!.click()
		expect(client.done.at(-1)).toEqual({ what: 'give', args: [2, 'gold', 150] })
		// control shared with a click; the team's sight is shared already, and cannot be taken back
		const boxes = [...list.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')]
		expect(boxes).toHaveLength(4)
		expect(boxes.map((box) => [box.checked, box.disabled])).toEqual([
			[false, false],
			[true, true],
			[false, false],
			[true, true]
		])
		boxes[0]!.click()
		await wait()
		expect(client.done.at(-1)).toEqual({ what: 'share', args: [2, { control: true }] })
		// a press on the button again closes it
		buttons(page)[0]!.click()
		await wait()
		expect(document.querySelector('section[aria-label="Allies"]')).toBeNull()
		// and Escape, as the kit's popover has it
		buttons(page)[0]!.click()
		await wait()
		expect(document.querySelector('section[aria-label="Allies"]')).not.toBeNull()
		document.querySelector<HTMLElement>('section[aria-label="Allies"]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
		await wait()
		expect(document.querySelector('section[aria-label="Allies"]')).toBeNull()
	})
})

describe('Chat', () => {
	const mount = (client: TestHudClient) => show(() => <Chat client={client} />)

	it('draws the lines said, with [All] before what was said to everyone, and a line with a place looks there on a click', async () => {
		const lookAt = vi.fn()
		const client = testHudClient({ camera: { lookAt, focus: { x: 0, z: 0 } } })
		const page = mount(client)
		client.ui.pushChat({ name: 'Ada', color: 'red', text: 'hold the gate', to: 'allies' })
		client.ui.pushChat({ name: 'Bo', color: 'blue', text: 'gg', to: 'all' })
		client.ui.pushChat({ name: 'Ada', color: 'red', text: 'attack here', to: 'allies', at: { x: 12, z: 34 } })
		await wait()
		const lines = [...page.querySelectorAll('p, [data-chat-at]')].map((line) => line.textContent)
		expect(lines).toEqual(['Ada: hold the gate', '[All] Bo: gg', 'Ada: attack here'])
		page.querySelector<HTMLElement>('[data-chat-at]')!.click()
		expect(lookAt).toHaveBeenCalledWith({ x: 12, z: 34 })
	})

	it('opens the line to type in with the chat, Tab switches between the allies and everyone, Enter sends it and closes', async () => {
		const client = testHudClient()
		const page = mount(client)
		expect(page.querySelector('input')).toBeNull()
		client.ui.setChatOpen('allies')
		await wait()
		expect(page.textContent).toContain('To allies:')
		const input = page.querySelector<HTMLInputElement>('input')!
		const key = (key: string) => input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
		key('Tab')
		await wait()
		expect(client.ui.chatOpen()).toBe('all')
		expect(page.textContent).toContain('To all:')
		const typing = page.querySelector<HTMLInputElement>('input')!
		typing.value = '  well played  '
		typing.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
		await wait()
		expect(client.done).toEqual([{ what: 'chat', args: ['well played', 'all'] }])
		expect(client.ui.chatOpen()).toBeNull()
		expect(page.querySelector('input')).toBeNull()
	})

	it('sends nothing for a blank line, and Escape closes it without sending; the keys typed here never reach the game', async () => {
		const client = testHudClient()
		const page = mount(client)
		const outside = vi.fn()
		window.addEventListener('keydown', outside)
		undo.push(() => window.removeEventListener('keydown', outside))
		client.ui.setChatOpen('all')
		await wait()
		const input = page.querySelector<HTMLInputElement>('input')!
		input.value = '   '
		input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
		await wait()
		expect(client.done).toEqual([])
		expect(client.ui.chatOpen()).toBeNull()
		client.ui.setChatOpen('all')
		await wait()
		page.querySelector<HTMLInputElement>('input')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
		await wait()
		expect(client.ui.chatOpen()).toBeNull()
		expect(outside).not.toHaveBeenCalled()
	})

	it('keeps what was typed when the line loses the focus, there again as it opens; Escape and Enter let it go (RV29)', async () => {
		const client = testHudClient()
		const page = mount(client)
		client.ui.setChatOpen('allies')
		await wait()
		const input = () => page.querySelector<HTMLInputElement>('input')!
		input().value = 'build towers'
		input().dispatchEvent(new InputEvent('input', { bubbles: true }))
		// a click on the map takes the focus: the line closes, and what was typed is kept
		input().dispatchEvent(new FocusEvent('blur'))
		await wait()
		expect(client.ui.chatOpen()).toBeNull()
		client.ui.setChatOpen('allies')
		await wait()
		expect(input().value).toBe('build towers')
		input().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
		await wait()
		client.ui.setChatOpen('allies')
		await wait()
		expect(input().value).toBe('')
		input().value = 'gg'
		input().dispatchEvent(new InputEvent('input', { bubbles: true }))
		input().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
		await wait()
		client.ui.setChatOpen('all')
		await wait()
		expect(input().value).toBe('')
		expect(client.done).toEqual([{ what: 'chat', args: ['gg', 'allies'] }])
	})
})

describe('PausedBanner', () => {
	it('counts the time left down while the game is paused, with no timer for the rest of the game (RV29)', async () => {
		const timers = vi.spyOn(globalThis, 'setInterval')
		const [paused, setPaused] = createSignal<{ player?: number; name?: string; until?: number } | null>(null)
		const client = testHudClient({ endings: { paused, resume: () => undefined } as never, session: { playerId: 1 } as never })
		const page = show(() => <PausedBanner client={client} />)
		await wait()
		expect(timers).not.toHaveBeenCalled()
		setPaused({ player: 2, name: 'Bo', until: Date.now() + 9_500 })
		await wait()
		expect(timers).toHaveBeenCalledTimes(1)
		expect(page.textContent).toContain('Bo paused the game')
		expect(page.textContent).toContain('goes on in 10 s')
		const cleared = vi.spyOn(globalThis, 'clearInterval')
		setPaused(null)
		await wait()
		expect(cleared).toHaveBeenCalled()
		expect(page.querySelector('[data-paused]')).toBeNull()
	})
})

describe('Groups', () => {
	const group = (number: number, active = false) => ({ number, count: 3, name: 'Footman', members: '3 Footman', active })

	it('draws nothing until there is a group or a selection, then a slot for each of the ten numbers', async () => {
		const client = testHudClient()
		const page = show(() => <Groups client={client} />)
		await wait()
		expect(page.querySelector('[aria-label="Control groups"]')).toBeNull()
		client.ui.setGroups([group(2)])
		await wait()
		expect(buttons(page).map((button) => button.textContent!.trim())).toEqual(['1', '23', '3', '4', '5', '6', '7', '8', '9', '0'])
	})

	it('assigns on an empty slot, recalls (with shift to add) on a group, forgets on a right click', async () => {
		const client = testHudClient()
		client.ui.setGroups([group(2)])
		const page = show(() => <Groups client={client} />)
		await wait()
		const slots = buttons(page)
		slots[0]!.click()
		slots[1]!.click()
		slots[1]!.dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }))
		slots[1]!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))
		expect(client.done).toEqual([
			{ what: 'assignGroup', args: [1] },
			{ what: 'recallGroup', args: [2, false] },
			{ what: 'recallGroup', args: [2, true] },
			{ what: 'deleteGroup', args: [2] }
		])
	})

	it('moves a group dragged onto another slot, and does nothing for a drop of nothing', async () => {
		const client = testHudClient()
		client.ui.setGroups([group(2), group(5)])
		const page = show(() => <Groups client={client} />)
		await wait()
		const slots = buttons(page)
		const event = (type: string) => Object.assign(new Event(type, { bubbles: true, cancelable: true }), { dataTransfer: { setData() {} } })
		slots[1]!.dispatchEvent(event('dragstart'))
		slots[2]!.dispatchEvent(event('dragover'))
		slots[2]!.dispatchEvent(event('drop'))
		// dropped again with nothing dragged
		slots[4]!.dispatchEvent(event('drop'))
		expect(client.done).toEqual([{ what: 'moveGroup', args: [2, 3] }])
	})
})

const ability = (id: string, extra: Partial<AbilitySlot> = {}): AbilitySlot => ({
	id,
	caster: 1,
	name: id.toUpperCase(),
	key: 'Q',
	learnKey: 'Ctrl+Q',
	level: 1,
	maxLevel: 3,
	cooldown: 0,
	seconds: 0,
	passive: false,
	disabled: false,
	learnable: false,
	aiming: false,
	...extra
})

const item = (extra: Partial<ItemSlot> = {}): ItemSlot => ({
	id: 90,
	item: 'potion',
	name: 'Potion',
	charges: 2,
	cooldown: 0,
	usable: true,
	seconds: 0,
	sells: 10,
	...extra
})

const hero = (extra: Partial<HeroPanelInfo> = {}): HeroPanelInfo => ({
	id: 7,
	typeId: 'paladin',
	name: 'Aldric',
	typeName: 'Paladin',
	color: 'gold',
	level: 4,
	xp: 0.5,
	points: 0,
	health: 400,
	maxHealth: 800,
	shield: 0,
	mana: 30,
	maxMana: 90,
	stats: [],
	regen: {},
	buffs: [],
	innate: [],
	abilities: [ability('smite'), ability('heal', { key: 'W' })],
	spells: [],
	items: [item(), null, null, null, null, null],
	money: { id: 'gold', name: 'Gold', amount: 275 },
	shop: false,
	activity: '',
	...extra
})

describe('HeroPanel', () => {
	it('names the hero and its level, shows health and mana as numbers, and the gold it carries', async () => {
		const client = testHudClient()
		const page = show(() => <HeroPanel client={client} hero={hero()} />)
		await wait()
		const section = page.querySelector('section[data-hero-panel]')!
		expect(section.getAttribute('aria-label')).toBe('Aldric, level 4')
		expect(section.textContent).toContain('Paladin')
		expect(section.textContent).toContain('400 / 800')
		expect(section.textContent).toContain('30 / 90')
		expect(section.querySelector('[data-inventory]')!.textContent).toContain('275')
	})

	it('shows the hero’s callings, strongest first, each with its strength in pips and its name in its tooltip', async () => {
		const client = testHudClient()
		const callings = [
			{ id: 'vanguard', name: 'Vanguard', description: 'Starts fights', icon: 'vanguard', color: '#c9a66b', strength: 3 },
			{ id: 'siege', name: 'Siege', strength: 1 }
		]
		const page = show(() => <HeroPanel client={client} hero={hero({ callings })} />)
		await wait()
		const shown = [...page.querySelectorAll<HTMLElement>('[data-calling]')]
		expect(shown.map((each) => [each.dataset.calling, each.dataset.strength])).toEqual([
			['vanguard', '3'],
			['siege', '1']
		])
		expect(shown[0].dataset.tip).toBe('Vanguard 3: Starts fights')
		// a glyph for the engine's, the first letter for one with no picture; three pips, lit as far as the strength goes
		expect(shown[0].querySelector('svg')).not.toBeNull()
		expect(shown[1].textContent).toContain('S')
		// every one of the engine's callings has a glyph of its own
		for (const calling of defaultCallings()) expect(glyphOf(calling.icon), calling.id).toBeDefined()
		const lit = (each: HTMLElement) => [...each.querySelectorAll<HTMLElement>('i')].filter((pip) => pip.style.opacity === '1').length
		expect(shown.map(lit)).toEqual([3, 1])
		// a hero with none shows none
		const bare = show(() => <HeroPanel client={client} hero={hero()} />)
		await wait()
		expect(bare.querySelector('[data-callings]')).toBeNull()
	})

	it('has a press on an ability or an item, and a right-click on an item, reach the controller', async () => {
		const client = testHudClient()
		const page = show(() => <HeroPanel client={client} hero={hero()} />)
		await wait()
		const slots = buttons(page.querySelector('section')!)
		const named = (name: string) => slots.find((button) => button.getAttribute('aria-label')?.includes(name) || button.textContent?.includes(name))
		named('SMITE')!.click()
		expect(client.done.at(-1)).toEqual({ what: 'press', args: ['ability:smite', false] })
		const inventory = page.querySelector('[data-inventory]')!
		const potion = buttons(inventory as HTMLElement).find((button) => button.getAttribute('aria-label')?.includes('Potion'))!
		potion.click()
		expect(client.done.at(-1)).toEqual({ what: 'useItem', args: [90, false] })
		potion.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))
		expect(client.done.at(-1)).toEqual({ what: 'startDrop', args: [90] })
	})

	it('says whether a shop is near, and opens it on a press only then in words', async () => {
		const client = testHudClient()
		const page = show(() => <HeroPanel client={client} hero={hero({ shop: true })} />)
		await wait()
		const shop = buttons(page.querySelector('[data-inventory]') as HTMLElement)[0]!
		expect(shop.dataset.tip).toBe('Open the shop')
		shop.click()
		expect(client.done.at(-1)).toEqual({ what: 'toggleShop', args: [] })
		const far = testHudClient()
		const other = show(() => <HeroPanel client={far} hero={hero({ shop: false })} />)
		await wait()
		expect(buttons(other.querySelector('[data-inventory]') as HTMLElement)[0]!.dataset.tip).toContain('No shop close enough')
	})

	it('marks a hero in a form with what it is as itself, the form’s name and abilities shown', async () => {
		const client = testHudClient()
		const page = show(() => (
			<HeroPanel
				client={client}
				hero={hero({
					typeId: 'bear',
					typeName: 'Bear',
					form: { from: 'paladin', fromName: 'Paladin' },
					abilities: [ability('maul'), ability('roar', { key: 'W' })]
				})}
			/>
		))
		await wait()
		const mark = page.querySelector<HTMLElement>('[data-form]')!
		expect(mark.dataset.form).toBe('paladin')
		expect(mark.textContent).toContain('Paladin')
		expect(page.textContent).toContain('Bear')
		expect(buttons(page.querySelector('section')!).some((button) => button.getAttribute('aria-label')?.includes('MAUL'))).toBe(true)
		const itself = show(() => <HeroPanel client={client} hero={hero()} />)
		await wait()
		expect(itself.querySelector('[data-form]')).toBeNull()
	})

	it('lists what the hero summoned with the time they have left, and a click selects one', async () => {
		const client = testHudClient()
		const summons = [
			{ id: 31, typeId: 'voidling', name: 'Voidling', seconds: 6, left: 0.75 },
			{ id: 32, typeId: 'voidling', name: 'Voidling', seconds: 6, left: 0.75 }
		]
		const page = show(() => <HeroPanel client={client} hero={hero({ summons })} />)
		await wait()
		const row = page.querySelector<HTMLElement>('[data-summons]')!
		expect(row.querySelectorAll('[data-slot="Voidling"]')).toHaveLength(2)
		expect(row.textContent).toContain('6')
		buttons(row)[1]!.click()
		expect(client.done.at(-1)).toEqual({ what: 'select', args: [[32]] })
		const none = show(() => <HeroPanel client={client} hero={hero()} />)
		await wait()
		expect(none.querySelector('[data-summons]')).toBeNull()
	})

	it('lights an ability the moment its cooldown ends (the HUD event abilityReady) and then lets it go', async () => {
		vi.useFakeTimers()
		try {
			const client = testHudClient()
			const page = show(() => <HeroPanel client={client} hero={hero()} />)
			await vi.advanceTimersByTimeAsync(0)
			const lit = () => page.querySelectorAll('[class*="shadow-[0_0_12px_3px"]').length
			expect(lit()).toBe(0)
			client.hud.emit?.('abilityReady', { ability: 'smite' } as never)
			await vi.advanceTimersByTimeAsync(10)
			expect(lit()).toBe(1)
			await vi.advanceTimersByTimeAsync(800)
			expect(lit()).toBe(0)
		} finally {
			vi.useRealTimers()
		}
	})

	it('hovering an ability tells the controller, and taking the panel away lets go of it', async () => {
		const client = testHudClient()
		const page = show(() => <HeroPanel client={client} hero={hero()} />)
		await wait()
		const smite = buttons(page.querySelector('section')!).find((button) => button.getAttribute('aria-label')?.includes('SMITE'))!
		smite.dispatchEvent(new MouseEvent('pointerenter', { bubbles: false }))
		smite.dispatchEvent(new MouseEvent('mouseenter', { bubbles: false }))
		expect(client.done.some((call) => call.what === 'hover' && call.args[0] === 'smite')).toBe(true)
		undo.pop()!()
		expect(client.controller.hovered).toBeUndefined()
	})
})

describe('the bars of the selection’s sheet (B54)', () => {
	it('are each tall enough for their words, health the tallest; the experience is a ring round the level', async () => {
		const client = testHudClient()
		const item = {
			id: 5,
			typeId: 'warden',
			name: 'Edrin Vale',
			color: 'blue',
			own: true,
			active: true,
			stats: [],
			health: 320,
			maxHealth: 320,
			mana: 180,
			maxMana: 180,
			pools: [{ id: 'fury', name: 'Fury', value: 3, max: 10 }],
			hero: { level: 1, xp: { have: 50, need: 200, progress: 0.25 } },
			lifetime: { left: 12, total: 30 }
		} as unknown as SelectionItem
		client.ui.setSelection([item])
		const page = show(() => <SelectionPanel client={client} />)
		await wait()
		const bars = [...page.querySelectorAll<HTMLElement>('[data-unit-sheet] [data-bar]')]
		expect(bars.map((bar) => bar.getAttribute('aria-label'))).toEqual(['Health', 'Mana', 'Fury', 'Lasts'])
		expect(bars.map((bar) => bar.dataset.bar)).toEqual(['xl', 'lg', 'lg', 'lg'])
		const level = page.querySelector<HTMLElement>('[data-level]')!
		expect(level.textContent).toBe('1')
		expect(level.dataset.tip).toContain('50 / 200 xp')
		expect(level.querySelector('[role="progressbar"]')!.getAttribute('aria-valuenow')).toBe('250')
	})

	it('its stats are icons with their number, its effects a row over the frame, its bag a place for each thing it can carry', async () => {
		const client = testHudClient()
		client.ui.setSelection([
			{
				id: 5,
				typeId: 'warden',
				name: 'Edrin Vale',
				color: 'blue',
				own: true,
				active: true,
				stats: [
					{ id: 'attackDamage', label: 'Attack', short: 'AD', value: '56', hint: 'What a blow deals' },
					{ id: 'zeal', label: 'Zeal', value: '3' }
				],
				health: 320,
				maxHealth: 320,
				buffs: [{ id: 'blessed', name: 'Blessed', harmful: false }],
				inventory: [null, { id: 9, item: 'horn', name: 'Horn', charges: 0, usable: true }, null, null, null, null],
				hero: { level: 1 }
			} as unknown as SelectionItem
		])
		const page = show(() => <SelectionPanel client={client} />)
		await wait()
		const [attack, zeal] = [...page.querySelectorAll('[data-stat]')]
		expect(attack!.querySelector('svg')).not.toBeNull()
		expect(attack!.textContent).toBe('56')
		expect(attack!.querySelector('dt')!.getAttribute('aria-label')).toBe('Attack')
		// (one with no picture says its name)
		expect(zeal!.textContent).toBe('Zeal3')
		expect(page.querySelector('[data-unit-sheet] > [data-buffs] [data-buff="blessed"]')).not.toBeNull()
		expect(page.querySelectorAll('[data-inventory] > *')).toHaveLength(6)
		expect([...page.querySelectorAll('[data-slot-empty]')].map((slot) => slot.textContent)).toEqual(['1', '3', '4', '5', '6'])
	})

	it('a game of pictures shows a type’s picture, and one without a picture live', async () => {
		const client = testHudClient()
		client.ui.setPortraits('picture')
		const unit = (icon?: string) =>
			({
				id: 5,
				typeId: 'warden',
				name: 'Edrin',
				color: 'blue',
				own: true,
				active: true,
				stats: [],
				health: 1,
				maxHealth: 1,
				icon
			}) as unknown as SelectionItem
		client.ui.setSelection([unit('warden.webp')])
		const page = show(() => <SelectionPanel client={client} />)
		await wait()
		expect(page.querySelector('[data-portrait-box] img')!.getAttribute('src')).toBe('warden.webp')
		expect(page.querySelector('canvas')).toBeNull()
		client.ui.setSelection([unit()])
		await vi.waitFor(() => expect(page.querySelector('canvas')).not.toBeNull())
	})

	it('a bar given words is never too slim for them; a slim bar keeps its size without', async () => {
		const page = show(() => (
			<>
				<Bar value={0.4} size='sm' label='4 / 10' name='a' />
				<Bar value={0.4} size='xs' trailing='+1' name='b' />
				<Bar value={0.4} size='xs' name='c' />
				<Bar value={0.4} size='lg' label='4 / 10' name='d' />
			</>
		))
		await wait()
		expect([...page.querySelectorAll<HTMLElement>('[data-bar]')].map((bar) => bar.dataset.bar)).toEqual(['md', 'md', 'xs', 'lg'])
	})
})

describe('the end of a game', () => {
	const session = (checkpoint?: { label: unknown; save: unknown }) =>
		({ can: { saves: checkpoint ? { checkpoint } : undefined }, registry: {}, playerId: 1 }) as never
	const state = { report: {}, players: new Map(), entities: { size: 0 } }

	it('says Victory or Defeat with the words of the game, and Play again restarts', async () => {
		const restart = vi.fn()
		const client = testHudClient({
			session: session(),
			state,
			view: {
				hud: { outcome: { victory: 'The horde is gone.', defeat: 'The keep fell.' } }
			}
		})
		const page = show(() => <OutcomeScreen client={client} outcome='victory' restart={restart} />)
		await wait()
		expect(page.querySelector('h1')!.textContent).toBe('Victory')
		expect(page.textContent).toContain('The horde is gone.')
		const again = buttons(page).find((button) => button.textContent === 'Play again')!
		again.click()
		expect(restart).toHaveBeenCalledWith()
		const lost = show(() => <OutcomeScreen client={client} outcome='defeat' restart={restart} />)
		await wait()
		expect(lost.querySelector('h1')!.textContent).toBe('Defeat')
		expect(lost.textContent).toContain('The keep fell.')
	})

	it('puts away on Keep watching, and says the failed objective as why a mission was lost', async () => {
		const client = testHudClient({ session: session(), state })
		client.ui.setObjectives([{ id: 'a', text: 'Hold the bridge', required: true, status: 'failed', reason: 'The bridge fell.' }])
		const page = show(() => <OutcomeScreen client={client} outcome='defeat' restart={() => {}} />)
		await wait()
		expect(page.textContent).toContain('The bridge fell.')
		buttons(page)
			.find((button) => button.textContent === 'Keep watching')!
			.click()
		await wait()
		expect(page.querySelector('[role="dialog"]')).toBeNull()
	})

	it('offers a retry from the last checkpoint after a defeat only, restarting from its save', async () => {
		const save = { tick: 5 }
		const restart = vi.fn()
		const client = testHudClient({ session: session({ label: { text: 'the bridge' }, save }), state })
		const lost = show(() => <OutcomeScreen client={client} outcome='defeat' restart={restart} />)
		const won = show(() => <OutcomeScreen client={client} outcome='victory' restart={restart} />)
		await wait()
		expect(buttons(won).map((button) => button.textContent)).toEqual(['Play again', 'Keep watching'])
		const retry = buttons(lost).find((button) => button.textContent!.startsWith('Retry from'))!
		retry.click()
		expect(restart).toHaveBeenCalledWith(save)
	})

	it('takes the game’s own buttons for this outcome only, and none of the client’s when the game turns them off', async () => {
		const ran = vi.fn()
		const client = testHudClient({
			session: session(),
			state,
			view: {
				hud: {
					outcome: {
						standard: false,
						buttons: [
							{ label: 'Next map', when: 'victory', run: ran },
							{ label: 'Menu', run: ran }
						]
					}
				}
			}
		})
		const won = show(() => <OutcomeScreen client={client} outcome='victory' restart={() => {}} />)
		const lost = show(() => <OutcomeScreen client={client} outcome='defeat' restart={() => {}} />)
		await wait()
		expect(buttons(won).map((button) => button.textContent)).toEqual(['Next map', 'Menu'])
		expect(buttons(lost).map((button) => button.textContent)).toEqual(['Menu'])
		buttons(won)[0]!.click()
		expect(ran).toHaveBeenCalledWith(client)
	})

	it('Outcome draws nothing while the game plays, the screen once it ends, or the game’s own element', async () => {
		const client = testHudClient({ session: session(), state })
		const page = show(() => <Outcome client={client} restart={() => {}} />)
		await wait()
		expect(page.querySelector('h1')).toBeNull()
		client.ui.setOutcome('defeat')
		await wait()
		expect(page.querySelector('h1')!.textContent).toBe('Defeat')
		const mount = vi.fn((element: HTMLElement) => {
			element.textContent = 'mine'
			return () => {}
		})
		const own = testHudClient({
			session: session(),
			state,
			view: {
				hud: { outcome: { mount } }
			}
		})
		const mine = show(() => <Outcome client={own} restart={() => {}} />)
		own.ui.setOutcome('victory')
		await wait()
		expect(mine.querySelector('[data-outcome="victory"]')!.textContent).toBe('mine')
		expect(mount).toHaveBeenCalledWith(expect.any(HTMLElement), own, 'victory')
	})
})
