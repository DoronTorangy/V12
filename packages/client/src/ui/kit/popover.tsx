import { Popover as Ark } from '@ark-ui/solid/popover'
import { Tooltip as ArkTooltip } from '@ark-ui/solid/tooltip'
import { createEffect, createMemo, createSignal, createUniqueId, ErrorBoundary, type JSX, onCleanup, Show, splitProps } from 'solid-js'
import { Portal } from 'solid-js/web'
import { styled } from './ark'
import * as look from './classes'
import { Kbd } from './components'
import { type TipPlacement, pointAt } from './floating'
import type { Own } from '#client/client/own'
import type { OwnTipProps } from '#client/client/overlays'
import type { ShownTip } from './overlays'
import { hasOwn, OwnPiece } from './Own'
import { useOverlayMount } from './place'

/*
 * What opens by something and floats by it, on Ark's: it turns to the other side where there is no room and follows
 * what it is by, Escape and a press outside close it, the keyboard goes in and comes back.
 */

const Content = styled(Ark.Content, () => look.floating({ kind: 'popover', class: 'outline-none' }))
const Title = styled(Ark.Title, () => look.text({ kind: 'heading' }))
const Description = styled(Ark.Description, () => look.text({ kind: 'note' }))

/**
 * What a `Popover` is given: what opens it, what it holds, where it goes and whether it is open
 *
 * @beta
 */
export interface PopoverProps {
	/** What is pressed to open it */
	trigger: JSX.Element
	/** What floats by the trigger when it is open */
	children: JSX.Element
	/** Which side of the trigger it goes: `bottom-start` when left out */
	placement?: TipPlacement
	/** For what floats */
	class?: string
	/** Open or not, said from outside (with `onOpen`); by itself when left out */
	open?: boolean
	/** Told whether it is open when that changes */
	onOpen?: (open: boolean) => void
	/** Where it goes: the place it is in (a game's element), or the page's body, when left out */
	mount?: Element
	/** The rest of Ark's popover, which it is (`modal`, `autoFocus`, `closeOnInteractOutside`...): Ark's own, not the kit's to promise */
	ark?: Partial<Omit<Ark.RootProps, 'children' | 'open'>>
}

/**
 * Something that opens by what is pressed (`trigger`) and floats by it: settings, a colour picker, a little form.
 * Its parts, with the kit's look, to put one together otherwise: `Popover.Root`, `Popover.Trigger`, `Popover.Anchor`,
 * `Popover.Positioner`, `Popover.Content`, `Popover.Title`, `Popover.Description`, `Popover.CloseTrigger`
 */
function PopoverBox(props: PopoverProps) {
	const [own, root] = splitProps(props, ['trigger', 'children', 'placement', 'class', 'onOpen', 'mount', 'ark'])
	const place = useOverlayMount()
	return (
		<Ark.Root
			lazyMount
			unmountOnExit
			{...own.ark}
			{...root}
			positioning={{ placement: own.placement ?? 'bottom-start', gutter: 6, ...own.ark?.positioning }}
			onOpenChange={(details) => {
				own.ark?.onOpenChange?.(details)
				own.onOpen?.(details.open)
			}}
		>
			{/* around what is pressed, whatever it is (a button of its own, usually): a press on it reaches this */}
			<Ark.Trigger
				asChild={(trigger) => (
					<span {...trigger({ class: 'inline-flex' } as JSX.IntrinsicElements['button'])} role='presentation' tabIndex={undefined}>
						{own.trigger}
					</span>
				)}
			/>
			<Portal mount={own.mount ?? place}>
				<Ark.Positioner>
					<Content class={own.class}>{own.children}</Content>
				</Ark.Positioner>
			</Portal>
		</Ark.Root>
	)
}

/**
 * Something that opens by what is pressed and floats by it, as `PopoverBox`, with Ark's parts (`Popover.Root`, `Popover.Content`...) for one put together otherwise
 *
 * @public
 */
export const Popover = Object.assign(PopoverBox, {
	Root: Ark.Root,
	Trigger: Ark.Trigger,
	Anchor: Ark.Anchor,
	Positioner: Ark.Positioner,
	CloseTrigger: Ark.CloseTrigger,
	Content,
	Title,
	Description
})

