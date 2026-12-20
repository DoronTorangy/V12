import { For, Show } from 'solid-js'
import type { UnitHudDef, UnitHudPlate } from '@v12-engine/client'
import { AUDIENCE_OPTIONS } from '#editor/editor/unitHudPlates'
import { Checkbox, NumberField, Select, TextField, Toggle } from '@v12-engine/client/kit'
import { note, row, rowName } from './shared'
import { InCode } from './UnitHudWidgetFields'

/*
 * The Unit HUD panel's plate and rule fields (design review D18): when a plate shows and is the one, and the rules
 * around the plates. What is written is the model's (`setPlate`, `setRule`)
 */

const RELATIONS = ['self', 'ally', 'enemy', 'neutral'] as const
const WHENS = ['selected', 'hovered', 'hurt', 'asleep', 'constructing', 'remembered'] as const

/**
 * A plate's own fields: when it shows, the room between its widgets, how high; when it is the one
 *
 * @internal
 */
export function PlateFields(props: { plate: UnitHudPlate; far: boolean; set: (key: string, value: unknown) => void }) {
	const when = () => (props.plate as UnitHudPlate).when ?? {}
	return (
		<div class='grid gap-[3px]' data-unit-hud-plate>
			<div class={row}>
				<span class={rowName}>Shows</span>
				<Show when={typeof props.plate.show !== 'function'} fallback={<InCode />}>
					<Select
						size='sm'
						class='min-w-0 flex-1'
						value={props.plate.show === undefined ? undefined : String(props.plate.show)}
						none='Always'
						onValue={(value) =>
							props.set('show', value === '' || value === 'always' ? undefined : value === 'true' ? true : value === 'false' ? false : value)
						}
						options={[
							{ value: 'hurt', label: 'When hurt or selected' },
							{ value: 'selected', label: 'When selected' },
							{ value: 'hover', label: 'Under the pointer' },
							{ value: 'never', label: 'Never' }
						]}
						aria-label='Shows'
						data-tip='When the plate is drawn: always, when hurt or selected, selected, under the pointer, or never'
					/>
				</Show>
			</div>
			<div class={row}>
				<span class={rowName}>Gap</span>
				<NumberField
					size='sm'
					class='w-[88px]'
					value={props.plate.gap}
					placeholder='2'
					onValue={(value) => props.set('gap', value)}
					onEmpty={() => props.set('gap', undefined)}
					aria-label='Gap'
					data-tip='Pixels between its widgets'
				/>
			</div>
			<div class={row}>
				<span class={rowName} data-tip='Pixels above its head'>
					Lift
				</span>
				<NumberField
					size='sm'
					class='w-[88px]'
					value={props.plate.lift}
					placeholder='4'
					onValue={(value) => props.set('lift', value)}
					onEmpty={() => props.set('lift', undefined)}
					aria-label='Lift'
					data-tip='Pixels above its head'
				/>
			</div>
			<Show when={!props.far}>
				<div class='mt-1 text-[11px] font-bold tracking-[0.08em] text-faint-foreground uppercase'>When</div>
				<div class='flex flex-wrap gap-x-3' data-tip='Seen by: one of these, or anyone where none is ticked'>
					<For each={RELATIONS}>
						{(relation) => (
							<Checkbox
								checked={!!when().relation?.includes(relation)}
								onValue={(checked) => {
									const now = new Set(when().relation ?? [])
									if (checked) now.add(relation)
									else now.delete(relation)
									props.set('when.relation', now.size ? RELATIONS.filter((each) => now.has(each)) : undefined)
								}}
							>
								{relation}
							</Checkbox>
						)}
					</For>
				</div>
				<div class='grid grid-cols-2 gap-x-2 gap-y-[3px]'>
					<For each={WHENS}>
						{(field) => (
							<div class='flex items-center gap-1'>
								<span class='min-w-[78px] text-muted-foreground'>{field}</span>
								<Select
									size='sm'
									class='min-w-0 flex-1'
									value={when()[field] === undefined ? undefined : when()[field] ? 'yes' : 'no'}
									none='Either'
									onValue={(value) => props.set(`when.${field}`, (value as string) === '' ? undefined : value === 'yes')}
									options={[
										{ value: 'yes', label: 'Yes' },
										{ value: 'no', label: 'No' }
									]}
									aria-label={`When ${field}`}
									data-tip={`Shown only when the unit is ${field} (Yes), is not (No), or either`}
								/>
							</div>
						)}
					</For>
				</div>
				<Show when={(props.plate as UnitHudPlate).when?.of}>
					<p class={note}>And a test in code.</p>
				</Show>
			</Show>
		</div>
	)
}

