import type { CliffRocks, CliffShape } from '@v12-engine/client'
import { cliffStyleDefs, patternDefs } from '@v12-engine/client/common'
import type { MapCliffLook } from '@v12-engine/client'
import { CLIFF_DETAIL, CLIFF_ROUGHNESS, cliffShapeOver } from '@v12-engine/client/common'
import { Button, Checkbox, Dialog, Label, Select, Slider, TextField } from '@v12-engine/client/kit'
import { createSignal, For, type JSX, Show } from 'solid-js'
import type { PanelClient } from '#editor/editor/panels'
import { cliffLookColor } from '#editor/editor/map/look'
import { follow, h3, note, row, rowName, useTextures } from './shared'
import { ColourRow } from './rows'

/**
 * Whose shape the editor sets: the map's walls (left out), the walls of the cliffs whose top is painted with a tile
 * (`MapCliff.tiles`), or a look painted on the walls (`MapCliff.looks`, by its id)
 *
 * @beta
 */
export type CliffShapeTarget = { tile: string } | { look: number }

/** What a rock of the walls is where nothing says (`CliffRocks`), as the sliders start */
const ROCKS: Required<Omit<CliffRocks, 'size'>> & { least: number; most: number } = {
	density: 0.6,
	lumpiness: 0.35,
	variants: 4,
	where: 'both',
	least: 0.25,
	most: 0.7
}
const WHERE = [
	{ value: 'both', label: 'At the foot and up the face' },
	{ value: 'foot', label: 'At the foot' },
	{ value: 'wall', label: 'Up the face' }
]

/**
 * The shape of walls of cliffs, in the Ground editor's Cliffs (`CliffShape`): the map's (`MapCliff.shape`, over the
 * game's `GameView.ground.cliffShape`), a tile's walls' (`target.tile`, over the map's) or a look's painted on them
 * (`target.look`, over the map's). Its style and the style's parameters, how deep, how fine and its corners (the map's
 * alone: the same for all its walls), and the rocks laid along it. A slider shows on the map as it is let go, a step of
 * the history each
 *
 * @beta
 */
