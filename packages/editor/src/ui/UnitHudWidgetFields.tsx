import { createMemo, For, Match, Show, Switch } from 'solid-js'
import type { UnitHudPlate } from '@v12-engine/client'
import { widgetKind } from '@v12-engine/client/common'
import { AUDIENCE_OPTIONS, type FieldSpec, getIn, NEW_WIDGETS, WIDGET_FIELDS } from '#editor/editor/unitHudPlates'
import { Button, cn, ColorField, Label, NumberField, Select, TextField, Toggle } from '@v12-engine/client/kit'
import { Icon } from './icons'
import { chip, iconButton, note, row, rowName } from './shared'

/*
 * The Unit HUD panel's widget fields (design review D18): each field of the widget picked a control of the kit's by what
 * it is, what is worked out in code said to be. What is written is the model's (`setField`)
 */

/** The fields every widget has, and a portrait's picture: made once, so a field is not made again as the plate changes */
const FOR_FIELD: FieldSpec = {
	key: 'for',
	label: 'For',
	type: 'select',
	options: AUDIENCE_OPTIONS.slice(1),
	placeholder: 'Everyone',
	tip: 'Who it is drawn for: left out of the plate for the others'
}
const PORTRAIT_FIELD: FieldSpec = { key: 'portrait', label: 'Picture', type: 'text', placeholder: 'its type’s' }

export const InCode = () => <span class='text-[12px] text-faint-foreground italic'>in code</span>

export const isHex = (value: unknown): value is string => typeof value === 'string' && /^#[0-9a-f]{3,8}$/i.test(value)
export const shortHex = (value: string) => {
	const hex = value.replace('#', '')
	return `#${(hex.length <= 4 ? [...hex].map((c) => c + c).join('') : hex).slice(0, 6)}`
}

/**
 * A widget's fields, each a control of the kit's by what it is: what is worked out in code said to be
 *
 * @internal
 */
export function WidgetFields(props: {
	widget: Exclude<UnitHudPlate['items'][number], false | null | undefined>
	set: (key: string, value: unknown, commit?: boolean) => void
}) {
	const kind = () => widgetKind(props.widget) ?? ''
	const own = () => (props.widget as unknown as Record<string, unknown>)[kind()]
	const specs = (): FieldSpec[] => [...(kind() === 'portrait' ? [PORTRAIT_FIELD] : []), ...(WIDGET_FIELDS[kind()] ?? []), FOR_FIELD]
	return (
		<div class='mt-2 grid gap-[3px] border-t border-border pt-2' data-unit-hud-fields={kind()}>
			<div class='text-[11px] font-bold tracking-[0.08em] text-faint-foreground uppercase'>{NEW_WIDGETS[kind()]?.label ?? kind()}</div>
			<Show when={typeof own() === 'function'}>
				<div class={row}>
					<span class={rowName}>What it shows</span>
					<InCode />
				</div>
			</Show>
			<Show when={kind() === 'abilities' || kind() === 'buffs'}>
				<p class={note}>
					{kind() === 'abilities'
						? 'Its own abilities (what its side is told, or what the rules share).'
						: 'Its buffs, those with a picture (or a dot).'}
				</p>
			</Show>
			<For each={specs().filter((spec) => !spec.under || getIn(props.widget, spec.under) !== undefined)}>
				{(spec) => (
					<FieldRow
						spec={spec}
						value={getIn(props.widget, spec.key)}
						onSet={(value, commit) => {
							if (spec.key === 'portrait' && value === undefined) value = true
							if (spec.type === 'toggle' && spec.key === 'ghost') value = value ? {} : undefined
							props.set(spec.key, value, commit)
						}}
					/>
				)}
			</For>
		</div>
	)
}

/** One field: a number, a colour (the owner's maybe), words, a switch, one of a few; "in code" for a function */
export function FieldRow(props: { spec: FieldSpec; value: unknown; onSet: (value: unknown, commit: boolean) => void }) {
	const kind = createMemo(() => (typeof props.value === 'function' ? 'code' : props.spec.type))
	return (
		<div class={row} data-tip={props.spec.tip} data-unit-hud-field={props.spec.key}>
			<span class={`${rowName} truncate`}>{props.spec.label}</span>
			<Switch>
				<Match when={kind() === 'code'}>
					<InCode />
				</Match>
				<Match when={kind() === 'number'}>
					<NumberField
						size='sm'
						class='w-[110px]'
						step={props.spec.step ?? 1}
						value={props.value as number | undefined}
						placeholder={props.spec.placeholder}
						onValue={(value) => props.onSet(value, false)}
						onEmpty={() => props.onSet(undefined, true)}
						aria-label={props.spec.label}
					/>
				</Match>
				<Match when={kind() === 'color'}>
					<Show when={props.value !== 'owner'}>
						<span class={cn({ 'opacity-50': props.value === undefined })}>
							<ColorField value={isHex(props.value) ? shortHex(props.value) : '#808080'} onCommit={(hex) => props.onSet(hex, true)} />
						</span>
					</Show>
					<Show when={props.spec.owner}>
						<Label
							class='flex items-center gap-1 text-[12px] text-muted-foreground'
							data-tip='The colour of whose it is to who looks: theirs, an ally’s, an enemy’s'
						>
							<Toggle on={props.value === 'owner'} onValue={(on) => props.onSet(on ? 'owner' : undefined, true)} label='Whose' />
							Whose
						</Label>
					</Show>
					<Show when={props.value !== undefined && props.value !== 'owner'}>
						<Button variant='bare' class={iconButton} tip='As the client has it' onClick={() => props.onSet(undefined, true)}>
							<Icon name='close' size={12} />
						</Button>
					</Show>
				</Match>
				<Match when={kind() === 'text'}>
					<TextField
						size='sm'
						class='min-w-0 flex-1'
						value={props.value === undefined || props.value === true ? '' : String(props.value)}
						placeholder={props.spec.placeholder ?? '–'}
						onChange={(event) => props.onSet(event.currentTarget.value.trim() || undefined, true)}
						aria-label={props.spec.label}
					/>
					<For each={props.spec.tokens ?? []}>
						{(token) => (
							<Button
								variant='bare'
								class={chip}
								data-unit-hud-token={token}
								tip={`Adds ${token} to it`}
								onClick={() => props.onSet(`${props.value === undefined || props.value === true ? '' : String(props.value)}${token}`, true)}
							>
								{token}
							</Button>
						)}
					</For>
				</Match>
				<Match when={kind() === 'toggle'}>
					<Toggle
						on={props.value === undefined ? props.spec.key === 'bold' || props.spec.key === 'timers' : !!props.value}
						onValue={(on) => props.onSet(on, true)}
						label={props.spec.label}
					/>
				</Match>
				<Match when={kind() === 'select'}>
					<Select
						size='sm'
						class='min-w-0 flex-1'
						value={props.value === undefined ? undefined : String(props.value)}
						none={props.spec.placeholder ?? 'As the client has it'}
						onValue={(value) => props.onSet(value === '' ? undefined : value, true)}
						options={props.spec.options ?? []}
						aria-label={props.spec.label}
					/>
				</Match>
			</Switch>
		</div>
	)
}
