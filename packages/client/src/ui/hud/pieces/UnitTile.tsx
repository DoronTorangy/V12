import { type JSX, Show } from 'solid-js'
import { cn } from '#client/ui/kit/cn'
import { Bar } from './Bar'
import { Picture } from './glyphs'
import { badge, healthTone } from './looks'
import { Button } from '#client/ui/kit/components.tsx'
import { useWords } from '#client/ui/words'

/** What a `UnitTile` is given @beta */
export interface UnitTileProps {
	/** The unit's name, shown on the tile */
	name: string
	/** Its picture, by address */
	icon?: string
	/** Its drawn picture where it has no `icon`: its type's id */
	glyph?: string
	/** Its health now, shown in the bar and as a number */
	health: number
	/** Its most health: what the bar is filled against */
	maxHealth: number
	/** A hero's level, on the corner of its picture */
	level?: number
	/** One of the subgroup the card is about: a gold edge */
	active?: boolean
	/** The colour behind its picture: its type's, or its owner's */
	tint?: string
	/** A click (with Shift, Ctrl: the caller decides what they do) */
	onPress?: (event: MouseEvent) => void
	/** A right-click on the tile */
	onAlt?: (event: MouseEvent) => void
	/** Words in the tile's tooltip */
	tip?: string
	/** CSS classes added to the tile's element */
	class?: string
	/** Inline styles of the tile's element */
	style?: JSX.CSSProperties
}

/**
 * A unit of a group: its picture on a tile of its colour, its name, its health as a bar and in numbers (yellow, then
 * red, as it runs low), a hero's level on its corner; rimmed in the lit metal, glowing, for one of the subgroup the
 * card is about
 *
 * @beta
 */
export function UnitTile(props: UnitTileProps): JSX.Element {
	const part = () => props.health / Math.max(props.maxHealth, 1)
	const words = useWords()
	return (
		<Button
			variant='bare'
			class={cn(
				'pointer-events-auto flex h-[38px] min-w-0 items-center gap-1 border border-black bg-[linear-gradient(180deg,rgb(255_255_255/0.07),rgb(0_0_0/0.4)),#15130f] p-[3px] text-start transition-shadow',
				props.active
					? 'shadow-[inset_0_0_0_1px_var(--vg-metal-light),0_0_7px_var(--vg-key-letter)]'
					: 'shadow-[inset_0_0_0_1px_var(--vg-metal-dark),0_1px_0_rgb(255_255_255/0.06)] hover:shadow-[inset_0_0_0_1px_var(--vg-metal),0_1px_0_rgb(255_255_255/0.06)]',
				props.class
			)}
			style={props.style}
			tip={props.tip}
			data-unit-tile
			data-active={props.active ? '' : undefined}
			onClick={(event) => props.onPress?.(event)}
			onContextMenu={(event) => {
				if (!props.onAlt) return
				event.preventDefault()
				props.onAlt(event)
			}}
		>
			<span class='vg-tile relative grid size-[30px] flex-none place-content-center text-foreground' style={{ '--vg-tint': props.tint }}>
				<span class='grid size-full place-content-center overflow-hidden'>
					<Picture src={props.icon} glyph={props.glyph} name={props.name} size={17} class={props.icon ? undefined : 'text-[14px]'} />
				</span>
				<Show when={props.level}>
					<span class={badge({ size: 'sm', class: 'absolute -top-1.5 -right-1.5' })}>{props.level}</span>
				</Show>
			</span>
			<span class='grid min-w-0 flex-1 gap-[2px]'>
				<span class='truncate text-[11px] leading-none font-bold [text-shadow:0_1px_2px_#000]'>{props.name}</span>
				<Bar value={props.health} max={props.maxHealth} tone='health-auto' size='xs' name={words.text('ui.bar.health')} />
				<span class='truncate text-[9px] leading-none font-bold whitespace-nowrap tabular-nums [text-shadow:0_1px_2px_#000]'>
					<span style={{ color: part() > 0.5 ? undefined : `var(--vg-${healthTone(part()) === 'health-low' ? 'danger' : 'warning'})` }}>
						{props.health}
					</span>
					<span class='font-medium text-muted-foreground'> / {props.maxHealth}</span>
				</span>
			</span>
		</Button>
	)
}