/**
 * What floats by an element or a point of the screen while it is there, over everything, and goes away on a press
 * outside it or Escape (`onDismiss`): for what is opened from code, with nothing pressed to open it
 *
 * @beta
 */
export function Floating(props: {
	anchor: Element | { x: number; y: number }
	placement?: TipPlacement
	kind?: 'tooltip' | 'menu' | 'popover'
	class?: string
	role?: 'menu' | 'dialog' | 'listbox'
	onDismiss: () => void
	children: JSX.Element
	/** Where it goes: the place it is in (a game's element), or the page's body, when left out */
	mount?: Element
	/** The rest of Ark's popover, which it is: Ark's own, not the kit's to promise */
	ark?: Partial<Omit<Ark.RootProps, 'children' | 'open'>>
}) {
	const place = useOverlayMount()
	// (read once by design: a popover is opened by something, at a place, and is another popover for another)
	const { anchor } = props
	const by = anchor instanceof Element ? (anchor as HTMLElement) : pointAt(anchor.x, anchor.y)
	return (
		<Ark.Root
			open
			autoFocus={false}
			// a press on what it is by is that thing's own to answer (the button that opened it closes it)
			persistentElements={[() => (anchor instanceof Element ? anchor : null)]}
			{...props.ark}
			positioning={{ placement: props.placement ?? 'bottom-start', gutter: 6, getAnchorElement: () => by, ...props.ark?.positioning }}
			onOpenChange={(details) => {
				props.ark?.onOpenChange?.(details)
				if (!details.open) props.onDismiss()
			}}
		>
			<Portal mount={props.mount ?? place}>
				<Ark.Positioner>
					<Ark.Content role={props.role} class={look.floating({ kind: props.kind ?? 'popover', class: `outline-none ${props.class ?? ''}` })}>
						{props.children}
					</Ark.Content>
				</Ark.Positioner>
			</Portal>
		</Ark.Root>
	)
}

// ---- A tooltip around something

/**
 * Closes a tooltip on Escape while it is open, and lets the key go on to what has the keyboard. Ark's tooltip closes on
 * it too, but stops it on its way (zag's machine, in the capture phase): with the pointer left over a card, Escape on the
 * Assets panel's grid closed the card's tooltip and kept the cards picked (CL10's `assets` spec, 2 runs in 6)
 */
function closesOnEscape(open: () => boolean, close: () => void): void {
	createEffect(() => {
		if (!open()) return
		const escape = (event: KeyboardEvent) => event.key === 'Escape' && !event.isComposing && close()
		document.addEventListener('keydown', escape, true)
		onCleanup(() => document.removeEventListener('keydown', escape, true))
	})
}

const TooltipContent = styled(ArkTooltip.Content, () => look.floating({ kind: 'tooltip' }))

/**
 * What a `Tooltip` is given: what it says, what it is about and where it goes
 *
 * @beta
 */
export interface TooltipProps {
	/** What it says: words, or anything */
	content: JSX.Element
	/** What it is about: the pointer over it, or the keyboard on it, shows the tooltip */
	children: JSX.Element
	/** Which side of what it is about it goes: `top` when left out */
	placement?: TipPlacement
	/** CSS classes added to the tooltip's content */
	class?: string
	/** Where it goes: the place it is in (a game's element), or the page's body, when left out */
	mount?: Element
	/** The rest of Ark's tooltip, which it is (`openDelay`, `interactive`...): Ark's own, not the kit's to promise */
	ark?: Partial<Omit<ArkTooltip.RootProps, 'children'>>
}

/**
 * A tooltip around something, with anything in it: Ark's, which a screen reader is told of. For words on an element,
 * `data-tip` (or `tooltip(element, ...)`) is less to write, and works on what Solid did not make. Its parts:
 * `Tooltip.Root`, `Tooltip.Trigger`, `Tooltip.Positioner`, `Tooltip.Content`, `Tooltip.Arrow`
 */
