import { type JSX, Show } from 'solid-js'
import { ResourceChip } from '#client/ui/ResourceChip.tsx'
import { Glyph, glyphOf } from './glyphs'

/** The colours of the pictures of the resources everyone knows; any other is the accent's */
const TINT: Record<string, string> = {
	gold: 'text-gold',
	lumber: 'text-health-high',
	wood: 'text-health-high',
	food: 'text-food',
	gems: 'text-tone-magic'
}

/**
 * What stands for a resource beside an amount of it, the same in the purse, a cost and a trade: the game's chip where
 * its look gives one (`ResourceLook.chip`), else the glyph of its id (`registerGlyph`), else a plain round chip
 */
export function ResourcePicture(props: { id: string; chip?: string; size?: number }): JSX.Element {
	return (
		<Show when={!props.chip && glyphOf(props.id)} fallback={<ResourceChip chip={props.chip} />}>
			<span class={TINT[props.id] ?? 'text-accent'}>
				<Glyph name={props.id} size={props.size ?? 18} />
			</span>
		</Show>
	)
}
