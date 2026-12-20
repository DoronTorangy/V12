import { createSignal, Show, useContext } from 'solid-js'
import type { PanelClient } from '#editor/editor/panels'
import type { CellLayerFileEntry, CellLayersFile } from '@v12-engine/client'
import { CELL_LAYERS_FILE, laidFile } from '@v12-engine/client/common'
import type { FoliageLook, FoliageLookParts } from '@v12-engine/client'
import { foliageLookOf, foliageLookParts, foliageStyleLook, layFoliageLook } from '@v12-engine/client/common'
import { withStyleLook } from '#editor/editor/foliageStyles'
import { lookAt, regrouped, setMapBushes, withLookField } from '#editor/editor/foliageLook'
import type { CellLayerViewFactories as LayerLook, CellLayerViewFactory } from '@v12-engine/client'
import { Button, TextField } from '@v12-engine/client/kit'
import { ChoiceRow, FoldMemoryContext } from './rows'
import { FieldFilter, useFieldFilter } from './fieldGroups'
import { note, follow } from './shared'
import { usePanelFile } from './viewFile'
import { createLookFolds, LookContext, type LookEditor, LookFold, LookFoldsContext } from './foliage/lookRows'
import { LookPresets } from './foliage/Presets'
import { DrawnAs } from './foliage/DrawnAs'
import { Shape } from './foliage/Shape'
import { Size } from './foliage/Size'
import { Rotation } from './foliage/Rotation'
import { Colour } from './foliage/Colour'
import { Placing } from './foliage/Placing'
import { Wind } from './foliage/Wind'
import { Walked } from './foliage/Walked'
import { Light } from './foliage/Light'
import { Distance } from './foliage/Distance'
import { Ruined } from './foliage/Ruined'
import { Fire } from './foliage/Fire'
import { SoundLeaves } from './foliage/SoundLeaves'
import { Preview } from './foliage/Preview'

const asList = (look: LayerLook | undefined): readonly CellLayerViewFactory[] => (!look ? [] : typeof look === 'function' ? [look] : look)

/** The game's `cellLayers.json` as the Terrain panel reads and writes it: one for all the layers' Looks */
export function useCellLayersFile(client: PanelClient) {
	const { file, error, write: writeFile } = usePanelFile<CellLayersFile>(client, CELL_LAYERS_FILE, {})
	/** A layer's entry written as a step of the history; one after another with the same `merge` key are one step */
	const write = (layer: string, entry: CellLayerFileEntry | false | undefined, name: string, merge?: string) => {
		const next = { ...file() }
		if (entry === undefined) delete next[layer]
		else next[layer] = entry
		writeFile(next, name, merge)
	}
	return { file, error, write }
}

/** Where a look, or a style, is set: this map, or every map (the game's files) */
export const FOR = [
	{ value: 'map', label: 'This map' },
	{ value: 'game', label: 'Every map (the game’s)' }
]

/** The `foliage` look among a layer's parts */
function foliageOf(look: LayerLook | undefined): FoliageLook | undefined {
	for (const part of asList(look)) {
		const found = foliageLookOf(part)
		if (found) return found
	}
	return undefined
}

/**
 * Grass and bushes, in the Terrain panel: how one of the game's layers of cells is drawn, or one style of it over the
 * layer, every field of its look in folding groups (Drawn as, Shape, Size, Rotation, Colour, Placing, Wind, Walked on,
 * Light, Distance, Ruined, Fire, Sound and leaves), with presets, copy and paste, a seed and Randomize. Calm at first:
 * each group a fold of its own that says in its bar what is set in it (and a dot where a style says some of it of its
 * own), Drawn as, Colour and Size open until folded, the rows wanted less often under each group's More; a box above
 * them shows only the rows the words typed are in, and Collapse all and Expand all fold or open every one. For this map
 * (`MapEnvironment.bushes`, saved with it, over the game's) or for every map (the game's `cellLayers.json`,
 * `layCellLayers`, over its code); drawn at once on the map and in a game played here. What is written is said by its
 * groups (`colors.foot`, `wind.sway`): an entry that says a field the old way is said again by its groups as it is
 * next changed, nothing lost (`regrouped`)
 */
