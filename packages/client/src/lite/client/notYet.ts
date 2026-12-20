/**
 * What of the client is not on the renderer of our own yet: each a stand-in that does nothing and says so once in
 * the console, by its name, so that a game's code that reaches it goes on and what is missing is read off the console
 * (`TODO(lite)` beside each in `LiteGameClient.ts`). Never a throw.
 */
import type { Logger } from '@v12-engine/engine'
import { clientLog } from '#client/client/log'

const said = new Set<string>()

/**
 * Says once that something is not on the renderer's path yet
 *
 * @beta
 */
export function notYet(log: Pick<Logger, 'warn'> | undefined, what: string): void {
	if (said.has(what)) return
	said.add(what)
	;(log ?? clientLog).warn('lite', `${what}: not on the lite path yet`)
}

/**
 * What was said to be missing so far, in the order it was reached: for a script that lists it
 *
 * @beta
 */
export function notYetSaid(): string[] {
	return [...said]
}

/**
 * A part of the client that is not there yet, under its name: what `known` has is itself; anything else read of it is
 * a function that does nothing and gives nothing, said once by its name the first time it is read. It is no promise
 * (`then` is not there), so what awaits it goes on
 *
 * @beta
 */
export function notYetPart<T extends object>(log: Pick<Logger, 'warn'> | undefined, name: string, known: Partial<T> = {}): T {
	const nothing = () => undefined
	return new Proxy(known as T, {
		get(target, key, receiver) {
			if (typeof key === 'symbol' || key in target) return Reflect.get(target, key, receiver)
			if (key === 'then' || key === 'toJSON') return undefined
			notYet(log, `${name}.${key}`)
			return nothing
		},
		set(target, key, value, receiver) {
			if (typeof key === 'symbol' || key in target) return Reflect.set(target, key, value, receiver)
			notYet(log, `${name}.${String(key)}`)
			return true
		}
	})
}
