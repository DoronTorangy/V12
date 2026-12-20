import { createSignal, Show } from 'solid-js'

import type { FxDef, FxParams } from '@v12-engine/client'
import { mergeParams } from '@v12-engine/client/common'
import type { PanelClient } from '#editor/editor/panels'
import { Knobs } from './FxKnobs'
import { fxKnob } from '#editor/editor/fxModel'
import { ChoiceRow, MarkerChips, NameField, NumberRow, renameMarker, ToggleRow } from './rows'
import { brushBox, control, note, follow } from './shared'
import { Button } from '@v12-engine/client/kit'
import type { MapFx } from '@v12-engine/client'
import { FieldGroup } from './fieldGroups'

/*
 * Effects playing at places of the map (effects plan F3, `MapEnvironment.fx`): what one plays and how, in the
 * Inspector and the effect tool's panel, and what new ones are.
 */

/** The hint of the effect tool, on its button and in the bar */
export const EFFECT_HINT =
	'Click to put down an effect that plays on the map: a campfire, a chimney’s smoke, a waterfall’s mist. Drag one to move it, [ and ] to turn it; set it in its panel or the Inspector'

/** What a map's effect is set as: what it plays, its knobs, how big, turned, how high, when, at which quality */
type EffectLook = Partial<Omit<MapFx, 'id' | 'x' | 'z' | 'name'>>

const WHEN = [
	{ value: 'always', label: 'Always' },
	{ value: 'night', label: 'At night' },
	{ value: 'day', label: 'By day' },
	{ value: 'hours', label: 'Between hours' }
]
const QUALITY = [
	{ value: 'low', label: 'Every quality' },
	{ value: 'medium', label: 'Medium and up' },
	{ value: 'high', label: 'High only' }
]

/** Every way of a map's effect, as a field each: the Inspector's, the tool's for new ones */
export function MapFxFields(props: { client: PanelClient; value: EffectLook; onChange: (change: EffectLook) => void }) {
	const client = follow(props.client, 'files')
	const names = () => {
		client()
		return Object.keys(props.client.view.fx?.defs ?? {}).sort()
	}
	const def = (): FxDef | undefined => (props.value.fx ? props.client.view.fx?.defs?.[props.value.fx] : undefined)
	/** A knob as it is dragged, shown until it is let go and kept: the map's value would pull a slider back under the pointer */
	const [draft, setDraft] = createSignal<FxParams>()
	const own = (): FxParams | undefined => mergeParams(props.value.params as FxParams | undefined, draft())
	const params = (): FxParams => mergeParams(def()?.params, own())
	const degrees = (radians: number | undefined) => (radians === undefined ? undefined : Math.round((radians * 180) / Math.PI))
	return (
		<div class='grid gap-1' data-map-effect-fields>
			<ChoiceRow
				label='Plays'
				hint="One of the game's effects (the Effects panel's): what plays here"
				value={props.value.fx}
				options={names().map((name) => ({ value: name, label: name }))}
				onChange={(fx) => {
					setDraft(undefined)
					props.onChange({ fx, params: undefined })
				}}
			/>
			<Show when={!names().length}>
				<p class={note}>The game has no effects yet: take some in the Effects panel.</p>
			</Show>
			<NumberRow
				label='Size'
				hint='How much bigger: sizes, speeds, reaches'
				value={props.value.scale ?? 1}
				step={0.1}
				min={0.05}
				onChange={(scale) => props.onChange({ scale })}
			/>
			<NumberRow
				label='Turned'
				hint='Around the up axis, in degrees: what goes one way goes that way'
				value={degrees(props.value.turn) ?? 0}
				step={15}
				onChange={(turn) => props.onChange({ turn: turn === undefined ? undefined : (turn * Math.PI) / 180 })}
			/>
			<NumberRow
				label='Height'
				hint='How high over the ground, in cells'
				value={props.value.height ?? 0}
				step={0.25}
				onChange={(height) => props.onChange({ height: height || undefined })}
			/>
			<ChoiceRow
				label='When'
				hint='At every hour, only at night or by day, or between two hours of the day'
				value={typeof props.value.when === 'object' ? 'hours' : (props.value.when ?? 'always')}
				options={WHEN}
				onChange={(when) => props.onChange({ when: when === 'always' ? undefined : when === 'hours' ? { from: 20, to: 6 } : (when as 'night') })}
			/>
			<Show when={typeof props.value.when === 'object' && props.value.when}>
				{(hours) => (
					<FieldGroup label='Hours'>
						<NumberRow
							label='From'
							hint='The hour it starts playing: over midnight when it is later than the hour it stops'
							value={hours().from}
							min={0}
							max={24}
							step={0.5}
							onChange={(from) => props.onChange({ when: { ...hours(), from: from ?? 0 } })}
						/>
						<NumberRow
							label='To'
							hint='The hour it stops playing'
							value={hours().to}
							min={0}
							max={24}
							step={0.5}
							onChange={(to) => props.onChange({ when: { ...hours(), to: to ?? 0 } })}
						/>
					</FieldGroup>
				)}
			</Show>
			<ChoiceRow
				label='Plays at'
				hint="The least quality it plays at (the quality's effects): a waterfall's mist only from medium"
				value={props.value.quality ?? 'low'}
				options={QUALITY}
				onChange={(quality) => props.onChange({ quality: quality === 'low' ? undefined : (quality as 'medium') })}
			/>
			<ToggleRow
				label='On'
				hint='Put out, it plays nothing until it is put on'
				value={props.value.on !== false}
				onChange={(on) => props.onChange({ on: on ? undefined : false })}
			/>
			<Show when={Object.keys(params()).length}>
				<div class='mt-1 text-[11px] font-bold tracking-[0.08em] text-faint-foreground uppercase'>Its knobs</div>
				<Knobs
					params={params()}
					knobs={def()?.knobs ?? {}}
					path={[]}
					onSet={(path, value, commit) => {
						if (!commit) return setDraft(mergeParams(draft(), fxKnob(path, value)))
						const next = mergeParams(own(), fxKnob(path, value))
						setDraft(undefined)
						props.onChange({ params: next as Record<string, unknown> })
					}}
				/>
			</Show>
			<Show when={props.value.fx}>
				<Button
					variant='bare'
					class={control}
					onClick={() => props.client.revealEffect(props.value.fx!)}
					tip='Tune the effect itself, for every place it plays'
				>
					Open {props.value.fx} in the Effects panel
				</Button>
			</Show>
		</div>
	)
}

