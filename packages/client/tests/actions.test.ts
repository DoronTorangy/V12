/**
 * Keys a player can rebind (S9): what the keys and the pointer's buttons do is an action by name, on the keys it comes
 * with or the player's own; a key is the place it has on the keyboard, and shown as the player's keyboard has it
 */
import { afterEach, describe, expect, it } from 'vitest'
import {
	type ActionDef,
	type ActionPress,
	Actions,
	binding,
	bindingMatches,
	bindingText,
	codeOf,
	keyName,
	learnKey,
	pressed,
	sameBinding,
	setLayoutMap,
	showBinding,
	withGameActions
} from '#client/client/actions'
import { shortcutsOf } from '#client/client/shortcuts'
import { actionApplies } from '#client/client/gameActions'
import type { Registry, UnitTypeDef } from '@v12-engine/engine'

afterEach(() => setLayoutMap())

/** As much of a key's event as the actions read */
const key = (code: string, held: Partial<Record<'ctrl' | 'alt' | 'shift' | 'meta' | 'repeat', boolean>> = {}, made = '') =>
	({
		code,
		key: made,
		ctrlKey: !!held.ctrl,
		altKey: !!held.alt,
		shiftKey: !!held.shift,
		metaKey: !!held.meta,
		repeat: !!held.repeat
	}) as KeyboardEvent
const button = (number: number, held: Partial<Record<'ctrl' | 'alt' | 'shift' | 'meta', boolean>> = {}) =>
	({ button: number, ctrlKey: !!held.ctrl, altKey: !!held.alt, shiftKey: !!held.shift, metaKey: !!held.meta }) as PointerEvent

describe('a binding', () => {
	it('is a key by its place, or a button, with what is held, however it is written', () => {
		expect(binding('Q')).toEqual({ code: 'KeyQ' })
		expect(binding('q')).toEqual({ code: 'KeyQ' })
		expect(binding('1')).toEqual({ code: 'Digit1' })
		expect(binding('Esc')).toEqual({ code: 'Escape' })
		expect(binding('`')).toEqual({ code: 'Backquote' })
		expect(binding('F8')).toEqual({ code: 'F8' })
		expect(binding('Ctrl+Shift+KeyQ')).toEqual({ ctrl: true, shift: true, code: 'KeyQ' })
		expect(binding('Ctrl+q')).toEqual({ ctrl: true, code: 'KeyQ' })
		expect(binding('Alt+MouseLeft')).toEqual({ alt: true, button: 0 })
		expect(binding('Mouse4')).toEqual({ button: 3 })
		expect(codeOf('/')).toBe('Slash')
		// one way to say each, which is how they are kept and compared
		expect(bindingText({ shift: true, ctrl: true, code: 'KeyQ' })).toBe('Ctrl+Shift+KeyQ')
		expect(bindingText('Alt+MouseLeft')).toBe('Alt+MouseLeft')
		expect(sameBinding('Shift+Ctrl+Q', { code: 'KeyQ', ctrl: true, shift: true })).toBe(true)
	})

	it('is what was pressed with the same keys held: Shift aside where it is free, a held key alone whatever else is down', () => {
		expect(pressed(key('KeyQ', { ctrl: true }))).toEqual({ ctrl: true, code: 'KeyQ' })
		// Alt pressed is the key Alt, not Alt held with itself
		expect(pressed(key('AltLeft', { alt: true }))).toEqual({ code: 'AltLeft' })
		expect(pressed(button(2, { shift: true }))).toEqual({ shift: true, button: 2 })
		const q = binding('Q')
		expect(bindingMatches(q, pressed(key('KeyQ')))).toBe(true)
		expect(bindingMatches(q, pressed(key('KeyQ', { ctrl: true })))).toBe(false)
		expect(bindingMatches(q, pressed(key('KeyQ', { shift: true })))).toBe(false)
		expect(bindingMatches(q, pressed(key('KeyQ', { shift: true })), true)).toBe(true)
		expect(bindingMatches(binding('Shift+Q'), pressed(key('KeyQ')), true)).toBe(false)
		expect(bindingMatches(binding('AltLeft'), pressed(key('AltLeft', { shift: true, alt: true })))).toBe(true)
		expect(bindingMatches(binding('MouseLeft'), pressed(key('KeyQ')))).toBe(false)
	})

	it('is shown as the player’s keyboard has the key, once that is known', () => {
		expect(showBinding('Ctrl+Q')).toBe('Ctrl + Q')
		expect(showBinding('Alt+MouseLeft')).toBe('Alt + Left click')
		expect(showBinding('Shift+Slash')).toBe('Shift + /')
		expect(showBinding('ArrowLeft')).toBe('←')
		// a French keyboard: A is where Q is
		setLayoutMap([
			['KeyQ', 'a'],
			['KeyA', 'q']
		])
		expect(keyName('KeyQ')).toBe('A')
		expect(showBinding('Ctrl+Q')).toBe('Ctrl + A')
		// with no word from the browser, a key pressed says what its place makes
		setLayoutMap()
		expect(keyName('KeyW')).toBe('W')
		learnKey(key('KeyW', {}, 'z'))
		expect(keyName('KeyW')).toBe('Z')
		// but not with something held, which makes another character
		learnKey(key('KeyW', { shift: true }, 'Y'))
		expect(keyName('KeyW')).toBe('Z')
	})
})

