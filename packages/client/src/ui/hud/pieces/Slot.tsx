import { For, type JSX, Show } from 'solid-js'
import type { TipContent, TipOptions } from '#client/client/overlays'
import { cn } from '#client/ui/kit/cn'
import { tip } from '#client/ui/kit/overlays'
import { Picture } from './glyphs'
import { keyCap } from './looks'
import { Button } from '#client/ui/kit/components.tsx'
import { KeyText } from '#client/ui/kit/keyText.tsx'
import { useWords } from '#client/ui/words'

/** How big a slot is: `lg` 47 px (an ability), `md` 52 px (a command), `sm` 38 px (an item, a spell), `xs` 26 px (a summon, a buff) @beta */
export type SlotSize = 'lg' | 'md' | 'sm' | 'xs'

const SIZE: Record<SlotSize, { box: string; glyph: number; pip: number }> = {
	lg: { box: 'size-[47px]', glyph: 25, pip: 7 },
	md: { box: 'size-[52px]', glyph: 26, pip: 7 },
	sm: { box: 'size-[38px]', glyph: 19, pip: 5 },
	xs: { box: 'size-[26px]', glyph: 14, pip: 4 }
}

/** What a `Slot` is given @beta */
export interface SlotProps {
	/** What it is, by name: in its tooltip, and drawn as its first letter where it has no picture */
	name: string
	/** Its picture, an address */
	icon?: string
	/** Its drawn picture where it has no `icon` (see `Glyph`): the command's id */
	glyph?: string
	/** Words in it where it has no picture at all, in place of the letter: the command's label */
	label?: string
	/** The key that presses it, in its top left corner */
	hotkey?: string
	/** A number at its bottom right: what it costs in mana (blue), charges (white) */
	corner?: { value: number | string; tone?: 'mana' | 'count' | 'gold' }
	/** Part of its cooldown still to go, 0..1, and the seconds that is, written over it */
	cooldown?: number
	/** The seconds of the cooldown still to go, written over the slot */
	seconds?: number
	/** How far it is learned: pips under it */
	level?: number
	/** The highest level it can be learned to: the number of pips under it */
	maxLevel?: number
	/** States: cannot be used now, waits for its target, used by itself, always on, charged, sent and waiting */
	disabled?: boolean
	/** Whether it waits for its target: lit as the command being given */
	active?: boolean
	/** Whether it is cast by itself when it can be: marked as such */
	autocast?: boolean
	/** Whether it is always on and cannot be pressed: marked as such */
	passive?: boolean
	/** Whether it holds charges to use: marked as such */
	charged?: boolean
	/** Whether it was sent and waits to be done: marked as such */
	pending?: boolean
	/** Not learned yet: greyed */
	unlearned?: boolean
	/** A point can go into it: a "+" over it, which `onLearn` hears */
	learnable?: boolean
	/** Its tooltip: words, or what builds it as it shows */
	tip?: TipContent
	/** How its tooltip is shown, such as where it goes (`TipOptions`) */
	tipOptions?: TipOptions
	/** How big it is: `md` when left out */
	size?: SlotSize
	/** A click (with Shift: queued) */
	onPress?: (event: MouseEvent) => void
	/** A right-click */
	onAlt?: (event: MouseEvent) => void
	/** Told when the "+" is pressed, to put a point into it */
	onLearn?: () => void
	/** The pointer came onto it, or left it */
	onHover?: (over: boolean) => void
	/** The colour of its face, under its picture: a command's own (`--vg-tint`), dark gold when left out */
	tint?: string
	/** The colour of its drawn picture: a command's own */
	ink?: string
	/** CSS classes added to the slot's element */
	class?: string
}

const CORNER = { mana: 'text-[#9cc4ff]', count: 'text-white', gold: 'text-gold' }

/**
 * A key of the HUD: an ability, an item, a command of the card. A tile of its own colour edged in the skin's metal
 * (`.vg-tile`), its picture (or drawn one, or name), its key in its top left, a number in its bottom right, its
 * cooldown darkening it from the bottom with the seconds over it, how far it is learned in pips under it, and the look
 * of each state. Everything it does is the caller's (`onPress`, `onAlt`, `onLearn`)
 *
 * @beta
 */
