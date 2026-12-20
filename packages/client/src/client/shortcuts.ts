import { type ActionDef, type Actions, type Binding, isPointer, keyName, sameBinding, showBinding } from './actions'
import { ACTION_GROUPS } from './gameActions'

/**
 * One thing a key or the mouse does
 *
 * @beta
 */
export interface Shortcut {
	/** The keys or the mouse action, as written for the player: `Shift+Click` */
	keys: string
	/** What it does, in words */
	does: string
}

/**
 * Shortcuts that belong together, under one heading
 *
 * @beta
 */
export interface ShortcutGroup {
	/** The heading of the group */
	title: string
	/** The group's shortcuts, in order */
	shortcuts: Shortcut[]
}

/**
 * Everything the keys and the mouse do in a game, for the list the player can open: made from the actions
 * (`client.keys`), each with the keys it is on now, so that the list cannot say something else than the keys do. Read
 * in a component, it follows the keys as the player changes them. What no key does (the wheel, the edges of the
 * screen) is said after the actions of its heading. A heading with nothing under it is left out
 *
 * @beta
 */
export function shortcutsOf<C>(
	actions: Pick<Actions<C>, 'list' | 'bindings'>,
	/** Which actions are listed, where not all are: those of any use in the game (`actionApplies`) */
	options: { applies?: (def: ActionDef<C>) => boolean } = {}
): ShortcutGroup[] {
	const byGroup = new Map<string, ActionDef<C>[]>()
	for (const def of actions.list()) {
		if (options.applies && !options.applies(def)) continue
		byGroup.set(def.group, [...(byGroup.get(def.group) ?? []), def])
	}
	// the client's headings first, in their order, then the game's own
	const order = [
		...Object.keys(ACTION_GROUPS).filter((group) => byGroup.has(group)),
		...[...byGroup.keys()].filter((group) => !(group in ACTION_GROUPS))
	]
	return order.map((group) => {
		const defs = byGroup.get(group)!
		const shortcuts: Shortcut[] = []
		for (let i = 0; i < defs.length; i++) {
			const def = defs[i]
			// those of a family next to each other are one line: the ten control groups, the keys of a hero's abilities
			const family = [def]
			if (def.family) while (defs[i + 1]?.family === def.family) family.push(defs[++i])
			if (family.length > 1) {
				const keys = familyKeys(family.map((each) => actions.bindings(each.id)))
				if (keys) shortcuts.push({ keys, does: def.family! })
				continue
			}
			const bindings = actions.bindings(def.id)
			if (!bindings.length) continue
			const keys = bindings.map(showBinding).join(', ')
			shortcuts.push({ keys: def.held ? `${keys} (hold)` : keys, does: def.hint ?? def.label })
			// what Shift held with a button means is a line of its own: with a key, it is said once for the heading
			if (def.pointer && def.shift)
				shortcuts.push({ keys: bindings.map((bound) => showBinding({ ...bound, shift: true })).join(', '), does: `${def.label}: ${def.shift}` })
		}
		return { title: ACTION_GROUPS[group] ?? group, shortcuts: [...shortcuts, ...(NOTES[group] ?? [])] }
	})
}

/** A key that is one of a row (`1`, `F4`): a family on such keys is said from the first to the last */
const inRow = (binding: Binding) => !isPointer(binding) && /^(Digit|F)\d+$/.test(binding.code)

/**
 * The keys of a family in a few words: `Q  W  E  R`, or from the first to the last for a row of them (`1 to 0`,
 * `Ctrl + 1 to 0`), for each key every one of them has
 */
function familyKeys(family: (readonly Binding[])[]): string {
	const having = family.filter((bindings) => bindings.length)
	if (!having.length) return ''
	const said: string[] = []
	for (let i = 0; i < Math.min(...having.map((bindings) => bindings.length)); i++) {
		const keys = having.map((bindings) => bindings[i])
		const [first] = keys
		const last = keys[keys.length - 1]
		const sameHeld = keys.every((key) => sameBinding({ ...key, code: 'X' } as Binding, { ...first, code: 'X' } as Binding))
		if (keys.length > 2 && sameHeld && keys.every(inRow))
			said.push(`${showBinding(first)} to ${isPointer(last) ? showBinding(last) : keyName(last.code)}`)
		else said.push(keys.map(showBinding).join('  '))
	}
	return said.join(', ')
}

/** What no action does, and the player should know all the same: said after the actions of its heading */
const NOTES: Record<string, Shortcut[]> = {
	camera: [
		{ keys: 'Screen edges', does: 'Scroll' },
		{ keys: 'Wheel', does: 'Zoom' },
		{ keys: 'The minimap', does: 'The button that selects looks there. The one that orders sends the selection there' }
	],
	orders: [
		{ keys: 'Shift + an order', does: 'Do it after what is already ordered' },
		{ keys: 'Order on the minimap', does: 'Sends the selection there' }
	],
	heroes: [
		{ keys: 'Pointer over an ability', does: 'Shows on the ground how far it reaches and what it covers' },
		{ keys: '⚡ button', does: 'Quick cast: a key casts where the pointer is, without a click' }
	],
	groups: [
		{
			keys: 'Groups above the minimap',
			does: 'Click selects, right click forgets, drag onto another number to move it there. A click on an empty number saves what is selected as it'
		}
	],
	interface: [{ keys: '⤢  🔊  📊', does: 'Full screen, sound, frame statistics: top right' }]
}
