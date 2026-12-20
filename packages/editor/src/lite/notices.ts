/**
 * A part of the editor's stage under the type the editor's own files hold it by: what the real thing behind it has is
 * the real thing's (its functions called on it, what is set on it set on it), what is laid over it (`extras`) comes
 * first, and anything else read of it is a function that does nothing, said once in the log by its name
 * (`notYet`). Never a throw: a panel that reaches what is not on this path yet goes on.
 */
import { notYet } from './client'

export function faceOf<T>(target: object | (() => object | undefined), extras: object, name: string): T {
	const real = () => (typeof target === 'function' ? (target as () => object | undefined)() : target) as Record<string, unknown> | undefined
	const over = extras as Record<string, unknown>
	const nothing = () => undefined
	return new Proxy(
		{},
		{
			get(_, key) {
				if (typeof key === 'symbol') return undefined
				if (key in over) return over[key]
				const of = real()
				if (of && key in of) {
					const value = of[key]
					return typeof value === 'function' ? (value as (...given: unknown[]) => unknown).bind(of) : value
				}
				if (key === 'then' || key === 'toJSON') return undefined
				notYet(undefined, `${name}.${key}`)
				return nothing
			},
			set(_, key, value) {
				if (typeof key === 'symbol') return true
				if (key in over) over[key] = value
				else {
					const of = real()
					if (of) of[key] = value
				}
				return true
			},
			has(_, key) {
				return typeof key === 'string' && (key in over || key in (real() ?? {}))
			}
		}
	) as T
}