interface Game {
	hero: boolean
	did: string[]
}

function make(game: Game = { hero: false, did: [] }) {
	const say =
		(what: string, when: (game: Game) => boolean = () => true) =>
		(context: Game, press: ActionPress) =>
			when(context) && (context.did.push(`${what}${press.shift ? '+shift' : ''}${press.down ? '' : ' up'}`), true)
	const defs: ActionDef<Game>[] = [
		{ id: 'slot.1', label: 'Slot 1', group: 'heroes', default: ['1'], shift: 'after the others', when: 'hero', run: say('slot', (g) => g.hero) },
		{ id: 'group.1', label: 'Group 1', group: 'groups', default: ['1', 'Alt+1'], run: say('group') },
		{ id: 'group.add.1', label: 'Add group 1', group: 'groups', default: ['Shift+1'], run: say('add') },
		{ id: 'idle', label: 'Idle worker', group: 'selection', default: ['F8'], run: say('idle') },
		{ id: 'follow', label: 'Follow', group: 'camera', default: ['Space'], held: true, run: say('follow') },
		{ id: 'peek', label: 'Peek', group: 'selection', default: ['AltLeft'], held: true },
		{ id: 'select', label: 'Select', group: 'selection', default: ['MouseLeft'], pointer: true, shift: 'adds' },
		{ id: 'ping', label: 'Ping', group: 'orders', default: ['Alt+MouseLeft'], pointer: true },
		{ id: 'menu', label: 'Menu', group: 'interface', default: [] }
	]
	const actions = new Actions(defs)
	actions.context = game
	return { actions, game }
}

