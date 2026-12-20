import { type MapTile } from '@v12-engine/engine'
import type { Rgb } from '@v12-engine/client'
import { createResource, createSignal, For, type JSX, Show } from 'solid-js'
import type { PanelClient } from '#editor/editor/panels'
import { clientSums } from '#editor/editor/sides'
import { BLEND_DEPTH, keptParams, patternDefs, patternNamed } from '@v12-engine/client/common'
import type { Seamless } from '@v12-engine/client'
import { seamlessPixels } from '@v12-engine/client/common'
import { TEXTURE_SIZE } from '@v12-engine/client/common'
import { Button, Dialog, Label } from '@v12-engine/client/kit'
import { Checkbox, ColorField, Select, Slider } from '@v12-engine/client/kit'
import { patternPicture } from '#editor/editor/patternPicture'
import { groundPicture, mixPicture } from '#editor/editor/mixPicture'
import { GroundLayers } from './GroundLayers'
import { CliffLookEditor, CliffShapeEditor } from './CliffShapeEditor'
import { css, h3, note, follow, useTextures } from './shared'
import { overLeaving } from './Lingering'
import { UNPAINTED, WATER_EDGE } from '@v12-engine/client/common'

/**
 * What the Ground editor edits: a ground of the map's own (by id), a border of two grounds (`MapTransition`, by its
 * place in the map's), the map's cliffs (`MapCliff`): all of them, or the walls of those topped by a tile (`tile`); or a
 * look of the walls painted on the map (`MapCliffLook`, by its id: its shape and rocks)
 */
export type GroundSubject =
	| { kind: 'ground'; id: string }
	| { kind: 'border'; index: number }
	| { kind: 'cliff'; tile?: string }
	| { kind: 'cliffLook'; id: number }

const [edited, setEdited] = createSignal<GroundSubject>()
/**
 * What is being edited: the editor's app shows the Ground editor while there is something
 *
 * @beta
 */
export const groundEditing = edited
/**
 * Has the Ground editor edit something, or close with nothing
 *
 * @beta
 */
export const editGround = setEdited

/** What of a subject the editor shows and changes: a ground's fields, as far as a border or the cliffs have them */
type Look = Partial<Omit<MapTile, 'id'>> & { name: string; color: Rgb }
const ROCK: Rgb = [0.5, 0.48, 0.45]
/** Takes away what was said as nothing, so that it is as when never said */
const pruned = <T extends object>(value: T): T => Object.fromEntries(Object.entries(value).filter(([, each]) => each !== undefined)) as T

/** How many cells across the preview shows: enough of the ground to see a picture repeat */
const PREVIEW_CELLS = 12

type Adjust = NonNullable<MapTile['adjust']>
/** What a slider of the editor sets: where the ground lies, how it looks, or a parameter of its pattern (`param:<id>`) */
type Knob = 'scale' | 'turn' | 'blendDepth' | 'brightness' | 'contrast' | 'saturation' | PatternKnob | MixKnob | `param:${string}`
/** What a slider of a ground mixed of two sets (`MapTile.mix`) */
type MixKnob = 'balance' | 'softness' | 'patches'
type Mix = NonNullable<MapTile['mix']>
/** What a mix's slider is when it says nothing */
const MIX_DEFAULTS: Record<MixKnob, number> = { balance: 0.5, softness: 0.3, patches: 4 }
/** What a slider of a ground made in code sets (`MapTile.pattern`) */
type PatternKnob = 'strength' | 'speckles' | 'fineness'
type Pattern = NonNullable<MapTile['pattern']>

/** What a pattern's slider is when it says nothing */
const PATTERN_DEFAULTS: Record<PatternKnob, number> = { strength: 1, speckles: 0, fineness: 1 }

const hexOf = (rgb: readonly number[]) =>
	`#${rgb
		.slice(0, 3)
		.map((channel) =>
			Math.round(Math.min(Math.max(channel, 0), 1) * 255)
				.toString(16)
				.padStart(2, '0')
		)
		.join('')}`
const rgbOf = (hex: string): [number, number, number] => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255) as [number, number, number]

/**
 * How a ground's picture is shown on the page as the ground draws it (`MapTile.adjust`): its tint, multiplied in
 * (`background-color` with `background-blend-mode: multiply`), and CSS filters in the order the ground takes them
 *
 * @beta
 */