export function CliffShapeEditor(props: { client: PanelClient; target?: CliffShapeTarget }): JSX.Element {
	const client = follow(props.client, 'map')
	const target = props.target
	const tile = target && 'tile' in target ? target.tile : undefined
	const lookId = target && 'look' in target ? target.look : undefined
	const game = () => props.client.view.ground?.cliffShape
	const styles = () => props.client.view.ground?.cliffStyles
	const cliff = () => client().map.environment?.cliff
	/** The map's shape of all its walls: its own over the game's */
	const mapShape = () => cliffShapeOver(game(), cliff()?.shape)
	/** What the target says itself: a tile's the map's, else the game's for that tile */
	const own = (): CliffShape | false | undefined => {
		if (tile !== undefined) return cliff()?.tiles?.[tile]?.shape ?? props.client.view.ground?.tiles?.[tile]?.cliffShape
		if (lookId !== undefined) return cliff()?.looks?.find((look) => look.id === lookId)?.shape
		return cliff()?.shape
	}
	/** The shape the walls are drawn with: the map's over the game's, the target's over the map's */
	const shape = (): CliffShape | undefined => {
		if (!target) return mapShape()
		const mine = own()
		return mine === undefined ? mapShape() : mine === false ? undefined : cliffShapeOver(mapShape() ?? {}, mine)
	}
	const rocks = (): CliffRocks | undefined => shape()?.rocks || undefined
	const styleId = () => shape()?.style ?? 'rough'
	const styleDef = () => cliffStyleDefs(styles()).find((each) => each.id === styleId())?.def
	/** The target's shape set as a whole (`undefined` the map's again, `false` smooth): a step of the history */
	const write = (to: CliffShape | false | undefined, name: string) =>
		props.client.edit((editor) => {
			if (lookId !== undefined) editor.look.setCliffLook(lookId, { shape: to ?? {} }, name)
			else editor.look.setCliff({ shape: to }, tile, name)
		})
	/** The target's own shape changed, field by field (the rest as it was, or the map's): a step of the history */
	const keep = (change: Partial<CliffShape>, name = 'Change the shape of the cliffs') => write({ ...(own() || {}), ...change }, name)
	const keepRocks = (change: Partial<CliffRocks>) => keep({ rocks: { ...rocks(), ...change } }, 'Change the rocks of the cliffs')
	/** What the walls are shaped by now, said */
	const said = () => {
		const mine = own()
		if (!target) return mine === false ? 'Plain walls on this map' : mine ? 'This map’s own' : shape() ? 'As the game shapes them' : 'Plain walls'
		if (mine === false) return 'Smooth'
		if (tile !== undefined && mine === undefined) return 'As the map’s walls'
		return lookId !== undefined ? 'This look’s own, over the map’s' : 'This tile’s own, over the map’s'
	}
	// what a slider says as it moves: the map takes it once it is let go
	const [moving, setMoving] = createSignal<Record<string, number>>({})
	const slider = (
		id: string,
		label: string,
		now: () => number,
		commit: (value: number) => void,
		range: { min: number; max: number; step: number },
		said: (value: number) => string,
		hint?: string
	) => {
		const value = () => moving()[id] ?? now()
		return (
			<Label class='grid gap-1' data-tip={hint} data-cliff-knob={id}>
				<span class='flex justify-between'>
					{label} <span class={`${note} mt-0!`}>{said(value())}</span>
				</span>
				<Slider
					{...range}
					show={false}
					value={value()}
					onValue={(to) => setMoving({ ...moving(), [id]: to })}
					onCommit={(to) => {
						const kept = moving()[id] ?? to
						const { [id]: _done, ...rest } = moving()
						setMoving(rest)
						commit(kept)
					}}
				/>
			</Label>
		)
	}
	return (
		<div class='grid gap-3' data-cliff-shape>
			<h3 class={`${h3} mt-0!`}>Shape</h3>
			<div class='flex items-center justify-between gap-2'>
				<span class={note}>{said()}</span>
				<div class='flex gap-1'>
					<Button
						size='sm'
						disabled={target ? lookId !== undefined && !!own() && !Object.keys(own() || {}).length : own() === undefined}
						onClick={() => write(undefined, target ? 'Shape the walls as the map does' : 'Shape the cliffs as the game does')}
						data-tip={target ? 'The shape of the map’s walls' : 'The game’s shape of its cliffs, or none'}
					>
						{target ? 'As the map’s' : 'As the game’s'}
					</Button>
					<Button
						size='sm'
						disabled={own() === false}
						onClick={() => write(false, target ? 'Smooth walls' : 'Plain walls')}
						data-tip={target ? 'Smooth: no style, no rocks' : 'The grid’s two triangles a cell: no shape, no rocks'}
					>
						{target ? 'Smooth' : 'Plain'}
					</Button>
				</div>
			</div>
			<Label class='flex items-center justify-between gap-3' data-cliff-knob='style' data-tip={styleDef()?.description}>
				<span>Style</span>
				<Select
					size='sm'
					wide={false}
					class='w-44'
					value={styleId()}
					options={cliffStyleDefs(styles()).map(({ id, def }) => ({ value: id, label: def.name }))}
					// another style: its own parameters, at their defaults
					onValue={(style) => keep({ style, params: undefined }, 'Change the style of the cliffs')}
				/>
			</Label>
			<For each={Object.entries(styleDef()?.params ?? {})}>
				{([id, param]) =>
					slider(
						`param:${id}`,
						param.name,
						() => shape()?.params?.[id] ?? param.default,
						(value) => keep({ params: { ...shape()?.params, [id]: value } }),
						{ min: param.min, max: param.max, step: param.step ?? (param.max - param.min) / 100 },
						(value) => `${Math.round(value * 100) / 100}`,
						param.description
					)
				}
			</For>
			{slider(
				'depth',
				'Depth',
				() => shape()?.roughness ?? CLIFF_ROUGHNESS,
				(roughness) => keep({ roughness }),
				{ min: 0, max: 1.5, step: 0.05 },
				(value) => `${Math.round(value * 100) / 100} cells`,
				'How far the style pushes the wall out and in, halfway up'
			)}
			<Show when={!target}>
			{slider(
				'detail',
				'Detail',
				() => shape()?.detail ?? CLIFF_DETAIL,
				(detail) => keep({ detail }),
				{ min: 2, max: 8, step: 1 },
				(value) => `${value} × ${value} a cell`,
				'How finely a cell of a wall is cut: finer shows a style’s small shapes, and costs vertices'
			)}
			</Show>
			{slider(
				'seed',
				'Variation',
				() => shape()?.seed ?? 1,
				(seed) => keep({ seed }),
				{ min: 1, max: 64, step: 1 },
				(value) => `${value}`,
				'Another of the same style: another noise, other rocks'
			)}
			<Show when={!target}>
				<Checkbox checked={shape()?.round ?? true} onValue={(round) => keep({ round })} data-cliff-knob='round'>
					Rounded corners
				</Checkbox>
			</Show>
			<h3 class={`${h3} mt-0!`}>Rocks</h3>
			<Checkbox
				checked={!!rocks()}
				onValue={(on) => keep({ rocks: on ? {} : false }, on ? 'Lay rocks along the cliffs' : 'Take the rocks off the cliffs')}
				data-cliff-knob='rocks'
			>
				Rocks along the walls
			</Checkbox>
			<Show when={rocks()}>
				{(laid) => (
					<>
						{slider(
							'density',
							'How many',
							() => laid().density ?? ROCKS.density,
							(density) => keepRocks({ density }),
							{ min: 0, max: 4, step: 0.1 },
							(value) => `${Math.round(value * 10) / 10} a cell of wall`
						)}
						{slider(
							'least',
							'Smallest',
							() => laid().size?.[0] ?? ROCKS.least,
							(least) => keepRocks({ size: [least, Math.max(laid().size?.[1] ?? ROCKS.most, least)] }),
							{ min: 0.05, max: 2, step: 0.05 },
							(value) => `${Math.round(value * 100) / 100} cells`
						)}
						{slider(
							'most',
							'Largest',
							() => laid().size?.[1] ?? ROCKS.most,
							(most) => keepRocks({ size: [Math.min(laid().size?.[0] ?? ROCKS.least, most), most] }),
							{ min: 0.05, max: 2, step: 0.05 },
							(value) => `${Math.round(value * 100) / 100} cells`
						)}
						{slider(
							'lumpiness',
							'Lumpy',
							() => laid().lumpiness ?? ROCKS.lumpiness,
							(lumpiness) => keepRocks({ lumpiness }),
							{ min: 0, max: 1, step: 0.05 },
							(value) => `${Math.round(value * 100)}%`
						)}
						{slider(
							'variants',
							'Shapes',
							() => laid().variants ?? ROCKS.variants,
							(variants) => keepRocks({ variants }),
							{ min: 1, max: 8, step: 1 },
							(value) => `${value} kinds of rock`
						)}
						<Label class='flex items-center justify-between gap-3' data-cliff-knob='where'>
							<span>Where</span>
							<Select
								size='sm'
								wide={false}
								class='w-44'
								value={laid().where ?? ROCKS.where}
								options={WHERE}
								onValue={(where) => keepRocks({ where: where as CliffRocks['where'] })}
							/>
						</Label>
					</>
				)}
			</Show>
		</div>
	)
}

