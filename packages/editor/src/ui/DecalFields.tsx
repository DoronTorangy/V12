import type { MapDecal } from '@v12-engine/client'
import type { PanelClient } from '#editor/editor/panels'
import { assetDrop } from './assetDrop'
import { FieldGroup } from './fieldGroups'
import { ChoiceRow, IdField, NameField, NumberRow, renameMarker, SliderRow, asPercent } from './rows'
import { control, row, rowName } from './shared'
import { fromHex, toHex } from '#editor/editor/lookSettings'
import { Button, ColorField, Label } from '@v12-engine/client/kit'

/*
 * Marks laid on the ground (EQ16, `MapEnvironment.decals`): the Decals palette of the Place panel, with the game's decal
 * looks (`GameView.ground.decals`) and any picture of the Assets panel dropped on it, and a decal's fields in the
 * Inspector: its look, place, turn, size, tint and fade.
 */

/** The hint of a look of the palette, and of the decal tool on the bar */
export const DECAL_HINT = 'Click on the map to lay one, or drag it into the scene. Drag one to move it, [ and ] to turn it; set it in the Inspector'

/**
 * What a decal's look is called: the game's name for it, else its id or a picture's file
 *
 * @internal
 */
export const decalLookName = (client: PanelClient, look: string): string =>
	client.options.view.ground?.decals?.[look]?.name ?? look.slice(look.lastIndexOf('/') + 1).replace(/\.(png|jpe?g|webp)$/i, '')

/** Colours a decal is often tinted: as it is, soot, blood, earth, moss, a rune's blue, a glyph's gold, ash */
const TINTS = ['#ffffff', '#3a302a', '#9c1418', '#7a5a3a', '#4f7a34', '#6fb8ff', '#ffb54a', '#b8b8b8']

/** A turn in radians, as whole degrees from 0 to 359 */
const degreesOf = (turn: number | undefined): number => ((Math.round(((turn ?? 0) * 180) / Math.PI) % 360) + 360) % 360

/**
 * A decal of the map alone in the selection, edited in the Inspector: its name, look (one of the game's, or a picture
 * of the Assets panel dropped on it), place, turn, size, tint and fade. Each change is a step of the history
 *
 * @beta
 */
export function DecalEditor(props: { client: PanelClient; decal: MapDecal }) {
	const set = (change: Partial<Omit<MapDecal, 'id'>>) => props.client.edit((editor) => editor.look.setDecal(props.decal.id, change))
	const looks = () => Object.entries(props.client.options.view.ground?.decals ?? {})
	const options = () => {
		const listed = looks().map(([id, look]) => ({ value: id, label: look.name ?? id }))
		return listed.some((option) => option.value === props.decal.look)
			? listed
			: [...listed, { value: props.decal.look, label: decalLookName(props.client, props.decal.look) }]
	}
	return (
		<div class='grid gap-1' data-decal-editor={props.decal.id}>
			<NameField name={props.decal.name} onChange={(field) => renameMarker(props.client, { decal: props.decal.id }, field, props.decal.name ?? '')} />
			<IdField id={props.decal.id} />
			<div {...assetDrop(['texture'], (look) => set({ look }))}>
				<ChoiceRow
					label='Look'
					hint='One of the game’s decal looks, or a picture of the Assets panel dropped here'
					value={props.decal.look}
					options={options()}
					onChange={(look) => set({ look })}
				/>
			</div>
			<FieldGroup>
				<NumberRow label='x' value={props.decal.x} step={0.5} onChange={(x) => x !== undefined && set({ x })} />
				<NumberRow label='z' value={props.decal.z} step={0.5} onChange={(z) => z !== undefined && set({ z })} />
			</FieldGroup>
			<NumberRow
				label='Size'
				hint='How wide it is, in cells'
				value={props.decal.size}
				fallback={props.client.options.view.ground?.decals?.[props.decal.look]?.size ?? 2}
				min={0.1}
				step={0.25}
				onChange={(size) => set({ size })}
			/>
			<SliderRow
				label={`Facing ${degreesOf(props.decal.facing)}°`}
				title='Which way it is turned'
				value={degreesOf(props.decal.facing)}
				min={0}
				max={345}
				step={15}
				shown={(value) => `${value}°`}
				onChange={(value) => set({ facing: (value * Math.PI) / 180 })}
			/>
			<Label class={row} data-tip='A colour its picture is multiplied by, over its look’s: white is as the look is' data-decal-tint>
				<span class={`${rowName} flex-1`}>Tint</span>
				<ColorField
					value={toHex(props.decal.tint ?? [1, 1, 1])}
					swatches={TINTS}
					typed
					onCommit={(value) => {
						const tint = fromHex(value)
						set({ tint: tint.every((part) => part >= 0.999) ? undefined : tint })
					}}
				/>
			</Label>
			<div data-decal-fade>
				<SliderRow
					label='Fade'
					title='How faded it is: none, as drawn, to all of it, gone'
					value={props.decal.fade ?? 0}
					min={0}
					max={1}
					step={0.05}
					shown={asPercent}
					onChange={(fade) => set({ fade: fade || undefined })}
				/>
			</div>
			<div class='mt-1 flex gap-1'>
				<Button variant='bare' class={control} onClick={() => props.client.edit((editor) => editor.look.removeDecals([props.decal.id]))}>
					Delete decal
				</Button>
			</div>
		</div>
	)
}
