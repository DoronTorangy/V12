import { For, Show } from 'solid-js'
import type { MaterialDef } from '@v12-engine/client'
import { LOOKS_FILE, type LooksFile } from '@v12-engine/client/looks-file'
import { Button, Checkbox, ColorField, Label, Select, Slider, TextField } from '@v12-engine/client/kit'
import { createMaterialModel } from '#editor/editor/materialModel'
import type { EditorPanelProps } from '#editor/editor/panels'
import { h3, hex, note, row, rowName, sliderRow, unhex } from './shared'
import { usePanelFile } from './viewFile'

/*
 * The Material panel (docs/editor/look.md#materials): a unit type's model, one of its file's materials picked by its
 * name or a mesh drawn with it (or every one), and what its look says of it (`ModelDef.material`) set field by field:
 * its colour, what shines, its pictures, how opaque, metal and rough, both sides. Each change is a step of the history
 * written into the game's `looks.json` and drawn in the scene at once (`usePanelFile`)
 */

/** A colour of the def's, or what it is as made */
function ColorRow(props: {
	label: string
	tip: string
	value: [number, number, number] | undefined
	onValue: (value: [number, number, number] | undefined) => void
}) {
	return (
		<div class={row} data-tip={props.tip}>
			<span class={rowName}>{props.label}</span>
			<ColorField value={hex(props.value ?? [1, 1, 1])} typed onCommit={(value) => props.onValue(unhex(value))} />
			<Button variant='ghost' size='sm' disabled={!props.value} onClick={() => props.onValue(undefined)} tip='As made'>
				As made
			</Button>
		</div>
	)
}

/** A picture of the def's, by its path in `textures/` */
function PathRow(props: { label: string; tip: string; value: string | undefined; onValue: (value: string | undefined) => void }) {
	return (
		<Label class={row} data-tip={props.tip}>
			<span class={rowName}>{props.label}</span>
			<TextField
				size='sm'
				class='min-w-0 flex-1'
				placeholder='As made'
				value={props.value ?? ''}
				onChange={(event) => props.onValue(event.currentTarget.value.trim() || undefined)}
			/>
		</Label>
	)
}

/** A share of the def's, 0..1 */
function ShareRow(props: { label: string; tip: string; value: number | undefined; made: number; onValue: (value: number) => void }) {
	return (
		<Label class={sliderRow} data-tip={props.tip}>
			<span class='text-muted-foreground'>{props.label}</span>
			<Slider min={0} max={1} step={0.01} value={props.value ?? props.made} onCommit={props.onValue} />
		</Label>
	)
}

/**
 * The Material panel
 *
 * @internal
 */
export function MaterialPanel(props: EditorPanelProps) {
	const looks = usePanelFile<LooksFile>(props.editor, LOOKS_FILE, {})
	const material = createMaterialModel(props.editor, looks)
	const { types, type, setType, picked, pick, model, rows, own, change } = material
	const set =
		<K extends keyof MaterialDef>(key: K, label: string) =>
		(value: MaterialDef[K]) =>
			change({ [key]: value } as Partial<MaterialDef>, `${label} of ${picked() === '*' ? 'every material' : picked()}`, key)
	return (
		<aside class='@container/fields relative h-full overflow-y-auto bg-panel p-2 text-[13px] text-foreground' data-material-panel>
			<Show when={looks.error()}>{(error) => <p class={`${note} text-destructive`}>looks.json: {error()}</p>}</Show>
			<div class={row}>
				<span class={rowName}>Unit type</span>
				<Select
					size='sm'
					class='min-w-0 flex-1'
					searchable
					value={type()}
					placeholder='Pick a type with a model'
					options={types()}
					onValue={setType}
					data-tip='The unit type whose model’s materials are set'
				/>
			</div>
			<Show
				when={model()}
				fallback={<p class={note}>Pick a unit type drawn with a model: what its look says of its materials is written into looks.json</p>}
			>
				{(drawn) => (
					<>
						<p class={note}>{drawn().src}</p>
						<h3 class={h3}>Materials</h3>
						<div class='grid gap-0.5' data-material-rows>
							<For each={rows()}>
								{(each) => (
									<Button
										variant='bare'
										class={`flex min-w-0 items-center gap-2 rounded-sm px-1.5 py-1 text-left ${picked() === each.name ? 'bg-panel-raised' : 'hover:bg-panel-raised/60'}`}
										onClick={() => pick(each.name)}
										data-material={each.name}
										tip={each.meshes.length ? `Drawn on ${each.meshes.join(', ')}` : undefined}
									>
										<span class='truncate'>{each.name === '*' ? 'Every material' : each.name}</span>
										<Show when={each.meshes.length}>
											<span class='truncate text-faint-foreground'>{each.meshes.join(', ')}</span>
										</Show>
										<Show when={each.said}>
											<span class='ml-auto text-[11px] text-accent-foreground' data-tip='The look says something of it'>
												set
											</span>
										</Show>
									</Button>
								)}
							</For>
						</div>

						<h3 class={h3}>{picked() === '*' ? 'Every material' : picked()}</h3>
						<ColorRow label='Colour' tip='Its colour, times its picture’s' value={own().color} onValue={set('color', 'Colour')} />
						<ColorRow
							label='Shines'
							tip='What it shines of itself, in the dark too: glows past its edges'
							value={own().emissive}
							onValue={set('emissive', 'Shine')}
						/>
						<ColorRow
							label='Highlights'
							tip='Its highlights’ colour, lit as the client’s own shapes (standard)'
							value={own().specular}
							onValue={set('specular', 'Highlights')}
						/>
						<PathRow
							label='Picture'
							tip='Its picture in place of the file’s, by its path in textures/'
							value={own().texture}
							onValue={set('texture', 'Picture')}
						/>
						<PathRow
							label='Shine picture'
							tip='A picture of what shines, by its path in textures/'
							value={own().emissiveTexture}
							onValue={set('emissiveTexture', 'Shine picture')}
						/>
						<PathRow
							label='Normal map'
							tip='A normal map, by its path in textures/'
							value={own().normalTexture}
							onValue={set('normalTexture', 'Normal map')}
						/>
						<ShareRow label='Opacity' tip='How opaque: 1 as made' value={own().alpha} made={1} onValue={set('alpha', 'Opacity')} />
						<ShareRow
							label='Metal'
							tip='How metal, lit as its maker made it (pbr)'
							value={own().metallic}
							made={0}
							onValue={set('metallic', 'Metal')}
						/>
						<ShareRow
							label='Rough'
							tip='How rough, lit as its maker made it (pbr)'
							value={own().roughness}
							made={1}
							onValue={set('roughness', 'Roughness')}
						/>
						<Label class={row} data-tip='Both sides of its faces drawn and lit: a leaf, a cape'>
							<Checkbox checked={own().backFaces ?? false} onValue={(on) => set('backFaces', 'Both sides')(on || undefined)}>
								Both sides
							</Checkbox>
						</Label>
						<div class='mt-1 flex gap-1'>
							<Button variant='ghost' size='sm' disabled={!Object.keys(own()).length} onClick={() => change(null, `Material ${picked()} as made`)}>
								All as made
							</Button>
						</div>
					</>
				)}
			</Show>
		</aside>
	)
}