export function CellLayerLookSection(props: {
	client: PanelClient
	layer: string
	name: string
	cells: ReturnType<typeof useCellLayersFile>
	/** One style of the layer, by its value: its look of its own (`styles[n]`), over the layer's. The layer's when left out */
	style?: number
	/** Whose look is set here, where the one who shows it says (a style's settings, for its name and colour too) */
	target?: 'map' | 'game'
	/** Told as the one who sets it picks another (`target`) */
	onTarget?: (target: 'map' | 'game') => void
}) {
	const client = follow(props.client, 'map', 'files')
	const { cells } = props
	/** Whose look is set here: this map's (when left alone), or the game's file, every map's */
	const [ownTarget, setOwnTarget] = createSignal<'map' | 'game'>('map')
	const target = () => props.target ?? ownTarget()
	const setTarget = (next: 'map' | 'game') => (props.onTarget ? props.onTarget(next) : setOwnTarget(next))
	/** What the look set here is laid over: the game's (its code with its file over it) for the map, the code for the file */
	const code = (): FoliageLook | undefined => {
		client()
		const looks = props.client.view.ground?.cellLayers
		return foliageOf(
			target() === 'map' ? looks?.[props.layer] : (laidFile(props.client.view, CELL_LAYERS_FILE)?.code.ground?.cellLayers ?? looks)?.[props.layer]
		)
	}
	const readsFile = () => {
		client()
		return !!laidFile(props.client.view, CELL_LAYERS_FILE)?.read
	}
	/** The layer's own look where it is set here: the game file's entry, or the map's */
	const layerEntry = (): CellLayerFileEntry | false | undefined => {
		if (target() === 'game') return cells.file()[props.layer]
		client()
		return props.client.map.environment?.bushes?.[props.layer]
	}
	/** What is set here: the layer's own look, or the style's of it */
	const entry = (): CellLayerFileEntry | false | undefined => {
		const layer = layerEntry()
		if (props.style === undefined) return layer
		return layer === false ? false : layer?.styles?.[props.style]
	}
	/**
	 * The layer's look set here as a step of the history, by its groups: the map's, or the game file's; `undefined` for
	 * none of its own. One after another with the same `merge` key are one step
	 */
	const putLayer = (value: CellLayerFileEntry | false | undefined, name: string, merge?: string) => {
		const grouped = regrouped(value)
		if (target() === 'game') return cells.write(props.layer, grouped, name, merge && `cellLayers.${props.layer}.${merge}`)
		const bushes = { ...props.client.map.environment?.bushes }
		if (grouped === undefined) delete bushes[props.layer]
		else bushes[props.layer] = grouped
		props.client.edit((editor) =>
			setMapBushes(editor, Object.keys(bushes).length ? bushes : undefined, name, merge && `bushes.${props.layer}.${merge}`)
		)
	}
	/** What is set here as a step of the history: the layer's look, or the style's in it; `undefined` for none of its own */
	const put = (value: CellLayerFileEntry | false | undefined, name: string, merge?: string) => {
		if (props.style === undefined) return putLayer(value, name, merge)
		putLayer(withStyleLook(layerEntry(), props.style, value), name, merge && `style.${props.style}.${merge}`)
	}
	/** The looks laid, by their groups: the file's over the code's, as the client lays them */
	const laid = () => layFoliageLook(code(), layerEntry())
	/** The look as drawn, by its groups: a style's over the layer's */
	const look = (): Omit<FoliageLookParts, 'styles'> => {
		const all = laid()
		if (props.style === undefined) {
			if (!all) return {}
			const { styles: _, ...layer } = all
			return layer
		}
		return (all && foliageStyleLook(all, props.style)) || {}
	}
	/** What is set here, by its groups */
	const own = () => {
		const now = entry()
		return now ? foliageLookParts(now) : undefined
	}
	const kind = () => (entry() === false || (!code() && entry() === undefined) ? 'none' : look().models?.length ? 'models' : 'grass')
	const editor: LookEditor = {
		client: props.client,
		// as the one who shows it says now: another style picked shows its own in the same rows
		get layer() {
			return props.layer
		},
		get name() {
			return props.name
		},
		get style() {
			return props.style
		},
		kind,
		look,
		says: (path) => {
			if (props.style === undefined) return true
			const all = laid()
			return lookAt(all ? all.styles?.[props.style] : undefined, path) !== undefined
		},
		owns: (path) => lookAt(own(), path) !== undefined,
		entry,
		set: (path, value, name, merge) => {
			const next = withLookField(entry(), path, value)
			// nothing said of its own: none (a style drawn as the layer, the layer as the game has it)
			put(Object.keys(next).length ? next : undefined, name, merge)
		},
		put
	}
	/** The words typed in the section's own search: what the panel's search (where there is one) has, else none */
	const [typed, setTyped] = createSignal('')
	const outer = useFieldFilter()
	const query = () => typed() || outer()
	const folds = createLookFolds(useContext(FoldMemoryContext))
	return (
		<LookFoldsContext.Provider value={folds}>
			<LookContext.Provider value={editor}>
				<div class='grid gap-1' data-layer-look={props.layer} data-style-look={props.style} data-look-for={target()}>
					{/* where it is set, unless the one who shows it says (a style's settings, over its name and colour too) */}
					<Show when={props.target === undefined}>
						<ChoiceRow
							label='Set for'
							hint='This map: saved with it, over the game’s look of every map. Every map: the game’s cellLayers.json, over its code'
							value={target()}
							options={FOR}
							onChange={(value) => setTarget(value === 'game' ? 'game' : 'map')}
						/>
					</Show>
					<Show when={target() === 'game' && !readsFile()}>
						<p class={note}>
							The game's view does not read its cellLayers.json yet: lay it over the view with layFiles (CELL_LAYERS_FILE) to play what is set here
						</p>
					</Show>
					<Show when={cells.error()}>{(error) => <p class={note}>cellLayers.json: {error()}</p>}</Show>
					<div class='flex items-center gap-1' data-look-tools>
						<TextField
							size='sm'
							class='min-w-0 flex-1'
							placeholder='Find a setting'
							aria-label='Find a setting of the look'
							data-tip='Shows only the settings the words typed are in, their groups opened: Escape empties it'
							data-look-filter
							value={typed()}
							onValue={setTyped}
							onKeyDown={(event) => {
								if (event.key === 'Escape' && typed()) {
									event.preventDefault()
									setTyped('')
								}
							}}
						/>
						<Button
							size='sm'
							variant='ghost'
							tip='Folds every group of the look, and what each holds under More'
							data-look-collapse-all
							onClick={() => folds.setAll(false)}
						>
							Collapse all
						</Button>
						<Button
							size='sm'
							variant='ghost'
							tip='Opens every group of the look, and what each holds under More'
							data-look-expand-all
							onClick={() => folds.setAll(true)}
						>
							Expand all
						</Button>
					</div>
					<FieldFilter query={query}>
						<LookFold title='Presets'>
							<LookPresets />
						</LookFold>
						<Preview />
						<div class='grid'>
							<DrawnAs />
							<Show when={kind() !== 'none'}>
								<Shape />
								<Size />
								<Rotation />
								<Colour />
								<Placing />
								<Wind />
								<Walked />
								<Light />
								<Distance />
								<Ruined />
								<Fire />
								<SoundLeaves />
							</Show>
						</div>
					</FieldFilter>
					<Show when={entry() !== undefined}>
						<Button
							size='sm'
							variant='ghost'
							data-look-as-game
							tip={
								props.style !== undefined
									? 'Takes every field this style says of its own away: drawn as the layer'
									: 'Takes every field said here away: drawn as the game says'
							}
							onClick={() =>
								put(
									undefined,
									props.style !== undefined
										? `${props.name}: all as the layer`
										: target() === 'map'
											? `${props.name}: as the game has it`
											: `${props.name}: as the game's code has it`
								)
							}
						>
							{props.style !== undefined ? 'All as the layer' : target() === 'map' ? 'As the game has it' : 'As the game’s code has it'}
						</Button>
					</Show>
					<p class={note}>
						{target() === 'map'
							? 'Saved with the map, over what the game says of every map'
							: 'Written to the game’s cellLayers.json beside its code: every map, unless a map says otherwise'}
					</p>
				</div>
			</LookContext.Provider>
		</LookFoldsContext.Provider>
	)
}
