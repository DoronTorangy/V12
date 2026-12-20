import { Show } from 'solid-js'
import type { HudClient } from '#client/client/hudClient'
import { useWords } from '#client/ui/words'
import { missionTime } from './format'
import { Glyph } from './pieces/glyphs'

/**
 * The hour, in a crest hanging from the middle of the top (`.vg-crest`): the sun or the moon, the time, and what comes
 * next ("DAY · DUSK IN 1:12"), a gem of the skin's under it. Nothing in a game without days
 *
 * @beta
 */
export function Clock(props: { client: HudClient }) {
	const clock = () => props.client.ui.clock()
	const words = useWords()
	return (
		<Show when={clock()}>
			{(clock) => (
				<div class='vg-crest flex flex-col items-center pt-[5px]' data-tip={words.text(clock().night ? 'night' : 'day')} data-clock>
					<span class='flex items-center gap-2'>
						{/* the sun and the moon keep their colours whatever the skin */}
						<span class={clock().night ? 'text-[#c9d4ff]' : 'text-gold'}>
							<Glyph name={clock().night ? 'night' : 'day'} size={17} />
						</span>
						<span class='text-[23px] leading-none font-bold tracking-[0.04em] text-[#fff6dc] tabular-nums [text-shadow:0_2px_0_#000,0_0_7px_rgb(0_0_0/0.9)]'>
							{clock().time}
						</span>
					</span>
					<span class='mt-[3px] font-display text-[9px] leading-none font-bold tracking-[0.08em] text-muted-foreground uppercase tabular-nums [text-shadow:0_1px_2px_#000]'>
						{words.text(clock().night ? 'ui.clock.night' : 'ui.clock.day')}
						<Show when={clock().next}>
							{(next) => ` · ${words.text('ui.clock.next', { phase: next().phase, time: missionTime(next().seconds) })}`}
						</Show>
					</span>
					<span class='vg-gem absolute top-[47px] left-1/2 -translate-x-1/2' aria-hidden='true' />
				</div>
			)}
		</Show>
	)
}
