import { For, Index, Show, type JSX } from 'solid-js'
import type { FxParams, KnobInfo } from '@v12-engine/client'
import { ColorField, Label, Slider, TextField, Toggle } from '@v12-engine/client/kit'
import { row, rowName, sliderRow } from './shared'

/*
 * The Effects panel's knobs (design review D18): an effect's knobs, each by what it is, tuned as it plays. What is set
 * is the model's (`setKnob`)
 */

/** Whether a value is a colour as `#rgb`, `#rgba`, `#rrggbb` or `#rrggbbaa` */
export const isHex = (value: unknown): value is string => typeof value === 'string' && /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(value)

/** A colour as `#rrggbb`, what a colour field takes */
export const shortHex = (value: string) => {
	const hex = value.replace('#', '')
	const long = hex.length <= 4 ? [...hex].map((c) => c + c).join('') : hex
	return `#${long.slice(0, 6)}`
}

/** A number to a thousandth, as it is shown */
export const round = (value: number) => Math.round(value * 1000) / 1000

/**
 * The knobs of an effect, each by what it is: a number on a slider, a colour, a switch, a word; those of an effect it is
 * made of under its name
 *
 * @beta
 */
export function Knobs(props: {
	params: FxParams
	knobs: Readonly<Record<string, KnobInfo>>
	path: readonly string[]
	onSet: (path: readonly string[], value: unknown, commit: boolean) => void
}) {
	return (
		<div class='grid gap-[3px]'>
			<For each={Object.keys(props.params)}>
				{(name) => {
					const value = () => props.params[name]
					const info = () => props.knobs[name] ?? {}
					const path = [...props.path, name]
					const label = () => info().label ?? name
					const set = (next: unknown, commit = true) => props.onSet(path, next, commit)
					return (
						<Show
							when={typeof value() === 'object' && value() !== null && !Array.isArray(value())}
							fallback={<Knob label={label()} about={info().about} info={info()} value={value()} onSet={set} name={path.join('.')} />}
						>
							<div class='mt-1 border-l border-border pl-2'>
								<div class='text-[11px] font-bold tracking-[0.08em] text-faint-foreground uppercase'>{label()}</div>
								<Knobs params={value() as FxParams} knobs={{}} path={path} onSet={props.onSet} />
							</div>
						</Show>
					)
				}}
			</For>
		</div>
	)
}

/** One knob */
function Knob(props: {
	label: string
	about?: string
	info: KnobInfo
	value: unknown
	name: string
	onSet: (value: unknown, commit?: boolean) => void
}) {
	const named = (control: JSX.Element) => (
		<Label class={row} data-tip={props.about} data-fx-knob={props.name}>
			<span class={`${rowName} flex-1 truncate`}>{props.label}</span>
			{control}
		</Label>
	)
	const number = () => props.value as number
	const max = () => props.info.max ?? Math.max(1, Math.ceil(Math.abs(number()) * 4))
	const min = () => props.info.min ?? Math.min(0, number())
	const step = () => props.info.step ?? (max() - min() > 20 ? 1 : 0.05)
	if (typeof props.value === 'number')
		return (
			<Label class={sliderRow} data-tip={props.about} data-fx-knob={props.name}>
				<span class='truncate text-muted-foreground'>{props.label}</span>
				<Slider
					min={min()}
					max={max()}
					step={step()}
					value={number()}
					show={(value) => String(round(value))}
					onValue={(value) => props.onSet(value, false)}
					onCommit={(value) => props.onSet(value)}
				/>
			</Label>
		)
	if (typeof props.value === 'boolean') return named(<Toggle on={props.value} onValue={(on) => props.onSet(on)} label={props.label} />)
	if (isHex(props.value))
		return named(<ColorField value={shortHex(props.value)} onValue={(hex) => props.onSet(hex, false)} onCommit={(hex) => props.onSet(hex)} />)
	// a palette: a colour each (an essence's strands)
	if (Array.isArray(props.value) && props.value.length > 0 && props.value.every(isHex)) {
		// read again as it changes: a colour set, then another
		const colors = () => props.value as string[]
		const setAt = (i: number, hex: string, commit: boolean) =>
			props.onSet(
				colors().map((each, j) => (j === i ? hex : each)),
				commit
			)
		return (
			<div class={row} data-tip={props.about} data-fx-knob={props.name}>
				<span class={`${rowName} flex-1 truncate`}>{props.label}</span>
				<div class='flex flex-wrap justify-end gap-[3px]'>
					<Index each={colors()}>
						{(hex, i) => <ColorField value={shortHex(hex())} onValue={(next) => setAt(i, next, false)} onCommit={(next) => setAt(i, next, true)} />}
					</Index>
				</div>
			</div>
		)
	}
	return named(
		<TextField
			size='sm'
			class='w-[140px]'
			value={props.value === undefined ? '' : typeof props.value === 'string' ? props.value : JSON.stringify(props.value)}
			placeholder='none'
			onChange={(event) => {
				const text = event.currentTarget.value.trim()
				if (typeof props.value === 'string' || props.value === undefined) return props.onSet(text || undefined)
				try {
					props.onSet(JSON.parse(text))
				} catch {
					// not JSON: the field shows the value as it is again
					event.currentTarget.value = JSON.stringify(props.value)
				}
			}}
		/>
	)
}
