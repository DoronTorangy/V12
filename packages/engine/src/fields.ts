import type { Vec2 } from './math'

/**
 * Checkers for what comes in from the outside, like the commands of a player. On a server that is whatever
 * anyone sends, so nothing is taken on trust: a checker either hands back the value as the type it promises,
 * or throws `Invalid` saying what is wrong with it, and where (`td.intro.lanes[2].items[0].at is a number`): the
 * commands of a player, a cinematic's file, a lane's own items and the game's other files are checked by these alike.
 *
 * ```ts
 * const fields = { building: id, unitType: string, queue: optional(bool) }
 * type Fields = Checked<typeof fields> // { building: number; unitType: string; queue?: boolean }
 * ```
 *
 * @beta
 */
export type Check<T> = (value: unknown, path: string) => T

/**
 * A set of named checkers: what an object must have
 *
 * @beta
 */
export type Fields = Record<string, Check<unknown>>

type Out<C> = C extends Check<infer T> ? T : never
/** The fields a checker lets be left out: the ones it may hand back `undefined` for */
type OptionalKeys<F extends Fields> = { [K in keyof F]: undefined extends Out<F[K]> ? K : never }[keyof F]

/**
 * The type a set of checkers hands back. Fields that may be left out are optional
 *
 * @beta
 */
export type Checked<F extends Fields> = {
	[K in keyof F as K extends OptionalKeys<F> ? never : K]: Out<F[K]>
} & {
	[K in OptionalKeys<F>]?: Exclude<Out<F[K]>, undefined>
}

/**
 * The error a checker throws for a value that is not what was wanted; its message says where and what
 *
 * @beta
 */
export class Invalid extends Error {}

const fail = (path: string, wanted: string): never => {
	throw new Invalid(`${path} is ${wanted}`)
}

/**
 * Whether a value is a plain object (not a list, not null): what most of a file's fields are
 *
 * @beta
 */
export const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/** The longest string accepted. Ids and names are short; nothing needs more */
const MAX_STRING = 200
/** The most ids accepted in one list: more than anyone can select */
const MAX_IDS = 1000

/**
 * Checks a value is true or false and gives it, or throws `Invalid`
 *
 * @beta
 */
export const bool: Check<boolean> = (value, path) => (typeof value === 'boolean' ? value : fail(path, 'true or false'))

/**
 * Any finite number
 *
 * @beta
 */
export const number: Check<number> = (value, path) => (typeof value === 'number' && Number.isFinite(value) ? value : fail(path, 'a number'))

/**
 * A whole number, 0 or more
 *
 * @beta
 */
export const index: Check<number> = (value, path) =>
	Number.isInteger(value) && (value as number) >= 0 ? (value as number) : fail(path, 'a whole number, 0 or more')

/**
 * The id of an entity or a player
 *
 * @beta
 */
export const id: Check<number> = (value, path) => (Number.isInteger(value) && (value as number) >= 0 ? (value as number) : fail(path, 'an id'))

/**
 * Any number of seconds: a finite number, not below 0
 *
 * @beta
 */
export const seconds: Check<number> = (value, path) => {
	const n = number(value, path)
	return n >= 0 ? n : fail(path, 'a number of seconds, not below 0')
}

/**
 * Words of any length: what a file says (a line of dialog, a name), not what a player sends (`string`)
 *
 * @beta
 */
export const text: Check<string> = (value, path) => (typeof value === 'string' ? value : fail(path, 'text'))

/**
 * A colour as the client draws it: `[r, g, b]`, each a number
 *
 * @beta
 */
export const rgb: Check<[number, number, number]> = (value, path) =>
	Array.isArray(value) && value.length === 3 && value.every((n) => typeof n === 'number' && Number.isFinite(n))
		? [value[0], value[1], value[2]]
		: fail(path, 'a colour: [r, g, b]')

/**
 * A list of anything, or none for one left out: each of its values checked by the caller, by its own path
 *
 * @beta
 */
export const list: Check<unknown[]> = (value, path) => (value === undefined ? [] : Array.isArray(value) ? value : fail(path, 'a list'))

/**
 * Checks a value is text of at most 200 characters and gives it, or throws `Invalid`
 *
 * @beta
 */
export const string: Check<string> = (value, path) =>
	typeof value === 'string' && value.length <= MAX_STRING ? value : fail(path, `text of at most ${MAX_STRING} characters`)

/**
 * Checks a value is a list of at most 1000 entity ids and gives it, or throws `Invalid`
 *
 * @beta
 */
export const ids: Check<number[]> = (value, path) => {
	if (!Array.isArray(value) || value.length > MAX_IDS) fail(path, `a list of at most ${MAX_IDS} ids`)
	return (value as unknown[]).map((item, i) => id(item, `${path}[${i}]`))
}

/**
 * Checks a value is a point `{ x, z }` of numbers and gives it, or throws `Invalid`
 *
 * @beta
 */
export const point: Check<Vec2> = (value, path) => {
	if (typeof value !== 'object' || value === null) fail(path, 'a point: { x, z }')
	const { x, z } = value as Record<string, unknown>
	return { x: number(x, `${path}.x`), z: number(z, `${path}.z`) }
}

/**
 * What may be left out
 *
 * @beta
 */
export function optional<T>(check: Check<T>): Check<T | undefined> {
	return (value, path) => (value === undefined ? undefined : check(value, path))
}

/**
 * One of a few fixed values
 *
 * @beta
 */
export function oneOf<const T extends readonly (string | number)[]>(...values: T): Check<T[number]> {
	return (value, path) => (values.includes(value as T[number]) ? (value as T[number]) : fail(path, `one of ${values.join(', ')}`))
}

/**
 * An object with these fields. Fields that are not asked for are dropped, so nothing unchecked gets through
 *
 * @beta
 */
export function object<F extends Fields>(fields: F): Check<Checked<F>> {
	return (value, path) => {
		if (typeof value !== 'object' || value === null || Array.isArray(value)) fail(path, 'an object')
		const source = value as Record<string, unknown>
		const result: Record<string, unknown> = {}
		for (const key in fields) {
			const checked = fields[key](source[key], path ? `${path}.${key}` : key)
			if (checked !== undefined) result[key] = checked
		}
		return result as Checked<F>
	}
}
