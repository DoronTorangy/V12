import { type Check, errorFields, Invalid, isObject } from '@v12-engine/engine'
import { createSignal } from 'solid-js'
import type { KeptStorage } from '@v12-engine/client'
import { clientLog } from '@v12-engine/client/common'

/*
 * What the editor keeps in this browser (design review D26): each record under its name, as JSON, read through its
 * shape, the engine's checkers (`Check`). No versions: what no longer reads as its shape says is started anew. The
 * records and their names are in docs/editor/files.md (What the editor keeps). Each is kept in the editor's app's storage (its runtime's
 * `KeptStorage`, C8/D12): two apps of a page with their own prefixes keep their own.
 */

/**
 * A record kept in this browser under one name, read through its shape: what reads is given back, anything else
 * (nothing kept, not JSON, what the shape refuses) is the record as at first
 *
 * @internal
 */
export interface KeptRecord<T> {
	readonly name: string
	/** What a text kept says, through the shape */
	parse(text: string | null | undefined): T
	/** What is kept now, in an app's storage (the editor's `runtime.storage`) */
	read(storage: KeptStorage): T
	/** Kept in an app's storage, or none for nothing */
	write(value: T | undefined, storage: KeptStorage): void
}

/**
 * What a text kept in this browser says, through its shape: the fallback for nothing, what is not JSON, or what the
 * shape refuses (`what` says it in the log)
 *
 * @internal
 */
export function parseKept<T>(text: string | null | undefined, shape: Check<T>, fallback: () => T, what: string): T {
	if (!text) return fallback()
	try {
		return shape(JSON.parse(text), '')
	} catch (error) {
		clientLog.debug('editor', `${what}, kept in this browser, could not be read: started anew`, { error: errorFields(error) })
		return fallback()
	}
}

/**
 * A record kept in this browser: its name, its shape, and what it is where nothing reads (`what` says it in the log)
 *
 * @internal
 */
export function keptRecord<T>(name: string, shape: Check<T>, fallback: () => T, what = name): KeptRecord<T> {
	const parse = (text: string | null | undefined): T => parseKept(text, shape, fallback, what)
	return {
		name,
		parse,
		read: (storage) => parse(storage.read(name)),
		write: (value, storage) => storage.keep(name, value === undefined ? null : JSON.stringify(value))
	}
}

/**
 * A field of a kept record read as far as it can be: the fallback where it is not what `check` takes, the rest kept
 *
 * @internal
 */
export const orElse =
	<T>(check: Check<T>, fallback: T): Check<T> =>
	(value, path) => {
		try {
			return check(value, path)
		} catch (error) {
			if (error instanceof Invalid) return fallback
			throw error
		}
	}

/**
 * A number held between two, rounded where it is to be whole
 *
 * @internal
 */
export const within =
	(min: number, max: number, whole = false): Check<number> =>
	(value, path) => {
		if (typeof value !== 'number' || !Number.isFinite(value)) throw new Invalid(`${path} is a number`)
		return Math.min(Math.max(whole ? Math.round(value) : value, min), max)
	}

/**
 * A list of what `check` takes, what it does not left out, and at most `most` of them
 *
 * @internal
 */
export const listOf =
	<T>(check: Check<T>, most = Infinity): Check<T[]> =>
	(value, path) => {
		if (!Array.isArray(value)) throw new Invalid(`${path} is a list`)
		const out: T[] = []
		for (const [i, each] of value.entries()) {
			if (out.length >= most) break
			try {
				out.push(check(each, `${path}[${i}]`))
			} catch (error) {
				if (!(error instanceof Invalid)) throw error
			}
		}
		return out
	}

/**
 * A record by names of what `check` takes, what it does not (or a name `named` refuses) left out
 *
 * @internal
 */
export const recordOf =
	<T>(check: Check<T>, named: (name: string) => boolean = () => true): Check<Record<string, T>> =>
	(value, path) => {
		if (!isObject(value)) throw new Invalid(`${path} is an object`)
		const out: Record<string, T> = {}
		for (const [name, each] of Object.entries(value)) {
			if (!named(name)) continue
			try {
				out[name] = check(each, path ? `${path}.${name}` : name)
			} catch (error) {
				if (!(error instanceof Invalid)) throw error
			}
		}
		return out
	}

/** Anything a record holds, as it was kept */
const anything: Check<unknown> = (value) => value

/** How long after a kept value changed it is written down, in milliseconds */
const KEEP_AFTER = 300

/**
 * Values kept in this browser under one name, as JSON: read once, written a moment after a change (and as the page
 * goes). What a panel's state (`panel.state`) and the editor's shared values (`editor.shared`, with `keep`) are kept
 * in: one of these per game and panel, or per game. Shared by whoever asks for the name, as panels open and close
 *
 * @internal
 */
export class KeptValues {
	/** Those asked for, by the storage they are kept in and their name: one for each, whoever asks */
	private static readonly all = new WeakMap<KeptStorage, Map<string, KeptValues>>()
	/** Every one there is, to write what waits as the page goes */
	private static readonly waiting = new Set<KeptValues>()
	private static leaving = false
	static of(name: string, storage: KeptStorage): KeptValues {
		let named = KeptValues.all.get(storage)
		if (!named) KeptValues.all.set(storage, (named = new Map()))
		let kept = named.get(name)
		if (!kept) named.set(name, (kept = new KeptValues(name, storage)))
		// what was waiting is written as the page goes
		if (!KeptValues.leaving && typeof window !== 'undefined') {
			KeptValues.leaving = true
			window.addEventListener('pagehide', () => {
				for (const each of KeptValues.waiting) each.flush()
			})
		}
		return kept
	}

	readonly values: Record<string, unknown>
	/** Written with every change, for what reads through Solid */
	readonly version = createSignal(0, { equals: false })
	private timer: ReturnType<typeof setTimeout> | undefined

	private readonly record: KeptRecord<Record<string, unknown>>

	private constructor(
		name: string,
		private readonly storage: KeptStorage
	) {
		this.record = keptRecord(name, recordOf(anything), () => ({}))
		this.values = this.record.read(storage)
	}

	set(key: string, value: unknown): void {
		if (Object.is(this.values[key], value)) return
		this.values[key] = value
		this.version[1](0)
		clearTimeout(this.timer)
		KeptValues.waiting.add(this)
		this.timer = setTimeout(() => this.flush(), KEEP_AFTER)
	}
	/** Written now: what changed and was waiting */
	flush(): void {
		if (this.timer === undefined) return
		clearTimeout(this.timer)
		this.timer = undefined
		KeptValues.waiting.delete(this)
		this.record.write(Object.keys(this.values).length ? this.values : undefined, this.storage)
	}
}