/**
 * The rules around the plates: how far, at which size, how high, faded, for whom, drawn how, remembered
 *
 * @internal
 */
export function RuleFields(props: { def: UnitHudDef; set: (key: keyof UnitHudDef, value: unknown) => void; sharing: object | undefined }) {
	const number = (key: 'within' | 'sizeAt' | 'above' | 'fade', label: string, placeholder: string, tip: string, step = 1) => (
		<div class={row} data-tip={tip} data-unit-hud-rule={key}>
			<span class={`${rowName} flex-1`}>{label}</span>
			<NumberField
				size='sm'
				class='w-[110px]'
				step={step}
				value={props.def[key]}
				placeholder={placeholder}
				onValue={(value) => props.set(key, value)}
				onEmpty={() => props.set(key, undefined)}
				aria-label={label}
			/>
		</div>
	)
	const select = (key: 'audience' | 'render' | 'remembered', label: string, options: readonly { value: string; label: string }[], tip: string) => (
		<div class={row} data-tip={tip} data-unit-hud-rule={key}>
			<span class={`${rowName} flex-1`}>{label}</span>
			<Select
				size='sm'
				class='w-[170px]'
				wide={false}
				value={props.def[key]}
				none='As the look says'
				onValue={(value) => props.set(key, value || undefined)}
				options={options}
				aria-label={label}
			/>
		</div>
	)
	const shared = () => Object.entries(props.sharing ?? {}).map(([key, value]) => `${key}: ${typeof value === 'function' ? 'in code' : String(value)}`)
	return (
		<div class='grid gap-[3px]' data-unit-hud-rules>
			{number('within', 'Within', 'no limit', 'Cells from the camera within which it is drawn; past it, the far plate or nothing')}
			<div class={row} data-unit-hud-rule='fixedSize' data-tip='The same size on the screen at any distance, or grown and shrunk with it'>
				<span class={`${rowName} flex-1`}>Fixed size</span>
				<Toggle on={props.def.fixedSize ?? true} onValue={(on) => props.set('fixedSize', on ? undefined : false)} label='Fixed size' />
			</div>
			<Show when={props.def.fixedSize === false}>
				{number('sizeAt', 'Its size at', '32', 'Cells from the camera at which it is the size it says')}
			</Show>
			{number('above', 'Above its head', '0.3', 'Cells over its head where the plate stands', 0.05)}
			{number('fade', 'Fades over', '0.15', 'Seconds it fades in and out over as it shows and hides', 0.05)}
			{select('audience', 'For', AUDIENCE_OPTIONS, 'Who the whole HUD is drawn for')}
			{select(
				'render',
				'Drawn',
				[
					{ value: 'canvas', label: 'On the canvas' },
					{ value: 'dom', label: 'As elements (CSS)' }
				],
				'The same widgets laid out the same way: the stage here draws them on the canvas; Play here draws them as said'
			)}
			{select(
				'remembered',
				'Remembered',
				[
					{ value: 'none', label: 'Nothing' },
					{ value: 'plate', label: 'Its plate, greyed' },
					{ value: 'far', label: 'Its far plate, greyed' }
				],
				'What a building under the fog shows, as it was last seen'
			)}
			<div class={row} data-unit-hud-rule='grey' data-tip='A CSS filter over a remembered plate; none for none'>
				<span class={rowName}>Grey</span>
				<TextField
					size='sm'
					class='min-w-0 flex-1'
					value={props.def.grey === false ? 'none' : (props.def.grey ?? '')}
					placeholder='grayscale(1) brightness(0.75)'
					onChange={(event) => {
						const text = event.currentTarget.value.trim()
						props.set('grey', text === 'none' ? false : text || undefined)
					}}
					aria-label='Grey'
				/>
			</div>
			<p class={note} data-unit-hud-sharing>
				What another player is told of a unit, for its plate on their screen, is the rules' (RuleSettings.hud):{' '}
				{shared().length ? shared().join(', ') : 'nothing more than its health, mana, level and buffs'}.
			</p>
		</div>
	)
}
