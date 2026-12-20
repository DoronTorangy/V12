import { createMemo, For, type JSX } from 'solid-js'
import { cn } from './cn'
import { fuzzyRank, type MatchRange, mergeRanges } from './search'

/**
 * What `Highlight` is given: a text, and the letters of it that matched, either found here from the words typed
 * (`query`, as the kit's search finds them: as typed, or nearly) or given (`ranges`, a `SearchHit`'s)
 *
 * @beta
 */
export interface HighlightProps {
	/** The text shown */
	text: string
	/** The words typed: the letters of the text they were found in are marked. Nothing typed marks nothing */
	query?: string
	/** The letters to mark, given (a `SearchMatch.ranges`): instead of finding them from `query` */
	ranges?: readonly MatchRange[]
	/** For the whole of it */
	class?: string
	/** For each run of letters marked: the theme's mark when left out */
	markClass?: string
}

/**
 * A text with the letters the search found marked: a row of a list searched by typing (`SearchSelect`, `ListPanel`,
 * the palette). Given the words typed, it finds them as the kit's search does (`fuzzyRank`: as typed, or a typo's
 * nearest); given ranges, it marks those
 *
 * @beta
 */
export function Highlight(props: HighlightProps): JSX.Element {
	const pieces = createMemo((): { text: string; lit: boolean }[] => {
		const text = props.text
		const ranges = mergeRanges(props.ranges ?? (props.query?.trim() ? (fuzzyRank(text, props.query)?.ranges ?? []) : []))
		if (!ranges.length) return [{ text, lit: false }]
		const out: { text: string; lit: boolean }[] = []
		let at = 0
		for (const [from, to] of ranges) {
			if (from >= text.length) break
			if (from > at) out.push({ text: text.slice(at, from), lit: false })
			out.push({ text: text.slice(from, Math.min(to, text.length)), lit: true })
			at = Math.min(to, text.length)
		}
		if (at < text.length) out.push({ text: text.slice(at), lit: false })
		return out
	})
	return (
		<span class={props.class} data-highlight>
			<For each={pieces()}>
				{(piece) =>
					piece.lit ? (
						<mark class={cn('rounded-[2px] bg-accent/25 text-inherit', props.markClass)} data-highlight-match>
							{piece.text}
						</mark>
					) : (
						piece.text
					)
				}
			</For>
		</span>
	)
}
