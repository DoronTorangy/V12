/**
 * A controller (`client/pad`), with the browser's own `getGamepads` stood in for: the sticks and triggers read, presses,
 * holds and repeats told to who takes them, what was used last, its buttons as bindings of the actions beside the keys,
 * menus gone through by what is where on the screen, and a unit walked and an aim snapped by the sticks
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Actions, binding, bindingText, type ActionDef } from '#client/client/actions'
import { choosePadKind, inputDevice, onInputDevice, padButtonName, padKind } from '#client/client/pad/device'
import { withPad } from '#client/client/pad/defaults'
import { nextOn, PadMenus } from '#client/client/pad/menus'
import { type PadPress, Pads } from '#client/client/pad/reader'
import { snapAim, stickOnGround, StickWalk } from '#client/client/pad/steer'
import { stickOf } from '#client/client/pad/sticks'
import { fakePad } from './padFake'

let pads: Pads
let pad: ReturnType<typeof fakePad>
let undo: (() => void)[] = []
beforeEach(() => {
	pads = new Pads()
	undo.push(pads.use())
	pad = fakePad(pads)
})
afterEach(() => {
	pad.gone()
	for (const each of undo.splice(0).reverse()) each()
	document.body.replaceChildren()
})

describe('the sticks and the buttons', () => {
	it('reads a stick as a circle with a rest in the middle', () => {
		expect(stickOf(0.1, 0.12)).toEqual({ x: 0, y: 0 })
		const full = stickOf(0.8, 0.8)
		expect(Math.hypot(full.x, full.y)).toBeCloseTo(1)
		// a small push does less than its share
		expect(stickOf(0.5, 0).x).toBeLessThan(0.3)
	})

	it('tells a press, its repeats and its release to who took it, and nobody else', () => {
		const heard: string[] = []
		const say = (who: string, takes: boolean) => (press: PadPress) => {
			heard.push(`${who} ${press.code} ${press.repeat ? 'again' : press.down ? 'down' : 'up'}`)
			return takes
		}
		pads.listen(say('game', true))
		pads.listen(say('menu', true), 50)
		pads.listen(say('first', false), 100)
		pad.down('A')
		pad.frame(200)
		expect(heard).toEqual(['first Pad:A down', 'menu Pad:A down'])
		pad.frame(250)
		pad.frame(120)
		pad.up('A')
		expect(heard.slice(2)).toEqual(['menu Pad:A again', 'menu Pad:A again', 'menu Pad:A up'])
	})

	it('takes a trigger for a button from a good pull on, and does not chatter', () => {
		const heard: boolean[] = []
		pads.listen((press) => (heard.push(press.down), true))
		pad.set('RT', 0.2)
		pad.frame()
		expect(heard).toEqual([])
		pad.set('RT', 0.5)
		pad.frame()
		pad.set('RT', 0.32)
		pad.frame()
		expect(heard).toEqual([true])
		pad.set('RT', 0.1)
		pad.frame()
		expect(heard).toEqual([true, false])
	})

	it('lets go of everything as the page loses the focus, and hears what is still down only once it came up', () => {
		const heard: string[] = []
		pads.listen((press) => (heard.push(`${press.button} ${press.down}`), true))
		pad.down('X')
		pad.stick(1, 0)
		window.dispatchEvent(new Event('blur'))
		expect(heard).toEqual(['X true', 'X false'])
		expect(pads.left.x).toBe(0)
		window.dispatchEvent(new Event('focus'))
		pad.frame()
		pad.up('X')
		expect(heard).toHaveLength(2)
		pad.down('X')
		expect(heard).toHaveLength(3)
	})

	it('knows what was used last, and says when it changes', () => {
		const heard: string[] = []
		undo.push(onInputDevice((device) => heard.push(device)))
		pad.frame()
		expect(inputDevice()).toBe('keyboard')
		pad.tap('A')
		window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyQ' }))
		pad.stick(0, -1)
		// (what the controller does on the page is no hand's)
		pads.act(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' })))
		expect(heard).toEqual(['gamepad', 'keyboard', 'gamepad'])
		pad.leave()
		expect(inputDevice()).toBe('keyboard')
		expect(pads.connected()).toBe(false)
	})

	it('asks the browser for nothing while there is none', () => {
		pad.leave()
		const asked = vi.spyOn(navigator, 'getGamepads')
		for (let i = 0; i < 5; i++) pad.frame()
		expect(asked).not.toHaveBeenCalled()
	})

	it('shakes only in the hands of who plays with it', () => {
		pads.rumble({ strong: 1 })
		expect(pad.shaken).toHaveLength(0)
		pad.tap('A')
		pads.rumble({ strong: 2, seconds: 0.2 })
		expect(pad.shaken).toEqual([{ duration: 200, strongMagnitude: 1, weakMagnitude: 0 }])
	})
})

describe('its buttons as bindings', () => {
	const made = (...defs: Partial<ActionDef<object>>[]) => {
		const keys = new Actions<object>(
			defs.map((def, i) => ({ id: `a${i}`, label: `A${i}`, group: 'orders', default: [], ...def }) as ActionDef<object>)
		)
		keys.context = {}
		return keys
	}

	it('are written, read and shown by the controller held', () => {
		expect(binding('Pad:LB+Pad:X')).toEqual({ code: 'Pad:X', pad: 'Pad:LB' })
		expect(bindingText({ code: 'Pad:X', pad: 'Pad:LB' })).toBe('Pad:LB+Pad:X')
		const keys = made({ default: ['KeyQ'], pad: ['Pad:LB+Pad:X'] })
		expect(keys.key('a0')).toBe('Q')
		pad.tap('A')
		expect(keys.key('a0')).toBe('LB + X')
		choosePadKind('playstation')
		expect([padKind(), keys.key('a0'), padButtonName('Start')]).toEqual(['playstation', 'L1 + □', 'Options'])
		choosePadKind('auto')
	})

	it('run the action on the two held before the one on the button alone', () => {
		const ran: string[] = []
		const keys = made(
			{ id: 'one', pad: ['Pad:X'], run: () => void ran.push('one') },
			{ id: 'two', pad: ['Pad:LB+Pad:X'], run: () => void ran.push('two') }
		)
		keys.padDown('Pad:X', ['Pad:LB'])
		keys.padDown('Pad:X', ['Pad:RT'])
		keys.padDown('Pad:X')
		expect(ran).toEqual(['two', 'one', 'one'])
		expect(keys.isPadAction('one', 'Pad:X', ['Pad:LB'])).toBe(false)
	})

	it('are held until they are let go of', () => {
		const keys = made({ id: 'hold', held: true, pad: ['Pad:RS'] })
		keys.padDown('Pad:RS')
		expect(keys.held('hold')).toBe(true)
		keys.padUp('Pad:RS')
		expect(keys.held('hold')).toBe(false)
	})

	it('are the player’s to change without touching the keys, kept and put back with them', () => {
		const keys = made({ id: 'q', default: ['KeyQ'], pad: ['Pad:X'] }, { id: 'w', default: ['KeyW'], pad: ['Pad:Y'] })
		keys.add('q', 'Pad:Y')
		expect(keys.kept()).toEqual({ 'q@pad': ['Pad:X', 'Pad:Y'] })
		expect(keys.bindings('q').map(bindingText)).toEqual(['KeyQ'])
		expect(keys.sharing('q').map(({ action, clash }) => [action.id, clash])).toEqual([['w', true]])
		keys.remove('q', 'Pad:X')
		expect(keys.padBindings('q').map(bindingText)).toEqual(['Pad:Y'])
		keys.reset('q')
		expect([keys.changed('q'), keys.padBindings('q').map(bindingText)]).toEqual([false, ['Pad:X']])
	})

	it('come from the client for a game with a cursor, and from the game for one without', () => {
		const defs = [{ id: 'select', label: '', group: '', default: [] }]
		expect(withPad(defs)[0].pad).toEqual(['Pad:A'])
		expect(withPad(defs, { cursor: false })[0].pad).toBeUndefined()
		expect(withPad(defs, { cursor: false, actions: { select: ['Pad:B'] } })[0].pad).toEqual(['Pad:B'])
	})
})

describe('menus', () => {
	const box = (x: number, y: number, w = 100, h = 30) => ({ left: x, top: y, right: x + w, bottom: y + h, width: w, height: h, x, y }) as DOMRect
	const button = (name: string, at: DOMRect, into: HTMLElement = document.body) => {
		const made = document.createElement('button')
		made.textContent = name
		made.getBoundingClientRect = () => at
		into.append(made)
		return made
	}
	const has = () => document.activeElement?.textContent
	let menus: PadMenus
	beforeEach(() => {
		menus = new PadMenus(pads)
		undo.push(menus.use())
	})

	it('finds what lies next that way: in the row before beside it', () => {
		const all = [box(0, 0), box(200, 0), box(110, 60), box(0, 100)]
		expect(nextOn(all[0], all, 'right')).toBe(1)
		expect(nextOn(all[0], all, 'down')).toBe(3)
		expect(nextOn(all[0], all, 'left')).toBe(-1)
	})

	it('goes by the cross and the stick, presses, and shows its ring only while the controller is used', () => {
		const clicked: string[] = []
		const first = button('first', box(0, 0))
		const second = button('second', box(0, 50))
		second.onclick = () => clicked.push('second')
		pad.tap('Down')
		expect(has()).toBe('first')
		pad.tap('Down')
		expect([has(), second.hasAttribute('data-pad-focus'), first.hasAttribute('data-pad-focus')]).toEqual(['second', true, false])
		pad.tap('A')
		expect(clicked).toEqual(['second'])
		pad.stick(0, -1)
		pad.stick(0, 0)
		expect(has()).toBe('first')
		window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyQ' }))
		expect(document.querySelector('[data-pad-focus]')).toBeNull()
	})

	it('keeps to the window that is open, and goes back out of it with B', () => {
		button('under', box(0, 0))
		const dialog = document.createElement('div')
		dialog.setAttribute('role', 'dialog')
		document.body.append(dialog)
		button('in it', box(300, 0), dialog)
		const keys: string[] = []
		const hear = (event: KeyboardEvent) => keys.push(event.key)
		window.addEventListener('keydown', hear)
		undo.push(() => window.removeEventListener('keydown', hear))
		pad.tap('Left')
		pad.tap('Left')
		expect(has()).toBe('in it')
		pad.tap('B')
		expect(keys).toEqual(['Escape'])
	})

	it('goes through the tabs with LB and RB, and presses what says it is a button’s', () => {
		const tabs = document.createElement('div')
		tabs.setAttribute('role', 'tablist')
		document.body.append(tabs)
		const picked: string[] = []
		;['one', 'two', 'three'].forEach((name, i) => {
			const tab = button(name, box(i * 110, 0), tabs)
			tab.setAttribute('role', 'tab')
			tab.setAttribute('aria-selected', String(i === 0))
			tab.onclick = () => picked.push(name)
		})
		const go = button('go', box(0, 200))
		go.dataset.pad = 'Start'
		go.onclick = () => picked.push('go')
		pad.tap('RB')
		pad.tap('LB')
		pad.tap('Start')
		expect(picked).toEqual(['two', 'three', 'go'])
	})

	it('walks a list drawn in the world by its own keys, the last of two that are there', () => {
		const keys: string[] = []
		for (const name of ['going', 'come']) {
			const list = document.createElement('div')
			list.dataset.padKeys = ''
			document.body.append(list)
			button(name, box(0, 0, 1, 1), list)
			button(`${name} too`, box(0, 0, 1, 1), list)
		}
		const hear = (event: KeyboardEvent) => {
			keys.push(`${event.key} on ${has()}`)
			if (event.key !== 'ArrowRight') event.preventDefault()
		}
		window.addEventListener('keydown', hear)
		undo.push(() => window.removeEventListener('keydown', hear))
		pad.tap('Right')
		pad.tap('A')
		expect(keys).toEqual(['ArrowRight on come', 'ArrowDown on come', 'Enter on come'])
		expect(document.querySelector('[data-pad-focus]')).toBeNull()
	})

	it('leaves the controller to a game that is played', () => {
		button('on the HUD', box(0, 0))
		let plays = true
		undo.push(menus.plays({ takes: () => plays }))
		const game: string[] = []
		pads.listen((press) => (press.down && game.push(press.button), true))
		pad.tap('A')
		plays = false
		pad.tap('Down')
		expect([game, has()]).toEqual([['A'], 'on the HUD'])
	})
})

describe('a unit by the sticks', () => {
	const unit = (x = 0, z = 0, radius = 0.5) => ({ id: 7, pos: { x, z }, def: { radius } }) as never
	const field = (blocked: (point: { x: number; z: number }) => boolean = () => false) => {
		const sent: any[] = []
		const session = {
			send: (command: unknown) => sent.push(command),
			findPath: (from: object, to: { x: number; z: number }) => (blocked(to) ? null : [from, to])
		}
		return { sent, client: { session } as never }
	}

	it('points as the camera looks', () => {
		const up = stickOnGround({ x: 0, y: -1 }, 0)
		expect([up.x, up.z]).toEqual([expect.closeTo(0), expect.closeTo(1)])
		const turned = stickOnGround({ x: 0, y: -1 }, Math.PI / 2)
		expect([turned.x, turned.z]).toEqual([expect.closeTo(1), expect.closeTo(0)])
	})

	it('walks at a limited rate, turns at once, and stops as the stick is let go of', () => {
		const { sent, client } = field()
		const walk = new StickWalk()
		for (let i = 0; i < 12; i++) walk.frame(0.016, client, unit(), { x: 0, z: 1 })
		expect(sent).toEqual([{ type: 'order', entities: [7], order: { type: 'move', point: { x: 0, z: 4 } } }])
		walk.frame(0.05, client, unit(), { x: 1, z: 0 })
		expect(sent).toHaveLength(2)
		walk.frame(0.016, client, unit(), undefined)
		walk.frame(0.016, client, unit(), undefined)
		expect(sent.slice(2)).toEqual([{ type: 'stop', entities: [7] }])
	})

	it('goes along a wall', () => {
		const { sent, client } = field(({ z }) => z > 1)
		new StickWalk().frame(0.016, client, unit(), { x: 0.3, z: 1 })
		const { point } = sent[0].order
		expect(point.z).toBeLessThanOrEqual(1)
		expect(point.x).toBeGreaterThan(1)
	})

	it('snaps to who is aimed at, else to the nearest', () => {
		const near = { entity: unit(3, 0) }
		const far = { entity: unit(0, 6) }
		const all = [near, far]
		expect(snapAim({ x: 0, z: 0 }, undefined, all, { range: 8 })).toBe(near.entity)
		expect(snapAim({ x: 0, z: 0 }, { x: 0.1, z: 1 }, all, { range: 8 })).toBe(far.entity)
		expect(snapAim({ x: 0, z: 0 }, { x: 0, z: -1 }, all, { range: 8 })).toBeUndefined()
	})
})