export function groundCss(adjust: Adjust | undefined): JSX.CSSProperties {
	if (!adjust) return {}
	return {
		...(adjust.tint && { 'background-color': hexOf(adjust.tint), 'background-blend-mode': 'multiply' }),
		filter: `saturate(${1 + (adjust.saturation ?? 0)}) contrast(${1 + (adjust.contrast ?? 0)}) brightness(${1 + (adjust.brightness ?? 0)})`
	}
}

/** The ways a picture is made to repeat without a seam, as the editor says them */
const SEAMS: { value: 'none' | Seamless; label: string }[] = [
	{ value: 'none', label: 'As it is' },
	{ value: 'blend', label: 'Blend its edges' },
	{ value: 'mirror', label: 'Mirror it' }
]

/** A picture made to repeat without a seam as the ground makes it, as an address to show: as it was for none */
async function seamlessPicture(url: string, seamless: Seamless | undefined): Promise<string> {
	if (!seamless) return url
	const image = new Image()
	image.src = url
	await image.decode()
	const canvas = document.createElement('canvas')
	canvas.width = canvas.height = TEXTURE_SIZE
	const context = canvas.getContext('2d')!
	context.drawImage(image, 0, 0, TEXTURE_SIZE, TEXTURE_SIZE)
	const pixels = new Uint8Array(context.getImageData(0, 0, TEXTURE_SIZE, TEXTURE_SIZE).data.buffer)
	const made = seamlessPixels(pixels, TEXTURE_SIZE, seamless)
	context.putImageData(new ImageData(new Uint8ClampedArray(made), TEXTURE_SIZE, TEXTURE_SIZE), 0, 0)
	return canvas.toDataURL()
}

/** How the look's sliders read: -1 to 1, said as a share of as it is */
const LOOKS: { knob: Exclude<Knob, 'scale' | 'turn' | 'blendDepth'>; label: string; hint: string }[] = [
	{ knob: 'brightness', label: 'Brightness', hint: 'Darker or brighter' },
	{ knob: 'contrast', label: 'Contrast', hint: 'Flatter, or the light and dark further apart' },
	{ knob: 'saturation', label: 'Saturation', hint: 'Greyer, or more colourful' }
]

/**
 * The editor of a ground of the map's own (`MapTile`): how large its picture lies on the ground and how it is turned,
 * how its edge with another ground blends by height (`blendDepth`, `height`), and how it looks (a tint, brightness,
 * contrast, saturation; the file kept as it was). A patch of ground shows it as the sliders move, the map once one is
 * let go (a step of the history each)
 */
export function GroundEditor(props: { client: PanelClient; subject: GroundSubject; onClose: () => void; open?: boolean }) {
	const subject = props.subject
	// a look painted on the walls is a shape alone: its own dialog
	if (subject.kind === 'cliffLook') return <CliffLookEditor client={props.client} id={subject.id} open={props.open} onClose={props.onClose} />
	return <GroundPicture {...props} subject={subject} />
}

