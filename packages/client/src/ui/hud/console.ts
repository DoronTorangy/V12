/**
 * Where the HUD's console is (`HudConsole`), as CSS variables on the HUD for its parts and a game's own: centred at the
 * bottom (the minimap with its buttons, what is selected, the card), or in the corners on a band across the bottom.
 * The parts that stand in it or beside it are put by these, so they follow it either way
 */
import type { CardSize, HudConsole, HudPlaces } from '#client/client/view'
import { hudPlaceVar } from '#client/client/view'
import type { HudClient } from '#client/client/hudClient'

/** How big a key of the command card is, and the gap between two, in the HUD's pixels */
export const CARD_KEY = 52
export const CARD_GAP = 5

/** How wide the command card is with its frame, in the HUD's pixels: its keys, the gaps between them, its frame (`HudPlaces.cardFrame`) */
export const cardWidth = (size: CardSize, frame = 25): number => size.columns * CARD_KEY + (size.columns - 1) * CARD_GAP + frame

/** How tall the command card is with its frame, in the HUD's pixels */
export const cardHeight = (size: CardSize, frame = 25): number => size.rows * CARD_KEY + (size.rows - 1) * CARD_GAP + frame

/** How far a part of the console stands in from the HUD's edges and up from its bottom, in the HUD's pixels */
export const CONSOLE_INSET = 12

/** How thick a frame of the console is, its metal and the room inside it: what is in it stands in by this much */
export const FRAME_INSET = 12.5

/** How wide the column of the minimap's buttons is, in its frame at the map's right, and the gap before it */
export const MINIMAP_BUTTONS = 33
const MINIMAP_BUTTONS_GAP = 7

/** The gap between the console's three frames (the minimap, what is selected, the card), in the HUD's pixels */
export const CONSOLE_GAP = 5

/**
 * How wide the minimap's frame is: the map and its line (`HudPlaces.minimapWidth` less the room the old frame took),
 * the column of its buttons where they are shown, the frame both sides
 */
export const minimapFrameWidth = (places: HudPlaces, buttons = true): number =>
	minimapBox(places) + (buttons ? MINIMAP_BUTTONS_GAP + MINIMAP_BUTTONS : 0) + 2 * FRAME_INSET

/** How tall the minimap's frame is */
export const minimapFrameHeight = (places: HudPlaces): number => minimapBox(places) + 2 * FRAME_INSET

/** The map with its line around it: `HudPlaces.minimapWidth` is the map and 6 of its frame of old, here 2 */
const minimapBox = (places: HudPlaces): number => places.minimapWidth - 4

/**
 * The geometry of the console as CSS variables of the HUD (all in its pixels, a share of the HUD where it says `%`). The
 * console is three frames standing apart on the bottom: the minimap with its buttons in its frame, what is selected
 * (or the hero's panel), the command card. Centred they are as wide as `HudPlaces.consoleWidth`; in the corners the
 * minimap and the card are in the bottom corners, on a band across the bottom
 *
 * - `--vg-hud-console-start`, `--vg-hud-console-end`: how far its left and right edges are from the HUD's (the inset in the corners)
 * - `--vg-hud-console-height`: how tall it is, from the bottom: what is over the map starts above it
 * - `--vg-hud-above-console`: where what floats over it starts (the messages), clear of the control groups on its edge
 * - `--vg-hud-minimap-start`, `--vg-hud-minimap-buttons-start`: where the minimap's frame and its buttons stand, from the left
 * - `--vg-hud-minimap-frame`: how wide the minimap's frame is
 * - `--vg-hud-middle-start`, `--vg-hud-middle-end`: the room between the minimap and the card, from the left and the
 *   right, where what is selected stands
 * - `--vg-hud-card-width`, `--vg-hud-card-height`: the card's size with its frame
 *
 * @internal
 */
export function consoleVars(console: HudConsole, places: HudPlaces, card: CardSize, buttons = true): Record<string, string> {
	const width = cardWidth(card, places.cardFrame)
	const height = cardHeight(card, places.cardFrame)
	const minimap = minimapFrameWidth(places, buttons)
	const tall = Math.max(minimapFrameHeight(places), height) + CONSOLE_INSET
	const shared = {
		'--vg-hud-minimap-frame': `${minimap}px`,
		'--vg-hud-card-width': `${width}px`,
		'--vg-hud-card-height': `${height}px`
	}
	if (console === 'corners')
		return {
			...shared,
			'--vg-hud-console-start': `${CONSOLE_INSET}px`,
			'--vg-hud-console-end': `${CONSOLE_INSET}px`,
			'--vg-hud-console-height': `${Math.max(places.bottomBar, tall)}px`,
			'--vg-hud-above-console': `${Math.max(places.aboveBottomBar, tall + 40)}px`,
			'--vg-hud-minimap-start': `${CONSOLE_INSET}px`,
			'--vg-hud-minimap-buttons-start': `${CONSOLE_INSET + FRAME_INSET + minimapBox(places) + MINIMAP_BUTTONS_GAP}px`,
			'--vg-hud-middle-start': `${CONSOLE_INSET + minimap + CONSOLE_GAP}px`,
			'--vg-hud-middle-end': `${CONSOLE_INSET + width + CONSOLE_GAP}px`
		}
	const edge = `max(${CONSOLE_INSET}px, calc(50% - ${places.consoleWidth / 2}px))`
	return {
		...shared,
		'--vg-hud-console-start': edge,
		'--vg-hud-console-end': edge,
		'--vg-hud-console-height': `${tall}px`,
		'--vg-hud-above-console': `${tall + 40}px`,
		'--vg-hud-minimap-start': edge,
		'--vg-hud-minimap-buttons-start': `calc(${edge} + ${FRAME_INSET + minimapBox(places) + MINIMAP_BUTTONS_GAP}px)`,
		'--vg-hud-middle-start': `calc(${edge} + ${minimap + CONSOLE_GAP}px)`,
		'--vg-hud-middle-end': `calc(${edge} + ${width + CONSOLE_GAP}px)`
	}
}

/** The places of the HUD's layout as CSS variables (`HudPlaces`), for its parts and a game's own */
export function placeVars(places: HudPlaces): Record<string, string> {
	const vars: Record<string, string> = {}
	for (const [place, pixels] of Object.entries(places)) vars[hudPlaceVar(place as keyof HudPlaces)] = `${pixels}px`
	return vars
}

/**
 * Everything the HUD's layout is as CSS variables: its places and its console's. Read as signals: what is styled by
 * them follows the console laid out another way, a card of another size, places moved
 *
 * @internal
 */
export function hudVars(client: HudClient, buttons = true): Record<string, string> {
	const places = client.ui.places()
	return { ...placeVars(places), ...consoleVars(client.ui.hudConsole(), places, client.ui.cardSize(), buttons) }
}

/** Whether the HUD's console is centred (`HudConsole`): a signal @internal */
export const centered = (client: HudClient): boolean => client.ui.hudConsole() === 'centered'
