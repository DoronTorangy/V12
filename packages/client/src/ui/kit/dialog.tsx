import { Dialog as Ark } from '@ark-ui/solid/dialog'
import { For, type JSX, Show, splitProps } from 'solid-js'
import { Portal } from 'solid-js/web'
import { styled } from './ark'
import * as look from './classes'
import { Button } from './components'
import type { DialogButton } from './overlays'
import { useOverlayMount } from './place'

/*
 * Dialogs, on Ark's: the keyboard stays inside while one is open and goes back to where it was after, Escape and a
 * press outside close it, what is behind it is hidden from a screen reader.
 */

/**
 * What a `Dialog` is given: whether it is open, its title, its content and buttons, and how it is placed
 *
 * @beta
 */
export interface DialogProps {
	/** Shown while it is: with `onClose`, said from outside */
	open: boolean
	/** It was closed: Escape, a press outside it, a button of its own */
	onClose?: () => void
	/** The dialog's heading */
	title: JSX.Element
	/** What the dialog holds, which scrolls if the window is too short */
	children?: JSX.Element
	/** Its buttons, at the bottom. One with `data-autofocus` has the keyboard first; the last one without */
	footer?: JSX.Element
	/** For its panel */
	class?: string
	/** How wide its panel may be: a form's (`md`, when left out), or a list's (`lg`) */
	size?: 'md' | 'lg' | 'xl'
	/** Where it goes: the place it is in (a game's element), or the page's body, when left out */
	mount?: Element
	/** What it is to a screen reader: an `alertdialog` asks for an answer before anything else. `dialog` when left out */
	role?: 'dialog' | 'alertdialog'
	/** The rest of Ark's dialog, which it is (`closeOnEscape`, `closeOnInteractOutside`, `modal`...): Ark's own, not the kit's to promise */
	ark?: Partial<Omit<Ark.RootProps, 'children' | 'open'>>
}

/**
 * A dialog over everything, while `open`: a title, what is in it, and its buttons at the bottom. For one put together
 * otherwise, its parts are here too, with the kit's look: `Dialog.Root`, `Dialog.Trigger`, `Dialog.Backdrop`,
 * `Dialog.Positioner`, `Dialog.Content`, `Dialog.Title`, `Dialog.Description`, `Dialog.CloseTrigger`
 */
function DialogBox(props: DialogProps) {
	const [own, root] = splitProps(props, ['onClose', 'title', 'children', 'footer', 'class', 'size', 'mount', 'ark'])
	const place = useOverlayMount()
	let box: HTMLDivElement | undefined
	// the main button has the keyboard first: Enter does it
	const first = () =>
		box?.querySelector<HTMLElement>('[data-autofocus]') ??
		[...(box?.querySelectorAll<HTMLElement>('button, input, select, textarea, [tabindex]:not([tabindex="-1"])') ?? [])]
			.filter((element) => !element.hasAttribute('disabled'))
			.at(-1) ??
		box ??
		null
	return (
		<Ark.Root
			lazyMount
			unmountOnExit
			initialFocusEl={first}
			{...own.ark}
			{...root}
			onOpenChange={(details) => {
				own.ark?.onOpenChange?.(details)
				if (!details.open) own.onClose?.()
			}}
		>
			<Portal mount={own.mount ?? place}>
				<Backdrop />
				<Positioner>
					<Content ref={box} class={own.class} size={own.size}>
						<Title>{own.title}</Title>
						<Show when={own.children}>
							{/* what does not fit the window's height scrolls, the title and the buttons kept in view */}
							{/* its scrollbar the thin one, out in the panel's own margin, clear of what it scrolls */}
							<div class='scroll-thin -ms-1 -me-3 grid min-h-0 min-w-0 gap-3 overflow-y-auto ps-1 pe-3 text-[15px]' data-dialog-body>
								{own.children}
							</div>
						</Show>
						<Show when={own.footer}>
							<div class='flex flex-none justify-end gap-2'>{own.footer}</div>
						</Show>
					</Content>
				</Positioner>
			</Portal>
		</Ark.Root>
	)
}

const Backdrop = styled(Ark.Backdrop, look.dialogBackdrop)
const Positioner = styled(Ark.Positioner, look.dialogPositioner)
/** The dialog's panel, with how wide it may be (`size`: a form's `md`, a list's `lg`) */
function Content(props: Ark.ContentProps & { size?: 'md' | 'lg' | 'xl' }) {
	const [own, rest] = splitProps(props, ['size', 'class'])
	return <Ark.Content {...rest} class={look.dialogContent({ size: own.size, class: own.class })} />
}
const Title = styled(Ark.Title, () => look.text({ kind: 'heading', class: 'text-[18px]' }))
const Description = styled(Ark.Description, () => look.text({ kind: 'body' }))

/**
 * A dialog over everything, as `DialogBox`, with its parts (`Dialog.Root`, `Dialog.Content`...) for one put together otherwise
 *
 * @public
 */
export const Dialog = Object.assign(DialogBox, {
	Root: Ark.Root,
	Trigger: Ark.Trigger,
	CloseTrigger: Ark.CloseTrigger,
	Backdrop,
	Positioner,
	Content,
	Title,
	Description
})

/**
 * The buttons of a dialog opened from code (`openDialog`)
 *
 * @beta
 */
export function DialogButtons(props: { buttons: DialogButton[]; onPick: (value: string) => void }) {
	return (
		<For each={props.buttons}>
			{(each) => (
				<Button
					variant={each.variant ?? 'default'}
					data-autofocus={each.variant === 'primary' || each.variant === 'danger' ? '' : undefined}
					data-dialog-button={each.value}
					onClick={() => props.onPick(each.value)}
				>
					{each.label}
				</Button>
			)}
		</For>
	)
}
