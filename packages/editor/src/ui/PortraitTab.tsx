import { createEffect, createSignal, on, type JSX } from 'solid-js'
import type { PortraitLook } from '@v12-engine/client'
import { laidFile } from '@v12-engine/client/common'
import { LOOKS_FILE } from '@v12-engine/client/looks-file'
import { ColorField, Label, NumberField, Select, Slider, TextField, Toggle } from '@v12-engine/client/kit'
import { PictureField } from './LookAssetTabs'
import { type LookTabProps, Origin, useField } from './LookTabs'
import { PortraitPreview } from './PortraitPreview'
import { h3, hex, note, row, rowName, sliderRow, unhex } from './shared'

/*
 * The Model view's Portrait tab (DL1): a unit type's portrait, as the HUD's portrait box and a speaker's line show it,
 * live beside its fields (its model on the portraits' stage, idle or talking), each field moved there at once and
 * written into `looks.json` (`LooksEntry.portrait`) as it is let go of, over the code's `UnitLook.portrait`: its picture,
 * a model of its own, the camera's framing, its light and background, the clips it stands and talks in, and its moods
 */

/** Degrees of an angle in radians, and back */
const degrees = (radians: number) => Math.round((radians * 180) / Math.PI)
const radians = (degrees: number) => (degrees * Math.PI) / 180

/** A look with its blank fields taken out, nothing where nothing is left */
function cleaned(look: PortraitLook): PortraitLook | undefined {
	const out: Record<string, unknown> = {}
	for (const [key, value] of Object.entries(look)) {
		if (value === undefined || value === '') continue
		if (key === 'light' && value && typeof value === 'object') {
			const light = Object.fromEntries(Object.entries(value).filter(([, each]) => each !== undefined))
			if (Object.keys(light).length) out.light = light
			continue
		}
		if (key === 'moods' && value && typeof value === 'object' && !Object.keys(value).length) continue
		out[key] = value
	}
	return Object.keys(out).length ? (out as PortraitLook) : undefined
}

/** Moods as they are typed: `angry=Talk Angry, sad=Sigh` */
const moodsText = (moods: Record<string, string> | undefined) =>
	Object.entries(moods ?? {})
		.map(([mood, clip]) => `${mood}=${clip}`)
		.join(', ')
function moodsOf(text: string): Record<string, string> | undefined {
	const out: Record<string, string> = {}
	for (const part of text.split(',')) {
		const [mood, clip] = part.split('=').map((word) => word?.trim())
		if (mood && clip) out[mood] = clip
	}
	return Object.keys(out).length ? out : undefined
}

/** A number of the look, with the slider that moves it live and lets go of it to be written; its default shown when not said */
function Slide(props: {
	label: string
	tip: string
	value: number | undefined
	usual: number
	min: number
	max: number
	step: number
	unit?: string
	name: string
	onMove: (value: number) => void
	onCommit: (value: number) => void
}): JSX.Element {
	return (
		<Label class={sliderRow} data-tip={props.tip} data-portrait-field={props.name}>
			<span class='text-muted-foreground'>{props.label}</span>
			<Slider
				min={props.min}
				max={props.max}
				step={props.step}
				value={props.value ?? props.usual}
				show={(value) => `${Math.round(value * 100) / 100}${props.unit ?? ''}${props.value === undefined ? ' (as it does)' : ''}`}
				onValue={props.onMove}
				onCommit={props.onCommit}
			/>
		</Label>
	)
}

/** A number of the look that has no usual value to show: empty for what the bounds give */
function Field(props: { label: string; tip: string; value: number | undefined; name: string; onValue: (value: number | undefined) => void }) {
	return (
		<Label class={row} data-tip={props.tip} data-portrait-field={props.name}>
			<span class={`${rowName} flex-1`}>{props.label}</span>
			<NumberField
				size='sm'
				class='w-[110px]'
				value={props.value}
				placeholder='from its bounds'
				step={0.05}
				onValue={(value) => props.onValue(value)}
				onEmpty={() => props.onValue(undefined)}
			/>
		</Label>
	)
}

/**
 * The Model view's Portrait tab: see the top of this file
 *
 * @internal
 */
