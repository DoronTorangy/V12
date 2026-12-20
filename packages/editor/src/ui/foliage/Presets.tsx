import { createSignal, onCleanup, onMount, Show } from 'solid-js'
import type { MapBushStyle } from '@v12-engine/client'
import { Button, Label, Select, TextField } from '@v12-engine/client/kit'
import type { PanelClient } from '#editor/editor/panels'
import {
	FOLIAGE_PRESETS,
	FOLIAGE_PRESETS_FILE,
	type FoliagePresets,
	lookToCopy,
	randomLook,
	readFoliagePresets,
	withLook,
	withLookOver
} from '#editor/editor/foliageLook'
import { input, note, row, rowName } from '../shared'
import { useLook } from './lookRows'

/*
 * The top of the Grass and bushes fold: a ready-made look to start from (the editor's, and the game's own kept in its
 * `foliagePresets.json`), the look set here saved as one of the game's, copied and pasted between styles, layers and
 * maps, and a look made up at random.
 */

/** The game's looks of grass to start from, read as the fold opens and again as the file changes; saved as a step of the history */
function useGamePresets(client: PanelClient) {
	const [presets, setPresets] = createSignal<FoliagePresets>({})
	const [error, setError] = createSignal<string>()
	const load = (text: string | undefined) => {
		try {
			setPresets(text ? readFoliagePresets(JSON.parse(text)) : {})
			setError(undefined)
		} catch (problem) {
			setError(problem instanceof Error ? problem.message : String(problem))
		}
	}
	onMount(() => {
		void client.files.read(FOLIAGE_PRESETS_FILE).then(load, () => load(undefined))
		onCleanup(client.files.watch(FOLIAGE_PRESETS_FILE, load))
	})
	const put = (next: FoliagePresets) => {
		setPresets(next)
		void client.files.write(FOLIAGE_PRESETS_FILE, `${JSON.stringify(next, null, '\t')}\n`)
	}
	const save = (name: string, look: MapBushStyle) => {
		const before = presets()
		const after = { ...before, [name]: look }
		client.history.step({ name: `Save ${name} as a look of grass`, do: () => put(after), undo: () => put(before) })
	}
	return { presets, error, save }
}

/** What was copied last (Copy), to paste on another style, layer or map of this editor (Paste) */
const [copied, setCopied] = createSignal<MapBushStyle>()

/**
 * Presets, Save as preset, Copy, Paste and Randomize, over the look set here: each one step of the history
 */
export function LookPresets() {
	const look = useLook()
	const game = useGamePresets(look.client)
	const all = () => ({ ...FOLIAGE_PRESETS, ...game.presets() })
	const [naming, setNaming] = createSignal(false)
	const [name, setName] = createSignal('')
	const pick = (preset: string) => {
		const chosen = all()[preset]
		if (chosen) look.put(withLook(look.entry(), chosen), `${look.name}: the ${preset} look`)
	}
	const save = () => {
		const named = name().trim()
		if (!named) return
		game.save(named, lookToCopy(look.look()))
		setNaming(false)
		setName('')
		look.client.say(`${named}: a look of grass of the game’s, in ${FOLIAGE_PRESETS_FILE}`)
	}
	const copy = () => {
		const now = lookToCopy(look.look())
		setCopied(now)
		void navigator.clipboard?.writeText(JSON.stringify(now, null, '\t')).catch(() => undefined)
		look.client.say(`Copied the look of ${look.name.toLowerCase()}`)
	}
	const paste = () => {
		const now = copied()
		if (now) look.put(withLook(look.entry(), now), `Paste a look on ${look.name.toLowerCase()}`)
	}
	const randomize = () => look.put(withLookOver(look.entry(), randomLook()), `Randomize ${look.name.toLowerCase()}`)
	return (
		<div class='grid gap-1' data-look-presets>
			<Label
				class={row}
				data-tip='A ready-made look to start from: the editor’s, and the game’s own (Save as preset). Its models and styles are kept'
			>
				<span class={`${rowName} flex-1`}>Preset</span>
				<Select
					size='sm'
					class='min-w-0 flex-1'
					value=''
					placeholder='Start from…'
					searchable={false}
					options={Object.keys(all()).map((each) => ({ value: each, label: each }))}
					onValue={(value) => value && pick(value)}
				/>
			</Label>
			<div class='flex flex-wrap gap-1'>
				<Button
					size='sm'
					variant='ghost'
					tip={`Keeps this look among the game’s presets, in ${FOLIAGE_PRESETS_FILE}`}
					data-look-save-preset
					onClick={() => setNaming(!naming())}
				>
					Save as preset…
				</Button>
				<Button size='sm' variant='ghost' tip='Copies this look, to paste on another style, layer or map' data-look-copy onClick={copy}>
					Copy
				</Button>
				<Button
					size='sm'
					variant='ghost'
					disabled={!copied()}
					tip='Puts the look copied last here, its models and styles kept'
					data-look-paste
					onClick={paste}
				>
					Paste
				</Button>
				<Button
					size='sm'
					variant='ghost'
					tip='A look made up at random, within what reads well, and a new seed'
					data-look-randomize
					onClick={randomize}
				>
					Randomize
				</Button>
			</div>
			<Show when={naming()}>
				<div class={row}>
					<TextField
						variant='bare'
						class={`${input} min-w-0 flex-1`}
						value={name()}
						placeholder='Its name'
						spellcheck={false}
						data-look-preset-name
						onInput={(event) => setName(event.currentTarget.value)}
						onKeyDown={(event) => event.key === 'Enter' && save()}
					/>
					<Button size='sm' disabled={!name().trim()} data-look-preset-keep onClick={save}>
						Save
					</Button>
				</div>
			</Show>
			<Show when={game.error()}>
				{(error) => (
					<p class={note}>
						{FOLIAGE_PRESETS_FILE}: {error()}
					</p>
				)}
			</Show>
		</div>
	)
}
