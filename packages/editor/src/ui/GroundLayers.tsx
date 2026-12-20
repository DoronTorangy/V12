import { createSignal, Index, onMount, Show } from 'solid-js'
import { patternDefs } from '@v12-engine/client/common'
import type { PanelClient } from '#editor/editor/panels'
import { Button, createReorder, Label, reorderLine } from '@v12-engine/client/kit'
import { ColorField, Select, Slider } from '@v12-engine/client/kit'
import { h3, note, follow, addButton } from './shared'
import { Icon } from './icons'
import type { MapGroundLayer } from '@v12-engine/client'
import type { Rgb } from '@v12-engine/client'

type Mask = NonNullable<MapGroundLayer['mask']>

const hexOf = (rgb: readonly number[]) =>
	`#${rgb
		.slice(0, 3)
		.map((channel) =>
			Math.round(Math.min(Math.max(channel, 0), 1) * 255)
				.toString(16)
				.padStart(2, '0')
		)
		.join('')}`
const rgbOf = (hex: string): Rgb => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255) as Rgb

const BLENDS: { value: NonNullable<MapGroundLayer['blend']>; label: string }[] = [
	{ value: 'over', label: 'Over' },
	{ value: 'multiply', label: 'Multiply' },
	{ value: 'add', label: 'Add' },
	{ value: 'lighten', label: 'Lighten' },
	{ value: 'darken', label: 'Darken' }
]
const MASKS: { value: Mask['kind']; label: string }[] = [
	{ value: 'everywhere', label: 'Everywhere' },
	{ value: 'patches', label: 'In patches' },
	{ value: 'shade', label: 'By lightness' }
]

/**
 * The layers of a ground of the map's own (`MapTile.layers`), in the Ground editor: each a pattern (the game's own and
 * the client's) or a picture of the project's, blended over what is under it, as much as it says, where its mask says
 * (everywhere, in patches, or where what is under it is between two lightnesses), as many times finer as it repeats.
 * Moved up and down, taken away, and added. Each change is a step of the history; in code, `editor.addGroundLayer`,
 * `setGroundLayer`, `removeGroundLayer`, `moveGroundLayer`
 */