describe('the actions', () => {
	it('are found by the key’s place and what is held, the first that takes it doing it', () => {
		const { actions, game } = make()
		// no hero: the slot's key is the group's
		expect(actions.keyDown(key('Digit1'))).toBe(true)
		game.hero = true
		actions.keyDown(key('Digit1'))
		// Shift is no part of the slot's key, and it is told of it; without a hero Shift and the key add the group
		actions.keyDown(key('Digit1', { shift: true }))
		game.hero = false
		actions.keyDown(key('Digit1', { shift: true }))
		actions.keyDown(key('Digit1', { alt: true }))
		expect(game.did).toEqual(['group', 'slot', 'slot+shift', 'add+shift', 'group'])
		// nothing on it: the key is the page's
		expect(actions.keyDown(key('Digit1', { ctrl: true }))).toBe(false)
		expect(actions.keyDown(key('KeyZ'))).toBe(false)
		// a key held down does nothing again, and stays the game's
		expect(actions.keyDown(key('F8', { repeat: true }))).toBe(true)
		expect(game.did).toHaveLength(5)
		// by the place, whatever the keyboard makes there
		expect(actions.is('idle', key('F8'))).toBe(true)
		expect(actions.match(key('Digit1')).map((def) => def.id)).toEqual(['slot.1', 'group.1'])
	})

	it('are held for as long as a key of theirs is down', () => {
		const { actions, game } = make()
		actions.keyDown(key('Space', { shift: true }))
		expect(actions.held('follow')).toBe(true)
		expect(actions.keyUp(key('Space'))).toBe(true)
		expect(actions.held('follow')).toBe(false)
		expect(game.did).toEqual(['follow+shift', 'follow up'])
		// a key that is held with others, as a key of its own
		actions.keyDown(key('AltLeft', { alt: true }))
		expect(actions.held('peek')).toBe(true)
		// the window lost the keyboard
		actions.release()
		expect(actions.held('peek')).toBe(false)
		expect(actions.keyUp(key('AltLeft'))).toBe(false)
	})

	it('are told to who listens, and done in code', () => {
		const { actions, game } = make()
		const heard: string[] = []
		const stop = actions.on('idle', (press) => void heard.push(`${press.id} ${press.down}`))
		actions.keyDown(key('F8'))
		expect(actions.press('idle', { shift: true })).toBe(true)
		expect(game.did).toEqual(['idle', 'idle+shift'])
		expect(heard).toEqual(['idle true', 'idle true'])
		// who listens takes it: the action does nothing else
		actions.on('idle', () => true)
		actions.keyDown(key('F8'))
		expect(game.did).toHaveLength(2)
		stop()
		// one with nothing to do and nobody listening is not done
		expect(actions.press('menu')).toBe(false)
		expect(actions.press('nothing')).toBe(false)
	})

	it('are a button of the pointer too', () => {
		const { actions } = make()
		expect(actions.match(button(0)).map((def) => def.id)).toEqual(['select'])
		expect(actions.match(button(0, { shift: true })).map((def) => def.id)).toEqual(['select'])
		expect(actions.match(button(0, { alt: true })).map((def) => def.id)).toEqual(['ping'])
		expect(actions.is('select', button(2))).toBe(false)
		actions.bind('select', ['MouseRight'])
		expect(actions.is('select', button(2))).toBe(true)
		// a key is no button's action, and the other way round
		expect(actions.match(key('F8'), true)).toEqual([])
	})

	it('are put on the player’s own keys, kept as plain data, and put back', () => {
		const { actions, game } = make()
		const kept: unknown[] = []
		actions.onChange((own) => kept.push(own))
		expect(actions.changed()).toBe(false)
		actions.bind('idle', ['Ctrl+KeyI', 'F9'])
		expect(actions.bindings('idle')).toEqual([{ ctrl: true, code: 'KeyI' }, { code: 'F9' }])
		expect(actions.keys('idle')).toEqual(['Ctrl + I', 'F9'])
		expect(actions.key('idle')).toBe('Ctrl + I')
		expect(actions.defaults('idle')).toEqual([{ code: 'F8' }])
		expect(actions.changed('idle')).toBe(true)
		expect(actions.keyDown(key('F8'))).toBe(false)
		expect(actions.keyDown(key('KeyI', { ctrl: true }))).toBe(true)
		expect(game.did).toEqual(['idle'])
		actions.add('idle', 'F8')
		actions.remove('idle', 'F9')
		expect(actions.kept()).toEqual({ idle: ['Ctrl+KeyI', 'F8'] })
		// none at all is kept too: the action has no key
		actions.bind('follow', [])
		expect(actions.key('follow')).toBe('')
		expect(kept.at(-1)).toEqual({ idle: ['Ctrl+KeyI', 'F8'], follow: [] })
		// the same as it comes with is nothing of the player's
		actions.bind('idle', ['F8'])
		expect(actions.changed('idle')).toBe(false)
		actions.reset()
		expect(actions.kept()).toEqual({})
		expect(actions.bindings('follow')).toEqual([{ code: 'Space' }])

		// what was kept is put back as it was, and is not told as a change; what is no action here is kept with them
		const told = kept.length
		actions.load({ idle: ['KeyI'], 'card:train:footman': ['KeyZ'], broken: 'no' as never })
		expect(kept).toHaveLength(told)
		expect(actions.bindings('idle')).toEqual([{ code: 'KeyI' }])
		expect(actions.bindings('card:train:footman')).toEqual([{ code: 'KeyZ' }])
		expect(actions.bindings('card:train:archer')).toEqual([])
		// a key held is let go of when the keys change under it
		actions.keyDown(key('Space'))
		actions.reset('idle')
		expect(actions.held('follow')).toBe(false)
	})

	it('say which share a key, and which of those are in each other’s way', () => {
		const { actions } = make()
		// the slot and the group are on one key by design, each in its own time
		expect(actions.sharing('slot.1').map((shared) => [shared.action.id, shared.clash])).toEqual([
			['group.1', false],
			['group.add.1', false]
		])
		expect(actions.sharing('idle')).toEqual([])
		actions.bind('follow', ['F8'])
		expect(actions.sharing('idle').map((shared) => [shared.action.id, shared.clash])).toEqual([['follow', true]])
	})
})

