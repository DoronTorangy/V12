/**
 * The HUD's own parts, changed while the game runs: the console laid out centred or in the corners
 * (`client.hud.setConsole`), a theme by name (`client.theme.set`: the colours, the frames' metal, the typefaces),
 * parts hidden and shown (`client.hud.hide`), the HUD's size (`client.hud.setScale`), the top bar's title
 * (`client.hud.setTitle`), the minimap's size (`client.hud.setMinimap`), or the whole HUD hidden (`client.hideHud`).
 * Each is put back as the example is left
 */
import type { GameClientApi } from '@v12-engine/client'

/** The themes to pick from: the client's own (`themeNames()` lists every one, the editor's too) */
export const THEMES = ['classic', 'stone', 'moonlight', 'plain', 'iron', 'bone', 'jade'] as const

/**
 * The parts the toggles hide, by the client's ids (`HUD_WIDGETS`), with their words: those this game shows. The top
 * bar's clock and resources, and the messages, are hidden the same way (`'clock'`, `'resources'`, `'messages'`): this
 * game keeps no resources nor time, and says nothing to show
 */
export const PARTS = [
	['minimap', 'Minimap'],
	['card', 'Command card'],
	['selection', 'Selection']
] as const

/** What the example changed, to put back as it is left: the whole HUD hidden */
const changed: { shown?: () => void } = {}

/** Hides the whole HUD, or shows it again (`client.hideHud` gives back what shows it) */
export function hideAll(client: GameClientApi, hidden: boolean): void {
	changed.shown?.()
	changed.shown = hidden ? client.hideHud() : undefined
}

/** Puts back everything the example changed: the HUD as the game's view says it */
export function restoreHud(client: GameClientApi): void {
	hideAll(client, false)
	client.hud.setMinimap({ size: 212 })
	client.hud.setConsole('centered')
	client.theme.reset()
	for (const [id] of PARTS) client.hud.hide(id, false)
	client.hud.setScale(1)
	client.hud.setTitle(undefined)
}
