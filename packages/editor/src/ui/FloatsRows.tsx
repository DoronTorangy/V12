import { type JSX, Show } from 'solid-js'
import { ColorField, cn, NumberField, Select, TextField, Toggle } from '@v12-engine/client/kit'
import { row, rowName } from './shared'

/*
 * The Words panel's rows (design review D18): a field of a float's def by its path, a control of the kit's by what it
 * is, "in code" where it is a function
 */

/**
 * What a field left out is, as a number, where its placeholder says one: shown as its value (greyed), so a step of the
 * keys goes on from it, not from the field's least
 */
export const orNumber = (placeholder: string | undefined): number | undefined =>
	placeholder !== undefined && placeholder !== '' && Number.isFinite(Number(placeholder)) ? Number(placeholder) : undefined

export const InCode = () => <span class='text-[12px] text-faint-foreground italic'>in code</span>

export const isHex = (value: unknown): value is string => typeof value === 'string' && /^#[0-9a-f]{3,8}$/i.test(value)
export const shortHex = (value: string) => {
	const hex = value.replace('#', '')
	return `#${(hex.length <= 4 ? [...hex].map((c) => c + c).join('') : hex).slice(0, 6)}`
}

/**
 * How a field of a def is set by its path: a number dragged merged into one step unless `merge` is false
 *
 * @beta
 */
export type SetField = (path: string, value: unknown, merge?: boolean) => void

/**
 * One row: its name, a control
 *
 * @beta
 */
export function FloatRow(props: { label: string; tip?: string; field: string; children: JSX.Element }) {
	return (
		<div class={row} data-tip={props.tip} data-floats-field={props.field}>
			<span class={`${rowName} truncate`}>{props.label}</span>
			{props.children}
		</div>
	)
}

/**
 * A number of the def, by its path: "in code" where it is a function
 *
 * @beta
 */
export function FloatNumberRow(props: {
	label: string
	path: string
	field: (path: string) => unknown
	set: SetField
	step?: number
	min?: number
	max?: number
	placeholder?: string
	tip?: string
}) {
	const value = () => props.field(props.path)
	return (
		<FloatRow label={props.label} tip={props.tip} field={props.path}>
			<Show when={typeof value() !== 'function'} fallback={<InCode />}>
				<NumberField
					size='sm'
					class={cn('w-[110px]', value() === undefined && 'opacity-60')}
					step={props.step ?? 1}
					min={props.min}
					max={props.max}
					value={(value() as number | undefined) ?? orNumber(props.placeholder)}
					placeholder={props.placeholder}
					onValue={(next) => props.set(props.path, next)}
					onEmpty={() => props.set(props.path, undefined, false)}
					aria-label={props.label}
				/>
			</Show>
		</FloatRow>
	)
}

/**
 * One of a few, by its path: "as the client has it" for none
 *
 * @internal
 */
export function FloatSelectRow(props: {
	label: string
	path: string
	field: (path: string) => unknown
	set: SetField
	options: readonly { value: string; label: string }[]
	none: string
	tip?: string
}) {
	const value = () => props.field(props.path)
	return (
		<FloatRow label={props.label} tip={props.tip} field={props.path}>
			<Show when={typeof value() !== 'function'} fallback={<InCode />}>
				<Select
					size='sm'
					class='min-w-0 flex-1'
					value={value() === undefined ? undefined : String(value())}
					none={props.none}
					onValue={(next) => props.set(props.path, next === '' ? undefined : next, false)}
					options={props.options}
					aria-label={props.label}
				/>
			</Show>
		</FloatRow>
	)
}

/**
 * A CSS colour by its path: picked, or typed (any CSS colour: `rgba(0, 0, 0, 0.6)`)
 *
 * @beta
 */
export function FloatColorRow(props: {
	label: string
	path: string
	field: (path: string) => unknown
	set: SetField
	placeholder: string
	tip?: string
}) {
	const value = () => props.field(props.path)
	return (
		<FloatRow label={props.label} tip={props.tip} field={props.path}>
			<Show when={typeof value() !== 'function'} fallback={<InCode />}>
				<span class={cn({ 'opacity-50': value() === undefined })}>
					<ColorField value={isHex(value()) ? shortHex(value() as string) : '#808080'} onCommit={(hex) => props.set(props.path, hex, false)} />
				</span>
				<TextField
					size='sm'
					class='min-w-0 flex-1'
					value={value() === undefined ? '' : String(value())}
					placeholder={props.placeholder}
					onChange={(event) => props.set(props.path, event.currentTarget.value.trim() || undefined, false)}
					aria-label={props.label}
				/>
			</Show>
		</FloatRow>
	)
}

/**
 * Words by their path: "in code" where they are a function
 *
 * @beta
 */
export function FloatTextRow(props: {
	label: string
	path: string
	field: (path: string) => unknown
	set: SetField
	placeholder: string
	tip?: string
}) {
	const value = () => props.field(props.path)
	return (
		<FloatRow label={props.label} tip={props.tip} field={props.path}>
			<Show when={typeof value() !== 'function'} fallback={<InCode />}>
				<TextField
					size='sm'
					class='min-w-0 flex-1'
					value={value() === undefined ? '' : String(value())}
					placeholder={props.placeholder}
					onChange={(event) => props.set(props.path, event.currentTarget.value === '' ? undefined : event.currentTarget.value, false)}
					aria-label={props.label}
				/>
			</Show>
		</FloatRow>
	)
}

/**
 * A switch: on, off; what the client does when left out
 *
 * @beta
 */
export function FloatToggleRow(props: { label: string; on: boolean; onValue: (on: boolean) => void; field: string; tip?: string }) {
	return (
		<FloatRow label={props.label} tip={props.tip} field={props.field}>
			<Toggle on={props.on} onValue={props.onValue} label={props.label} />
		</FloatRow>
	)
}
