/** The id of a set closest to one that is not in it, when one is close enough to have been meant: what a check says was meant */
export function nearestId(id: string, known: Iterable<string>): string | undefined {
	let best: string | undefined
	let least = Math.max(2, Math.floor(id.length / 3)) + 1
	for (const other of known) {
		const distance = editDistance(id.toLowerCase(), other.toLowerCase())
		if (distance < least) {
			least = distance
			best = other
		}
	}
	return best
}

/**
 * How many letters have to be changed, added or taken away to make one word of another: what says which id was meant
 *
 * @beta
 */
export function editDistance(a: string, b: string): number {
	let row = Array.from({ length: b.length + 1 }, (_, i) => i)
	for (let i = 1; i <= a.length; i++) {
		const next = [i]
		for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
		row = next
	}
	return row[b.length]
}