describe('actions as the game goes', () => {
	it('are defined later, where they are asked, and forgotten: the list follows', () => {
		const { actions, game } = make()
		const before = actions.list().length
		actions.define({ id: 'late', label: 'Late', group: 'interface', default: ['KeyZ'], run: () => void game.did.push('late') })
		expect(actions.list()).toHaveLength(before + 1)
		expect(actions.keyDown(key('KeyZ'))).toBe(true)
		// before the one named: it has the key first
		actions.define(
			{ id: 'first', label: 'First', group: 'interface', default: ['Digit1'], run: () => void game.did.push('first') },
			{ before: 'slot.1' }
		)
		expect(actions.match(key('Digit1')).map((def) => def.id)).toEqual(['first', 'slot.1', 'group.1'])
		// one of the same id takes its place, where it was
		actions.define({ id: 'first', label: 'First again', group: 'interface', default: ['F2'] })
		expect(actions.list().findIndex((def) => def.id === 'first')).toBeLessThan(actions.list().findIndex((def) => def.id === 'slot.1'))
		expect(actions.bindings('first')).toEqual([{ code: 'F2' }])
		// the keys the player gave it are kept while it is away
		actions.bind('late', ['KeyX'])
		actions.forget('late')
		expect(actions.list()).toHaveLength(before + 1)
		expect(actions.keyDown(key('KeyX'))).toBe(false)
		actions.define({ id: 'late', label: 'Late', group: 'interface', default: ['KeyZ'], run: () => void game.did.push('late again') })
		expect(actions.keyDown(key('KeyX'))).toBe(true)
		expect(game.did).toEqual(['late', 'late again'])
	})

	it('are done again while a key is held down only where they say so', () => {
		const did: string[] = []
		const actions = new Actions<unknown>([
			{ id: 'undo', label: 'Undo', group: 'x', default: ['Ctrl+KeyZ'], repeat: true, run: () => void did.push('undo') },
			{ id: 'save', label: 'Save', group: 'x', default: ['Ctrl+KeyS'], run: () => void did.push('save') }
		])
		actions.keyDown(key('KeyZ', { ctrl: true }))
		expect(actions.keyDown(key('KeyZ', { ctrl: true, repeat: true }))).toBe(true)
		actions.keyDown(key('KeyS', { ctrl: true }))
		// held down, it stays the game's and is not done again
		expect(actions.keyDown(key('KeyS', { ctrl: true, repeat: true }))).toBe(true)
		expect(did).toEqual(['undo', 'undo', 'save'])
	})

	it('leave a held key that is an action of its own out of a button pressed meanwhile, where nothing is on the button with it', () => {
		const actions = new Actions<unknown>([
			{ id: 'peek', label: 'Peek', group: 'x', default: ['AltLeft', 'MetaLeft'], held: true, run: () => {} },
			{ id: 'drag', label: 'Drag', group: 'x', default: ['MouseMiddle'], held: true, pointer: true },
			{ id: 'order', label: 'Order', group: 'x', default: ['MouseRight'], pointer: true },
			{ id: 'ping', label: 'Ping', group: 'x', default: ['Alt+MouseLeft'], pointer: true },
			{ id: 'select', label: 'Select', group: 'x', default: ['MouseLeft'], pointer: true }
		])
		const ids = (event: PointerEvent) => actions.match(event).map((def) => def.id)
		// Alt held with nothing on it: the button with Alt is nobody's
		expect(ids(button(1, { alt: true }))).toEqual([])
		expect(actions.is('drag', button(1, { alt: true }))).toBe(false)
		// Alt down as the peek: the middle and the right buttons are themselves
		actions.keyDown(key('AltLeft', { alt: true }))
		expect(ids(button(1, { alt: true }))).toEqual(['drag'])
		expect(actions.is('drag', button(1, { alt: true }))).toBe(true)
		expect(ids(button(2, { alt: true }))).toEqual(['order'])
		// what is on a button with Alt keeps it: the ping, not a select
		expect(ids(button(0, { alt: true }))).toEqual(['ping'])
		expect(actions.is('select', button(0, { alt: true }))).toBe(false)
		// another key held with it still counts
		expect(ids(button(1, { alt: true, ctrl: true }))).toEqual([])
		actions.keyUp(key('AltLeft'))
		expect(ids(button(1, { alt: true }))).toEqual([])
		// and ⌘ the same
		actions.keyDown(key('MetaLeft', { meta: true }))
		expect(ids(button(1, { meta: true }))).toEqual(['drag'])
	})

	it('are asked some first and the rest after, by who feeds them the key', () => {
		const did: string[] = []
		const actions = new Actions<unknown>([
			{ id: 'early', label: 'Early', group: 'first', default: ['KeyQ'], run: () => (did.push('early'), false) },
			{ id: 'late', label: 'Late', group: 'last', default: ['KeyQ'], run: () => void did.push('late') }
		])
		expect(actions.keyDown(key('KeyQ'), (def) => def.group === 'first')).toBe(false)
		did.push('the tool')
		expect(actions.keyDown(key('KeyQ'), (def) => def.group === 'last')).toBe(true)
		expect(did).toEqual(['early', 'the tool', 'late'])
	})
})

