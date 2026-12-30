/**
 * How long a line is on the screen and how the mouth goes with it, told from its words alone: the syllables by their vowels, a breath at a
 * comma, a longer one at a full stop. The mouth follows no sound (the lines are not spoken aloud), but it opens as often as the words have
 * syllables, wide on an "a" and hardly on an "i", and it is shut where the sentence is
 */
import { chance, clamp } from './sums'

/** Seconds a line shows: time to find it, then a little under three words a second, which the slower reader keeps up with */
export function readingTime(text: string): number {
	return Math.max(1.6, 0.8 + words(text).length * 0.34)
}

/** One opening of the mouth: when, how long, how wide (1 an open "a") */
export interface Syllable {
	at: number
	long: number
	wide: number
}

const VOWELS = /[aeiouy]+/gi
const WIDE: Record<string, number> = { a: 1, o: 0.85, e: 0.65, u: 0.5, i: 0.45, y: 0.4 }
/** Seconds a syllable takes, and the breaths after a word that ends in this */
const SYLLABLE = 0.17
const BREATHS: [RegExp, number][] = [
	[/(…|\.\.\.)["”’]?$/, 0.55],
	[/[.!?]["”’]?$/, 0.38],
	[/[,;:–—-]$/, 0.18]
]
const words = (text: string) => text.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word))

/** The mouth's openings of a line that is on the screen for `seconds`: said at the pace of speech, faster only where the line has less time */
export function syllablesOf(text: string, seconds: number): Syllable[] {
	const said: Syllable[] = []
	let at = 0
	let n = text.length
	for (const word of words(text)) {
		// (the silent "e" at a word's end opens no mouth)
		const vowels = word.replace(/([^aeiou])e(d|s)?([^a-z]*)$/i, '$1$3').match(VOWELS) ?? ['e']
		for (const vowel of vowels) {
			const long = SYLLABLE * (0.8 + chance(++n) * 0.45) * (vowel.length > 1 ? 1.2 : 1)
			said.push({ at, long, wide: (WIDE[vowel[0].toLowerCase()] ?? 0.6) * (0.75 + chance(n * 3) * 0.4) })
			at += long
		}
		at += 0.03 + (BREATHS.find(([end]) => end.test(word))?.[1] ?? 0)
	}
	const over = at / Math.max(seconds - 0.45, 0.3)
	return over > 1 ? said.map((each) => ({ ...each, at: each.at / over, long: each.long / over })) : said
}

/** How far open the mouth is at a second of the line, 0 to about 1.1 */
export function mouthAt(said: readonly Syllable[], at: number): number {
	let open = 0
	for (const { at: from, long, wide } of said) {
		if (from > at) break
		const t = (at - from) / (long * 1.25)
		if (t < 1) open = Math.max(open, wide * Math.sin(Math.PI * clamp(t)) ** 0.8)
	}
	return open
}

/** The seconds from a line's start to where its words are over */
export const spokenFor = (said: readonly Syllable[]) => (said.length ? said[said.length - 1].at + said[said.length - 1].long : 0)

// ---- what the hands do with it

/** What a line sounds like to the eye, by its words: which gestures go with it, the likeliest first */
export function gesturesFor(text: string): readonly string[] {
	const says = (words: RegExp) => words.test(text)
	if (says(/^(no|never|nobody|nothing)\b[^?]*$/i)) return says(/!/) ? ['waveAway', 'fist', 'shakeHead'] : ['shakeHead', 'waveAway']
	if (says(/\b(stop|wait|halt|hold)\b[^?]*[.!]/i)) return ['stop', 'openHand']
	if (says(/^(yes|aye|good|i know|then)\b/i)) return ['nod', 'openHand']
	if (says(/\b(sorry|dead|died|buried|lost|gone)\b|…/i)) return ['lookDown', 'shakeHead', 'openHand']
	if (says(/!/)) return ['fist', 'point', 'bothHands', 'waveAway']
	if (says(/\?/)) return ['openHand', 'leanIn', 'shrug', 'bothHands']
	if (says(/\b(there|here|that|those|east|west|north|south|gate|road)\b/i)) return ['point', 'openHand', 'nod']
	if (says(/\b(i|my|me)\b/i)) return ['ownBreast', 'openHand', 'nod']
	return ['openHand', 'nod', 'leanIn', 'bothHands', 'ownBreast']
}
