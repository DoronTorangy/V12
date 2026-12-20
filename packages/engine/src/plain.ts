/**
 * A copy of a value that is plain data all the way down: numbers, text, lists and plain objects, which is what a
 * file and a wire can carry. Throws when something in it is not (a `Map`, a class, a function), saying where:
 * `what` is whose data it is ("Save", "Map"), `where` the path so far, `advice` what to do about it
 *
 * @beta
 */
export function plain(value: unknown, where: string, what: string, advice = ''): unknown {
	if (value === null || value === undefined || typeof value === 'number' || typeof value === 'string' || typeof value === 'boolean') return value
	if (Array.isArray(value)) return value.map((item, i) => plain(item, `${where}[${i}]`, what, advice))
	if (typeof value === 'object') {
		const prototype = Object.getPrototypeOf(value)
		if (prototype !== Object.prototype && prototype !== null) {
			throw new Error(`${what}: ${where} is a ${prototype?.constructor?.name ?? 'thing'}, not plain data${advice && `: ${advice}`}`)
		}
		const copy: Record<string, unknown> = {}
		for (const [key, item] of Object.entries(value)) if (item !== undefined) copy[key] = plain(item, `${where}.${key}`, what, advice)
		return copy
	}
	throw new Error(`${what}: ${where} is a ${typeof value}, not plain data`)
}

/**
 * The plain data of a value, and the paths of what was left out of it for not being plain (`settings.economy.workersPer`):
 * a plain object's fields each kept or left out, a list as a whole. For what keeps the data of something that may hold
 * code beside it (a computer player's options)
 */
export function plainParts(value: unknown, where = ''): { kept: unknown; dropped: string[] } {
	const prototype = typeof value === 'object' && value !== null && !Array.isArray(value) ? Object.getPrototypeOf(value) : undefined
	if (prototype === Object.prototype || prototype === null) {
		const kept: Record<string, unknown> = {}
		const dropped: string[] = []
		for (const [key, item] of Object.entries(value as object)) {
			if (item === undefined) continue
			const part = plainParts(item, where ? `${where}.${key}` : key)
			if (part.kept !== undefined) kept[key] = part.kept
			dropped.push(...part.dropped)
		}
		return { kept, dropped }
	}
	try {
		return { kept: plain(value, where, 'Plain parts'), dropped: [] }
	} catch {
		return { kept: undefined, dropped: [where] }
	}
}
