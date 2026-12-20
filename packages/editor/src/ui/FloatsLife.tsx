import { Show } from 'solid-js'
import type { EaseRegistry, FloatDef } from '@v12-engine/client'
import { Select } from '@v12-engine/client/kit'
import { InCode, FloatNumberRow, FloatRow, FloatSelectRow, type SetField, FloatToggleRow } from './FloatsRows'
import { Motions } from './FloatsMotions'

/*
 * The Words panel's life and merge fields (design review D18): how long words live and where they start; how hits
 * become one. What is written is the model's
 */

/**
 * How long it lives and where it starts: seconds, fade, on the unit, offset, spread, follow, within, most, drawn how
 *
 * @internal
 */
export function LifeFields(props: { field: (path: string) => unknown; set: SetField }) {
	const render = () => props.field('render')
	return (
		<>
			<FloatNumberRow
				label='Seconds'
				path='seconds'
				field={props.field}
				set={props.set}
				step={0.1}
				min={0.05}
				placeholder='1.4'
				tip='How long it is up'
			/>
			<FloatSelectRow
				label='Fade'
				path='fade'
				field={props.field}
				set={props.set}
				none='Out (opacity)'
				options={[
					{ value: 'shrink', label: 'Shrinks away' },
					{ value: 'none', label: 'Not at all' }
				]}
				tip='How it goes at the end'
			/>
			<FloatSelectRow
				label='At'
				path='at'
				field={props.field}
				set={props.set}
				none='Its head'
				options={[
					{ value: 'chest', label: 'Its middle' },
					{ value: 'feet', label: 'Its feet' }
				]}
				tip='Where on the unit it starts'
			/>
			<FloatNumberRow label='Offset aside' path='offset.x' field={props.field} set={props.set} placeholder='0' tip='Pixels to the right' />
			<FloatNumberRow
				label='Offset down'
				path='offset.y'
				field={props.field}
				set={props.set}
				placeholder='0'
				tip='Pixels down (up below 0): over a plate'
			/>
			<FloatNumberRow
				label='Spread'
				path='spread'
				field={props.field}
				set={props.set}
				min={0}
				placeholder='0'
				tip='Pixels: a random start aside within so much'
			/>
			<FloatToggleRow
				label='Follows'
				field='follow'
				on={props.field('follow') !== false}
				onValue={(on) => props.set('follow', on ? undefined : false, false)}
				tip='With its unit as it moves, or where it started'
			/>
			<FloatNumberRow
				label='Within'
				path='within'
				field={props.field}
				set={props.set}
				min={0}
				placeholder='always'
				tip='Cells from the camera’s focus past which it is not put up'
			/>
			<FloatNumberRow
				label='At most'
				path='most'
				field={props.field}
				set={props.set}
				min={1}
				placeholder='no limit'
				tip='Up at once, the oldest let go'
			/>
			<FloatRow
				label='Drawn'
				field='render'
				tip='On the overlay canvas (cheapest), as an element of the page, or in the world: hidden by what stands before it, fogged, smaller further away'
			>
				<Show when={typeof render() !== 'function'} fallback={<InCode />}>
					<Select
						size='sm'
						class='min-w-0 flex-1'
						value={render() as string | undefined}
						none='On the canvas'
						onValue={(value) => props.set('render', value === '' ? undefined : value, false)}
						options={[
							{ value: 'dom', label: 'As an element (CSS)' },
							{ value: 'world', label: 'In the world (3D)' }
						]}
						aria-label='Drawn'
					/>
				</Show>
			</FloatRow>
		</>
	)
}

/**
 * How hits become one: on or off, by what key, within, summed or counted, counted up, a pulse, the life again
 *
 * @internal
 */
export function MergeFields(props: {
	field: (path: string) => unknown
	set: SetField
	edit: (change: (def: FloatDef) => void, name: string, merge?: string) => void
	eases: EaseRegistry
}) {
	const merge = () => props.field('merge') as FloatDef['merge']
	const countUp = () => props.field('merge.countUp')
	return (
		<>
			<FloatToggleRow
				label='Merged'
				field='merge'
				on={!!merge()}
				onValue={(on) => props.set('merge', on ? { window: 0.8 } : undefined, false)}
				tip='Hits of one key within the window become one number'
			/>
			<Show when={merge()}>
				<FloatSelectRow
					label='Key'
					path='merge.key'
					field={props.field}
					set={props.set}
					none='Its unit'
					options={[
						{ value: 'entity+kind', label: 'Its unit and kind' },
						{ value: 'source', label: 'Who did it' }
					]}
					tip='What makes two one'
				/>
				<FloatNumberRow
					label='Window'
					path='merge.window'
					field={props.field}
					set={props.set}
					step={0.05}
					min={0}
					placeholder='0.8'
					tip='Seconds after the last within which a new one joins'
				/>
				<FloatSelectRow
					label='Number'
					path='merge.mode'
					field={props.field}
					set={props.set}
					none='Added up'
					tip='What the number of words merged says: their amounts added up, or how many hits'
					options={[
						{ value: 'count', label: 'Hits counted' },
						{ value: 'max', label: 'The largest' }
					]}
				/>
				<FloatToggleRow
					label='Counts up'
					field='merge.countUp'
					on={countUp() !== false}
					onValue={(on) => props.set('merge.countUp', on ? undefined : false, false)}
					tip='Runs from the number shown to the new one by whole numbers (50, 51 … 55)'
				/>
				<Show when={countUp() !== false}>
					<FloatNumberRow
						label='Over'
						path='merge.countUp'
						field={props.field}
						set={props.set}
						step={0.05}
						min={0}
						placeholder='0.25'
						tip='Seconds'
					/>
				</Show>
				<FloatToggleRow
					label='Life again'
					field='merge.restart'
					on={props.field('merge.restart') !== false}
					onValue={(on) => props.set('merge.restart', on ? undefined : false, false)}
					tip='A merge starts its life over'
				/>
				<div class='mt-1 text-[11px] font-bold tracking-[0.08em] text-faint-foreground uppercase'>Pulse on each merge</div>
				<Motions at='merge.pulse' motions={merge()?.pulse || undefined} eases={props.eases} edit={props.edit} empty='None' />
			</Show>
		</>
	)
}
