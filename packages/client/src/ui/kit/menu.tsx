import { Menu as Ark } from '@ark-ui/solid/menu'
import { For, type JSX, Show, splitProps } from 'solid-js'
import { Portal } from 'solid-js/web'
import { styled } from './ark'
import * as look from './classes'
import { Button, type ButtonProps, Kbd } from './components'
import { type TipPlacement, pointAt } from './floating'
import type { Own } from '#client/client/own'
import type { OpenMenu, OwnMenuProps } from '#client/client/overlays'
import type { MenuItem } from './overlays'
import { hasOwn, OwnPiece } from './Own'
import { useOverlayMount } from './place'

/*
 * Menus, on Ark's: the arrows go through the lines, a letter typed goes to the line that starts with it, Enter picks,
 * Escape and a press outside close, and the keyboard goes back to what opened it.
 */

// never taller than the room there is: a long menu scrolls
const Content = styled(Ark.Content, () =>
	look.floating({ kind: 'menu', class: 'max-h-[min(var(--available-height,80vh),80vh)] overflow-y-auto outline-none' })
)
const Item = styled(Ark.Item, look.menuItem)
const TriggerItem = styled(Ark.TriggerItem, look.menuItem)
const Separator = styled(Ark.Separator, 'my-1 border-t border-border')
const ItemGroupLabel = styled(Ark.ItemGroupLabel, 'px-3 py-1 text-[12px] text-muted-foreground')

/**
 * How a menu of the kit's that is put together already opens (`MenuButton`, `ContextMenu`, `MenuAt`)
 *
 * @beta
 */
export interface MenuOptions {
	/** Where it opens, by what opened it: under it, from its left, when left out */
	placement?: TipPlacement
	/** Closes once a line is picked. Yes when left out */
	closeOnSelect?: boolean
	/** The rest of Ark's menu, which it is (`loopFocus`, `typeahead`, `onSelect`...): Ark's own, not the kit's to promise */
	ark?: Partial<Omit<Ark.RootProps, 'children'>>
}

/** What Ark's menu is given of a menu's options, over what the kit gives it */
const rootOf = (options: MenuOptions | undefined) => ({
	...options?.ark,
	...(options?.closeOnSelect === undefined ? {} : { closeOnSelect: options.closeOnSelect })
})

/**
 * The lines of a menu, from a list (`MenuItem`): inside a `Menu.Content`
 *
 * @beta
 */
export function MenuItems(props: { items: MenuItem[] }) {
	return (
		<For each={props.items}>
			{(item, index) => (
				<>
					<Show when={item.separator}>
						<Separator />
					</Show>
					<Ark.Item
						value={`${index()}`}
						valueText={item.label}
						disabled={item.disabled}
						class={look.menuItem({ tone: item.danger ? 'danger' : 'default' })}
						// what more it says, beside it as the pointer rests on it
						data-tip={item.hint}
						data-tip-placement='right'
						data-tip-rich={item.hint ? '' : undefined}
						// once the menu has closed: a dialog it opens would take the menu's closing for a press outside it, and close
						onSelect={() => setTimeout(() => item.run?.())}
					>
						<Show when={item.checked !== undefined}>
							<span class='w-3 flex-none text-accent' aria-hidden='true'>
								{item.checked ? '✓' : ''}
							</span>
						</Show>
						<span class='flex-1'>{item.label}</span>
						<Show when={item.key}>{(key) => <Kbd>{key()}</Kbd>}</Show>
					</Ark.Item>
				</>
			)}
		</For>
	)
}

const listOf = (items: MenuItem[] | (() => MenuItem[])) => (typeof items === 'function' ? items() : items)

/**
 * Ark's menu with the kit's look, to put one together: `Menu.Root`, `Menu.Trigger`, `Menu.ContextTrigger`,
 * `Menu.Positioner`, `Menu.Content`, `Menu.Item`, `Menu.TriggerItem` (for a menu inside a menu), `Menu.Separator`,
 * `Menu.ItemGroup`, `Menu.ItemGroupLabel`, `Menu.CheckboxItem`, `Menu.RadioItem`; and `Menu.Items`, its lines from a
 * list. Ark's other parts are `@ark-ui/solid/menu`'s
 *
 * @public
 */
