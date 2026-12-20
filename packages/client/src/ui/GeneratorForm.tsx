import type { GameMap, Rules, GeneratorOptions, GeneratorParamDef, MapGenerator, MapProblem } from '@v12-engine/engine'
import { footprintOf, maxPlayersOf } from '@v12-engine/engine'
import { createEffect, createSignal, For, on, onCleanup, Show } from 'solid-js'
import { SYMMETRY_LABELS } from '#client/client/symmetries'
import { Button } from './kit'
import { Checkbox, NumberField, Select, Slider } from './kit/fields'
import { Label } from '#client/ui/kit/index'
import { formatNumber } from '#client/client/formatNumber'
import { useWords } from './words'

/** The sizes a generated map can be, a side */
export const GENERATED_SIZES = [64, 96, 128, 192, 256, 384, 512]

export { SYMMETRY_LABELS }

/** How long the controls are still before the preview is made again: a slider dragged makes one map, not many */
const SETTLE_MS = 150

/** How many decimals a value of a step is shown with: 0.002 shows 0.006, not 0.01 */
const decimalsOf = (step: number) => {
	const text = String(step)
	const dot = text.indexOf('.')
	return dot < 0 ? 0 : Math.min(text.length - dot - 1, 4)
}

const randomSeed = () => 1 + Math.floor(Math.random() * 999999)

/** A map made of the form's options, as its preview shows it */
export interface GeneratedPreview {
	map: GameMap
	problems: MapProblem[]
	seed: number
	ms: number
	picture: string
}

/**
 * What the form is now: its options, the map made of them (none until the first is), and whether another is being made
 *
 * @beta
 */
export interface GeneratorFormState {
	/** The generator's options as the form has them now */
	options: GeneratorOptions
	/** The last map made of the options, with its picture; none until the first is made */
	made?: GeneratedPreview
	/** Whether a map is being generated now */
	making: boolean
}

const label = 'text-[12px] text-parchment-dim'

/**
 * How many trees a generated map has: the scenery put down as doodads, and the resources one cell big (what the editor's
 * scatter brush puts down by default), not the mines. What the generator's density comes to
 *
 * @internal
 */
export function treesOf(map: Pick<GameMap, 'doodads' | 'objects'>, game: Pick<Rules, 'units'>): number {
	const trees = new Set((game.units ?? []).filter((def) => def.kind === 'resource' && footprintOf(def).w < 2).map((def) => def.id))
	return map.doodads.length + map.objects.filter((object) => trees.has(object.type)).length
}

/**
 * The triangles a map's doodads come to at full, from what each model is (`triangles`, the editor's: a model it has
 * drawn), and how many doodads are of a model it does not know yet: what the generator's density costs to draw
 *
 * @beta
 */
export function trianglesOf(map: Pick<GameMap, 'doodads'>, triangles: (model: string) => number | undefined): { triangles: number; unknown: number } {
	let sum = 0
	let unknown = 0
	const known = new Map<string, number | undefined>()
	for (const doodad of map.doodads) {
		if (!known.has(doodad.model)) known.set(doodad.model, triangles(doodad.model))
		const each = known.get(doodad.model)
		if (each === undefined) unknown++
		else sum += each
	}
	return { triangles: sum, unknown }
}

/**
 * The controls of a generator of maps (world plan G2, G3): the size, the players, the symmetry, the seed (🎲 for
 * another) and the generator's own parameters as sliders, switches and choices; and a picture of the map it makes,
 * made again as the controls settle, with the seed it came out of, how long it took and what is wrong with it. What
 * the editor's New map from a generator and the start screen's random map are made of. Tells what it is as it
 * changes (`onState`)
 *
 * @beta
 */
