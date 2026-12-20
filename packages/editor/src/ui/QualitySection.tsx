import { For, Show } from 'solid-js'
import type { PanelClient } from '#editor/editor/panels'
import { PRESET_LABELS } from '@v12-engine/client/common'
import type { QualityKnobs, QualityPreset } from '@v12-engine/client'
import { PRESETS, QUALITY_PRESETS } from '@v12-engine/client/common'
import type { Antialias } from '@v12-engine/client'
import { ANTIALIAS, ANTIALIAS_LABELS } from '@v12-engine/client/common'
import { pixelsCapOf } from '@v12-engine/client/common'
import type { QualityFile, QualityFilePreset } from '@v12-engine/client'
import { laidFile, QUALITY_FILE } from '@v12-engine/client/common'
import { asPercent, ChoiceRow, SliderRow } from './rows'
import { note, follow } from './shared'
import { usePanelFile } from './viewFile'

const EDGES = ANTIALIAS.map((value) => ({ value, label: ANTIALIAS_LABELS[value] }))

/**
 * The Look panel's Quality fold (master plan FH5): what the game says of the graphics quality, written to its
 * `quality.json` (`layQuality`): the most pixels a preset draws at its render resolution, and for each preset its
 * resolution and how its edges are smoothed. Put on at once in a game played here; a player's own settings win over it
 */
export function QualitySection(props: { client: PanelClient }) {
	const client = follow(props.client, 'files')
	const { file, error: fileError, write } = usePanelFile<QualityFile>(props.client, QUALITY_FILE, {})
	/** What the game's code says, under the file */
	const code = () => {
		client()
		return laidFile(props.client.view, QUALITY_FILE)?.code.world?.quality ?? props.client.view.world?.quality ?? {}
	}
	/** Whether the game's view lays its `quality.json` (`layFiles`): what is written here is played in its games then */
	const readsFile = () => {
		client()
		return !!laidFile(props.client.view, QUALITY_FILE)?.read
	}
	const pixels = () => file().pixels ?? pixelsCapOf(code())
	const presetOf = (name: QualityPreset): QualityKnobs => ({ ...PRESETS[name], ...code().presets?.[name], ...file().presets?.[name] })
	const setPreset = (name: QualityPreset, change: QualityFilePreset) => {
		const presets = { ...file().presets, [name]: { ...file().presets?.[name], ...change } }
		write({ ...file(), presets }, `Change the ${PRESET_LABELS[name]} quality`, `quality.${name}.${Object.keys(change)[0]}`)
	}
	return (
		<div class='grid gap-1' data-look-quality>
			<Show when={!readsFile()}>
				<p class={note}>
					The game's view does not read its quality.json yet: lay it over the view with layFiles (QUALITY_FILE) to play what is set here
				</p>
			</Show>
			<Show when={fileError()}>{(error) => <p class={note}>quality.json: {error()}</p>}</Show>
			<div class='contents' data-setting='qualityPixels'>
				<SliderRow
					label='Pixels at most'
					title='The most pixels a preset draws at its resolution, in millions: on a sharper screen (2×) the presets draw at a lower resolution for it. 0 for no cap. A resolution the player sets by hand is not capped'
					value={pixels() / 1e6}
					min={0}
					max={16}
					step={0.5}
					shown={(value) => (value === 0 ? 'No cap' : `${value} M`)}
					onChange={(value) => write({ ...file(), pixels: Math.round(value * 1e6) }, 'Change the pixels drawn at most', 'quality.pixels')}
				/>
			</div>
			<For each={QUALITY_PRESETS}>
				{(name) => (
					<>
						<div class='contents' data-setting={`quality.${name}.renderScale`}>
							<SliderRow
								label={`${PRESET_LABELS[name]}: resolution`}
								title='A part of the screen’s own pixels drawn at this preset. The interface stays sharp'
								value={presetOf(name).renderScale}
								min={0.25}
								max={1}
								step={0.05}
								shown={asPercent}
								onChange={(value) => setPreset(name, { renderScale: value })}
							/>
						</div>
						<div class='contents' data-setting={`quality.${name}.antialias`}>
							<ChoiceRow
								label={`${PRESET_LABELS[name]}: edges`}
								hint='FXAA: a cheap pass after the picture. TAA: the last frames blended, smooths shading too. MSAA: the GPU samples each pixel four times, the sharpest and by far the dearest'
								value={presetOf(name).antialias}
								options={EDGES}
								onChange={(value) => setPreset(name, { antialias: value as Antialias })}
							/>
						</div>
					</>
				)}
			</For>
			<p class={note}>Written to the game's quality.json, beside its code. A player's own settings win over it</p>
		</div>
	)
}
