import { createSignal, For, onCleanup, onMount, Show } from 'solid-js'
import type { HudClient } from '#client/client/hudClient'
import { Button } from '#client/ui/kit/index'
import { cn } from '#client/ui/kit/cn'
import { useWords } from '#client/ui/words'

/**
 * What the game itself puts on the HUD: its lines and its buttons, see `GameView.hud.status` and `GameView.hud.actions`
 *
 * @beta
 */
export function GamePanel(props: { client: HudClient }) {
	const game = () => props.client.ui.game()
	return (
		<Show when={game().lines.length || game().actions.length}>
			<Lines client={props.client} />
		</Show>
	)
}

/** The panel itself: in the middle of the top, or under it where something else is there (a clock, or what the player has) */
function Lines(props: { client: HudClient }) {
	const game = () => props.client.ui.game()
	// the game's lines and buttons are its own words
	const words = useWords()
	let panel!: HTMLDivElement
	// on a narrow screen the middle under the bar reaches the tray of buttons at its right: then the panel goes a line lower
	const [crowded, setCrowded] = createSignal(false)
	onMount(() => {
		const hud = panel.closest('[data-hud]')
		const row = () => hud?.querySelector('[data-hud-tray]')
		// only how wide the two are counts, which going lower does not change
		const check = () => {
			const there = row()?.getBoundingClientRect()
			const here = panel.getBoundingClientRect()
			setCrowded(!!there && there.width > 0 && here.right > there.left - 8)
		}
		const observer = new ResizeObserver(check)
		for (const element of [panel, hud, row()]) if (element) observer.observe(element)
		onCleanup(() => observer.disconnect())
	})
	return (
		<div
			ref={panel}
			class={cn(
				'panel absolute left-1/2 flex -translate-x-1/2 items-center gap-4 px-4 py-1.5 text-[15px] leading-[normal] font-bold',
				// under the clock, in a game that has one, and under what the player has where they would meet
				crowded() ? 'top-[118px]' : 'top-[72px]'
			)}
		>
			<For each={game().lines}>
				{(line) => (
					<span class={line.alarm ? 'text-danger' : 'text-foreground'} data-tip={line.title === undefined ? undefined : words.text(line.title)}>
						{words.text(line.text)}
					</span>
				)}
			</For>
			<For each={game().actions}>
				{(action) => (
					<Button
						size='sm'
						data-tip={action.description === undefined ? undefined : words.text(action.description)}
						disabled={!action.enabled}
						onClick={() => props.client.runAction(action.id)}
					>
						{words.text(action.label)}
					</Button>
				)}
			</For>
		</div>
	)
}
