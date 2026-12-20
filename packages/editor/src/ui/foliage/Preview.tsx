import { createEffect, createSignal, For, on, onCleanup, Show } from 'solid-js'
import type { FoliageStyleDef } from '@v12-engine/engine'
import { Button } from '@v12-engine/client/kit'
import type { FoliagePreviewArea, FoliagePreviewKind } from '#editor/editor/foliagePreview'
import { note } from '../shared'
import { LookFold, useLook } from './lookRows'

/** The buttons of a part of the preview: what each starts, its words and its hint */
interface PreviewButton {
	kind: FoliagePreviewKind | 'gust'
	label: string
	tip: string
}

const WALKED: PreviewButton[] = [
	{ kind: 'walk', label: 'Walk across', tip: 'A walker crosses the patch and back, waiting off it between: see it bend, lie down and stand again' },
	{ kind: 'pointer', label: 'Walk with the pointer', tip: 'The pointer walks through the grass while this is on: move it over the patch' }
]
const FIRE: PreviewButton[] = [
	{
		kind: 'fire',
		label: 'Light it',
		tip: 'The patch lit at its middle: it burns as this look and the style’s Gameplay say (flames, smoke, glow, ash), then is put back'
	}
]
const RUINED: PreviewButton[] = [
	{ kind: 'cut', label: 'Cut', tip: 'The patch cut to stubble, until put back' },
	{ kind: 'crush', label: 'Crush', tip: 'The patch crushed flat, until put back' },
	{ kind: 'scorch', label: 'Scorch', tip: 'The patch burnt black, until put back' },
	{ kind: 'grow', label: 'Grow back', tip: 'What is ruined of the patch (all of it, where nothing is) grows back over the style’s Grows back over' }
]
const MORE: PreviewButton[] = [
	{ kind: 'gust', label: 'Gust', tip: 'A gust of wind blows out over the patch' },
	{
		kind: 'mid',
		label: 'As further off',
		tip: 'Drawn as from its middle distance (Distance): which tufts are thinned out there, the camera left where it is'
	},
	{ kind: 'far', label: 'As far off', tip: 'Drawn as from far off (Distance), the camera left where it is' }
]

/**
 * Grass and bushes › Preview: the look seen walked on, burning, ruined and growing back, in a gust and from afar, in the
 * view alone (`editor.screen.foliage`): over the Patch tool's selection, or the patch of this style (or the layer)
 * nearest where the camera looks. Nothing of the map changes and nothing is saved; all is put back by Restore, as the
 * fold closes and as another style is picked. The fire and the ruin are played out here by the style's own rules
 * (Gameplay: burns for, grows back over, flammable, trampled), no game running
 */
export function Preview() {
	const look = useLook()
	const preview = () => look.client.screen?.foliage
	const [now, setNow] = createSignal(preview()?.now)
	const [said, setSaid] = createSignal<string>()
	createEffect(() => {
		const shown = preview()
		if (!shown) return
		onCleanup(shown.onChange(() => setNow(shown.now)))
	})
	const ours = () => now()?.layer === look.layer
	const stop = () => {
		if (preview()?.now?.layer === look.layer) preview()?.stop()
	}
	// put back as the rows go (the fold closed, the panel left), and as another style is picked
	onCleanup(stop)
	createEffect(on(() => look.style, stop, { defer: true }))
	const rules = (value: number): FoliageStyleDef => look.client.styles?.styleRules(look.layer, value) ?? {}
	const area = (): FoliagePreviewArea | undefined => {
		const found = preview()?.area(look.layer, look.style)
		setSaid(
			found ? undefined : look.style !== undefined ? 'No cell of this style on the map: paint some to see it' : 'Nothing of the layer on the map yet'
		)
		return found
	}
	const run = (kind: PreviewButton['kind']) => {
		const shown = preview()
		if (!shown) return
		// a second press of what runs puts it back
		if (kind !== 'gust' && ours() && now()?.kind === kind) return shown.stop()
		if (kind === 'pointer') return shown.pointer(look.layer, rules)
		if (kind === 'mid' || kind === 'far') return shown.away(look.layer, kind)
		const where = area()
		if (!where) return
		if (kind === 'gust') return shown.gust(where)
		if (kind === 'walk') return shown.walk(where, rules)
		if (kind === 'fire') {
			if (!shown.fire(where, rules)) setSaid('It does not burn: Gameplay › Flammable is 0')
			return
		}
		shown.ruin(where, kind as 'cut' | 'crush' | 'scorch' | 'grow', rules)
	}
	const buttons = (list: PreviewButton[]) => (
		<div class='flex flex-wrap gap-1'>
			<For each={list}>
				{(each) => (
					<Button
						size='sm'
						variant={ours() && now()?.kind === each.kind ? 'default' : 'ghost'}
						aria-pressed={each.kind === 'gust' ? undefined : ours() && now()?.kind === each.kind}
						tip={each.tip}
						data-look-preview={each.kind}
						onClick={() => run(each.kind)}
					>
						{each.label}
					</Button>
				)}
			</For>
		</div>
	)
	const part = (title: string, list: PreviewButton[]) => (
		<div class='grid gap-0.5' data-field={`Preview ${title}`}>
			<span class='text-[11px] font-semibold tracking-[0.06em] text-faint-foreground uppercase'>{title}</span>
			{buttons(list)}
		</div>
	)
	return (
		<Show when={preview()}>
			<LookFold title='Preview'>
				<div class='grid gap-1.5' data-look-previews>
					{part('Walked on', WALKED)}
					<Show when={look.kind() === 'grass' || look.kind() === 'models'}>
						{part('Fire', FIRE)}
						{part('Ruined', RUINED)}
						{part('More', MORE)}
					</Show>
					<Show when={ours()}>
						<Button
							size='sm'
							tip='Puts back all the preview changed: the view as the map is'
							data-look-preview-stop
							onClick={() => preview()?.stop()}
						>
							Restore
						</Button>
					</Show>
					<Show when={said()}>{(text) => <p class={note}>{text()}</p>}</Show>
					<p class={note}>
						In the view alone, over the cells picked with the Patch tool or the patch nearest the camera: nothing is saved. Fire and ruin play by the
						style’s Gameplay
					</p>
				</div>
			</LookFold>
		</Show>
	)
}
