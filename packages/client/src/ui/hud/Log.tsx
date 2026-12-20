import { For, type JSX, Show } from 'solid-js'
import type { HudClient } from '#client/client/hudClient'
import { cn } from '#client/ui/kit/cn'
import { Button } from '#client/ui/kit/index'
import { missionTime } from './format'
import { frame } from './pieces/looks'
import { useWords } from '#client/ui/words'

/**
 * The message log (the part `log`): what was said on the screen and in the chat so far, the newest at the bottom, with
 * the time of the game it came at. Opened by the Log button of the top bar, its key (`log`), or `client.ui.setLogOpen`
 *
 * @beta
 */
export function MessageLog(props: { client: HudClient }): JSX.Element {
	const { ui } = props.client
	const words = useWords()
	const time = (tick: number) => missionTime(tick / props.client.session.tickRate)
	let list!: HTMLOListElement
	return (
		<Show when={ui.logOpen()}>
			<section
				class={frame({
					class: 'absolute top-[72px] left-1/2 grid max-h-[min(520px,60%)] w-[min(620px,70%)] -translate-x-1/2 animate-hud-in grid-rows-[auto_1fr]'
				})}
				aria-label={words.text('ui.log.label')}
				data-log
			>
				<header class='flex items-center justify-between border-b border-border px-4 py-2'>
					<h2 class='font-display text-[16px] leading-none font-bold text-accent'>{words.text('ui.log.title')}</h2>
					<Button size='sm' onClick={() => ui.setLogOpen(false)}>
						{words.text('ui.close')}
						{props.client.keys.key('back') ? ` (${props.client.keys.key('back')})` : ''}
					</Button>
				</header>
				<ol
					ref={(element) => {
						list = element
						// at the newest as it opens
						queueMicrotask(() => (list.scrollTop = list.scrollHeight))
					}}
					class='scroll-thin grid content-start gap-1 overflow-y-auto px-4 py-2.5 text-[14px]'
				>
					<For each={ui.log()} fallback={<li class='text-muted-foreground'>{words.text('ui.log.nothing')}</li>}>
						{(entry) => (
							<li class='flex gap-3' data-log-entry={entry.kind}>
								<span class='w-11 flex-none text-end text-[12px] text-muted-foreground tabular-nums'>{time(entry.tick)}</span>
								<span class={cn(entry.kind === 'error' ? 'text-danger' : 'text-foreground')}>
									<Show when={entry.name}>
										<b class='me-1.5' style={{ color: entry.color }}>
											{entry.name}:
										</b>
									</Show>
									{entry.text}
								</span>
							</li>
						)}
					</For>
				</ol>
			</section>
		</Show>
	)
}