export function Slot(props: SlotProps): JSX.Element {
	const size = () => SIZE[props.size ?? 'md']
	const cooling = () => (props.cooldown ?? 0) > 0
	const words = useWords()
	// the ultimate's pips are fewer and wider: as wide together as five
	const pip = () =>
		props.maxLevel && props.maxLevel < 5 ? Math.round((size().pip * 5 + 2 * 4 - 2 * (props.maxLevel - 1)) / props.maxLevel) : size().pip
	const state = () =>
		[
			props.disabled && !cooling() && !props.passive && 'disabled',
			cooling() && 'cooling',
			props.unlearned && 'unlearned',
			props.passive && 'passive',
			props.autocast && 'autocast',
			props.charged && 'charged',
			props.pending && 'pending',
			!!props.icon && 'picture'
		]
			.filter(Boolean)
			.join(' ')
	return (
		<div class={cn('relative flex flex-col items-center gap-[3px]', props.class)} data-slot={props.name}>
			<Show when={props.learnable}>
				<Button
					variant='bare'
					class='pointer-events-auto absolute -top-[30px] left-1/2 z-[1] grid size-5 -translate-x-1/2 place-content-center border border-black bg-[radial-gradient(circle_at_40%_35%,#fff4c0,var(--vg-key-letter)_50%,var(--vg-metal))] text-[16px] leading-none font-black text-[#1a1206] shadow-[0_0_9px_var(--vg-key-letter)] hover:brightness-110'
					aria-label={words.text('ui.slot.learn', { name: props.name })}
					onClick={() => props.onLearn?.()}
				>
					+
				</Button>
			</Show>
			<Button
				variant='bare'
				// words follow what they are as an attribute; what builds a tooltip is built as it shows
				ref={(element) => typeof props.tip === 'function' && tip(props.tip, { rich: true, delay: 0.15, ...props.tipOptions })(element)}
				tip={typeof props.tip === 'string' ? props.tip : undefined}
				data-tip-key={typeof props.tip === 'string' ? props.tipOptions?.key : undefined}
				class={cn(
					'vg-tile pointer-events-auto relative grid place-content-center overflow-hidden transition-[border-color,box-shadow,filter] select-none',
					size().box,
					props.passive ? 'cursor-[inherit] rounded-full' : 'active:translate-y-px',
					props.active
						? 'border-metal-light shadow-[0_0_0_1px_#000,0_0_10px_var(--vg-key-letter)]'
						: props.charged
							? 'animate-pulse border-metal-light shadow-[0_0_0_1px_#000,0_0_10px_3px_color-mix(in_srgb,var(--vg-key-letter)_70%,transparent)]'
							: props.autocast
								? 'border-key-letter shadow-[0_0_0_1px_#000,inset_0_0_10px_color-mix(in_srgb,var(--vg-key-letter)_45%,transparent)]'
								: props.disabled || props.unlearned
									? 'border-metal-dark'
									: 'hover:border-metal-light',
					props.pending && 'animate-pulse opacity-70'
				)}
				style={{ '--vg-tint': props.tint, color: props.ink }}
				aria-label={props.hotkey ? `${props.hotkey} ${props.name}` : props.name}
				aria-disabled={props.disabled ? 'true' : 'false'}
				aria-pressed={props.active ? 'true' : undefined}
				// its states by name, for a game's stylesheet: a dress of its own for each (`GameView.hud`, docs/ui/hud.md)
				data-key={state()}
				onClick={(event) => !props.passive && props.onPress?.(event)}
				onContextMenu={(event) => {
					if (!props.onAlt) return
					event.preventDefault()
					props.onAlt(event)
				}}
				onPointerEnter={() => props.onHover?.(true)}
				onPointerLeave={() => props.onHover?.(false)}
			>
				<span
					class={cn('grid size-full place-content-center', {
						'opacity-40 grayscale': !!props.unlearned || (!!props.disabled && !cooling() && !props.passive)
					})}
				>
					<Show
						when={props.icon || props.glyph || !props.label}
						fallback={<span class='px-0.5 text-center text-[10px] leading-[1.05] text-muted-foreground'>{props.label}</span>}
					>
						<Picture src={props.icon} glyph={props.glyph} name={props.name} size={size().glyph} class={props.icon ? undefined : 'text-[18px]'} />
					</Show>
				</span>
				<Show when={cooling()}>
					<span
						class='pointer-events-none absolute inset-x-0 bottom-0 bg-black/70'
						data-key-sweep
						style={{ height: `${Math.min(1, props.cooldown!) * 100}%` }}
					/>
					<Show when={props.seconds}>
						<span
							class='vg-engraved pointer-events-none absolute inset-0 grid place-content-center text-[20px] font-bold text-white [text-shadow:0_2px_0_#000]'
							data-key-seconds
						>
							{props.seconds}
						</span>
					</Show>
				</Show>
				<Show when={props.hotkey}>
					<span class={cn(keyCap, props.size === 'xs' && 'top-px left-px text-[8px]')} data-key-letter>
						<KeyText text={props.hotkey!} />
					</span>
				</Show>
				<Show when={props.corner}>
					{(corner) => (
						<span
							class={cn(
								'vg-engraved pointer-events-none absolute right-[2px] bottom-0 text-[10px] leading-none font-bold tabular-nums',
								CORNER[corner().tone ?? 'count']
							)}
							data-corner={corner().tone ?? 'count'}
						>
							{corner().value}
						</span>
					)}
				</Show>
			</Button>
			<Show when={(props.maxLevel ?? 0) > 1}>
				<div class='flex justify-center gap-[2px]' aria-label={words.text('ui.slot.level', { level: props.level ?? 0, max: props.maxLevel! })}>
					<For each={Array.from({ length: props.maxLevel! }, (_, index) => index)}>
						{(index) => (
							<span
								class={cn('h-1 border border-black', index < (props.level ?? 0) ? 'bg-key-letter' : 'bg-[#241f18]')}
								style={{ width: `${pip()}px` }}
							/>
						)}
					</For>
				</div>
			</Show>
		</div>
	)
}
