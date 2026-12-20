import { Key } from '@solid-primitives/keyed'
import { Match, Switch } from 'solid-js'
import type { SettingDef } from '@v12-engine/client'
import type { SettingsLike } from '@v12-engine/client'
import { fromHex, toHex } from '#editor/editor/lookSettings'
import { Label, TextField } from '@v12-engine/client/kit'
import { Checkbox, Select } from '@v12-engine/client/kit'
import { ColourRow, SliderRow } from './rows'
import { row, rowName } from './shared'

/**
 * The rows of the Look panel that are settings (`LookSetting`, X6): each setting drawn with the panel's row for its
 * kind (a slider, a colour, a tick, a choice), read from and written to its store. What the Look panel gets from
 * here on is a row here, not a component
 */
export function LookRows(props: { store: SettingsLike; defs: readonly SettingDef[] }) {
	const { store } = props
	return (
		// keyed by id: a definition made anew for the same setting (an area's, on every change) keeps its row, and the
		// panel its scroll
		<Key each={props.defs} by={(def) => def.id}>
			{(current) => <Row store={store} def={current()} />}
		</Key>
	)
}

function Row(props: { store: SettingsLike; def: SettingDef }) {
	// (the definition is read from the props where it is used: one made anew for the same setting, with another range or label, shows)
	const { store } = props
	return (
		<div class='contents' data-setting={props.def.id}>
			<Switch>
				<Match when={props.def.kind === 'toggle'}>
					<Label class={row} data-tip={props.def.hint}>
						<Checkbox checked={store.get<boolean>(props.def.id)} onValue={(checked) => store.set(props.def.id, checked)} />
						<span class={rowName}>{props.def.label}</span>
					</Label>
				</Match>
				<Match when={props.def.kind === 'number' && props.def}>
					{(number) => (
						<SliderRow
							label={props.def.label}
							title={props.def.hint}
							value={store.get<number>(props.def.id)}
							min={number().min}
							max={number().max}
							step={number().step ?? 1}
							shown={number().show}
							onChange={(value) => store.set(props.def.id, value)}
						/>
					)}
				</Match>
				<Match when={props.def.kind === 'color'}>
					<ColourRow
						label={props.def.label}
						value={fromHex(store.get<string>(props.def.id))}
						onChange={(color) => store.set(props.def.id, toHex(color))}
					/>
				</Match>
				<Match when={props.def.kind === 'choice' && props.def}>
					{(choice) => (
						<Label class={row} data-tip={props.def.hint}>
							<span class={`${rowName} flex-1`}>{props.def.label}</span>
							{/* a choice of none is the Select's own first line */}
							<Select
								size='sm'
								class='min-w-0 flex-1'
								value={store.get<string>(props.def.id)}
								none={choice().options.find((option) => option.value === '')?.label}
								options={choice().options.filter((option) => option.value !== '')}
								onValue={(value) => store.set(props.def.id, value)}
							/>
						</Label>
					)}
				</Match>
				<Match when={props.def.kind === 'text'}>
					<Label class={row} data-tip={props.def.hint}>
						<span class={`${rowName} flex-1`}>{props.def.label}</span>
						<TextField size='sm' value={store.get<string>(props.def.id)} onChange={(event) => store.set(props.def.id, event.currentTarget.value)} />
					</Label>
				</Match>
			</Switch>
		</div>
	)
}
