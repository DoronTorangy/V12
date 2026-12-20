import type { EditorClient } from '#editor/editor/EditorClient'
import { byCollectionEntries } from '#editor/editor/map/collections'
import { EditorSelection, type SelectionHost } from './selection'

/*
 * The Inspector's pin (EDF7, as Unity's lock): the Inspector kept on the things it shows while others are picked, to
 * edit them, or to drop a row of the Hierarchy on one of their fields. The pinned things are a selection of their own
 * (`PinnedSelection`: the same rules, none of the drawing); the Inspector is drawn for a view of the editor whose
 * selection is that one (`EditorPin.view`), so that everything it edits goes to the pinned things.
 */

/**
 * The selection of the things the Inspector is pinned to: as the editor's selection is, but drawn nowhere and told to
 * nobody (no rings, no `selection` event on the bus)
 *
 * @internal
 */
export class PinnedSelection extends EditorSelection {
	private readonly pinHost: SelectionHost
	constructor(host: SelectionHost) {
		super(host)
		this.pinHost = host
	}
	protected override changed(): void {
		this.version++
		this.pinHost.changes.mark('selection')
	}
}

/**
 * What the pin part reaches of the editor: these, and nothing else of it
 *
 * @beta
 */
export type PinHost = Pick<EditorClient, 'changes' | 'say' | 'selection'> & SelectionHost

/**
 * The Inspector pinned to what was selected: the pinned things stay in it while others are picked in the scene or the
 * Hierarchy, and what is changed in it is changed on them. Gone when the things are (deleted, or undone away)
 *
 * A part of the editor, as it gives it (`editor.pin`)
 *
 * @beta
 */
export class EditorPin {
	private pinned?: PinnedSelection
	private proxied?: EditorClient

	constructor(private readonly host: PinHost) {}

	/** Whether the Inspector is pinned */
	get on(): boolean {
		return !!this.pinned
	}

	/** The things it is pinned to, as selected (nothing when it is not pinned) */
	get selection(): EditorSelection | undefined {
		return this.pinned
	}

	/** Pins the Inspector to what is selected now. False (and nothing pinned) with nothing selected */
	pin(): boolean {
		const { host } = this
		if (!host.selection.count()) {
			host.say('Select something to pin the Inspector to')
			return false
		}
		const pinned = new PinnedSelection(host)
		pinned.replace(Object.fromEntries(byCollectionEntries(host.selection.selectionIds()).map(([kind, ids]) => [kind, [...ids]])))
		this.pinned = pinned
		this.proxied = undefined
		host.changes.mark('selection')
		return true
	}

	/** Lets the Inspector follow what is selected again */
	unpin(): void {
		if (!this.pinned) return
		this.pinned = undefined
		this.proxied = undefined
		this.host.changes.mark('selection')
	}

	/** Pinned if it is not, unpinned if it is (the key): with nothing to pin to, nothing happens */
	toggle(): void {
		if (this.pinned) this.unpin()
		else this.pin()
	}

	/** After the map changed: what was pinned and is gone let go of, and the pin with the last of it */
	dropMissing(): void {
		if (!this.pinned) return
		this.pinned.dropMissing()
		if (!this.pinned.count()) this.unpin()
	}

	/**
	 * The editor as the pinned Inspector sees it: the same, but for its `selection`, which is the pinned things. The
	 * parts that reach the selection through the editor (the clipboard, prefabs) see it so too. Nothing without a pin
	 */
	view(): EditorClient | undefined {
		const { pinned } = this
		if (!pinned) return undefined
		return (this.proxied ??= scoped(this.host as unknown as EditorClient, pinned))
	}
}

/** The editor, with another selection: methods run on the view, so what they reach through `this` is the other selection */
function scoped(editor: EditorClient, selection: EditorSelection): EditorClient {
	const bound = new WeakMap<object, Map<unknown, unknown>>()
	const parts = new WeakMap<object, object>()
	const wrap = <T extends object>(target: T, host: () => object): T => {
		const proxy: T = new Proxy(target, {
			get(object, key) {
				if (object === editor && key === 'selection') return selection
				if (key === 'host' && object !== editor) return host()
				const value = Reflect.get(object, key, object)
				if (typeof value === 'function') {
					let own = bound.get(object)
					if (!own) bound.set(object, (own = new Map()))
					let made = own.get(value)
					if (!made) own.set(value, (made = value.bind(proxy)))
					return made
				}
				// a part of the editor (it keeps the editor as its `host`): drawn for the same view
				if (object === editor && value && typeof value === 'object' && (value as { host?: unknown }).host === editor) {
					let part = parts.get(value)
					if (!part) parts.set(value, (part = wrap(value, () => view)))
					return part
				}
				return value
			},
			set(object, key, value) {
				return Reflect.set(object, key, value, object)
			}
		})
		return proxy
	}
	const view: EditorClient = wrap(editor, () => view)
	return view
}
