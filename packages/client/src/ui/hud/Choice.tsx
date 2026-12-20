import { createSignal, For, onCleanup, Show } from 'solid-js'
import type { ChoiceLook, ChoiceProps } from '#client/client/cinematics/choice'
import type { HudClient } from '#client/client/hudClient'
import type { ChoiceShown } from '#client/client/ui'
import { hasOwn, OwnPiece } from '#client/ui/kit/Own.tsx'
import { panelButton } from './format'
import { Button } from '#client/ui/kit/index'
import { useWords } from '#client/ui/words'

/**
 * The choice a cinematic asks (cinematic plan C3): its question and its answers, each with its key (1, 2, 3...), a
 * bar of the time left where it waits only so long. A click on an answer picks it, as its key does (the cinematic
 * hears the keys). Four ways: the look declared (`GameView.cinematics.choice`: where, how wide), a menu of the game's own as a
 * component or an element (`ChoiceLook.component`, `mount`), or the whole part drawn by the game (`hud.widgets: [{ id: 'choice', component }]`)
 *
 * @beta
 */
export function Choice(props: { client: HudClient }) {
	const shown = () => props.client.ui.choice()
	return (
		<Show when={shown()} keyed>
			{(menu) => <Menu client={props.client} menu={menu} />}
		</Show>
	)
}

function Menu(props: { client: HudClient; menu: ChoiceShown }) {
	const { client, menu } = props
	const look = (): ChoiceLook => client.view.cinematics?.choice ?? {}
	const box = () => client.ui.screenBox()
	// the game's words, in the player's language where it has them
	const words = useWords()
	return (
		<Show
			when={hasOwn(look()) && look()}
			fallback={
				<div
					class={panelButton('pointer-events-auto absolute grid gap-1.5 px-3.5 py-3 text-start')}
					style={{
						left: `${(box().x + box().w / 2) * 100}%`,
						...(look().position === 'bottom'
							? { bottom: `calc(${(1 - box().y - box().h) * 100}% + 6%)`, transform: 'translateX(-50%)' }
							: { top: `${(box().y + box().h / 2) * 100}%`, transform: 'translate(-50%, -50%)' }),
						width: `${look().width ?? 420}px`,
						'max-width': 'calc(100% - 32px)'
					}}
					data-choice={menu.name}
					role='menu'
					aria-label={menu.question === undefined ? words.text('ui.choice.choose') : words.text(menu.question)}
				>
					<Show when={menu.question}>
						{(question) => <strong class='font-display text-[17px] leading-[normal] text-accent'>{words.text(question())}</strong>}
					</Show>
					<For each={menu.options}>
						{(option) => (
							<Button
								variant='bare'
								class='flex items-center gap-2.5 rounded-panel px-2 py-1.5 text-start text-[15px] text-foreground hover:bg-panel-raised focus-visible:bg-panel-raised'
								role='menuitem'
								data-answer={option.id}
								onClick={(event) => {
									event.stopPropagation()
									menu.pick(option.id)
								}}
							>
								<kbd class='grid min-w-6 place-content-center rounded border border-border-strong px-1 font-mono text-[12px] text-muted-foreground'>
									{option.key}
								</kbd>
								<span>{words.text(option.label)}</span>
							</Button>
						)}
					</For>
					<Show when={menu.seconds}>{(seconds) => <TimeLeft since={menu.since} seconds={seconds()} />}</Show>
				</div>
			}
		>
			{(own) => (
				<OwnPiece
					class='pointer-events-none absolute inset-0 [&>*]:pointer-events-auto'
					data-hud-part='choice'
					own={own()}
					given={{ client: client, menu, pick: menu.pick } satisfies ChoiceProps}
				/>
			)}
		</Show>
	)
}

/** A bar of the time left to answer, emptying on the screen's time */
function TimeLeft(props: { since: number; seconds: number }) {
	const [left, setLeft] = createSignal(1)
	let frame = requestAnimationFrame(function tick() {
		const now = Math.max(0, 1 - (performance.now() - props.since) / 1000 / props.seconds)
		setLeft(now)
		// (empty, it asks for no more frames)
		if (now > 0) frame = requestAnimationFrame(tick)
	})
	onCleanup(() => cancelAnimationFrame(frame))
	return (
		<span class='mt-1 block h-1 overflow-hidden rounded-full bg-panel-raised' data-choice-time>
			<span class='block h-full bg-accent' style={{ width: `${left() * 100}%` }} />
		</span>
	)
}