/**
 * A look of the walls of cliffs painted on the map (`MapCliffLook`), in a dialog: its name, its shape and rocks over the
 * map's (`CliffShapeEditor`), and its brush. What the Look panel's Cliffs opens on a look
 *
 * @beta
 */
export function CliffLookEditor(props: { client: PanelClient; id: number; open?: boolean; onClose: () => void }): JSX.Element {
	const client = follow(props.client, 'map', 'tool')
	const look = () => client().map.environment?.cliff?.looks?.find((each) => each.id === props.id)
	const color = () => `rgb(${cliffLookColor(props.id).map((each) => Math.round(each * 255)).join(' ')})`
	return (
		<Show when={look()}>
			{(shown) => (
				<Dialog
					open={props.open ?? true}
					title={`Cliffs: ${shown().name}`}
					class='w-[400px]'
					onClose={props.onClose}
					footer={
						<>
							<Button
								onClick={() => props.client.paintCliffLook(props.id)}
								data-tip='Paint it on the cliffs it is for: the brush, its cells shown in its colour'
							>
								Paint it
							</Button>
							<Button variant='primary' onClick={props.onClose}>
								Done
							</Button>
						</>
					}
				>
					<div class='grid gap-3' data-cliff-look={props.id}>
						<Label class='flex items-center justify-between gap-3'>
							<span class='flex items-center gap-2'>
								<span class='inline-block size-3 rounded-full' style={{ background: color() }} />
								Name
							</span>
							<TextField
								size='sm'
								class='w-48'
								value={shown().name}
								onChange={(event) => {
									const name = event.currentTarget.value.trim()
									if (name) props.client.edit((editor) => editor.look.setCliffLook(props.id, { name }, 'Rename a look of the cliffs'))
								}}
							/>
						</Label>
						<CliffLookRock client={props.client} id={props.id} rock={shown().rock} />
						<CliffShapeEditor client={props.client} target={{ look: props.id }} />
					</div>
				</Dialog>
			)}
		</Show>
	)
}