export const Menu = {
	Root: Ark.Root,
	Trigger: Ark.Trigger,
	ContextTrigger: Ark.ContextTrigger,
	Positioner: Ark.Positioner,
	ItemGroup: Ark.ItemGroup,
	CheckboxItem: Ark.CheckboxItem,
	RadioItem: Ark.RadioItem,
	Content,
	Item,
	TriggerItem,
	Separator,
	ItemGroupLabel,
	Items: MenuItems
}

/**
 * A button that opens a menu of `items` under it: a list, or a function asked for it each time it opens; `menu`
 * says how it opens
 *
 * @beta
 */
export function MenuButton(props: ButtonProps & { items: MenuItem[] | (() => MenuItem[]); menu?: MenuOptions }) {
	const [own, face, rest] = splitProps(props, ['items', 'menu'], ['variant', 'size', 'tip', 'hotkey'])
	const place = useOverlayMount()
	return (
		<Ark.Root
			lazyMount
			unmountOnExit
			{...rootOf(own.menu)}
			positioning={{ placement: own.menu?.placement ?? 'bottom-start', gutter: 6, ...own.menu?.ark?.positioning }}
		>
			<Ark.Trigger asChild={(trigger) => <Button {...trigger(rest as JSX.IntrinsicElements['button'])} {...face} />} />
			<Portal mount={place}>
				<Ark.Positioner>
					<Content>
						<MenuItems items={listOf(own.items)} />
					</Content>
				</Ark.Positioner>
			</Portal>
		</Ark.Root>
	)
}

/**
 * What is inside, with a menu on a right click (a long press, on a touch screen)
 *
 * @beta
 */
export function ContextMenu(props: { items: MenuItem[] | (() => MenuItem[]); children: JSX.Element; class?: string; menu?: MenuOptions }) {
	const place = useOverlayMount()
	return (
		<Ark.Root
			lazyMount
			unmountOnExit
			{...rootOf(props.menu)}
			{...(props.menu?.placement ? { positioning: { placement: props.menu.placement, ...props.menu.ark?.positioning } } : {})}
		>
			<Ark.ContextTrigger asChild={(trigger) => <div {...trigger({ class: props.class })}>{props.children}</div>} />
			<Portal mount={place}>
				<Ark.Positioner>
					<Content>
						<MenuItems items={listOf(props.items)} />
					</Content>
				</Ark.Positioner>
			</Portal>
		</Ark.Root>
	)
}

/**
 * A menu open by an element or at a point of the screen, until it is closed: what `openMenu` shows
 *
 * @beta
 */
export function MenuAt(props: {
	at: Element | { x: number; y: number }
	items: MenuItem[]
	placement?: TipPlacement
	onClose: () => void
	/** Where it goes: the place it is in (a game's element), or the page's body, when left out */
	mount?: Element
	menu?: MenuOptions
	/** Its box as the game draws it, given the menu as it was opened (`children`) and what closes it */
	own?: Own<OwnMenuProps>
	children?: OpenMenu
}) {
	const place = useOverlayMount()
	// (read once by design: a menu is opened at a place, and is another menu for another)
	const { at } = props
	const anchor = at instanceof Element ? (at as HTMLElement) : pointAt(at.x, at.y)
	return (
		<Ark.Root
			open
			{...rootOf(props.menu)}
			positioning={{
				placement: props.placement ?? props.menu?.placement ?? 'bottom-start',
				gutter: 6,
				getAnchorElement: () => anchor,
				...props.menu?.ark?.positioning
			}}
			onOpenChange={(details) => {
				props.menu?.ark?.onOpenChange?.(details)
				if (!details.open) props.onClose()
			}}
		>
			<Portal mount={props.mount ?? place}>
				<Ark.Positioner>
					<Show
						when={hasOwn(props.own) && props.children && props.own}
						keyed
						fallback={
							<Content>
								<MenuItems items={props.items} />
							</Content>
						}
					>
						{/* the game's own box: where it opens, and closing on Escape or a press outside, are still Ark's */}
						{(mine) => (
							<Ark.Content class='outline-none'>
								<OwnPiece own={mine} given={{ menu: props.children!, close: props.onClose }} />
							</Ark.Content>
						)}
					</Show>
				</Ark.Positioner>
			</Portal>
		</Ark.Root>
	)
}
