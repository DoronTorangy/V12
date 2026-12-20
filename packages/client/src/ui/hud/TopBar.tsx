/**
 * What the bar along the top has of the client's that is not a button: what the game is (`title`), the frames a
 * second (`perf`). The bar itself, with its three places, is a part of the HUD's list (`parts.tsx`)
 */
import { createMemo, type JSX, Show } from 'solid-js'
import type { HudClient } from '#client/client/hudClient'
import { useWords } from '#client/ui/words'

/** What the game is, at the left of the bar: its name in the display face, and a line under it (`ui.title`) @beta */
export function Title(props: { client: HudClient }): JSX.Element {
	const title = () => props.client.ui.title()
	// the game's own words
	const words = useWords()
	return (
		<Show when={title()}>
			{(title) => (
				<div class='ms-2 grid min-w-0 leading-[1.1]' data-title>
					<span class='vg-engraved truncate font-display text-[13px] font-black text-metal-light'>{words.text(title().title)}</span>
					<Show when={title().subtitle}>
						<span class='truncate text-[10px] text-muted-foreground [text-shadow:0_1px_2px_#000]'>{words.text(title().subtitle!)}</span>
					</Show>
				</div>
			)}
		</Show>
	)
}

/** The frames a second, and the time to the simulation and back where it runs elsewhere @beta */
export function Perf(props: { client: HudClient }): JSX.Element {
	const stats = () => props.client.ui.stats()
	const words = useWords()
	const tone = createMemo(() => (stats().fps >= 50 ? 'text-success' : stats().fps >= 30 ? 'text-warning' : 'text-danger'))
	return (
		<div
			class='grid min-w-[44px] justify-items-end text-[9px] leading-[1.05] font-medium text-muted-foreground uppercase [text-shadow:0_1px_2px_#000]'
			data-perf
		>
			<span>
				<b class={`text-[12px] font-bold tabular-nums ${tone()}`}>{stats().fps}</b> {words.text('ui.perf.fps')}
			</span>
			<Show when={stats().ping !== undefined}>
				<span>
					<b class='text-[12px] font-bold text-foreground tabular-nums'>{stats().ping}</b> {words.text('ui.perf.ms')}
				</span>
			</Show>
		</div>
	)
}
