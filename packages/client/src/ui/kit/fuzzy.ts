import Fuse from 'fuse.js'
import type { MatchRange } from './search'

/*
 * The one place the fuzzy library (Fuse.js) is named: the kit's search (`search.ts`) asks a vocabulary of words which
 * of them a word typed nearly is, and gets each with how far off it was and the letters that matched. Swapping the
 * library means writing this file again, nothing else.
 */

/** A word of the vocabulary a word typed nearly is: how far off (0 the word itself, up to the threshold), and its letters that matched */
export interface NearWord {
	score: number
	ranges: MatchRange[]
}

/**
 * The letters a word is made of, as bits: `a` to `z` the first 26, digits one, anything else (another alphabet) one.
 * A word typed with `e` letters wrong at most shares all but `e` of its letters with the word it meant, so a word of
 * the vocabulary that shares fewer is never asked of the library (which is where the time goes)
 */
function lettersOf(word: string): number {
	let bits = 0
	for (let i = 0; i < word.length; i++) {
		const code = word.charCodeAt(i)
		if (code >= 97 && code <= 122) bits |= 1 << (code - 97)
		else if (code >= 48 && code <= 57) bits |= 1 << 26
		else bits |= 1 << 27
	}
	return bits
}

const countBits = (bits: number): number => {
	let count = 0
	while (bits) {
		bits &= bits - 1
		count++
	}
	return count
}

/**
 * The words a list's things are made of, asked which a word typed nearly is: a typo or two (`flsh` is `flash`,
 * `greves` is `greaves`), by how far a word may be from one found as a share of its letters (`threshold`)
 */
export class Vocabulary {
	private readonly letters: number[]

	constructor(
		private readonly words: readonly string[],
		private readonly threshold: number
	) {
		this.letters = words.map(lettersOf)
	}

	/** The words of the vocabulary `typed` nearly is, by word */
	find(typed: string): Map<string, NearWord> {
		const out = new Map<string, NearWord>()
		const errors = Math.floor(this.threshold * typed.length + 1e-9)
		const letters = lettersOf(typed)
		const shared = countBits(letters) - errors
		const shortest = typed.length - errors
		// only the words that could be it: long enough, with enough of its letters
		const candidates: string[] = []
		for (let i = 0; i < this.words.length; i++) {
			const word = this.words[i]!
			if (word.length < shortest || countBits(this.letters[i]! & letters) < shared) continue
			candidates.push(word)
		}
		if (!candidates.length) return out
		const fuse = new Fuse(candidates, {
			includeScore: true,
			includeMatches: true,
			// how near, not where in the word, and no shorter word favoured for its length
			ignoreLocation: true,
			ignoreFieldNorm: true,
			threshold: this.threshold,
			shouldSort: false,
			minMatchCharLength: 1
		})
		for (const result of fuse.search(typed)) {
			const indices = result.matches?.[0]?.indices ?? []
			out.set(result.item, { score: result.score ?? 0, ranges: indices.map(([from, to]): MatchRange => [from, to + 1]) })
		}
		return out
	}
}
