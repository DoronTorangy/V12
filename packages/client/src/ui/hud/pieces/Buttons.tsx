import { type JSX, Show, splitProps } from 'solid-js'
import { Dynamic } from 'solid-js/web'
import { cn } from '#client/ui/kit/cn'
import { Glyph } from './glyphs'
import { badge, frame } from './looks'
import { Button } from '#client/ui/kit/components.tsx'

/**
 * The ornaments on the four corners of a frame of the HUD, in the skin's shape and metal (`--vg-ornament`): put in a
 * frame's element, which is what they stand out of. None where the skin has none (`ornament: 'none'`)
 *
 * @beta
 */
export function Corners(): JSX.Element {
	return (
		<>
			<span class='vg-corner' data-corner='top-start' aria-hidden='true' />
			<span class='vg-corner' data-corner='top-end' aria-hidden='true' />
			<span class='vg-corner' data-corner='bottom-start' aria-hidden='true' />
			<span class='vg-corner' data-corner='bottom-end' aria-hidden='true' />
		</>
	)
}

/**
 * A frame of the HUD (see `frame`): `panel`, `tile`, `tab` or `bar`, as an element of the caller's kind (`as`). A
 * panel has its ornaments on its corners (`Corners`)
 *
 * @beta
 */
export function Frame(
	props: {
		kind?: 'panel' | 'tile' | 'tab' | 'bar'
		as?: 'div' | 'section' | 'header' | 'aside' | 'nav'
		class?: string
		children?: JSX.Element
	} & Omit<JSX.HTMLAttributes<HTMLElement>, 'class' | 'children'>
): JSX.Element {
	const [own, rest] = splitProps(props, ['kind', 'as', 'class', 'children'])
	return (
		<Dynamic component={own.as ?? 'div'} class={frame({ kind: own.kind, class: own.class })} {...rest}>
			<Show when={(own.kind ?? 'panel') === 'panel'}>
				<Corners />
			</Show>
			{own.children}
		</Dynamic>
	)
}

/**
 * A button with its key after its words, as the top bar's are: `MENU F10`. The key is the player's own for its action,
 * so it is given, not known; none is shown when it has none
 *
 * @beta
 */
export function KeyButton(props: {
	label: JSX.Element
	hotkey?: string
	pressed?: boolean
	tip?: string
	onPress?: (event: MouseEvent) => void
	class?: string
	'aria-haspopup'?: 'dialog' | 'menu'
}): JSX.Element {
	return (
		<Button
			variant='face'
			size='sm'
			pressed={props.pressed}
			class={cn('vg-engraved gap-1.5 px-2.5 font-display text-[11px] font-bold tracking-[0.03em] uppercase', props.class)}
			tip={props.tip}
			data-tip-key={props.hotkey || undefined}
			aria-haspopup={props['aria-haspopup']}
			onClick={(event) => props.onPress?.(event)}
		>
			{props.label}
			<Show when={props.hotkey}>
				<span class='font-text text-[9px] font-medium tracking-normal text-muted-foreground normal-case'>{props.hotkey}</span>
			</Show>
		</Button>
	)
}

/**
 * A square plate with a picture: the top bar's right end, the minimap's column. `glyph` names its drawn picture; `size`
 * `md` 30 pixels, `sm` 27, `lg` 33 (the minimap's)
 *
 * @beta
 */
export function SquareButton(props: {
	glyph?: string
	children?: JSX.Element
	label: string
	hotkey?: string
	pressed?: boolean
	size?: 'md' | 'sm' | 'lg'
	onPress?: (event: MouseEvent) => void
	class?: string
	'aria-haspopup'?: 'dialog' | 'menu'
}): JSX.Element {
	return (
		<Button
			variant='face'
			size={props.size === 'sm' ? 'square-sm' : props.size === 'lg' ? 'unsized' : 'square'}
			pressed={props.pressed}
			class={cn(props.size === 'lg' && 'size-[33px] p-0', props.class)}
			aria-label={props.label}
			tip={props.label}
			data-tip-key={props.hotkey || undefined}
			aria-haspopup={props['aria-haspopup']}
			onClick={(event) => props.onPress?.(event)}
		>
			<Show when={props.children} fallback={<Glyph name={props.glyph} size={props.size === 'sm' ? 14 : props.size === 'lg' ? 17 : 16} />}>
				{props.children}
			</Show>
		</Button>
	)
}

/** A round badge: a level, points to spend, a count (see `badge`) @beta */
export function Badge(props: {
	children: JSX.Element
	tone?: 'accent' | 'gold' | 'muted'
	size?: 'sm' | 'md' | 'lg'
	tip?: string
	class?: string
}): JSX.Element {
	return (
		<span class={badge({ tone: props.tone, size: props.size, class: props.class })} data-tip={props.tip}>
			{props.children}
		</span>
	)
}
