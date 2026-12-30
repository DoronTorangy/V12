/**
 * The command card's tooltips, as the pointer brings them up: the name, what it costs (the game's resources in its
 * order, with supply), its mana, its words, why it cannot be pressed, whether it is used on its own, and a passive's mark
 */
import { afterEach, describe, expect, it } from 'vitest'
import { render } from 'solid-js/web'
import { testHudClient } from '#client/api/testing'
import type { CommandButton } from '#client/client/ui'
import { CommandCard } from '#client/ui/hud/CommandCard.tsx'
import { glyphOf, registerGlyph } from '#client/ui/hud/pieces/index'
import { createOverlays, OverlayRoot } from '#client/ui/kit/index'

const wait = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms))
async function until<T>(found: () => T | null | undefined | false): Promise<T> {
	const end = Date.now() + 1500
	for (;;) {
		const value = found()
		if (value) return value
		if (Date.now() > end) throw new Error('waited too long')
		await wait(5)
	}
}

let undo: (() => void)[] = []
afterEach(() => {
	for (const each of undo) each()
	undo = []
	document.body.replaceChildren()
})

const button = (slot: number, extra: Partial<CommandButton> = {}): CommandButton => ({
	id: `b${slot}`,
	label: `Button ${slot}`,
	hotkey: '',
	slot,
	...extra
})

function card(commands: CommandButton[]) {
	const client = testHudClient()
	client.ui.setResources({
		amounts: [
			{ id: 'gold', name: 'Gold', amount: 500 },
			{ id: 'wood', name: 'Wood', amount: 200 }
		],
		upkept: [],
		supply: true,
		supplyUsed: 0,
		supplyCap: 10,
		supplies: [],
		upkeep: { tier: 0, name: '', income: 1 }
	})
	client.ui.setCommands(commands)
	const page = document.createElement('div')
	document.body.append(page)
	undo.push(
		render(
			() => (
				<>
					<OverlayRoot overlays={createOverlays()} />
					<CommandCard client={client} />
				</>
			),
			page
		)
	)
	return { client, page }
}

/** What the tooltip of the nth button of the card says once the pointer rests on it */
async function tipOf(page: HTMLElement, index: number): Promise<string> {
	const target = page.querySelectorAll<HTMLElement>('section[aria-label="Commands"] button')[index]!
	target.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }))
	const tip = await until(() => document.querySelector<HTMLElement>('[role="tooltip"]'))
	await wait(20)
	const words = tip.textContent!.replace(/\s+/g, ' ').trim()
	target.dispatchEvent(new PointerEvent('pointerout', { bubbles: true }))
	await until(() => !document.querySelector('[role="tooltip"]'))
	return words
}

describe("the command card's tips", () => {
	it('is a grid of the size the game gives, with a button at its slot and the rest left empty', async () => {
		const { client, page } = card([button(0), button(5)])
		const section = page.querySelector('section[aria-label="Commands"]')!
		expect(section.getAttribute('data-card-size')).toBe('4x3')
		expect(section.querySelectorAll('button')).toHaveLength(2)
		// (its slots: the ornaments on its corners are not)
		const slots = () => [...section.children].filter((child) => !child.classList.contains('vg-corner'))
		expect(slots()).toHaveLength(12)
		client.ui.setCardSize({ columns: 2, rows: 2 })
		await wait()
		expect(section.getAttribute('data-card-size')).toBe('2x2')
		expect(slots()).toHaveLength(4)
	})

	it('names a button and gives its cost in the order of the game’s resources, its supply, its mana and its words', async () => {
		const { page } = card([
			button(0, { label: 'Footman', cost: { wood: 20, gold: 135 }, supply: 2, description: 'Holds the line' }),
			button(1, { label: 'Blink', mana: 40 })
		])
		// (gold before wood: the game’s order, not the cost's)
		expect(await tipOf(page, 0)).toBe('Footman135202Holds the line')
		expect(await tipOf(page, 1)).toBe('Blink40 mana')
	})

	it('shows a cost by the picture the game put under the resource’s name, as the purse does', async () => {
		const before = glyphOf('gold')!
		undo.push(() => registerGlyph('gold', before))
		registerGlyph('gold', () => Object.assign(new Image(), { className: 'painted-gold' }))
		const { page } = card([button(0, { label: 'Footman', cost: { gold: 135 }, supply: 2 })])
		page.querySelector('section button')!.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }))
		const facts = await until(() => document.querySelector('[role="tooltip"] [data-tip-facts]'))
		expect(facts.querySelectorAll('.painted-gold')).toHaveLength(1)
		expect(facts.querySelector('[data-tip-fact="supply"] svg')).toBeTruthy()
	})

	it('keeps its words when the button goes while the tooltip is up, as when another unit is selected', async () => {
		const { client, page } = card([button(0, { label: 'Footman', cost: { gold: 135 } })])
		page.querySelector('section button')!.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }))
		const tip = await until(() => document.querySelector<HTMLElement>('[role="tooltip"]'))
		await wait(20)
		expect(() => client.ui.setCommands([])).not.toThrow()
		expect(tip.textContent).toContain('Footman')
	})

	it('says whether a button is used on its own, and that a passive is always active', async () => {
		const { page } = card([
			button(0, { label: 'Heal', autocast: false }),
			button(1, { label: 'Pierce', autocast: true }),
			button(2, { label: 'Aura', passive: true })
		])
		expect(await tipOf(page, 0)).toContain('Right-click to have it used automatically')
		expect(await tipOf(page, 1)).toContain('Used automatically. Right-click to switch that off')
		expect(await tipOf(page, 2)).toContain('Always active')
		expect(await tipOf(page, 0)).not.toContain('Always active')
	})

	it('presses with shift for the queue, and a right-click toggles the automatic use', async () => {
		const { client, page } = card([button(0, { id: 'train', autocast: false })])
		const target = page.querySelector<HTMLElement>('section button')!
		target.click()
		target.dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }))
		target.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))
		expect(client.done).toEqual([
			{ what: 'press', args: ['train', false] },
			{ what: 'press', args: ['train', true] },
			{ what: 'toggleAutocast', args: ['train'] }
		])
	})

	it('says why a train, build or hire button cannot be pressed, once, under its words (RV89)', async () => {
		const { page } = card([
			button(0, { label: 'Knight', description: 'Train a Knight', refusal: 'Needs a Castle', disabled: true }),
			// a refusal that is the description already is not said twice
			button(1, { label: 'Hero', description: 'You have this hero already', refusal: 'You have this hero already', disabled: true }),
			button(2, { label: 'Footman', description: 'Train a Footman' })
		])
		await wait()
		expect(await tipOf(page, 0)).toBe('KnightTrain a KnightNeeds a Castle')
		expect(await tipOf(page, 1)).toBe('HeroYou have this hero already')
		expect(await tipOf(page, 2)).toBe('FootmanTrain a Footman')
	})
})
