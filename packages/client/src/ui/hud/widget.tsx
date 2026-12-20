/**
 * A widget of the HUD (`WidgetFrame`): what every piece of the client's is drawn in, the game's own in its place where it says
 * so. Apart from the HUD that lays the parts out (`Hud.tsx`, `widgets.tsx`), so that a part of it (the top bar) imports
 * this and not the HUD
 */
import { createComponent, type JSX, Show } from 'solid-js'
import type { HudWidgetDef } from '#client/client/view'
import { Mounted } from '#client/ui/kit/Own.tsx'
import type { HudClient } from '#client/client/hudClient'
import { Section } from './sections'

/**
 * A part of the HUD's: as the client draws it (`children`), left out (`GameView.hud.hide`, `client.hud.hide`), or
 * what the game draws in its place (the last part of the game's of its id with a `component` or a `mount`:
 * `GameView.hud.widgets`, `client.hud.widgets`): a component, given the client's part to wrap, or an element over the
 * view, which lets clicks through where it draws nothing. Each in a section the player moves and scales
 * (`client.layout`), but where `section` says otherwise
 *
 * @beta
 */
export function WidgetFrame(props: { client: HudClient; name: string; children: JSX.Element; section?: 'inline' | false }) {
	const hidden = () => isHidden(props.client, props.name)
	const content = () => {
		const game = drawingOf(props.client, props.name)
		if (!game) return props.children
		if (game.mount) {
			const { mount } = game
			return (
				<Mounted
					class='pointer-events-none absolute inset-0 [&>*]:pointer-events-auto'
					data-hud-part={props.name}
					mount={(element) => mount(element, props.client)}
				/>
			)
		}
		const { name } = props
		// the client's own part is made where the game's component puts it, and not at all where it leaves it out
		return createComponent(game.component!, {
			client: props.client,
			widget: name,
			get children() {
				return props.children
			}
		})
	}
	return (
		<Show when={!hidden()}>
			{props.section === false ? (
				content()
			) : (
				<Section client={props.client} id={props.name} inline={props.section === 'inline'}>
					{content()}
				</Section>
			)}
		</Show>
	)
}

/** What the game draws in a part's place: the last of its parts of that id that draws (a `component`, a `mount`) */
const drawingOf = (client: HudClient, part: string): Pick<HudWidgetDef, 'component' | 'mount'> | undefined =>
	[...client.hud.widgets.list()].reverse().find((each) => each.id === part && (each.component || each.mount))

/**
 * Whether a part is not drawn: the game left it out, hid it, or the HUD is hidden (a cinematic) but for the parts it keeps
 *
 * @beta
 */
export const isHidden = (client: HudClient, part: string): boolean =>
	!!client.view.hud?.hide?.includes(part) ||
	client.ui.hiddenParts().has(part) ||
	(client.ui.hudHidden() && !!client.ui.hudKept() && !client.ui.hudKept()!.has(part))

/**
 * Whether a hero's panel is drawn now: a hero alone is selected, the game's `when` of the part `heroPanel` says so,
 * and the part is not hidden. What is selected is beside it, on the card, where it is not
 *
 * @internal
 */
export function heroPanelShown(client: HudClient): boolean {
	if (!client.ui.slot('hero')) return false
	const when = [...client.hud.widgets.list()].reverse().find((part) => part.id === 'heroPanel' && part.when)?.when
	return (!when || when(client)) && !isHidden(client, 'heroPanel')
}
