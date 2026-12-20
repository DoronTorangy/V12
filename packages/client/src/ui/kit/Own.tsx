import { createComponent, getOwner, type JSX, onCleanup, onMount, splitProps, useContext } from 'solid-js'
import { render } from 'solid-js/web'
import type { Own } from '#client/client/own'
import { OverlayPlaceContext } from './place'

/*
 * Where a piece of the game's own goes (see `client/own.ts`): an element for a `mount` to draw into, taken away when
 * the piece goes, or a component in its place.
 */

/**
 * An element of the page for a game to draw into (a `mount`): made, handed over once it is on the page, and what the
 * mount gave back called when it goes. Everything else it is given is the element's (`class`, `data-…`)
 *
 * @beta
 */
export function Mounted(props: JSX.HTMLAttributes<HTMLDivElement> & { mount: (element: HTMLElement) => (() => void) | void }) {
	const [own, rest] = splitProps(props, ['mount'])
	let element!: HTMLDivElement
	onMount(() => {
		const undo = own.mount(element)
		if (undo) onCleanup(undo)
	})
	return <div {...rest} ref={element} />
}

/**
 * A piece as the game has it (`Own`): its element (`mount`, which wins), else its component, given what the piece is
 * about. `class` and the rest are for the element of a `mount`. Nothing where the game said neither
 *
 * @beta
 */
export function OwnPiece<Props extends object>(props: JSX.HTMLAttributes<HTMLDivElement> & { own: Own<Props>; given: Props }) {
	const [piece, rest] = splitProps(props, ['own', 'given'])
	const { mount, component } = piece.own
	if (mount) return <Mounted {...rest} mount={(element) => mount(element, piece.given)} />
	return component ? createComponent(component, piece.given) : null
}

/**
 * Whether the game said a piece of its own: a component, or a `mount`
 *
 * @beta
 */
export const hasOwn = <Props,>(own: Own<Props> | undefined): own is Own<Props> => !!own && (!!own.mount || !!own.component)

/**
 * Puts a piece into an element, from code that builds the page itself (a scene's or a panel's `mount`): the game's
 * own element (`mount`), its component, or the client's own component when the game said neither. All are given the
 * same. Returns what takes it away
 *
 * @beta
 */
export function drawPiece<Props extends object>(
	element: HTMLElement,
	own: Own<Props> | undefined,
	given: Props,
	stock: (props: Props) => JSX.Element
): () => void {
	if (own?.mount) return own.mount(element, given) ?? (() => {})
	// the overlays of where it is drawn (an app's, a game's), for its questions and menus: a scene's mount is called
	// inside the app, and the root it is drawn in keeps them
	const place = useContext(OverlayPlaceContext)
	const piece = () => createComponent(own?.component ?? stock, given)
	// a root of its own, that lives until what this gives back is called: not taken apart with where it is drawn, but
	// under it for what it is given there (the app's words, its overlays)
	return render(
		() =>
			place
				? createComponent(OverlayPlaceContext.Provider, {
						value: place,
						get children() {
							return piece()
						}
					})
				: piece(),
		element,
		undefined,
		{ owner: getOwner() }
	)
}
