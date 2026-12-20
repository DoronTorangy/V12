import { formatTime } from '@v12-engine/client/common'
import { Show } from 'solid-js'
import type { LaneDef, LaneItem } from '@v12-engine/client'
import { type ItemRef, setSelected } from '#editor/editor/cinematic'
import type { CinematicInspection } from '#editor/editor/cinematicModel'
import { findById, idOf, setItemId } from '#editor/editor/cinematicPins'
import { Button, TextField, Toggle } from '@v12-engine/client/kit'
import { heardLength } from './ClipWaveform'
import { labelButton, note, row, rowName } from './shared'

/*
 * What the Inspector shows of an item for code: its name (`id`), which code reaches it by while it plays
 * (`cut.runningOf(id)`) and hears it begin and end by (`item:<id>:start`, `item:<id>:end`); and, for a clip that
 * plays a file, whether it lasts as long as the file (`whole`)
 */

/**
 * The name of the one item selected, for code: changed, what is pinned to it follows; one another item has is refused
 *
 * @internal
 */
export function CinematicItemId(props: { inspection: CinematicInspection; refs: readonly ItemRef[]; item: LaneItem }) {
	const { inspection } = props
	const set = (typed: string) => {
		const ref = props.refs[0]
		const def = inspection.def()
		const name = typed.trim()
		if (def && name && name !== idOf(props.item) && findById(def, name)) return inspection.editor.say(`Another item is called "${name}" already`)
		inspection.edit('Name an item of the cinematic', (now, selection) => ({ def: setItemId(now, ref, name || undefined), selection }))
	}
	return (
		<Show when={props.refs.length === 1}>
			<div
				class={row}
				data-field='id'
				data-tip='Its name for code: cut.runningOf(name) while it plays (a video’s CutVideo, a sound’s handle), the hooks item:name:start and item:name:end; and for pins. Saved in the file'
			>
				<span class={rowName}>Name</span>
				<TextField
					size='sm'
					class='flex-1'
					aria-label='Its name for code'
					placeholder='for code: item:<name>:start'
					value={idOf(props.item) ?? ''}
					onChange={(event) => set(event.currentTarget.value)}
				/>
			</div>
		</Show>
	)
}

/**
 * Whether the clips selected last as long as the file they play (`whole`): its length known, their `for` kept at it
 * (what the cinematic's length goes by), and set again to it where the file changed
 *
 * @internal
 */
export function CinematicWholeField(props: { inspection: CinematicInspection; lane: LaneDef; items: readonly LaneItem[] }) {
	const { inspection } = props
	const length = () => {
		const lengths = props.items.map((item) => heardLength(inspection.editor, props.lane, item))
		return lengths.every((each) => each !== undefined && Math.abs(each - lengths[0]!) < 1e-3) ? lengths[0] : undefined
	}
	const whole = () => props.items.every((item) => !!(item as { whole?: boolean }).whole)
	const stale = () => {
		const known = length()
		return whole() && known !== undefined && props.items.some((item) => Math.abs(((item as { for?: number }).for ?? -1) - known) > 1 / 60)
	}
	const tidy = (seconds: number) => Math.round(seconds * 1000) / 1000
	const set = (on: boolean) =>
		inspection.edit('As long as its file', (now, selection) => {
			const locked = { locked: inspection.locked() }
			const marked = setSelected(now, selection, 'whole', on || undefined, locked)
			const known = length()
			return on && known !== undefined ? setSelected(marked.def, marked.selection, 'for', tidy(known), locked) : marked
		})
	return (
		<div class='grid gap-1' data-field='whole'>
			<div
				class={row}
				data-tip='Over as the file it plays ends, however long that is (the game is told: whole). Its For is kept at the file’s length here'
			>
				<span class={rowName}>Length</span>
				<Toggle
					on={whole()}
					label={length() !== undefined ? `As long as its file (${formatTime(length()!)})` : 'As long as its file'}
					onValue={set}
				/>
			</div>
			<Show when={stale()}>
				<div class='flex items-center gap-1'>
					<p class={note}>The file is {formatTime(length()!)} long now</p>
					<Button variant='bare' class={labelButton} onClick={() => set(true)}>
						Match it
					</Button>
				</div>
			</Show>
		</div>
	)
}