export function GroundLayers(props: { client: PanelClient; id: string }) {
	const client = follow(props.client, 'map')
	/** A new seed for a pattern, from the map's own chances (`MapDocument.rng`) */
	const seed = () => props.client.doc.rng.int(1, 99999)
	const layers = () => client().doc.look.ownTiles.find((tile) => tile.id === props.id)?.layers ?? []
	const [pictures, setPictures] = createSignal<string[]>([])
	onMount(() => {
		if (!props.client.project.has()) return
		void props.client.project.listAssets(props.client.assets.folder).then(
			({ own, shared }) =>
				setPictures([...own, ...shared].filter((asset) => asset.kind === 'texture').map((asset) => asset.path.slice('textures/'.length))),
			() => undefined
		)
	})
	/** What a layer can be made of: the patterns, then the pictures there are, by a value of its own each */
	const sources = () => [
		...patternDefs(props.client.view.ground?.patterns).map(({ id, def }) => ({ value: `pattern:${id}`, label: def.name })),
		...pictures().map((path) => ({ value: `texture:${path}`, label: `Picture: ${path}` }))
	]
	const sourceOf = (layer: MapGroundLayer) => (layer.texture ? `texture:${layer.texture}` : `pattern:${layer.pattern?.kind ?? 'plain'}`)
	// dragged by the grip to another place among them (the arrows for the keyboard)
	const reorder = createReorder({ onReorder: (from, to) => props.client.moveGroundLayer(props.id, from, to) })
	const set = (index: number, change: Partial<MapGroundLayer>) => props.client.setGroundLayer(props.id, index, change)
	const setSource = (index: number, layer: MapGroundLayer, value: string) => {
		if (value.startsWith('texture:')) return set(index, { texture: value.slice('texture:'.length), pattern: undefined })
		const kind = value.slice('pattern:'.length)
		// another pattern: its own parameters, the colour and seed kept
		set(index, { texture: undefined, pattern: { kind, color: layer.pattern?.color ?? [0.5, 0.5, 0.5], seed: layer.pattern?.seed ?? seed() } })
	}
	const setMask = (index: number, layer: MapGroundLayer, kind: Mask['kind']) => {
		if (kind === (layer.mask?.kind ?? 'everywhere')) return
		const mask: Mask | undefined =
			kind === 'patches' ? { kind, balance: 0.4, seed: seed() } : kind === 'shade' ? { kind, from: 0, to: 0.45 } : undefined
		set(index, { mask })
	}
	/** A slider of a layer: kept once let go */
	const slider = (
		label: string,
		value: number,
		range: { min: number; max: number; step: number },
		keep: (to: number) => void,
		hint?: string,
		knob?: string
	) => (
		<Label class='grid gap-1' data-tip={hint} data-layer-knob={knob}>
			<span class='text-[12px] text-muted-foreground'>{label}</span>
			<Slider {...range} value={value} show={(at) => String(Math.round(at * 100) / 100)} onCommit={keep} />
		</Label>
	)
	return (
		<section class='grid gap-2' data-ground-layers>
			<h3 class={`${h3} mt-0!`}>Layers</h3>
			<Show when={!layers().length}>
				<p class={`${note} mt-0!`}>Laid over the ground, in order: moss in patches over rock, gravel in the dark of cobbles, a finer grass</p>
			</Show>
			<Index each={layers()}>
				{(layer, index) => (
					<div
						class={`grid gap-2 rounded border border-border p-2 ${reorderLine(reorder.lineAt(index))}`}
						data-ground-layer={index}
						{...reorder.target(index)}
					>
						<div class='flex items-center gap-2'>
							<span
								class='-mx-1 flex cursor-grab items-center text-muted-foreground hover:text-foreground'
								data-tip='Drag to another place: later is over more of them'
								data-layer-grip={index}
								{...reorder.handle(index)}
							>
								<Icon name='grip' size={14} />
							</span>
							<span class='text-[12px] text-muted-foreground'>Layer {index + 1}</span>
							<Select
								size='sm'
								class='min-w-0 flex-1'
								aria-label='Made of'
								searchable={false}
								value={sourceOf(layer())}
								options={sources()}
								onValue={(value) => setSource(index, layer(), value)}
							/>
							<Show when={layer().pattern}>
								{(made) => (
									<ColorField
										value={hexOf(made().color)}
										onCommit={(hex) => set(index, { pattern: { ...made(), color: rgbOf(hex) } })}
										data-tip='Its colour'
									/>
								)}
							</Show>
							<Button
								size='icon-sm'
								aria-label='Up'
								data-tip='Up: under more of them'
								disabled={index === 0}
								onClick={() => props.client.moveGroundLayer(props.id, index, index - 1)}
							>
								<Icon name='up' size={14} />
							</Button>
							<Button
								size='icon-sm'
								aria-label='Down'
								data-tip='Down: over more of them'
								disabled={index === layers().length - 1}
								onClick={() => props.client.moveGroundLayer(props.id, index, index + 1)}
							>
								<Icon name='down' size={14} />
							</Button>
							<Button
								aria-label='Take it away'
								class='hover:text-danger'
								size='icon-sm'
								data-tip='Take it away'
								onClick={() => props.client.removeGroundLayer(props.id, index)}
							>
								<Icon name='close' size={14} />
							</Button>
						</div>
						<div class='grid grid-cols-2 gap-2'>
							<Select
								size='sm'
								aria-label='Blend'
								data-tip='How it is laid over what is under it'
								value={layer().blend ?? 'over'}
								options={BLENDS}
								onValue={(blend) => set(index, { blend: blend === 'over' ? undefined : blend })}
							/>
							<Select
								size='sm'
								aria-label='Where'
								data-tip='Where it is laid'
								value={layer().mask?.kind ?? 'everywhere'}
								options={MASKS}
								onValue={(kind) => setMask(index, layer(), kind)}
							/>
						</div>
						{slider(
							'How much',
							layer().amount ?? 1,
							{ min: 0, max: 1, step: 0.05 },
							(to) => set(index, { amount: to === 1 ? undefined : to }),
							undefined,
							'amount'
						)}
						{slider(
							'Finer',
							layer().repeat ?? 1,
							{ min: 1, max: 8, step: 1 },
							(to) => set(index, { repeat: to === 1 ? undefined : to }),
							'How many times its picture repeats across the ground’s',
							'repeat'
						)}
						<Show when={layer().mask?.kind === 'patches' && layer().mask}>
							{(mask) => {
								const patches = () => mask() as Extract<Mask, { kind: 'patches' }>
								const change = (part: Partial<Extract<Mask, { kind: 'patches' }>>) => set(index, { mask: { ...patches(), ...part } })
								return (
									<>
										{slider(
											'Of the ground',
											patches().balance ?? 0.5,
											{ min: 0, max: 1, step: 0.05 },
											(to) => change({ balance: to }),
											'How much of the ground the patches cover'
										)}
										{slider('Soft edges', patches().softness ?? 0.3, { min: 0, max: 1, step: 0.05 }, (to) => change({ softness: to }))}
										{slider(
											'Patches',
											patches().patches ?? 4,
											{ min: 1, max: 16, step: 1 },
											(to) => change({ patches: to }),
											'About how many across a picture'
										)}
										<Button size='sm' data-tip='Other patches' onClick={() => change({ seed: seed() })}>
											Other patches
										</Button>
									</>
								)
							}}
						</Show>
						<Show when={layer().mask?.kind === 'shade' && layer().mask}>
							{(mask) => {
								const shade = () => mask() as Extract<Mask, { kind: 'shade' }>
								return (
									<>
										{slider(
											'From',
											shade().from,
											{ min: 0, max: 1, step: 0.05 },
											(to) => set(index, { mask: { ...shade(), from: to } }),
											'Laid where what is under it is this light or more'
										)}
										{slider(
											'To',
											shade().to,
											{ min: 0, max: 1, step: 0.05 },
											(to) => set(index, { mask: { ...shade(), to } }),
											'and this light or less'
										)}
									</>
								)
							}}
						</Show>
						<Show when={layer().pattern}>
							<Button size='sm' data-tip='Another way of its pattern' onClick={() => set(index, { pattern: { ...layer().pattern!, seed: seed() } })}>
								Another
							</Button>
						</Show>
					</div>
				)}
			</Index>
			<Button variant='bare' class={addButton} data-add-layer onClick={() => props.client.addGroundLayer(props.id)}>
				<Icon name='add' size={14} />
				Add a layer
			</Button>
		</section>
	)
}
