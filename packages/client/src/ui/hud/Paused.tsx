import { createSignal, onCleanup, Show } from 'solid-js'
import type { HudClient } from '#client/client/hudClient'
import { Button, Panel } from '#client/ui/kit/index'
import { useWords } from '#client/ui/words'

/**
 * The game paused by the server, for everyone (`client.endings.paused()`): who paused it, how long until it goes on by
 * itself, and a button to let it go on, for a pause a player asked for. Nothing while it goes on
 *
 * @beta
 */
export function PausedBanner(props: { client: HudClient }) {
	const paused = () => props.client.endings.paused()
	const words = useWords()
	return (
		<Show when={paused()}>
			{(pause) => {
				// the time left counted down while it is paused, not for the whole game (RV29)
				const [now, setNow] = createSignal(Date.now())
				const timer = setInterval(() => setNow(Date.now()), 250)
				onCleanup(() => clearInterval(timer))
				const left = () => {
					const until = pause().until
					return until === undefined ? undefined : Math.max(0, Math.ceil((until - now()) / 1000))
				}
				return (
					<Panel class='absolute top-28 left-1/2 flex -translate-x-1/2 items-center gap-3 px-4 py-2 text-[14px]' role='status' data-paused>
						<span>
							{pause().player === undefined
								? words.text('ui.paused.title')
								: pause().player === props.client.session.playerId
									? words.text('ui.paused.you')
									: words.text('ui.paused.by', { name: pause().name ?? words.text('ui.paused.someone') })}
							<Show when={left() !== undefined}>
								<span class='ms-2 text-[12px] text-muted-foreground'>{words.text('ui.paused.left', { seconds: left()! })}</span>
							</Show>
						</span>
						<Show when={pause().player !== undefined}>
							<Button size='sm' onClick={() => props.client.endings.resume()}>
								{words.text('ui.paused.resume')}
							</Button>
						</Show>
					</Panel>
				)
			}}
		</Show>
	)
}
