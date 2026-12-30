import type { JSX } from 'solid-js'
import { Show } from 'solid-js'
import { Key } from '@solid-primitives/keyed'
import { cn } from '#client/ui/kit/cn'
import { tip } from '#client/ui/kit/overlays'
import { Picture } from './glyphs'
import { TipCard } from './TipCard'

/** A buff as a row shows it: what the HUD's model gives (`BuffInfo`), or a game's own @beta */
export interface BuffChip {
	/** The buff type's id, which keys the chip */
	id: string
	/** The buff's name, in its tooltip */
	name: string
	/** What the buff does, in its tooltip */
	description?: string
	/** Its picture, by address */
	icon?: string
	/** Bad for whoever has it: a red edge */
	harmful: boolean
	/** Seconds it still lasts, in its corner */
	seconds?: number
	/** How many of it there are, in its corner where it has no seconds */
	stacks?: number
}

/** The three kinds of buff as their tiles are coloured: what harms, what lasts for ever (an aura), what helps a while */
const LOOKS = {
	harmful: { tint: '#4a1c18', edge: '#b8342a', ink: '#ff9a8a' },
	lasting: { tint: '#4a3c1c', edge: 'var(--vg-metal)', ink: '#ffe39a' },
	helpful: { tint: '#24401c', edge: '#4f9a3c', ink: '#b8f09a' }
}

/**
 * Buffs in a row: a little tile each, red for what harms, green for what helps, the metal's for what lasts for ever
 * (an aura), its picture or first letter, the seconds left in its corner, its name and words as its tooltip
 *
 * @beta
 */
export function BuffRow(props: { buffs: readonly BuffChip[]; class?: string }): JSX.Element {
	const kind = (buff: BuffChip): keyof typeof LOOKS => (buff.harmful ? 'harmful' : buff.seconds === undefined ? 'lasting' : 'helpful')
	const look = (buff: BuffChip) => LOOKS[kind(buff)]
	return (
		<ul class={cn('flex flex-wrap gap-1', props.class)} data-buffs>
			<Key each={props.buffs} by={(buff) => buff.id}>
				{(buff) => (
					<li
						class='pointer-events-auto relative grid size-[25px] place-content-center border-2 text-[11px] shadow-[0_0_0_1px_#000,inset_1px_1px_0_rgb(255_255_255/0.25)]'
						style={{
							background: `linear-gradient(160deg, ${look(buff()).tint}, #0a0806)`,
							'border-color': look(buff()).edge,
							color: look(buff()).ink
						}}
						// (its name is read out: the tooltip is built as it shows)
						aria-label={buff().name}
						ref={tip(
							() => (
								<TipCard name={buff().name} icon={buff().icon} glyph={buff().icon ? undefined : buff().id}>
									{buff().description}
								</TipCard>
							),
							{ rich: true }
						)}
						data-buff={buff().id}
						data-buff-kind={kind(buff())}
					>
						<span class='grid size-[15px] place-content-center overflow-hidden'>
							<Picture src={buff().icon} glyph={buff().id} name={buff().name} size={14} />
						</span>
						<Show when={buff().seconds ?? (buff().stacks && buff().stacks! > 1 ? buff().stacks : undefined)}>
							{(corner) => (
								<span class='vg-engraved absolute right-px -bottom-0.5 text-[9px] leading-none font-bold text-white tabular-nums'>{corner()}</span>
							)}
						</Show>
					</li>
				)}
			</Key>
		</ul>
	)
}
