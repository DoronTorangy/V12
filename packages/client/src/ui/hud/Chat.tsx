import { createSignal, Show } from 'solid-js'
import type { HudClient } from '#client/client/hudClient'
import { Button, Label, TextField } from '#client/ui/kit/index'
import { overMap } from './pieces/looks'
import { cn } from '#client/ui/kit/cn'
import { centered } from './console'
import { Key } from '@solid-primitives/keyed'
import { useWords } from '#client/ui/words'

/**
 * The lines of chat, for a while each, and the line to type in once Enter opens it: Enter sends it, Esc closes it,
 * Tab switches between the side and everyone. What is typed and not sent is kept when the line loses the focus (a
 * click on the map), there again as it opens; Esc throws it away (RV29)
 *
 * @beta
 */
export function Chat(props: { client: HudClient }) {
	const ui = () => props.client.ui
	const close = () => ui().setChatOpen(null)
	const [draft, setDraft] = createSignal('')
	const words = useWords()
	return (
		<div
			class={cn(
				`absolute grid w-[340px] gap-0.5 text-[14px] ${overMap}`,
				// beside the minimap in the corners; over the card's side of the console where it is centred (`HudConsole`)
				centered(props.client)
					? 'end-(--vg-hud-console-end) bottom-[calc(var(--vg-hud-console-height)+48px)]'
					: 'bottom-[200px] start-[calc(var(--vg-hud-minimap-width)+90px)]'
			)}
		>
			<Key each={ui().chatLines()} by={(line) => line.id}>
				{(line) => {
					const said = () => (
						<>
							<Show when={line().to === 'all'}>
								<span class='text-muted-foreground'>{words.text('ui.chat.all')} </span>
							</Show>
							<Show when={line().to === 'observers'}>
								<span class='text-muted-foreground'>{words.text('ui.chat.observers')} </span>
							</Show>
							<span class='font-bold' style={{ color: line().color }}>
								{words.text('ui.chat.name', { name: line().name })}
							</span>{' '}
							{line().text}
						</>
					)
					// a line about a spot of the map (a ping's): a click looks there
					return (
						<Show when={line().at} fallback={<p class='text-foreground'>{said()}</p>}>
							{(at) => (
								<Button
									variant='ghost'
									size='sm'
									class='pointer-events-auto h-auto justify-start px-0 py-0 text-start text-[14px] font-normal text-foreground [text-shadow:inherit]'
									data-chat-at
									onClick={() => props.client.camera.lookAt(at())}
								>
									<span>{said()}</span>
								</Button>
							)}
						</Show>
					)
				}}
			</Key>
			<Show when={ui().chatOpen()}>
				{(to) => (
					<Label class='panel flex items-center gap-2 px-2 py-1 [text-shadow:none]'>
						<span class='text-[13px] whitespace-nowrap text-accent'>{words.text(to() === 'all' ? 'ui.chat.toAll' : 'ui.chat.toAllies')}</span>
						<TextField
							size='sm'
							class='min-w-0 flex-1'
							maxlength={160}
							value={draft()}
							ref={(element) => queueMicrotask(() => element.focus())}
							onInput={(event) => setDraft(event.currentTarget.value)}
							onBlur={close}
							onKeyDown={(event) => {
								// the game's keys are not for what is typed here
								event.stopPropagation()
								if (event.key === 'Escape') {
									setDraft('')
									close()
								} else if (event.key === 'Tab') {
									event.preventDefault()
									ui().setChatOpen(to() === 'all' ? 'allies' : 'all')
								} else if (event.key === 'Enter') {
									const text = event.currentTarget.value.trim()
									if (text) props.client.controller.chat(text, to())
									setDraft('')
									close()
								}
							}}
						/>
					</Label>
				)}
			</Show>
		</div>
	)
}
