import { createSignal, For, Show } from 'solid-js'
import type { HudClient } from '#client/client/hudClient'
import { cn } from '#client/ui/kit/cn'
import { Button } from '#client/ui/kit/index'
import type { Words } from '#client/client/language'
import { useWords } from '#client/ui/words'
import { centered } from './console'

/** What keys do, as they are bound now (RV89): ` Ctrl+2 or Alt+Shift+2 saves.`, nothing for an action on no key */
const keysSay = (client: HudClient, words: Words, action: string, does: string): string => {
	const keys = client.keys.keys(action)
	return keys.length ? ` ${words.text(does, { keys: keys.reduce((first, second) => words.text('ui.or', { first, second })) })}` : ''
}

/** The ten numbers a control group can have, in the order of their keys */
const GROUP_NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0]

/**
 * The control groups, one slot for every number, above the minimap. A click selects a group, a right click forgets it,
 * and a group dragged onto another slot takes that number: the group that was there takes the one it came from.
 * Nothing is shown until there is a group
 *
 * @beta
 */
export function Groups(props: { client: HudClient }) {
	const groups = () => props.client.ui.groups()
	const [dragged, setDragged] = createSignal<number | null>(null)
	const [over, setOver] = createSignal<number | null>(null)
	const words = useWords()
	const drop = (to: number) => {
		const from = dragged()
		if (from !== null) props.client.controller.moveGroup(from, to)
		setDragged(null)
		setOver(null)
	}
	return (
		<Show when={groups().length || props.client.ui.selection().length}>
			<div
				class={cn(
					'absolute flex gap-[3px] [filter:drop-shadow(0_3px_5px_rgb(0_0_0/0.7))]',
					// over the minimap in the corners; over what is selected, on the console's edge, where it is centred (`HudConsole`)
					centered(props.client)
						? 'start-(--vg-hud-middle-start) bottom-[calc(var(--vg-hud-console-height)+8px)]'
						: 'start-4 bottom-[calc(var(--vg-hud-minimap-width)+34px)]'
				)}
				aria-label={words.text('ui.groups.label')}
				data-groups
			>
				<For each={GROUP_NUMBERS}>
					{(number) => {
						const group = () => groups().find((candidate) => candidate.number === number)
						return (
							<Show
								when={group()}
								fallback={
									<Button
										variant='bare'
										class={cn(
											'vg-hollow pointer-events-auto grid h-[30px] w-6 place-content-center text-[11px] font-bold text-muted-foreground/60 hover:text-metal-light',
											over() === number && 'shadow-[inset_0_0_0_1px_var(--vg-metal-light)]'
										)}
										tip={words.text('ui.groups.empty', {
											number,
											keys: props.client.keys
												.keys(`group.assign.${number}`)
												.map((key) => `, ${key}`)
												.join('')
										})}
										onClick={() => props.client.controller.assignGroup(number)}
										onDragOver={(event) => {
											event.preventDefault()
											setOver(number)
										}}
										onDragLeave={() => setOver(null)}
										onDrop={() => drop(number)}
									>
										{number}
									</Button>
								}
							>
								{(group) => (
									<Button
										variant='bare'
										class={cn('vg-plate pointer-events-auto relative flex h-[30px] items-center gap-1 px-1 tabular-nums', {
											'opacity-50': dragged() === number,
											'shadow-[inset_0_0_0_1px_var(--vg-foreground)]!': over() === number && dragged() !== number
										})}
										draggable='true'
										aria-pressed={group().active ? 'true' : 'false'}
										tip={words.text('ui.groups.group', {
											number,
											members: group().members,
											keys:
												keysSay(props.client, words, `group.assign.${number}`, 'ui.groups.keys.save') +
												keysSay(props.client, words, `group.forget.${number}`, 'ui.groups.keys.forget')
										})}
										onClick={(event) => props.client.controller.recallGroup(number, event.shiftKey)}
										onContextMenu={(event) => {
											event.preventDefault()
											props.client.controller.deleteGroup(number)
										}}
										onDragStart={(event) => {
											event.dataTransfer?.setData('text/plain', String(number))
											setDragged(number)
										}}
										onDragEnd={() => {
											setDragged(null)
											setOver(null)
										}}
										onDragOver={(event) => {
											event.preventDefault()
											setOver(number)
										}}
										onDragLeave={() => setOver(null)}
										onDrop={() => drop(number)}
									>
										<strong class='vg-key-letter font-display text-[13px] normal-nums'>{number}</strong>
										<Show when={group().icon}>
											<img class='size-6 border border-shade object-cover' src={group().icon} alt='' draggable={false} />
										</Show>
										<span class='text-[11px] font-bold text-foreground [text-shadow:0_1px_2px_#000]'>{group().count}</span>
									</Button>
								)}
							</Show>
						)
					}}
				</For>
			</div>
		</Show>
	)
}
