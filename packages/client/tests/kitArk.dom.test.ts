/**
 * The kit's parts that are Ark's (S44): a dialog, a menu, a popover, a toast, a switch... behave as Ark has them, look
 * as the theme says, take what the kit's took before, and go in the element of the game they are of
 */
import { afterEach, describe, expect, it } from 'vitest'
import {
	Checkbox,
	ColorField,
	createOverlays,
	Dialog,
	MenuButton,
	evaluateNumber,
	NumberField,
	OverlayRoot,
	Popover,
	render,
	Select,
	Slider,
	Tabs,
	Toggle
} from '#client/ui/kit/index'

const wait = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms))

/** Waits until `found` gives something, a second at most */
async function until<T>(found: () => T | null | undefined | false): Promise<T> {
	const end = Date.now() + 1000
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

/** An element on the page, as a game's is */
function place(): HTMLElement {
	const element = document.createElement('div')
	document.body.append(element)
	return element
}

describe('a dialog', () => {
	it('asked from code is in the element of its game, named by its title, and answers with the button pressed', async () => {
		const game = place()
		const overlays = createOverlays()
		undo.push(render(game, OverlayRoot, { overlays, mount: game }))
		const answer = overlays.confirm({ title: 'Leave the game?', message: 'Your army will be lost.', yes: 'Leave', danger: true })
		const dialog = await until(() => game.querySelector<HTMLElement>('[role="dialog"]'))
		expect(dialog.getAttribute('aria-modal')).toBe('true')
		// named and described for a screen reader by what it shows
		expect(document.getElementById(dialog.getAttribute('aria-labelledby')!)?.textContent).toBe('Leave the game?')
		expect(document.getElementById(dialog.getAttribute('aria-describedby')!)?.textContent).toBe('Your army will be lost.')
		// the look is the kit's, by classes
		expect(dialog.className).toContain('panel')
		const leave = [...dialog.querySelectorAll('button')].find((button) => button.textContent === 'Leave')!
		leave.click()
		expect(await answer).toBe(true)
		await until(() => !game.querySelector('[role="dialog"]'))
	})

	it('closes on Escape, and says so', async () => {
		const page = place()
		let closed = 0
		undo.push(
			render(page, Dialog, {
				open: true,
				title: 'Save the game',
				mount: page,
				onClose: () => closed++,
				// everything Ark's dialog takes goes through to it
				role: 'alertdialog' as const
			})
		)
		const dialog = await until(() => page.querySelector<HTMLElement>('[role="alertdialog"]'))
		dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
		await until(() => closed === 1)
	})
})

describe('a menu', () => {
	it('opened from code is in the element of its game, one at a time, and a line picked runs and closes it', async () => {
		const game = place()
		const overlays = createOverlays()
		undo.push(render(game, OverlayRoot, { overlays, mount: game }))
		const ran: string[] = []
		overlays.openMenu({ x: 40, y: 60 }, [{ label: 'First' }])
		overlays.openMenu({ x: 40, y: 60 }, [
			{ label: 'Rename', key: 'F2', run: () => ran.push('rename') },
			{ label: 'Delete', danger: true, separator: true, disabled: true, run: () => ran.push('delete') }
		])
		const menu = await until(() => {
			const open = game.querySelectorAll<HTMLElement>('[role="menu"]')
			return open.length === 1 && open[0].textContent?.includes('Rename') ? open[0] : null
		})
		const items = [...menu.querySelectorAll<HTMLElement>('[role="menuitem"]')]
		expect(items.map((item) => item.textContent)).toEqual(['RenameF2', 'Delete'])
		expect(menu.querySelectorAll('[role="separator"]')).toHaveLength(1)
		// what cannot be picked says so, to the eye (the kit's class for Ark's attribute) and to a screen reader
		expect(items[1].getAttribute('aria-disabled')).toBe('true')
		expect(items[1].className).toContain('text-danger')
		// as a pointer does: over the line, which lights it, then the press
		items[0].dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse' }))
		await until(() => items[0].hasAttribute('data-highlighted'))
		items[0].click()
		await until(() => ran.length === 1 && !overlays.menu())
		expect(ran).toEqual(['rename'])
		await until(() => !game.querySelector('[role="menu"]'))
	})

	it('under a button asks for its lines as it opens, and says it is a menu', async () => {
		const page = place()
		let asked = 0
		undo.push(
			render(page, MenuButton, {
				items: () => (asked++, [{ label: 'Rename' }]),
				variant: 'primary' as const,
				children: 'File'
			})
		)
		const button = page.querySelector('button')!
		expect(button.getAttribute('aria-haspopup')).toBe('menu')
		expect(button.className).toContain('text-accent')
		expect(asked).toBe(0)
		button.click()
		await until(() => document.querySelector('[role="menu"]'))
		expect(asked).toBe(1)
		expect(button.getAttribute('aria-expanded')).toBe('true')
	})
})

describe('a popover', () => {
	it('opens by what is pressed, by itself or as it is told, and says which', async () => {
		const page = place()
		const said: boolean[] = []
		const trigger = document.createElement('button')
		trigger.textContent = 'Settings'
		undo.push(render(page, Popover, { trigger, children: 'What is in it', onOpen: (open: boolean) => said.push(open), class: 'w-56' }))
		expect(document.querySelector('[role="dialog"]')).toBeNull()
		trigger.click()
		const box = await until(() => document.querySelector<HTMLElement>('[role="dialog"]'))
		expect(box.textContent).toBe('What is in it')
		expect(box.className).toContain('w-56')
		expect(said).toEqual([true])
		trigger.click()
		await until(() => said.length === 2)
		expect(said).toEqual([true, false])
	})
})

describe('a toast', () => {
	it('is in the element of its game, at its corner, said to a screen reader, with what it offers to do', async () => {
		const game = place()
		const overlays = createOverlays()
		undo.push(render(game, OverlayRoot, { overlays, mount: game }))
		let looked = 0
		const close = overlays.toast('Hero revived', { tone: 'success', seconds: Infinity, action: { label: 'Look', run: () => looked++ } })
		overlays.toast('Gold mine collapsed', { tone: 'danger' })
		expect(overlays.toasts().map((toast) => [toast.message, toast.tone])).toEqual([
			['Gold mine collapsed', 'danger'],
			['Hero revived', 'success']
		])
		const shown = await until(() => {
			const all = game.querySelectorAll<HTMLElement>('[data-scope="toast"][data-part="root"]')
			return all.length === 2 ? [...all] : null
		})
		// Ark fixes them to the page: in a game's element they are put at its corner, by a class
		expect(game.querySelector('[data-scope="toast"][data-part="group"]')!.className).toContain('absolute!')
		const revived = shown.find((toast) => toast.textContent?.includes('Hero revived'))!
		expect(revived.getAttribute('role')).toBe('status')
		expect(revived.className).toContain('border-s-success')
		revived.querySelector('button')!.click()
		expect(looked).toBe(1)
		// what `toast` gives back takes it away before its time
		close()
		expect(overlays.toasts().map((toast) => toast.message)).toEqual(['Gold mine collapsed'])
		overlays.clear()
		expect(overlays.toasts()).toEqual([])
	})
})

describe('the fields', () => {
	it('a switch is one to a screen reader, named by its label, and says what it is switched to', async () => {
		const page = place()
		const said: boolean[] = []
		undo.push(render(page, Toggle, { on: false, onValue: (on: boolean) => said.push(on), label: 'Blood', class: 'w-12' }))
		const input = page.querySelector<HTMLInputElement>('input[type="checkbox"]')!
		expect(input.getAttribute('aria-label')).toBe('Blood')
		expect(page.querySelector('[data-part="control"]')!.className).toContain('w-12')
		input.click()
		await until(() => said.length === 1)
		expect(said).toEqual([true])
	})

	it.each([
		['switch', Toggle, { on: false }],
		['box', Checkbox, { checked: false }]
	] as const)('a %s whose value does not change yet asks again at every click, none lost', async (_name, Field, value) => {
		const page = place()
		const said: boolean[] = []
		undo.push(render(page, Field as typeof Toggle, { ...value, onValue: (on: boolean) => said.push(on) } as Parameters<typeof Toggle>[0]))
		const input = page.querySelector<HTMLInputElement>('input[type="checkbox"]')!
		input.click()
		await until(() => said.length === 1)
		expect(input.checked).toBe(false)
		input.click()
		await until(() => said.length === 2)
		expect(said).toEqual([true, true])
	})

	it('a slider is moved by the arrows, within its ends, and says where it stands', async () => {
		const page = place()
		const said: number[] = []
		undo.push(
			render(page, Slider, {
				value: 60,
				min: 0,
				max: 100,
				step: 5,
				onValue: (value: number) => said.push(value),
				show: (value: number) => `${value}%`
			})
		)
		const thumb = await until(() => page.querySelector<HTMLElement>('[role="slider"]'))
		expect([thumb.getAttribute('aria-valuemin'), thumb.getAttribute('aria-valuenow'), thumb.getAttribute('aria-valuemax')]).toEqual([
			'0',
			'60',
			'100'
		])
		expect(page.textContent).toContain('60%')
		thumb.focus()
		thumb.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
		await until(() => said.length === 1)
		expect(said).toEqual([65])
	})

	it('a list to pick from opens under what shows the one picked, and tells the one picked next', async () => {
		const page = place()
		const said: string[] = []
		undo.push(
			render(page, Select, {
				value: 'normal',
				options: ['slow', { value: 'normal', label: 'Normal' }, 'fast'],
				onValue: (value: string) => said.push(value),
				mount: page
			})
		)
		const trigger = await until(() => page.querySelector<HTMLElement>('[role="combobox"]'))
		expect(trigger.textContent).toContain('Normal')
		trigger.click()
		const options = await until(() => {
			const all = page.querySelectorAll<HTMLElement>('[role="option"]')
			return all.length === 3 ? [...all] : null
		})
		expect(options.map((option) => option.getAttribute('aria-selected'))).toEqual(['false', 'true', 'false'])
		options[2].click()
		await until(() => said.length === 1)
		expect(said).toEqual(['fast'])
	})

	it('a number typed is told when it is done, within its ends; stepped, at once', async () => {
		const page = place()
		const said: number[] = []
		undo.push(render(page, NumberField, { value: 4, min: 1, max: 12, onValue: (value: number) => said.push(value) }))
		const input = await until(() => page.querySelector<HTMLInputElement>('[role="spinbutton"]'))
		expect(input.value).toBe('4')
		input.focus()
		input.dispatchEvent(new InputEvent('beforeinput', { bubbles: true }))
		input.value = '40'
		input.dispatchEvent(new InputEvent('input', { bubbles: true }))
		await wait(20)
		// still being typed: nothing is said of it yet
		expect(said).toEqual([])
		input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
		await until(() => said.length === 1)
		expect(said).toEqual([12])
	})

	it('a sum is worked out as arithmetic is, with no eval: numbers, + - * /, brackets and a sign', () => {
		expect(evaluateNumber('=10*3')).toBe(30)
		expect(evaluateNumber('= (64 - 8) / 2')).toBe(28)
		expect(evaluateNumber('2+3*4')).toBe(14)
		expect(evaluateNumber('-(1.5 + .5) * -2')).toBe(4)
		expect(evaluateNumber('=1e2/4')).toBe(25)
		// what is no sum, or comes to no number
		for (const text of ['=', '=10*', '=(1+2', '=1/0', '=alert(1)', '=2**3', '10 20']) expect(evaluateNumber(text)).toBeUndefined()
	})

	it('= typed into a number field starts a sum, told as its number when it is done; Escape lets it go', async () => {
		const page = place()
		const said: number[] = []
		undo.push(render(page, NumberField, { value: 4, min: 0, max: 100, onValue: (value: number) => said.push(value) }))
		const input = await until(() => page.querySelector<HTMLInputElement>('[role="spinbutton"]'))
		const equals = () => {
			input.focus()
			input.setSelectionRange(0, input.value.length)
			input.dispatchEvent(new InputEvent('beforeinput', { bubbles: true, cancelable: true, data: '=' }))
		}
		equals()
		const sum = await until(() => page.querySelector<HTMLInputElement>('[data-number-sum]'))
		expect(sum.value).toBe('=')
		sum.value = '=10*3'
		sum.dispatchEvent(new InputEvent('input', { bubbles: true }))
		sum.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
		await until(() => said.length === 1)
		expect(said).toEqual([30])
		expect(page.querySelector('[data-number-sum]')).toBeNull()
		await until(() => input.value === '30')
		// kept within its ends, as a number typed is
		equals()
		const again = await until(() => page.querySelector<HTMLInputElement>('[data-number-sum]'))
		again.value = '=60*2'
		again.dispatchEvent(new InputEvent('input', { bubbles: true }))
		again.dispatchEvent(new FocusEvent('blur'))
		await until(() => said.length === 2)
		expect(said).toEqual([30, 100])
		// Escape: nothing said, the number as it was
		equals()
		const gone = await until(() => page.querySelector<HTMLInputElement>('[data-number-sum]'))
		gone.value = '=1+1'
		gone.dispatchEvent(new InputEvent('input', { bubbles: true }))
		gone.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
		await until(() => !page.querySelector('[data-number-sum]'))
		await wait(20)
		expect(said).toEqual([30, 100])
	})

	it('a number that settles keeps what is typed over it before it has: typed fast after Enter, it is not undone', async () => {
		const page = place()
		const said: number[] = []
		// a value kept elsewhere, that the field is told of as it changes
		let kept = 3
		undo.push(
			render(page, NumberField, {
				get value() {
					return kept
				},
				settle: true,
				onValue: (value: number) => (said.push(value), (kept = value))
			})
		)
		const input = await until(() => page.querySelector<HTMLInputElement>('[role="spinbutton"]'))
		const type = (text: string) => {
			input.dispatchEvent(new InputEvent('beforeinput', { bubbles: true }))
			input.value = text
			input.dispatchEvent(new InputEvent('input', { bubbles: true }))
		}
		input.focus()
		type('6')
		// what is typed reaches the field a moment after, as Ark tells of it
		await wait(20)
		input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
		// at once, before the field has settled: what is typed now stays, and is said on the next Enter
		type('3')
		await wait(20)
		expect(input.value).toBe('3')
		input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
		await until(() => said.length === 2)
		expect(said).toEqual([6, 3])
	})

	it('tabs show what is under the one picked, made as it is shown, and say which', async () => {
		const page = place()
		const made: string[] = []
		const said: string[] = []
		undo.push(
			render(page, Tabs, {
				tabs: [
					{ id: 'units', label: 'Units' },
					{ id: 'heroes', label: 'Heroes' }
				],
				onValue: (id: string) => said.push(id),
				children: (id: string) => (made.push(id), `What is under ${id}`)
			})
		)
		const tabs = await until(() => {
			const all = page.querySelectorAll<HTMLElement>('[role="tab"]')
			return all.length === 2 ? [...all] : null
		})
		expect(page.querySelector('[role="tablist"]')).not.toBeNull()
		expect(tabs.map((tab) => tab.getAttribute('aria-selected'))).toEqual(['true', 'false'])
		expect(made).toEqual(['units'])
		expect(tabs[0].className).toContain('text-accent')
		tabs[1].click()
		await until(() => page.textContent?.includes('What is under heroes'))
		expect(said).toEqual(['heroes'])
		expect(page.textContent).not.toContain('What is under units')
	})

	it('a box to tick says what it is ticked to, and can be neither', async () => {
		const page = place()
		const said: boolean[] = []
		undo.push(render(page, Checkbox, { checked: 'mixed' as const, onValue: (checked: boolean) => said.push(checked), children: 'Vision' }))
		const input = page.querySelector<HTMLInputElement>('input[type="checkbox"]')!
		expect(page.querySelector('[data-part="control"]')!.getAttribute('data-state')).toBe('indeterminate')
		expect(page.textContent).toContain('Vision')
		input.click()
		await until(() => said.length === 1)
		expect(said).toEqual([true])
	})

	it('a list can have a line for nothing, which is told as an empty word, and shows it with nothing picked', async () => {
		const page = place()
		const said: string[] = []
		const options = [{ value: 'person', label: 'A person' }]
		undo.push(render(page, Select, { value: '', none: 'As the game says', options, onValue: () => {}, 'aria-label': 'Who plays' }))
		const empty = await until(() => page.querySelector<HTMLElement>('[role="combobox"]'))
		expect(empty.textContent).toContain('As the game says')
		expect(empty.getAttribute('aria-label')).toBe('Who plays')

		const other = place()
		undo.push(
			render(other, Select, { value: 'person', none: 'As the game says', options, onValue: (value: string) => said.push(value), mount: other })
		)
		const trigger = await until(() => other.querySelector<HTMLElement>('[role="combobox"]'))
		expect(trigger.textContent).toContain('A person')
		trigger.click()
		const lines = await until(() => {
			const all = other.querySelectorAll<HTMLElement>('[role="option"]')
			return all.length === 2 ? [...all] : null
		})
		lines[0].click()
		await until(() => said.length === 1)
		expect(said).toEqual([''])
	})

	it('a number left empty says so, where that means something', async () => {
		const page = place()
		const said: (number | undefined)[] = []
		undo.push(
			render(page, NumberField, {
				value: undefined,
				placeholder: 'for good',
				onValue: (value: number) => said.push(value),
				onEmpty: () => said.push(undefined)
			})
		)
		const input = await until(() => page.querySelector<HTMLInputElement>('[role="spinbutton"]'))
		expect(input.value).toBe('')
		expect(input.placeholder).toBe('for good')
		input.focus()
		input.dispatchEvent(new InputEvent('beforeinput', { bubbles: true }))
		input.value = '30'
		input.dispatchEvent(new InputEvent('input', { bubbles: true }))
		input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
		await until(() => said.length === 1)
		input.dispatchEvent(new InputEvent('beforeinput', { bubbles: true }))
		input.value = ''
		input.dispatchEvent(new InputEvent('input', { bubbles: true }))
		input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
		await until(() => said.length === 2)
		expect(said).toEqual([30, undefined])
	})

	it('a colour shows what it is, and is picked in what opens under it', async () => {
		const page = place()
		undo.push(render(page, ColorField, { value: '#d9b25f', mount: page, typed: true, swatches: ['#ff0000'] }))
		const trigger = await until(() => page.querySelector<HTMLElement>('[data-scope="color-picker"][data-part="trigger"]'))
		expect(page.querySelector<HTMLInputElement>('[data-part="channel-input"]')!.value.toLowerCase()).toBe('#d9b25f')
		trigger.click()
		await until(() => page.querySelector('[data-scope="color-picker"][data-part="area"]'))
		expect(page.querySelectorAll('[data-part="swatch-trigger"]')).toHaveLength(1)
		// no alpha where it is not asked
		expect(page.querySelector('[data-color-alpha]')).toBeNull()
		expect(page.querySelector('[data-color-alpha-input]')).toBeNull()
	})

	it('a colour with alpha: its alpha typed beside its hex and slid in what opens, told as #rrggbbaa', async () => {
		const page = place()
		const told: string[] = []
		undo.push(render(page, ColorField, { value: '#d9b25f80', mount: page, typed: true, alpha: true, onCommit: (hex: string) => told.push(hex) }))
		const alpha = await until(() => page.querySelector<HTMLInputElement>('[data-color-alpha-input]'))
		expect(Number(alpha.value)).toBeCloseTo(0.5, 1)
		alpha.value = '0.25'
		alpha.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
		await until(() => told.length === 1)
		expect(told[0].toLowerCase()).toBe('#d9b25f40')
		// the hex typed keeps the alpha it has (the value given, half: nothing here gives it back changed)
		const hex = page.querySelector<HTMLInputElement>('[data-channel="hex"]')!
		hex.value = '#102030'
		hex.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
		await until(() => told.length === 2)
		expect(told[1].toLowerCase()).toBe('#10203080')
		page.querySelector<HTMLElement>('[data-scope="color-picker"][data-part="trigger"]')!.click()
		await until(() => page.querySelector('[data-color-alpha]'))
	})
})