/**
 * An effect of the map, to set every way (`MapFx`): its name, where it stands, and what it plays and how; the
 * next ones put down are as this one is set. The Inspector's and the effect tool's
 *
 * @beta
 */
export function MapFxEditor(props: { client: PanelClient; effect: MapFx }) {
	const set = (change: Partial<Omit<MapFx, 'id'>>) => props.client.edit((editor) => editor.look.setFx(props.effect.id, change))
	return (
		<div class='grid gap-1' data-effect-editor={props.effect.id}>
			<NameField
				name={props.effect.name}
				onChange={(field) => renameMarker(props.client, { effect: props.effect.id }, field, props.effect.name ?? '')}
			/>
			<FieldGroup>
				<NumberRow label='x' value={props.effect.x} step={0.5} onChange={(x) => x !== undefined && set({ x })} />
				<NumberRow label='z' value={props.effect.z} step={0.5} onChange={(z) => z !== undefined && set({ z })} />
			</FieldGroup>
			<MapFxFields client={props.client} value={props.effect} onChange={set} />
			<div class='mt-1 flex gap-1'>
				<Button
					variant='bare'
					class={control}
					tip='The next effects put down are as this one is: what it plays, its knobs, when'
					onClick={() => {
						const { id: _, x: __, z: ___, name: ____, ...look } = props.effect
						props.client.tool.newEffect = look
					}}
				>
					New ones like this
				</Button>
				<Button variant='bare' class={control} onClick={() => props.client.edit((editor) => editor.look.removeFx([props.effect.id]))}>
					Delete effect
				</Button>
			</div>
		</div>
	)
}

/** The effect tool's: the effects of the map to pick one, the one picked to set, and what new ones are */
export function MapFxPanel(props: { client: PanelClient }) {
	const client = follow(props.client, 'map', 'selection', 'tool')
	const effects = () => (client().map.environment?.fx ?? []).map((effect) => ({ ...effect, name: effect.name ?? `${effect.fx} ${effect.id}` }))
	const picked = (): MapFx | undefined => {
		const [id] = [...client().selection.ids('fx')]
		const effect = client().doc.look.fx.find((each) => each.id === id)
		return effect && structuredClone(effect)
	}
	return (
		<section class={brushBox} data-effect-panel>
			<MarkerChips
				items={effects()}
				picked={picked()?.id}
				empty='No effects yet: click on the map to put one down'
				onPick={(effect) => {
					props.client.selection.pick({ effect: effect.id })
					props.client.framing.focusOn(effect)
				}}
			/>
			<Show
				when={picked()}
				fallback={
					<>
						<p class={note}>New effects are put down as this says:</p>
						<MapFxFields
							client={props.client}
							value={client().tool.newEffect}
							onChange={(change) => (props.client.tool.newEffect = { ...props.client.tool.newEffect, ...change })}
						/>
					</>
				}
			>
				{(effect) => <MapFxEditor client={props.client} effect={effect()} />}
			</Show>
		</section>
	)
}
