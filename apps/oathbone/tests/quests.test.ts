/** The quest scroll (`src/look/quests.ts`): what is written on it, line by line, for what the game says of its objectives */
import { describe, expect, it } from 'vitest'
import { scrollRows, torn } from '../src/look/quests'

const wording = { title: 'Objectives', optional: 'Optional' }
/** Lines of at most so many letters, broken between words: the scroll's own breaks by the width of its hand */
const wrap =
	(most: number) =>
	(words: string): string[] => {
		const lines: string[] = []
		for (const word of words.split(' ')) {
			const last = lines[lines.length - 1]
			if (last !== undefined && `${last} ${word}`.length <= most) lines[lines.length - 1] = `${last} ${word}`
			else lines.push(word)
		}
		return lines
	}

const objectives = [
	{ id: 'hold', text: 'Hold the causeway until noon', required: true, status: 'open' as const },
	{ id: 'wagons', text: 'Save the wagons', required: true, status: 'open' as const, progress: 3 / 8, count: { value: 3, max: 8 } },
	{ id: 'bridge', text: 'Burn the bridge', required: true, status: 'done' as const, progress: 1, count: { value: 2, max: 2 } },
	{ id: 'word', text: 'Send word to the harbor', required: false, status: 'failed' as const, reason: 'The rider never arrived.' },
	{ id: 'vaela', text: 'Keep Vaela alive', required: false, status: 'open' as const, detail: 'She will not thank you for it.' }
]

describe('what is written on the quest scroll', () => {
	const rows = scrollRows(objectives, wording, wrap(16))
	const said = rows.filter((row) => row.kind !== 'gap').map((row) => `${row.kind}: ${row.words}`)

	it('is what must be done under its heading, then what may be under its own', () => {
		expect(said).toEqual([
			'head: Objectives',
			'line: Hold the',
			'line: causeway until',
			'line: noon',
			'line: Save the wagons',
			'count: 3 of 8',
			'line: Burn the bridge',
			'head: Optional',
			'line: Send word to the',
			'line: harbor',
			'small: The rider never',
			'small: arrived.',
			'line: Keep Vaela alive',
			'small: She will not',
			'small: thank you for',
			'small: it.'
		])
	})

	it('marks the first and the last line of each objective: where its ring is drawn, and a failed one’s blot', () => {
		const hold = rows.filter((row) => row.kind === 'line' && row.objective?.id === 'hold')
		expect(hold.map((row) => [!!row.first, !!row.last])).toEqual([
			[true, false],
			[false, false],
			[false, true]
		])
	})

	it('writes a count only under one that is still open, and why only under one that failed', () => {
		expect(rows.some((row) => row.kind === 'count' && row.objective?.id === 'bridge')).toBe(false)
		const open = scrollRows([{ ...objectives[3], status: 'open' }], wording, wrap(40))
		expect(open.some((row) => row.kind === 'small')).toBe(false)
	})

	it('leaves a heading out that has nothing under it', () => {
		expect(scrollRows(objectives.slice(0, 2), wording, wrap(40)).filter((row) => row.kind === 'head')).toHaveLength(1)
		expect(scrollRows([], wording, wrap(40))).toEqual([])
	})
})

describe('the paper’s torn sides', () => {
	it('are torn in a little everywhere, deeper here and there, and never as far as the writing', () => {
		let deepest = 0
		for (const right of [false, true])
			for (let y = 0; y < 6000; y += 7) {
				const deep = torn(y, right)
				expect(deep).toBeGreaterThan(0)
				deepest = Math.max(deepest, deep)
			}
		expect(deepest).toBeGreaterThan(40)
		// (the writing starts 96 pixels in at the left; its marks stand before that, and the right margin is 84)
		expect(deepest).toBeLessThan(150)
	})
})
