import { createMemo, createSignal, For, onCleanup, onMount, Show } from 'solid-js'
import { Portal } from 'solid-js/web'
import type { BushModel } from '@v12-engine/client'
import { Button, Combobox, pickFiles, rankBy } from '@v12-engine/client/kit'
import { LOOK_TAKES } from '#editor/editor/foliageLook'
import { ChoiceRow, SliderRow } from '../rows'
import { note } from '../shared'
import { LookChoice, LookFold, LookMore, LookToggle, useLook } from './lookRows'

/**
 * Grass and bushes › Drawn as: tall grass made in code, the game's own models (picked from its files, or a GLB brought
 * in here, each with how often it is picked), or nothing; whether it is seen through around the player's own units, and
 * whether models cast shadows
 */
export function DrawnAs() {
	const look = useLook()
	const models = (): BushModel[] => look.look().models ?? []
	const name = () => look.name.toLowerCase()
	const setModels = (list: BushModel[], said: string, merge?: string) => look.set(['models'], list, said, merge)
	// every model there is to pick from: the game's, the map's and the shared ones, their lighter levels left out
	const [query, setQuery] = createSignal('')
	const [listed, setListed] = createSignal(0)
	onMount(() => {
		const stop = look.client.assetIndex.watch(() => setListed((n) => n + 1))
		onCleanup(stop)
		if (!look.client.assetIndex.all.length) void look.client.assetIndex.refresh()
	})
	const choices = createMemo(() => {
		listed()
		const all = look.client.assetIndex.all
			.filter((asset) => asset.kind === 'model' && !/\.lod\d+\.glb$/i.test(asset.path))
			.map((asset) => asset.path.replace(/^models\//, ''))
		// the kit's search: what starts with the words first, a typo's nearest last; the first eighty
		return Combobox.createListCollection({ items: rankBy([...new Set(all)], query(), (src) => ({ label: src }), { limit: 80 }) })
	})
	const addModel = (src: string) => {
		if (!src || models().some((model) => model.src === src)) return
		setModels([...models(), { src }], `Draw ${name()} with ${src}`)
	}
	const [busy, setBusy] = createSignal<string>()
	const upload = async () => {
		// the kit's picker (RV65): a test hands it files by the page's file chooser
		const files = await pickFiles({ multiple: true, accept: '.glb,.gltf,.bin,.png,.jpg,.jpeg,.webp' })
		if (!files.length) return
		setBusy('Bringing it in…')
		try {
			const made = await look.client.importModel(files)
			if (!made.ok) throw new Error(made.why)
			addModel(made.value)
			setBusy(undefined)
		} catch (problem) {
			setBusy(problem instanceof Error ? problem.message : String(problem))
		}
	}
	return (
		<LookFold
			title='Drawn as'
			open
			paths={[['models'], ['draw'], ['seeThrough'], ['shadow']]}
			summary={() => (look.kind() === 'none' ? 'Nothing' : look.kind() === 'models' ? `Models · ${models().length}` : 'Tall grass')}
		>
			<ChoiceRow
				label='Drawn as'
				hint='Tall grass made in code, models of the game’s own, or nothing over the cells (the rules read the layer all the same)'
				value={look.kind()}
				options={[
					{ value: 'grass', label: 'Tall grass' },
					{ value: 'models', label: 'Models' },
					{ value: 'none', label: 'Nothing' }
				]}
				onChange={(value) => {
					if (value === 'none') look.put(false, `Draw no ${name()}`)
					else if (value === 'grass') setModels([], `Draw ${name()} as tall grass`)
					else if (!models().length) void upload()
				}}
			/>
			<Show when={look.kind() !== 'none'}>
				<div class='grid gap-1' data-layer-models>
					<For each={models()}>
						{(model, i) => (
							<div class='flex items-center gap-1' data-bush-model={model.src}>
								<div class='min-w-0 flex-1'>
									<SliderRow
										label={model.src.replace(/^.*\//, '')}
										title={`${model.src}: how often it is picked among the others`}
										value={model.weight ?? 1}
										min={0}
										max={4}
										step={0.1}
										onChange={(weight) =>
											setModels(
												models().map((each, k) => (k === i() ? { ...each, weight } : each)),
												'Change how often a bush model is picked',
												`models.weight.${model.src}`
											)
										}
									/>
								</div>
								<Button
									size='icon-sm'
									variant='ghost'
									aria-label={`Take ${model.src} away`}
									tip='Takes this model away from the bushes'
									onClick={() =>
										setModels(
											models().filter((_, k) => k !== i()),
											`Take ${model.src} away from ${name()}`
										)
									}
								>
									×
								</Button>
							</div>
						)}
					</For>
					<div class='flex items-center gap-1'>
						<div class='min-w-0 flex-1'>
							<Combobox.Root
								collection={choices()}
								onInputValueChange={(details) => setQuery(details.inputValue)}
								onValueChange={(details) => {
									addModel(details.value[0])
									setQuery('')
								}}
								openOnClick
							>
								<Combobox.Control>
									<Combobox.Input placeholder='Add a model…' data-bush-pick={look.layer} />
									<Combobox.Trigger>▾</Combobox.Trigger>
								</Combobox.Control>
								<Portal>
									<Combobox.Positioner>
										<Combobox.Content>
											<Combobox.Empty>No model by that name</Combobox.Empty>
											<For each={choices().items}>
												{(src) => (
													<Combobox.Item item={src}>
														<Combobox.ItemText>{src}</Combobox.ItemText>
													</Combobox.Item>
												)}
											</For>
										</Combobox.Content>
									</Combobox.Positioner>
								</Portal>
							</Combobox.Root>
						</div>
						<Button size='sm' onClick={upload} tip='Brings a GLB (or a glTF with its files) into the game’s files, and draws the bushes with it'>
							Upload…
						</Button>
					</div>
					<Show when={busy()}>{(said) => <p class={note}>{said()}</p>}</Show>
				</div>
				<LookMore>
					<LookToggle
						path={['seeThrough']}
						label='See-through round own units'
						hint='A pattern of their pixels left out around the player’s own units in them, so that what is in the grass is seen'
						fallback
					/>
					<Show when={LOOK_TAKES.shadow && look.kind() === 'models'}>
						<LookChoice
							path={['shadow']}
							label='Shadows'
							hint='Whether the models cast shadows: always, never, or near the camera alone (cheaper on a big field). Grass never does'
							fallback='true'
							options={[
								{ value: 'true', label: 'Cast' },
								{ value: 'near', label: 'Near the camera' },
								{ value: 'false', label: 'None' }
							]}
							parse={(value) => (value === 'near' ? 'near' : value === 'true')}
						/>
					</Show>
				</LookMore>
			</Show>
		</LookFold>
	)
}