export function GeneratorForm(props: {
	rules: Rules
	generator: MapGenerator
	/**
	 * Makes a map of options: the engine's `generateMap` with the game's registry, here or in a worker (a promise:
	 * `mapGeneratorWorker`). What comes back after the options changed again is not shown: the newest is
	 */
	generate: (
		options: GeneratorOptions
	) =>
		{ map: GameMap; problems: MapProblem[]; seed: number } | undefined | Promise<{ map: GameMap; problems: MapProblem[]; seed: number } | undefined>
	/** A picture of a map, as an address */
	picture: (map: GameMap) => string
	/** What it starts at: 128 a side, two players, no symmetry, the parameters' defaults, a new seed, when left out */
	initial?: Partial<GeneratorOptions>
	onState?: (state: GeneratorFormState) => void
	/**
	 * A model's triangles at full, where they are known (the editor's: `editor.doodads.modelTriangles`): the map made is
	 * said in triangles too. The form loads no model, so the doodads of a model nobody has drawn yet are counted apart
	 */
	modelTriangles?: (model: string) => number | undefined
}) {
	const words = useWords()
	const params = props.generator.params
	const most = Math.max(1, maxPlayersOf(props.rules))
	const start = props.initial ?? {}
	const [options, setOptions] = createSignal<GeneratorOptions>({
		width: start.width ?? 128,
		depth: start.depth ?? start.width ?? 128,
		players: Math.min(start.players ?? 2, most),
		symmetry: start.symmetry ?? 'none',
		params: { ...start.params },
		seed: start.seed ?? randomSeed()
	})
	const [made, setMade] = createSignal<GeneratedPreview>()
	const [making, setMaking] = createSignal(false)
	const change = (part: Partial<GeneratorOptions>) => setOptions({ ...options(), ...part })
	const setParam = (id: string, value: number | string | boolean) => change({ params: { ...options().params, [id]: value } })
	const valueOf = (param: GeneratorParamDef) => options().params?.[param.id] ?? param.default
	createEffect(() => props.onState?.({ options: options(), made: made(), making: making() }))
	// the map made again once the controls settle: a slider dragged makes one map, not one for each step
	let timer: ReturnType<typeof setTimeout> | undefined
	/** The maps asked for so far: one that comes back after another was asked for is dropped */
	let asked = 0
	let gone = false
	createEffect(
		on(options, (now) => {
			clearTimeout(timer)
			setMaking(true)
			const ask = ++asked
			timer = setTimeout(async () => {
				const begun = performance.now()
				let result: Awaited<ReturnType<typeof props.generate>>
				try {
					result = await props.generate(now)
				} catch {
					result = undefined
				}
				if (gone || ask !== asked) return
				setMaking(false)
				if (!result) return
				setMade({ ...result, ms: Math.round(performance.now() - begun), picture: props.picture(result.map) })
			}, SETTLE_MS)
		})
	)
	onCleanup(() => {
		gone = true
		clearTimeout(timer)
	})
	const errors = () => made()?.problems.filter((problem) => problem.error) ?? []
	const warnings = () => made()?.problems.filter((problem) => !problem.error) ?? []
	return (
		<div class='grid grid-cols-[1fr_256px] gap-4 text-[13px] max-sm:grid-cols-1' data-generate-map>
			<div class='grid content-start gap-2'>
				<div class='grid grid-cols-2 gap-2'>
					<Label class='grid gap-1'>
						<span class={label}>{words.text('ui.generator.size')}</span>
						<Select
							size='sm'
							aria-label={words.text('ui.generator.size')}
							value={String(options().width)}
							options={GENERATED_SIZES.map((size) => ({ value: String(size), label: `${size} × ${size}` }))}
							onValue={(value) => change({ width: Number(value), depth: Number(value) })}
						/>
					</Label>
					<Label class='grid gap-1'>
						<span class={label}>{words.text('ui.generator.players')}</span>
						<NumberField
							size='sm'
							min={1}
							max={most}
							value={options().players}
							onValue={(players) => change({ players: Math.min(Math.max(Math.round(players), 1), most) })}
						/>
					</Label>
					<Label class='grid gap-1'>
						<span class={label}>{words.text('ui.generator.symmetry')}</span>
						<Select
							size='sm'
							aria-label={words.text('ui.generator.symmetry')}
							data-tip={words.text('ui.generator.symmetry.tip')}
							value={options().symmetry ?? 'none'}
							options={SYMMETRY_LABELS.map((each) => ({ value: each.symmetry, label: words.text(each.label) }))}
							onValue={(symmetry) => change({ symmetry })}
						/>
					</Label>
					<Label class='grid gap-1'>
						<span class={label}>{words.text('ui.generator.seed')}</span>
						<span class='flex gap-1'>
							<NumberField size='sm' class='min-w-0 flex-1' min={1} value={options().seed} onValue={(seed) => change({ seed: Math.round(seed) })} />
							<Button
								size='sm'
								data-tip={words.text('ui.generator.dice.tip')}
								aria-label={words.text('ui.generator.dice')}
								onClick={() => change({ seed: randomSeed() })}
								data-generate-dice
							>
								🎲
							</Button>
						</span>
					</Label>
				</div>
				<For each={params}>
					{(param) => (
						<Label class='grid gap-1' data-tip={param.description && words.text(param.description)} data-generate-param={param.id}>
							<Show
								when={(param.kind ?? 'number') === 'number'}
								fallback={
									<Show
										when={param.kind === 'boolean'}
										fallback={
											<>
												<span class={label}>{words.text(param.name)}</span>
												<Select
													size='sm'
													aria-label={words.text(param.name)}
													value={String(valueOf(param))}
													options={(param.choices ?? []).map((choice) => ({ ...choice, label: words.text(choice.label) }))}
													onValue={(value) => setParam(param.id, value)}
												/>
											</>
										}
									>
										<Checkbox checked={!!valueOf(param)} onValue={(checked) => setParam(param.id, checked)}>
											{words.text(param.name)}
										</Checkbox>
									</Show>
								}
							>
								<span class={label}>{words.text(param.name)}</span>
								<Slider
									min={param.min ?? 0}
									max={param.max ?? 1}
									step={param.step ?? ((param.max ?? 1) - (param.min ?? 0)) / 100}
									value={Number(valueOf(param))}
									show={(value) => value.toFixed(decimalsOf(param.step ?? ((param.max ?? 1) - (param.min ?? 0)) / 100))}
									onCommit={(value) => setParam(param.id, value)}
								/>
							</Show>
						</Label>
					)}
				</For>
			</div>
			<div class='grid content-start gap-1.5'>
				<div class='relative size-[256px] overflow-hidden rounded border border-border bg-panel-deep' data-generate-preview>
					<Show when={made()}>
						{(result) => <img class='size-full [image-rendering:pixelated]' src={result().picture} alt={words.text('ui.generator.picture')} />}
					</Show>
					<Show when={making()}>
						<span class='absolute inset-0 grid place-content-center bg-[color-mix(in_srgb,var(--vg-shade)_45%,transparent)] text-parchment-dim'>
							{words.text('ui.generator.making')}
						</span>
					</Show>
				</div>
				<Show when={made()}>
					{(result) => (
						<p class={label} data-generate-made>
							{words.text('ui.generator.made', {
								width: result().map.width,
								depth: result().map.depth,
								seed: result().seed,
								retried: result().seed !== options().seed ? words.text('ui.generator.retried') : '',
								ms: result().ms
							})}
							<Show when={treesOf(result().map, props.rules) > 0}>
								{' · '}
								<span data-generate-trees>{words.text('ui.generator.trees', { trees: treesOf(result().map, props.rules) })}</span>
							</Show>
							<Show when={props.modelTriangles && result().map.doodads.length > 0 && trianglesOf(result().map, props.modelTriangles)}>
								{(drawn) => (
									<>
										{' · '}
										<span data-generate-triangles>
											{words.text('ui.generator.triangles', { triangles: formatNumber(drawn().triangles) })}
											{drawn().unknown ? words.text('ui.generator.unknown', { unknown: drawn().unknown }) : ''}
										</span>
									</>
								)}
							</Show>
						</p>
					)}
				</Show>
				<For each={errors()}>{(problem) => <p class='text-[12px] text-danger'>{problem.message}</p>}</For>
				<For each={warnings().slice(0, 4)}>{(problem) => <p class={label}>{problem.message}</p>}</For>
				<Show when={warnings().length > 4}>
					<p class={label}>{words.text('ui.generator.more', { more: warnings().length - 4 })}</p>
				</Show>
			</div>
		</div>
	)
}