/** The Ground editor of what has a picture: a ground, a border, the cliffs */
function GroundPicture(props: { client: PanelClient; subject: Exclude<GroundSubject, { kind: 'cliffLook' }>; onClose: () => void; open?: boolean }) {
	const client = follow(props.client, 'map')
	const subject = props.subject
	const nameOf = (id: string) =>
		id === UNPAINTED ? 'Unpainted ground' : id === WATER_EDGE ? 'Water' : (client().tiles.find((tile) => tile.id === id)?.name ?? id)
	/** What is edited, as a ground: none once it is gone (taken away, undone) */
	const tile = (): Look | undefined => {
		const environment = client().map.environment
		if (subject.kind === 'ground') return client().doc.look.ownTiles.find((each) => each.id === subject.id)
		if (subject.kind === 'cliff') {
			const { tiles, ...all } = environment?.cliff ?? {}
			const cliff = subject.tile ? (tiles?.[subject.tile] ?? {}) : all
			const name = subject.tile ? `Cliffs under ${nameOf(subject.tile)}` : 'Cliffs'
			return { ...cliff, name, color: cliff.color ?? ROCK, pattern: cliff.texture ? undefined : { kind: cliff.pattern ?? 'rock' } }
		}
		const border = environment?.transitions?.[subject.index]
		if (!border) return undefined
		const { between, pattern: kind, color, width: _width, ...rest } = border
		return {
			...rest,
			name: `${nameOf(between[0])} and ${nameOf(between[1])}`,
			color: color ?? ROCK,
			pattern: border.texture ? undefined : { kind: kind ?? 'dirt' }
		}
	}
	/** A ground's id, for what only a ground of the map's own has (made in code with a recipe, mixed of two) */
	const groundId = subject.kind === 'ground' ? subject.id : ''
	/** Changes what is edited: a step of the history */
	const set = (change: Partial<Look>) => {
		if (subject.kind === 'ground') return props.client.setGround(subject.id, change)
		// a border's or the cliffs' pattern is its kind alone
		const { pattern, name: _name, mix: _mix, turn, ...rest } = change
		const own = { ...rest, ...(subject.kind === 'border' && turn !== undefined && { turn }), ...(pattern && { pattern: pattern.kind }) }
		props.client.edit((editor) => {
			const environment = editor.map.environment ?? {}
			if (subject.kind === 'cliff') {
				editor.look.setCliff(own, subject.tile, 'Change the cliffs')
				return
			}
			const transitions = (environment.transitions ?? []).map((border, i) => (i === subject.index ? pruned({ ...border, ...own }) : border))
			editor.look.setEnvironment({ transitions }, 'Change a border of tiles')
		})
	}
	// what the sliders say while they move: the map takes it once they are let go
	const [moving, setMoving] = createSignal<Partial<Record<Knob, number>>>({})
	const [tinting, setTinting] = createSignal<string>()
	const adjust = (): Adjust => tile()?.adjust ?? {}
	/** The patterns there are, the game's own first, as the picker says them */
	const patterns = () => patternDefs(props.client.view.ground?.patterns).map(({ id, def }) => ({ value: id, label: def.name }))
	/** The pattern the ground is made of, as it is defined: its parameters are its sliders */
	const patternDef = () => {
		const made = tile()?.pattern
		return made && patternNamed(made.kind, props.client.view.ground?.patterns)
	}
	const value = (knob: Knob): number => {
		const now = moving()[knob]
		if (now !== undefined) return now
		if (knob.startsWith('param:')) {
			const id = knob.slice('param:'.length)
			return tile()?.pattern?.params?.[id] ?? patternDef()?.params?.[id]?.default ?? 0
		}
		if (knob === 'scale') return tile()?.scale ?? clientSums().GROUND_REPEAT
		if (knob === 'turn') return tile()?.turn ?? 0
		if (knob === 'blendDepth') return tile()?.blendDepth ?? BLEND_DEPTH
		if (knob === 'strength' || knob === 'speckles' || knob === 'fineness') return tile()?.pattern?.[knob] ?? PATTERN_DEFAULTS[knob]
		if (knob === 'balance' || knob === 'softness' || knob === 'patches') return tile()?.mix?.[knob] ?? MIX_DEFAULTS[knob]
		return adjust()[knob as 'brightness' | 'contrast' | 'saturation'] ?? 0
	}
	const tint = () => tinting() ?? hexOf(adjust().tint ?? [1, 1, 1])
	const source = () => (tile()?.texture ? props.client.assets.textureUrl(tile()!.texture!) : undefined)
	// the picture as the ground draws it: without a seam, where it is made so
	const [seamless] = createResource(
		() => {
			const url = source()
			return url ? { url, mode: tile()?.seamless } : undefined
		},
		({ url, mode }) => seamlessPicture(url, mode).catch(() => url)
	)
	/** A ground made in code: its recipe as the sliders have it now, its pattern's parameters among it */
	const pattern = (): Pattern | undefined => {
		const kept = tile()?.pattern
		if (!kept) return undefined
		const params = Object.fromEntries(Object.keys(patternDef()?.params ?? {}).map((id) => [id, value(`param:${id}`)]))
		return {
			...kept,
			strength: value('strength'),
			speckles: value('speckles'),
			fineness: value('fineness'),
			...(Object.keys(params).length && { params })
		}
	}
	/** A ground mixed of two: how it is mixed as the sliders have it now */
	const mix = (): Mix | undefined => {
		const kept = tile()?.mix
		return kept && { ...kept, balance: value('balance'), softness: value('softness'), patches: value('patches') }
	}
	// its picture, made of the two as the ground makes it: the last one made shown while the next is
	const [mixed] = createResource(
		() => {
			const now = mix()
			// the two it is mixed of: a change to how they look is a change to it
			const of = now && client().doc.look.ownTiles.filter((each) => each.id === now.first || each.id === now.second)
			return now && { mix: now, key: JSON.stringify([now, of]) }
		},
		({ mix }) => mixPicture(props.client, mix).catch(() => '')
	)
	// a ground with layers: as the ground draws it, made again as it or what it is made of changes
	const [layered] = createResource(
		() => {
			const now = tile()
			if (!now?.layers?.length || subject.kind !== 'ground') return undefined
			return { key: JSON.stringify([now, client().map.environment?.tiles?.length]) }
		},
		() => groundPicture(props.client, groundId).catch(() => '')
	)
	const picture = () => {
		if (tile()?.layers?.length) return layered.latest || undefined
		const made = pattern()
		if (made) return patternPicture(made, tile()!.color, 128, props.client.view.ground?.patterns)
		if (tile()?.mix) return mixed.latest || undefined
		return seamless.latest ?? source()
	}
	/** A ground made in code, changed: what is as the pattern has it said as nothing */
	const keepPattern = (change: Partial<Pattern>) => {
		const next: Pattern = { ...tile()!.pattern!, ...change }
		for (const knob of Object.keys(PATTERN_DEFAULTS) as PatternKnob[]) if (next[knob] === PATTERN_DEFAULTS[knob]) delete next[knob]
		if (!next.second) delete next.second
		// another pattern has parameters of its own: those of the one before go
		if (change.kind !== undefined && change.kind !== tile()!.pattern!.kind) delete next.params
		// a parameter at its default is not said
		const params = next.params && keptParams(patternNamed(next.kind, props.client.view.ground?.patterns), next.params)
		if (params) next.params = params
		else delete next.params
		set({ pattern: next })
	}
	/** Kept: a step of the history. What is as it is when nothing is said is said as nothing */
	const keep = (knob: Knob, to: number) => {
		if (knob.startsWith('param:')) keepPattern({ params: { ...tile()?.pattern?.params, [knob.slice('param:'.length)]: to } })
		else if (knob === 'scale' || knob === 'turn') set({ [knob]: to })
		else if (knob === 'blendDepth') set({ blendDepth: to === BLEND_DEPTH ? undefined : to })
		else if (knob === 'strength' || knob === 'speckles' || knob === 'fineness') keepPattern({ [knob]: to })
		else if (knob === 'balance' || knob === 'softness' || knob === 'patches')
			subject.kind === 'ground' && props.client.setGroundMix(subject.id, { [knob]: to === MIX_DEFAULTS[knob] ? undefined : to })
		else keepAdjust({ ...adjust(), [knob]: to || undefined })
		setMoving({})
	}
	const keepAdjust = (next: Adjust) => {
		const kept = Object.fromEntries(Object.entries(next).filter(([, each]) => each !== undefined)) as Adjust
		if (kept.tint && kept.tint.every((channel) => channel === 1)) delete kept.tint
		set({ adjust: Object.keys(kept).length ? kept : undefined })
		setTinting(undefined)
	}
	/**
	 * A slider of the editor. What it says is a function: read in the call, it would make the slider again each time
	 * the value moves (and the keyboard's focus go)
	 */
	const slider = (knob: Knob, label: JSX.Element, said: () => string, range: { min: number; max: number; step: number }, hint?: string) => (
		<Label class='grid gap-1' data-tip={hint} data-ground-knob={knob}>
			<span class='flex justify-between'>
				{label} <span class={`${note} mt-0!`}>{said()}</span>
			</span>
			<Slider
				{...range}
				show={false}
				value={value(knob)}
				onValue={(to) => setMoving({ ...moving(), [knob]: to })}
				// what it last said as it moved: Ark says its end with the value as it was before that, from the keyboard
				onCommit={(to) => keep(knob, moving()[knob] ?? to)}
			/>
		</Label>
	)
	const share = (knob: Knob) => `${value(knob) > 0 ? '+' : ''}${Math.round(value(knob) * 100)}%`
	/** The pictures there are to pick a ground's height from */
	const textures = useTextures(props)
	return (
		<Show when={tile()}>
			{(shown) => (
				<Dialog
					open={props.open ?? true}
					ark={{ onRequestDismiss: overLeaving }}
					title={subject.kind === 'ground' ? `Ground: ${shown().name}` : subject.kind === 'border' ? `Border: ${shown().name}` : shown().name}
					class='w-[440px]'
					onClose={props.onClose}
					footer={
						<>
							<Button
								onClick={() => set({ scale: undefined, turn: undefined, blendDepth: undefined, adjust: undefined, seamless: undefined })}
								disabled={
									shown().scale === undefined &&
									shown().turn === undefined &&
									shown().blendDepth === undefined &&
									shown().adjust === undefined &&
									shown().seamless === undefined
								}
								data-tip='As large as every picture of the ground, not turned, its edges as every ground’s, and as the picture is'
							>
								As at first
							</Button>
							<Button variant='primary' onClick={props.onClose}>
								Done
							</Button>
						</>
					}
				>
					<div class='grid gap-3 text-[14px]' data-ground-editor>
						{/* a patch of ground, twelve cells across, the picture repeated over it as the map has it */}
						<div class='relative h-48 w-full overflow-hidden rounded border border-border' style={{ background: css(shown().color) }}>
							<div
								class='absolute inset-[-100%]'
								data-ground-preview
								style={{
									'background-image': picture() ? `url("${picture()}")` : undefined,
									...groundCss({
										tint: rgbOf(tint()),
										brightness: value('brightness'),
										contrast: value('contrast'),
										saturation: value('saturation')
									}),
									'background-size': `${(value('scale') / (PREVIEW_CELLS * 3)) * 100}%`,
									'background-position': 'center',
									transform: `rotate(${value('turn')}deg)`
								}}
							/>
						</div>
						{/* what can be changed, scrolled under the patch of ground, which stays in sight */}
						<div class='scroll-thin -mr-2 grid max-h-[min(52vh,560px)] gap-3 overflow-y-auto pr-2' data-ground-settings>
							<Show when={shown().mix}>
								{(made) => {
									/** The grounds it can be mixed of: every one there is but itself */
									const others = () =>
										client()
											.tiles.filter((each) => each.id !== groundId)
											.map((each) => ({ value: each.id, label: each.name }))
									return (
										<>
											<h3 class={`${h3} mt-0!`}>Mixed of</h3>
											<div class='flex items-center gap-2' data-ground-knob='mix'>
												<Select
													size='sm'
													wide={false}
													class='w-32'
													aria-label='The first'
													value={made().first}
													options={others()}
													onValue={(first) => props.client.setGroundMix(groundId, { first })}
												/>
												<span>and</span>
												<Select
													size='sm'
													wide={false}
													class='w-32'
													aria-label='The second'
													value={made().second}
													options={others()}
													onValue={(second) => props.client.setGroundMix(groundId, { second })}
												/>
												<span class='flex-1' />
												<Button
													size='sm'
													data-tip='Other patches, of the same mix'
													onClick={() => props.client.setGroundMix(groundId, { seed: props.client.doc.rng.int(1, 99999) })}
												>
													Another
												</Button>
											</div>
											{slider('balance', 'Of the second', () => `${Math.round(value('balance') * 100)}%`, { min: 0, max: 1, step: 0.05 })}
											{slider('softness', 'Soft edges', () => `${Math.round(value('softness') * 100)}%`, { min: 0, max: 1, step: 0.05 })}
											{slider('patches', 'Patches', () => `about ${value('patches')} across a picture`, { min: 1, max: 16, step: 1 })}
										</>
									)
								}}
							</Show>
							<Show when={shown().pattern}>
								{(made) => (
									<>
										<h3 class={`${h3} mt-0!`}>Made of</h3>
										<div class='flex items-center gap-2' data-ground-knob='pattern'>
											<Select
												size='sm'
												wide={false}
												class='w-28'
												aria-label='Pattern'
												// (a short list of names: a list, not a search)
												searchable={false}
												value={made().kind}
												options={patterns()}
												onValue={(kind) => keepPattern({ kind })}
											/>
											<ColorField value={hexOf(shown().color)} onCommit={(hex) => set({ color: rgbOf(hex) })} data-tip='Its colour' />
											{/* what only a ground of the map's own is made of: a border's or the cliffs' pattern is its kind and colour */}
											<Show when={subject.kind === 'ground'}>
												<Checkbox
													checked={!!made().second}
													onValue={(on) =>
														keepPattern({ second: on ? [shown().color[0] * 0.6, shown().color[1] * 0.75, shown().color[2] * 0.5] : undefined })
													}
												>
													and
												</Checkbox>
												<Show when={made().second}>
													{(second) => (
														<ColorField
															value={hexOf(second())}
															onCommit={(hex) => keepPattern({ second: rgbOf(hex) })}
															data-tip='A second colour, in patches'
														/>
													)}
												</Show>
												<span class='flex-1' />
												<Button
													size='sm'
													data-tip='Another way of the same pattern'
													onClick={() => keepPattern({ seed: props.client.doc.rng.int(1, 99999) })}
												>
													Another
												</Button>
											</Show>
										</div>
										<Show when={subject.kind === 'ground'}>
											{/* the pattern's own parameters, each a slider (`PatternDef.params`) */}
											<For each={Object.entries(patternDef()?.params ?? {})}>
												{([id, def]) =>
													slider(
														`param:${id}`,
														def.name,
														() => String(Math.round(value(`param:${id}`) * 100) / 100),
														{ min: def.min, max: def.max, step: def.step ?? (def.max - def.min) / 100 },
														def.description
													)
												}
											</For>
											{slider(
												'strength',
												'Strength',
												() => `${Math.round(value('strength') * 100)}%`,
												{ min: 0, max: 2, step: 0.05 },
												'How far its light and dark are apart'
											)}
											{slider('speckles', 'Specks', () => `${Math.round(value('speckles') * 100)}%`, { min: 0, max: 1, step: 0.05 })}
											{slider('fineness', 'Fineness', () => `×${value('fineness')}`, { min: 0.5, max: 2, step: 0.25 }, 'Coarser, or finer')}
											<Button
												size='sm'
												data-tip="Drawn into a picture among the map's files, to work on further: the ground is the picture from then on"
												onClick={() => props.client.said(props.client.groundPatternToPicture(groundId))}
											>
												Save as a picture
											</Button>
										</Show>
									</>
								)}
							</Show>
							<Show when={subject.kind === 'ground'}>
								<GroundLayers client={props.client} id={groundId} />
							</Show>
							<h3 class={`${h3} mt-0!`}>Where it lies</h3>
							{slider('scale', 'Size', () => `${value('scale')} cells across a picture`, { min: 0.5, max: 32, step: 0.5 })}
							{/* a cliff's rock is laid along its faces: it has no turn of its own */}
							<Show when={subject.kind !== 'cliff'}>{slider('turn', 'Turn', () => `${value('turn')}°`, { min: 0, max: 359, step: 1 })}</Show>
							<Label
								class='flex items-center justify-between gap-3'
								data-ground-knob='seamless'
								data-tip='A picture whose edges do not meet repeats with a grid on the ground: made to repeat without one'
							>
								<span>Seams</span>
								<Select
									size='sm'
									wide={false}
									class='w-44'
									value={shown().seamless ?? 'none'}
									options={SEAMS}
									onValue={(to) => set({ seamless: to === 'none' ? undefined : (to as Seamless) })}
								/>
							</Label>
							<Show when={subject.kind === 'ground'}>
								{/* where it meets another ground: the higher picture over the lower, as crisp as the depth says */}
								<h3 class={`${h3} mt-0!`}>Where it meets another</h3>
								{slider(
									'blendDepth',
									'Edge',
									() => `${Math.round(value('blendDepth') * 100)}% deep`,
									{ min: 0.02, max: 1, step: 0.02 },
									'How deep its edge with another ground blends by the pictures’ heights: crisp and ragged (tufts of grass over dirt), or a soft fade'
								)}
								<Show when={shown().texture}>
									<Label
										class='flex items-center justify-between gap-3'
										data-ground-knob='height'
										data-tip='A picture of how high its picture stands, light high: how light its picture is when none'
									>
										<span>Height</span>
										<Select
											searchable
											size='sm'
											wide={false}
											class='w-44'
											value={shown().height ?? ''}
											none='How light it is'
											options={textures().map((path) => ({ value: path, label: path }))}
											onValue={(to) => set({ height: to || undefined })}
										/>
									</Label>
								</Show>
							</Show>
							<h3 class={`${h3} mt-0!`}>How it looks</h3>
							<div
								class='flex items-center justify-between'
								data-ground-knob='tint'
								data-tip='A colour the picture is multiplied by: white leaves it as it is'
							>
								<span>Tint</span>
								<ColorField value={tint()} onValue={setTinting} onCommit={(hex) => keepAdjust({ ...adjust(), tint: rgbOf(hex) })} />
							</div>
							<For each={LOOKS}>{(look) => slider(look.knob, look.label, () => share(look.knob), { min: -1, max: 1, step: 0.05 }, look.hint)}</For>
							{/* the shape of the cliffs' walls, and their rocks: the map's, or a tile's walls' */}
							<Show when={subject.kind === 'cliff' && subject}>
								{(cliff) => <CliffShapeEditor client={props.client} target={cliff().tile ? { tile: cliff().tile! } : undefined} />}
							</Show>
						</div>
					</div>
				</Dialog>
			)}
		</Show>
	)
}