describe('a game', () => {
	it('adds its own before the client’s, leaves some out, and changes others', () => {
		const { actions } = make()
		const made = withGameActions(actions.list(), {
			add: [{ id: 'td.sell', label: 'Sell', group: 'Towers', default: ['Delete'] }],
			hide: ['group.*', 'ping'],
			change: { idle: { default: ['F9'], label: 'Next idle builder' } }
		})
		expect(made.map((def) => def.id)).toEqual(['td.sell', 'slot.1', 'idle', 'follow', 'peek', 'select', 'menu'])
		const game = new Actions(made)
		expect(game.def('idle')?.label).toBe('Next idle builder')
		expect(game.bindings('idle')).toEqual([{ code: 'F9' }])
		expect(withGameActions(actions.list(), undefined)).toHaveLength(actions.list().length)
	})
})

describe('the list of what the keys do', () => {
	it('is made from the actions, with the keys they are on now', () => {
		const { actions } = make()
		const groups = shortcutsOf(actions)
		// the client's headings in their order
		expect(groups.map((group) => group.title)).toEqual(['Camera', 'Selecting', 'Orders', 'Heroes', 'Control groups', 'Interface'])
		const line = (does: string) => groups.flatMap((group) => group.shortcuts).find((shortcut) => shortcut.does === does)?.keys
		expect(line('Idle worker')).toBe('F8')
		expect(line('Follow')).toBe('Space (hold)')
		expect(line('Group 1')).toBe('1, Alt + 1')
		// what Shift means to a button is a line of its own
		expect(line('Select: adds')).toBe('Shift + Left click')
		// one with no key is not in it
		expect(line('Menu')).toBeUndefined()
		actions.bind('idle', ['Ctrl+KeyI'])
		expect(
			shortcutsOf(actions)
				.flatMap((group) => group.shortcuts)
				.find((shortcut) => shortcut.does === 'Idle worker')?.keys
		).toBe('Ctrl + I')
	})

	it('leaves out what the game has no use for: a hero’s keys with no hero, Gather with nothing that harvests', () => {
		const units = (...defs: Partial<UnitTypeDef>[]) => ({ units: { all: () => defs as UnitTypeDef[] } }) as Pick<Registry, 'units'>
		const knights = units({ id: 'knight', attacks: [{ damagePoint: 0.4 }] } as Partial<UnitTypeDef>)
		const applies = (id: string, registry: Pick<Registry, 'units'>, when?: string) => actionApplies({ id, when }, registry)
		expect(applies('card.attack', knights)).toBe(true)
		expect(applies('card.harvest', knights)).toBe(false)
		expect(applies('card.build-menu', knights)).toBe(false)
		expect(applies('hero.ability.1', knights, 'hero')).toBe(false)
		expect(applies('hero.select.1', knights)).toBe(false)
		expect(applies('worker.idle', knights)).toBe(false)
		expect(applies('camera.left', knights)).toBe(true)
		expect(applies('td.sell', knights)).toBe(true)
		const workers = units({ id: 'peasant', harvester: { ids: ['gold'] } } as Partial<UnitTypeDef>, { id: 'hero', hero: {} } as Partial<UnitTypeDef>)
		expect(applies('card.harvest', workers)).toBe(true)
		expect(applies('hero.select.1', workers)).toBe(true)
		// with no registry to ask, everything is listed
		expect(applies('card.harvest', undefined as never)).toBe(true)
		// the list of what the keys do takes the same say
		const { actions } = make()
		const titles = shortcutsOf(actions, { applies: (def) => def.group !== 'heroes' }).map((group) => group.title)
		expect(titles).toEqual(['Camera', 'Selecting', 'Orders', 'Control groups', 'Interface'])
	})

	it('says a family in one line: a row of keys from the first to the last', () => {
		const family = (id: string, keys: string[]): ActionDef => ({ id, label: id, group: 'groups', family: 'Select the group', default: keys })
		const groups = new Actions([1, 2, 3, 0].map((n) => family(`select.${n}`, [`Digit${n}`, `Alt+Digit${n}`])))
		expect(shortcutsOf(groups)[0].shortcuts[0]).toEqual({ keys: '1 to 0, Alt + 1 to 0', does: 'Select the group' })
		const abilities = new Actions(['Q', 'W', 'E'].map((letter) => ({ ...family(letter, [letter]), group: 'heroes', family: 'Abilities' })))
		expect(shortcutsOf(abilities)[0].shortcuts[0]).toEqual({ keys: 'Q  W  E', does: 'Abilities' })
	})
})