/**
 * A look's own picture of rock (`MapCliffLook.rock`): a texture, or a pattern made in code in a colour, and how large;
 * the walls' own where it has none. A step of the history each
 */
function CliffLookRock(props: { client: PanelClient; id: number; rock: MapCliffLook['rock'] }) {
	const known = useTextures(props)
	const set = (change: Partial<NonNullable<MapCliffLook['rock']>> | undefined, name = 'Change the rock of a look of the cliffs') => {
		const rock = change && Object.fromEntries(Object.entries({ ...props.rock, ...change }).filter(([, each]) => each !== undefined))
		props.client.edit((editor) => editor.look.setCliffLook(props.id, { rock: rock && Object.keys(rock).length ? rock : undefined }, name))
	}
	return (
		<div class='grid gap-1' data-cliff-look-rock>
			<h3 class={`${h3} mt-0!`}>Rock</h3>
			<Label class={row} data-tip='A picture in textures/ laid along these walls: or none, made in code'>
				<span class={`${rowName} flex-1`}>Texture</span>
				<Select
					searchable
					size='sm'
					class='min-w-0 flex-1'
					value={props.rock?.texture ?? ''}
					none='None: made in code'
					options={known().map((path) => ({ value: path, label: path }))}
					onValue={(texture) => set({ texture: texture || undefined })}
				/>
			</Label>
			<Show when={!props.rock?.texture}>
				<Label class={row} data-cliff-knob='rock-pattern'>
					<span class={`${rowName} flex-1`}>Made of</span>
					<Select
						searchable
						size='sm'
						class='min-w-0 flex-1'
						value={props.rock?.pattern ?? ''}
						none='As the walls’'
						options={patternDefs(props.client.view.ground?.patterns).map(({ id, def }) => ({ value: id, label: def.name }))}
						onValue={(pattern) => set({ pattern: pattern || undefined })}
					/>
				</Label>
				<ColourRow label='Colour' value={props.rock?.color ?? [0.5, 0.48, 0.45]} onChange={(color) => set({ color })} />
			</Show>
			<div class='flex justify-end'>
				<Button size='sm' disabled={!props.rock} onClick={() => set(undefined, 'The walls’ rock for a look of the cliffs')} data-tip='The rock of the walls it is painted on'>
					As the walls’
				</Button>
			</div>
		</div>
	)
}