function TooltipBox(props: TooltipProps) {
	const place = useOverlayMount()
	// open as Ark says, but for Escape: closed by it, not made to stop it (`closesOnEscape`)
	const [open, setOpen] = createSignal(false)
	closesOnEscape(open, () => setOpen(false))
	return (
		<ArkTooltip.Root
			lazyMount
			unmountOnExit
			openDelay={350}
			closeDelay={0}
			open={open()}
			{...props.ark}
			closeOnEscape={false}
			onOpenChange={(details) => {
				setOpen(details.open)
				props.ark?.onOpenChange?.(details)
			}}
			positioning={{ placement: props.placement ?? 'top', gutter: 6, ...props.ark?.positioning }}
		>
			<ArkTooltip.Trigger
				asChild={(trigger) => <span {...trigger({ class: 'inline-flex' } as JSX.IntrinsicElements['button'])}>{props.children}</span>}
			/>
			<Portal mount={props.mount ?? place}>
				<ArkTooltip.Positioner>
					<TooltipContent class={props.class}>{props.content}</TooltipContent>
				</ArkTooltip.Positioner>
			</Portal>
		</ArkTooltip.Root>
	)
}

/**
 * A tooltip around something, as `TooltipBox`, with Ark's parts (`Tooltip.Root`, `Tooltip.Content`...) for one put together otherwise
 *
 * @public
 */
export const Tooltip = Object.assign(TooltipBox, {
	Root: ArkTooltip.Root,
	Trigger: ArkTooltip.Trigger,
	Positioner: ArkTooltip.Positioner,
	Arrow: ArkTooltip.Arrow,
	Content: TooltipContent
})

/**
 * The tooltip of a place, for what says one with `data-tip` or `tooltip()`: Ark's tooltip, open while there is one to
 * show, by what it is of. One for a game or the page (the kit's `OverlayRoot` has it), whatever the number of things
 * with something to say
 *
 * @internal
 */
export function TipBox(props: { tip: ShownTip | undefined; onClose: () => void; mount?: Element; own?: Own<OwnTipProps> }) {
	const place = useOverlayMount()
	const id = createUniqueId()
	const shown = createMemo<ShownTip | undefined>((last) => props.tip ?? last)
	// what it is of is described by it, for a screen reader, while it shows
	createEffect(() => {
		const target = props.tip?.target
		if (!target) return
		target.setAttribute('aria-describedby', id)
		onCleanup(() => target.getAttribute('aria-describedby') === id && target.removeAttribute('aria-describedby'))
	})
	closesOnEscape(
		() => !!props.tip,
		() => props.onClose()
	)
	return (
		<ArkTooltip.Root
			lazyMount
			unmountOnExit
			open={!!props.tip}
			closeOnEscape={false}
			ids={{ content: id }}
			positioning={{ placement: shown()?.placement ?? 'top', gutter: 6, getAnchorElement: () => shown()?.target ?? null }}
			onOpenChange={(details) => !details.open && props.onClose()}
		>
			<Portal mount={props.mount ?? place}>
				{/* never in the way of a press: it only says something */}
				<ArkTooltip.Positioner class='pointer-events-none'>
					<ArkTooltip.Content
						// the box is the game's where it has one: placed here all the same
						class={
							hasOwn(props.own)
								? 'pointer-events-none'
								: look.floating({
										kind: shown()?.rich ? 'popover' : 'tooltip',
										class: shown()?.rich ? 'pointer-events-none max-w-[320px] text-start leading-[1.35]' : undefined
									})
						}
					>
						{/* made anew for each thing it is of; what it is of gone under it (a button taken away), it goes too. The last one stays while it goes out */}
						<Show when={shown()} keyed>
							{(shown) => (
								<ErrorBoundary fallback={() => (queueMicrotask(props.onClose), null)}>
									<Show when={hasOwn(props.own) && props.own} keyed>
										{(own) => <OwnPiece own={own} given={{ tip: shown }} />}
									</Show>
									<Show when={!hasOwn(props.own)}>{typeof shown.content === 'function' ? shown.content() : shown.content}</Show>
									<Show when={!hasOwn(props.own) && shown.key}>
										{(key) => (
											<Kbd tone='accent' class='ms-2 align-middle'>
												{key()}
											</Kbd>
										)}
									</Show>
								</ErrorBoundary>
							)}
						</Show>
					</ArkTooltip.Content>
				</ArkTooltip.Positioner>
			</Portal>
		</ArkTooltip.Root>
	)
}
