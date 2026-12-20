import { createMemo, Show } from 'solid-js'
import type { FxParams, LaneField, LaneItem } from '@v12-engine/client'
import { mergeParams } from '@v12-engine/client/common'
import { setSelected } from '#editor/editor/cinematic'
import { fxDefOf } from '#editor/editor/cinematicFx'
import type { CinematicInspection } from '#editor/editor/cinematicModel'
import { fxKnob } from '#editor/editor/fxModel'
import { Button } from '@v12-engine/client/kit'
import { Knobs } from './FxKnobs'
import { labelButton, note } from './shared'

/*
 * What the Inspector shows under an effect of the cinematic (its `fx` field): the effect's knobs, its own as they are
 * and the item's over them, tuned for this item alone; and a way to the effect itself, in the Effects panel
 */

/**
 * The knobs of the effect the items selected play, and the way to it: under its field. Items playing two effects show
 * no knobs (what one has, the other may not)
 *
 * @internal
 */
export function CinematicFxFields(props: { inspection: CinematicInspection; field: LaneField; items: readonly LaneItem[]; name: string }) {
	const { editor } = props.inspection
	const def = createMemo(() => fxDefOf(editor, props.name))
	const key = () => props.field.knobs
	/** The item's own knobs (the first's, where they differ) */
	const own = (): FxParams | undefined => {
		const knobs = key()
		return knobs ? ((props.items[0] as unknown as Record<string, unknown>)[knobs] as FxParams | undefined) : undefined
	}
	const params = (): FxParams => mergeParams(def()?.params, own())
	const setKnob = (path: readonly string[], value: unknown) => {
		const knobs = key()
		if (!knobs) return
		const next = mergeParams(own(), fxKnob(path, value)) as Record<string, unknown>
		// a drag of a slider is one step
		props.inspection.edit(
			'Knobs of the effect',
			(now, selection) => setSelected(now, selection, knobs, next, { locked: props.inspection.locked() }),
			`field.${knobs}.${path.join('.')}`
		)
	}
	return (
		<div class='mb-1 grid gap-1' data-cinematic-fx={props.name}>
			<Show when={def()} fallback={<p class={note}>No effect is called “{props.name}” yet: the code is to have it, or pick one of the list.</p>}>
				<Show when={key() && Object.keys(params()).length}>
					<div class='mt-1 flex items-center gap-1'>
						<span class='flex-1 text-[11px] font-bold tracking-[0.08em] text-faint-foreground uppercase'>Its knobs</span>
						<Show when={own() && Object.keys(own()!).length}>
							<Button
								variant='bare'
								class={labelButton}
								tip='Take this item’s knobs away: it plays as the effect is'
								onClick={() =>
									props.inspection.edit('Knobs of the effect', (now, selection) =>
										setSelected(now, selection, key()!, undefined, { locked: props.inspection.locked() })
									)
								}
							>
								As the effect’s
							</Button>
						</Show>
					</div>
					<Knobs params={params()} knobs={def()?.knobs ?? {}} path={[]} onSet={(path, value) => setKnob(path, value)} />
				</Show>
				<Button
					variant='bare'
					class={labelButton}
					tip='Tune the effect itself, for everywhere it plays'
					onClick={() => editor.revealEffect(editor.view.fx?.defs?.[props.name] ? props.name : `preset:${props.name}`)}
					data-cinematic-fx-open
				>
					Open {props.name} in the Effects panel
				</Button>
			</Show>
		</div>
	)
}
