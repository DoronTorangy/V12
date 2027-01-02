import { For, type JSX, Show } from 'solid-js'
import { Kbd } from '#client/ui/kit/components.tsx'
import { KeyText } from '#client/ui/kit/keyText.tsx'
import { cn } from '#client/ui/kit/cn'
import { Glyph, Picture } from './glyphs'

/** A number a tooltip has at a glance, with its little picture: what it costs, how long until it is ready again @beta */
export interface TipFact {
	/** The glyph before it (`registerGlyph`): `mana`, `cooldown`, `range`, or a resource's id */
	glyph?: string
	/** Its own little picture instead of a glyph */
	picture?: JSX.Element
	/** The number, or a few words */
	text: JSX.Element
	/** A colour of its own, as a class */
	class?: string
}

/** What a `TipCard` is given @beta */
export interface TipCardProps {
	/** What it is, by name */
	name: string
	/** Its picture, an address */
	icon?: string
	/** Its drawn picture where it has no `icon`: a glyph's name */
	glyph?: string
	/** A line under its name: its level, what kind of thing it is */
	kind?: JSX.Element
	/** The key that does it */
	hotkey?: string
	/** What it costs, how long it takes: in a row under its name */
	facts?: readonly TipFact[]
	/** What it does */
	children?: JSX.Element
	/** Lines under it, quieter: why it cannot be now, what a right-click does */
	notes?: readonly string[]
	/** CSS classes added to its element */
	class?: string
}

/**
 * What a tooltip of the HUD says, laid out the same whatever it is of: an ability, a command, an item, a buff, a
 * resource. Its picture and its name, what it costs, what it does, what else there is to say. A game dresses all of
 * them at once by its attributes: `[data-tip-card]`, and in it `[data-tip-picture]`, `[data-tip-name]`,
 * `[data-tip-kind]`, `[data-tip-facts]`, `[data-tip-text]`, `[data-tip-note]`
 *
 * @beta
 */
export function TipCard(props: TipCardProps): JSX.Element {
	return (
		<span class={cn('grid max-w-[300px] gap-1.5', props.class)} data-tip-card>
			<span class='flex items-center gap-2' data-tip-head>
				<Show when={props.icon || props.glyph}>
					<span
						class='grid size-9 flex-none place-content-center overflow-hidden border border-shade'
						data-tip-picture={props.icon ? 'image' : 'glyph'}
					>
						<Picture src={props.icon} glyph={props.glyph} name={props.name} size={22} />
					</span>
				</Show>
				<span class='grid flex-1 leading-tight'>
					<strong class='font-display text-[16px] font-bold text-accent' data-tip-name>
						{props.name}
					</strong>
					<Show when={props.kind}>
						<span class='text-[12px] text-muted-foreground' data-tip-kind>
							{props.kind}
						</span>
					</Show>
				</span>
				<Show when={props.hotkey}>
					{(key) => (
						<Kbd tone='accent'>
							<KeyText text={key()} />
						</Kbd>
					)}
				</Show>
			</span>
			<Show when={props.facts?.length}>
				<span class='flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[13px] font-bold tabular-nums' data-tip-facts>
					<For each={props.facts}>
						{(fact) => (
							<span class={cn('inline-flex items-center gap-1', fact.class)} data-tip-fact={fact.glyph}>
								{fact.picture ?? <Glyph name={fact.glyph} size={14} />}
								{fact.text}
							</span>
						)}
					</For>
				</span>
			</Show>
			<Show when={props.children}>
				<span class='text-[14px] leading-snug text-foreground' data-tip-text>
					{props.children}
				</span>
			</Show>
			<For each={props.notes}>
				{(note) => (
					<span class='block text-[13px] text-muted-foreground' data-tip-note>
						{note}
					</span>
				)}
			</For>
		</span>
	)
}
