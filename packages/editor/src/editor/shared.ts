import { createSignal, untrack } from 'solid-js'
import type { GeneratorOptions } from '@v12-engine/engine'
import type { KeptStorage } from '@v12-engine/client'
import { pageStorage } from '@v12-engine/client/common'
import { KeptValues } from './kept'
import type { PlayCheats } from './cheats'
import { errorFields } from '@v12-engine/engine'
import { clientLog } from '@v12-engine/client/common'

/*
 * Values two panels both follow (`editor.shared`): the picked wave, a filter by player. One value per key, made the
 * first time it is asked for; read as a Solid accessor or `get()`, changed with `set`, followed with `subscribe`.
 * Kept in this browser with `{ keep: true }`, as a panel's state is.
 */

/**
 * The editor's shared values by key, each with its type: the editor's own, and a game's. A game adds its own by
 * declaration merging, as `EditorEvents`, so `editor.shared('td.wave', 0)` knows what the wave is:
 *
 * ```ts
 * declare module '@v12-engine/editor' {
 * 	interface EditorSharedValues {
 * 		'td.wave': number
 * 	}
 * }
 * ```
 *
 * The editor's own: `play.as` (the player the map is played here as, none for the first) and `play.revealed`
 * (without the fog), what the Play menu sets; `play.panels` (the panels of Play here open as it last stopped);
 * `play.cheats` (what the Cheats panel picked)
 *
 * @beta
 */
export interface EditorSharedValues {
	/** The player the map is played as in Play here; none plays as the first */
	'play.as': number | undefined
	/** Whether Play here shows the map without the fog of war */
	'play.revealed': boolean
	/** The panels of Play here (`when: 'play'`) open as it last stopped: opened by themselves as it starts again. Kept */
	'play.panels': string[]
	/** What the Cheats panel of Play here picked (how much, what to spawn, which item, what level), for its keys too. Kept */
	'play.cheats': PlayCheats
	/** What New map from a generator was set to last, for the next time it opens: the size, players, symmetry and parameters */
	'generate.last': Omit<GeneratorOptions, 'seed'> | undefined
	/** What was dragged out of the Content drawer, to be kept as used once the scene takes it (`droppedFromContent`) */
	'content.carried': string | undefined
}

/**
 * A value the panels share (`editor.shared`): `value()` or `value.get()` reads it (the first follows in Solid),
 * `value.set(next)` (or a function of what it was) changes it, and `subscribe(listener)` is told of each change,
 * with the value, giving back what stops it
 *
 * @beta
 */
export interface EditorShared<T> {
	/** Reads the value, like `get()`; in Solid it follows the value */
	(): T
	/** Reads the value */
	get(): T
	/** Changes the value to `value`, or to what a function of the value it was gives; the subscribers are told */
	set(value: T | ((was: T) => T)): void
	/** Calls `listener` with the new value on each change; gives back what stops it */
	subscribe(listener: (value: T) => void): () => void
	/** Its key */
	readonly key: string
}

/**
 * What `editor.shared` takes besides the key and what it starts as
 *
 * @beta
 */
export interface SharedOptions {
	/** Kept in this browser for the next time, per game: a choice, not what is being edited */
	keep?: boolean
}

/** One shared value as it is held: the truth is the plain field; the signal only says it changed */
interface Entry {
	value: unknown
	keep: boolean
	readonly version: ReturnType<typeof createSignal<number>>
	readonly listeners: Set<(value: unknown) => void>
}

/**
 * The editor's shared values, by key (`editor.shared`), there as long as the editor is
 *
 * @internal
 */
export class SharedValues {
	private readonly entries = new Map<string, Entry>()
	private kept: KeptValues | undefined

	constructor(
		private readonly game: () => string,
		/** Where what is kept is kept: the editor's app's storage, asked as it is first needed */
		private readonly storage: () => KeptStorage = () => pageStorage
	) {}

	/**
	 * The value of a key: made the first time, as `initial` (or as it was kept, with `keep`), and the same one each
	 * time after, whatever `initial` says then
	 */
	shared<T>(key: string, initial: T, options: SharedOptions = {}): EditorShared<T> {
		let entry = this.entries.get(key)
		if (!entry) {
			let value: unknown = initial
			if (options.keep) {
				const kept = this.keptValues()
				if (key in kept.values) value = kept.values[key]
			}
			entry = { value, keep: !!options.keep, version: createSignal(0, { equals: false }), listeners: new Set() }
			this.entries.set(key, entry)
		} else if (options.keep && !entry.keep) {
			// kept from now on: written as it is
			entry.keep = true
			this.keptValues().set(key, entry.value)
		}
		const held = entry
		const get = (): T => {
			held.version[0]()
			return held.value as T
		}
		const value = (() => get()) as EditorShared<T>
		value.get = get
		value.set = (next) => this.set(key, held, typeof next === 'function' ? (next as (was: T) => T)(untrack(get)) : next)
		value.subscribe = (listener) => {
			held.listeners.add(listener as (value: unknown) => void)
			return () => void held.listeners.delete(listener as (value: unknown) => void)
		}
		Object.defineProperty(value, 'key', { value: key })
		return value
	}

	/** Whether there is a value of that key already */
	has(key: string): boolean {
		return this.entries.has(key)
	}

	/** Every key there is, in the order they were made */
	keys(): string[] {
		return [...this.entries.keys()]
	}

	/** Writes down now what is kept and was waiting */
	flush(): void {
		this.kept?.flush()
	}

	private set(key: string, entry: Entry, next: unknown): void {
		if (Object.is(entry.value, next)) return
		entry.value = next
		entry.version[1](0)
		if (entry.keep) this.keptValues().set(key, next)
		for (const listener of [...entry.listeners]) {
			try {
				listener(next)
			} catch (error) {
				clientLog.error('editor', `what follows the shared value ${key} failed`, { key, error: errorFields(error) })
			}
		}
	}

	private keptValues(): KeptValues {
		return (this.kept ??= KeptValues.of(`editor-shared:${this.game()}`, this.storage()))
	}
}
