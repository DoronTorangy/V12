import { createSignal, onCleanup, onMount } from 'solid-js'
import type { FxFile } from '@v12-engine/client'
import { FX_FILE } from '@v12-engine/client/common'
import { createFxModel } from '#editor/editor/fxModel'
import type { EditorPanelProps } from '#editor/editor/panels'
import { cn } from '@v12-engine/client/kit'
import { FxBar } from './FxBar'
import { FxDetails } from './FxDetails'
import { FxStage } from './FxStage'
import { usePanelFile } from './viewFile'

/*
 * The FX panel (effects plan F1): every effect of the game and every ready-made one, found by name and by what it is
 * (`FxBar`); one played on a stage of its own (by day or at night, on a model of the game's at a point), its timeline
 * played, held, slowed and scrubbed, what it costs at each quality (`FxStage`); its knobs and its parts tuned as it
 * plays (`FxDetails`). What is tuned is written into the game's `fx.json`, laid over the code's effects (`FX_FILE`),
 * saved with the map (Ctrl+S).
 *
 * What it shows and does is its model (`createFxModel`, design review D18): this puts the pieces together, beside each
 * other on a wide panel
 */

/** From this wide (pixels), the Effects panel puts what is set beside its stage: wider than the Inspector's Model view's */
const FX_WIDE = 900

export function FxPanel(props: EditorPanelProps) {
	const { panel } = props
	// the file, as it is and as it changes on disk; written as a step of the history (editor-panels E1)
	const fxFile = usePanelFile<FxFile>(props.editor, FX_FILE, {})
	const model = createFxModel(props.editor, panel, fxFile)
	let panelEl!: HTMLElement
	/** How wide the panel is: from this wide, what is set is beside the stage, not under it */
	const [panelWidth, setPanelWidth] = createSignal(0)
	const wide = () => panelWidth() >= FX_WIDE

	onMount(() => {
		const panelResized = new ResizeObserver(() => setPanelWidth(panelEl.clientWidth))
		panelResized.observe(panelEl)
		setPanelWidth(panelEl.clientWidth)
		onCleanup(() => panelResized.disconnect())
	})

	return (
		<aside
			ref={panelEl}
			class='relative flex h-full min-w-0 flex-col overflow-x-hidden overflow-y-auto bg-panel px-3 pt-2 pb-3 text-[13px] text-foreground'
			data-fx-panel
			data-fx-layout={wide() ? 'beside' : 'under'}
		>
			<FxBar model={model} client={props.editor} fileError={fxFile.error} />
			<div class={cn('min-w-0', { 'flex items-start gap-4': wide() })}>
				<FxStage model={model} client={props.editor} panel={panel} panelWidth={panelWidth} wide={wide} />
				<div class={cn('min-w-0', wide() ? 'flex-1' : '')}>
					<FxDetails model={model} wide={wide} />
				</div>
			</div>
		</aside>
	)
}
