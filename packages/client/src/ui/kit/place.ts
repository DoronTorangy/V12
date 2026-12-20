import { createContext, useContext } from 'solid-js'
import type { Overlays } from './overlays'

/**
 * Where what floats goes, for what is under it: a game's element and its own overlays, an app's, the editor's.
 * The kit's popovers and dialogs portal there, so they are in the theme of what they are over, and go with it
 *
 * @beta
 */
export interface OverlayPlace {
	/** The toasts, dialogs and menu of the place */
	overlays: Overlays
	/** The element they are put in: the page's body when left out */
	mount?: Element
}

/**
 * The context that holds the place a component is in; read with `useOverlays` and `useOverlayMount`
 *
 * @beta
 */
export const OverlayPlaceContext = createContext<OverlayPlace>()

/**
 * The overlays of where a component is: its game's, its app's, the editor's. Throws outside of any: what it would
 * open would be shown by nothing
 *
 * @beta
 */
export const useOverlays = (): Overlays => {
	const place = useContext(OverlayPlaceContext)
	if (!place)
		throw new Error(
			'useOverlays: this component is not inside a place with overlays: a game (launch), an app of scenes (startApp), the editor, or an OverlayPlaceContext of its own (createOverlays, OverlayRoot)'
		)
	return place.overlays
}

/**
 * Where a component's popovers and dialogs go: its game's element, or the page's body
 *
 * @beta
 */
export const useOverlayMount = (): Element | undefined => useContext(OverlayPlaceContext)?.mount
