import { formatTime } from '@v12-engine/client/common'
import { For, Index, Show } from 'solid-js'
import type { createScript } from '#editor/editor/cinematicAuthoring'

import type { CinematicModel } from '#editor/editor/cinematicModel'
import { Button, cn, TextField } from '@v12-engine/client/kit'
import { Icon } from './icons'
import { iconButton, labelButton, note } from './shared'

/*
 * The Cinematic panel's script view (CN41): every line of the cinematic in the order said, a row each, its time, who
 * says it and its words, changed where they are. A row picked selects its line and moves the playhead to it. The
 * keyboard: ↑ and ↓ go from row to row, Enter puts a line in after this one, Ctrl (⌘)+Shift+Backspace takes it out, Esc
 * gives the keys back to the panel
 */

const apple = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform ?? '')

/**
 * The script of the cinematic open, in the place of the timeline
 *
 * @internal
 */
export function CinematicScript(props: { model: CinematicModel; script: ReturnType<typeof createScript>; focus: () => void }) {
	let list!: HTMLDivElement
	const { script, model } = props
	/** The field of a row (`speaker` or `text`) given the keyboard, once it is drawn */
	const focusRow = (row: number, field = 'text') =>
		queueMicrotask(() => {
			const input = list?.querySelector<HTMLInputElement>(`[data-script-row="${row}"] [data-script-field="${field}"]`)
			input?.focus()
			input?.select()
		})
	const keys = (event: KeyboardEvent, row: number, field: string) => {
		const line = script.lines()[row]
		if (!line) return
		const mod = apple ? event.metaKey : event.ctrlKey
		if (event.key === 'Enter' && !event.isComposing) {
			event.preventDefault()
			const made = script.add(line)
			if (made !== undefined) focusRow(made)
		} else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
			event.preventDefault()
			const to = row + (event.key === 'ArrowDown' ? 1 : -1)
			const next = script.lines()[to]
			if (next) {
				script.pick(next)
				focusRow(to, field)
			}
		} else if (event.key === 'Backspace' && mod && event.shiftKey) {
			event.preventDefault()
			script.remove(line)
			focusRow(Math.min(row, script.lines().length - 1), field)
		} else if (event.key === 'Escape') {
			event.preventDefault()
			props.focus()
		}
	}
	return (
		<div class='flex min-h-0 flex-1 flex-col' data-cinematic-script>
			<datalist id='cinematic-speakers'>
				<For each={script.speakers()}>{(speaker) => <option value={speaker} />}</For>
			</datalist>
			<div ref={list} class='min-h-0 flex-1 overflow-y-auto px-2 py-1'>
				<Show when={script.lines().length} fallback={<p class={note}>No lines yet: add one at the playhead, or Insert › Dialog exchange.</p>}>
					<div class='grid grid-cols-[auto_10rem_1fr_auto] items-center gap-x-1.5 gap-y-0.5'>
						<Index each={script.lines()}>
							{(line, row) => {
								const picked = () => {
									const items = model.selection().items
									return items.length === 1 && items[0].lane === line().ref.lane && items[0].index === line().ref.index
								}
								return (
									<div
										class={cn('contents', { '[&>*]:bg-accent/10': picked() })}
										data-script-row={row}
										onFocusIn={() => script.pick(line())}
										onClick={(event) => !(event.target as HTMLElement).closest('input, button') && script.pick(line())}
									>
										<Button
											variant='bare'
											class='h-7 rounded px-1 text-left font-mono text-[12px] text-muted-foreground tabular-nums hover:text-foreground'
											data-tip={`To ${formatTime(line().at, model.fps)}, on the lane ${line().ref.lane}; the line selected`}
											onClick={() => script.pick(line())}
										>
											{formatTime(line().at, model.fps)}
										</Button>
										<TextField
											size='sm'
											list='cinematic-speakers'
											aria-label='Who says it'
											data-script-field='speaker'
											disabled={script.locked(line())}
											value={line().speaker}
											onValue={(speaker) => script.setSpeaker(line(), speaker)}
											onKeyDown={(event) => keys(event, row, 'speaker')}
										/>
										<TextField
											size='sm'
											aria-label='The line'
											placeholder='What is said'
											data-script-field='text'
											disabled={script.locked(line())}
											value={line().text}
											onValue={(text) => script.setText(line(), text)}
											onKeyDown={(event) => keys(event, row, 'text')}
										/>
										<div class='flex items-center'>
											<Button
												variant='bare'
												class={iconButton}
												tip='A line after this one (Enter)'
												aria-label='Add a line after'
												onClick={() => {
													const made = script.add(line())
													if (made !== undefined) focusRow(made)
												}}
											>
												<Icon name='add' size={14} />
											</Button>
											<Button
												variant='bare'
												class={iconButton}
												tip={`Delete the line (${apple ? '⌘' : 'Ctrl'}+Shift+Backspace)`}
												aria-label='Delete the line'
												onClick={() => script.remove(line())}
											>
												<Icon name='delete' size={14} />
											</Button>
										</div>
									</div>
								)
							}}
						</Index>
					</div>
				</Show>
			</div>
			<div class='flex flex-none items-center gap-1 border-t border-border px-2 py-1'>
				<Button
					variant='bare'
					class={labelButton}
					tip='A line at the playhead, on the first dialog lane (one made where there is none)'
					onClick={() => {
						const made = script.add()
						if (made !== undefined) focusRow(made)
					}}
					data-script-add
				>
					<Icon name='add' size={14} />
					Add a line at the playhead
				</Button>
				<span class='flex-1' />
				<span class={note}>
					{script.lines().length} line{script.lines().length === 1 ? '' : 's'}. ↑ ↓ go from line to line, Enter adds one after, {apple ? '⌘' : 'Ctrl'}
					+Shift+Backspace deletes it, Esc goes back to the panel’s keys
				</span>
			</div>
		</div>
	)
}