export function PortraitTab(props: LookTabProps) {
	const look = useField<PortraitLook>(props, 'portrait', (value) => (value && typeof value === 'object' ? (value as PortraitLook) : undefined))
	const codePicture = () => (laidFile(props.client.view, LOOKS_FILE)?.code ?? props.client.view).hud?.icons?.portraits?.[props.type]
	/** The look as the preview shows it: the saved one, with what a slider is moving */
	const [shown, setShown] = createSignal<PortraitLook>({})
	createEffect(on(look.draft, (draft) => setShown(draft ?? {})))
	const [talking, setTalking] = createSignal(false)
	const [mood, setMood] = createSignal<string>()
	const move = (change: Partial<PortraitLook>) => setShown((now) => ({ ...now, ...change }))
	const save = (change: Partial<PortraitLook>) => {
		const next = cleaned({ ...look.draft(), ...change })
		setShown(next ?? {})
		if (next) look.setDraft(next)
		else look.asCode()
	}
	const light = () => shown().light ?? {}
	const clips = () => props.stage()?.shown?.character.animations.map((group) => group.name) ?? []
	const url = (path: string) => props.client.assets.iconUrl(path)
	return (
		<div class='grid gap-[3px]' data-look-tab='portrait'>
			<Origin client={props.client} own={look.own()} code={!!props.client.view.units.looks[props.type]?.portrait} onAsCode={look.asCode} />
			<div class='mb-1.5 flex items-start gap-2.5'>
				<PortraitPreview
					host={() => {
						const stage = props.stage()
						return (
							stage && {
								scene: stage.scene,
								assets: props.client.assets,
								materials: props.client.view.units.materials,
								look: () => ({ model: props.model, portrait: shown() }),
								kindOf: (type: string) => (props.client.registry.units.has(type) ? props.client.registry.unit(type).kind : undefined)
							}
						)
					}}
					spec={() => ({ type: props.type })}
					talking={talking}
					emotion={mood}
					hold={() => props.stage()?.hold() ?? (() => {})}
					size={150}
				/>
				<div class='grid min-w-0 flex-1 gap-1.5'>
					<div class={row} data-tip='Plays its talk, as while a line of its is said'>
						<span class={rowName}>Talking</span>
						<Toggle on={talking()} onValue={setTalking} label='Talking' data-portrait-talk />
					</div>
					<Label class={row} data-tip='A mood a line may be said in (DialogLine.emotion): the clip the moods below give it, or its talk <mood> clip'>
						<span class={rowName}>Mood</span>
						<Select
							size='sm'
							class='min-w-0 flex-1'
							value={mood()}
							none='None'
							options={Object.keys(shown().moods ?? {})}
							onValue={(value) => setMood(value || undefined)}
						/>
					</Label>
					<p class={note}>As the HUD’s portrait box shows it, and a speaker’s line: idle, or talking.</p>
				</div>
			</div>
			<PictureField
				label='Picture'
				tip='Its face where a picture is shown (the HUD’s faces as pictures, the heroes’ row): its icon when left empty'
				value={look.draft()?.picture}
				code={codePicture()}
				url={url}
				onValue={(picture) => save({ picture })}
				name='portrait'
			/>
			<Label
				class={row}
				data-tip='A model of its own for the portrait (a GLB in models/): the unit’s own when left empty'
				data-portrait-field='model'
			>
				<span class={rowName}>Model</span>
				<TextField
					size='sm'
					class='min-w-0 flex-1'
					placeholder='its own'
					value={shown().model?.src ?? ''}
					onChange={(event) => {
						const src = event.currentTarget.value.trim()
						save({ model: src ? { ...shown().model, src, scale: shown().model?.scale ?? props.model.scale } : undefined })
					}}
				/>
			</Label>
			<div class={h3}>Framing</div>
			<Field
				label='Distance'
				tip='How far the camera is from what it looks at, in cells: fitted to its head and shoulders when left empty'
				value={shown().distance}
				name='distance'
				onValue={(distance) => save({ distance })}
			/>
			<Field
				label='Height'
				tip='How high above its feet the camera looks, in cells: its head’s height when left empty'
				value={shown().height}
				name='height'
				onValue={(height) => save({ height })}
			/>
			<Slide
				label='Angle'
				tip='From which side it is seen: 0 its front'
				value={shown().angle === undefined ? undefined : degrees(shown().angle!)}
				usual={0}
				min={-180}
				max={180}
				step={5}
				unit='°'
				name='angle'
				onMove={(value) => move({ angle: radians(value) })}
				onCommit={(value) => save({ angle: radians(value) })}
			/>
			<Slide
				label='Looks down'
				tip='How far the camera looks down at it'
				value={shown().pitch === undefined ? undefined : degrees(shown().pitch!)}
				usual={7}
				min={-30}
				max={60}
				step={1}
				unit='°'
				name='pitch'
				onMove={(value) => move({ pitch: radians(value) })}
				onCommit={(value) => save({ pitch: radians(value) })}
			/>
			<Slide
				label='Field of view'
				tip='The lens, top to bottom'
				value={shown().fov === undefined ? undefined : degrees(shown().fov!)}
				usual={32}
				min={10}
				max={90}
				step={1}
				unit='°'
				name='fov'
				onMove={(value) => move({ fov: radians(value) })}
				onCommit={(value) => save({ fov: radians(value) })}
			/>
			<Slide
				label='Shows'
				tip='How much of its height the picture shows where Distance is empty: 0.6 its head and shoulders, 1 the whole of it'
				value={shown().frame}
				usual={0.6}
				min={0.1}
				max={1.5}
				step={0.02}
				name='frame'
				onMove={(frame) => move({ frame })}
				onCommit={(frame) => save({ frame })}
			/>
			<Slide
				label='Size'
				tip='How big the model is in the portrait, over its own'
				value={shown().scale}
				usual={1}
				min={0.25}
				max={3}
				step={0.05}
				name='scale'
				onMove={(scale) => move({ scale })}
				onCommit={(scale) => save({ scale })}
			/>
			<div class={h3}>Light and background</div>
			<Slide
				label='Key light'
				tip='How strong the light from in front of it is'
				value={light().intensity}
				usual={1.1}
				min={0}
				max={3}
				step={0.05}
				name='light.intensity'
				onMove={(intensity) => move({ light: { ...light(), intensity } })}
				onCommit={(intensity) => save({ light: { ...light(), intensity } })}
			/>
			<Slide
				label='All round'
				tip='How strong the light all round it is (a sky above, its ground below)'
				value={light().ambient}
				usual={0.7}
				min={0}
				max={2}
				step={0.05}
				name='light.ambient'
				onMove={(ambient) => move({ light: { ...light(), ambient } })}
				onCommit={(ambient) => save({ light: { ...light(), ambient } })}
			/>
			<Label class={row} data-tip='The key light’s colour' data-portrait-field='light.color'>
				<span class={rowName}>Light colour</span>
				<ColorField value={hex(light().color ?? [1, 0.96, 0.9])} onCommit={(value) => save({ light: { ...light(), color: unhex(value) } })} />
			</Label>
			<Label class={row} data-tip='What is behind it: a CSS colour or gradient; the box’s own when left empty' data-portrait-field='background'>
				<span class={rowName}>Background</span>
				<TextField
					size='sm'
					class='min-w-0 flex-1'
					placeholder='the box’s own'
					value={shown().background ?? ''}
					onChange={(event) => save({ background: event.currentTarget.value.trim() || undefined })}
				/>
			</Label>
			<div class={h3}>Clips</div>
			<Label
				class={row}
				data-tip='What it plays as it stands in the box: its portrait clip where it has one, else its idle'
				data-portrait-field='idle'
			>
				<span class={rowName}>Stands</span>
				<Select
					size='sm'
					class='min-w-0 flex-1'
					value={shown().idle}
					none='Its portrait clip, or idle'
					searchable
					options={clips()}
					onValue={(idle) => save({ idle: idle || undefined })}
				/>
			</Label>
			<Label
				class={row}
				data-tip='What it plays as it speaks: its portrait talk or talk clip where it has one, else its head nods'
				data-portrait-field='talk'
			>
				<span class={rowName}>Talks</span>
				<Select
					size='sm'
					class='min-w-0 flex-1'
					value={((talk) => (talk === false ? '-' : talk))(shown().talk)}
					none='Its talk clip, or a nod'
					searchable
					options={[{ value: '-', label: 'Not at all' }, ...clips().map((clip) => ({ value: clip, label: clip }))]}
					onValue={(talk) => save({ talk: talk === '-' ? false : talk || undefined })}
				/>
			</Label>
			<Label class={row} data-tip='The clip a line in a mood is said with: angry=Talk Angry, sad=Sigh' data-portrait-field='moods'>
				<span class={rowName}>Moods</span>
				<TextField
					size='sm'
					class='min-w-0 flex-1'
					placeholder='angry=Talk Angry'
					value={moodsText(shown().moods)}
					onChange={(event) => save({ moods: moodsOf(event.currentTarget.value) })}
				/>
			</Label>
		</div>
	)
}
