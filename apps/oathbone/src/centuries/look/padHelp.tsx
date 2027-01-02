/** What the buttons of a controller do in a match, in a few lines: among the settings, and under the shop */
import { binding, type HudClient, inputDevice, showBinding } from '@v12-engine/client'
import { KeyText, PadGlyph } from '@v12-engine/client/kit'
import { For, type JSX, Show } from 'solid-js'
import { OWN_BUTTONS, PAD_BUTTONS_OF } from './padButtons'
import './padHelp.css'

/** What is said of each, by the actions it is: the sticks first, which are no buttons */
const SAID: [string | string[], string][] = [
	['rc.pad.attack', 'Attack whoever is marked. Hold it, and walk between the blows'],
	['rc.pad.minions', 'Attack the minion nearest to falling'],
	['rc.pad.towers', 'Attack the nearest tower'],
	[['hero.ability.1', 'hero.ability.2', 'hero.ability.3', 'hero.ability.4'], 'Your four abilities. Tap to cast at the mark, or hold, aim and let go'],
	['hero.learn.1', 'Level an ability up: hold up, and press its button'],
	['rc.pad.vow', 'Your vow'],
	['rc.pad.home', 'Go home'],
	[['hero.slot.1', 'hero.slot.2', 'hero.slot.3', 'hero.slot.4', 'hero.slot.5', 'hero.slot.6'], 'Use what you carry, first slot to sixth'],
	['hero.shop', 'Shop'],
	['rc.scores', 'Scores, while held'],
	['rc.pad.ping', 'Ping wheel: hold, point, let go'],
	['rc.pad.look', 'Back to your hero'],
	['menu', 'Menu']
]

const usual = (id: string): string => {
	const [first] = { ...PAD_BUTTONS_OF, ...OWN_BUTTONS }[id] ?? []
	return first ? showBinding(binding(first)) : ''
}
/** The button of an action: the player's own in a match, the one it comes with before */
const buttonOf = (client: HudClient | undefined, id: string): string => {
	if (!client) return usual(id)
	const [first] = client.keys.padBindings(id)
	return first ? showBinding(first) : ''
}

export function PadHelp(props: { client?: HudClient }): JSX.Element {
	return (
		<dl class='rc-pad-help' data-rc-pad-help>
			<dt>Left stick</dt>
			<dd>Walk</dd>
			<dt>Right stick</dt>
			<dd>Choose whom to mark, aim an ability</dd>
			<For each={SAID}>
				{([ids, says]) => (
					<>
						<dt>
							<For each={[ids].flat()}>{(id) => <KeyText text={buttonOf(props.client, id)} pad />}</For>
						</dt>
						<dd>{says}</dd>
					</>
				)}
			</For>
			<dt>
				<PadGlyph button='B' />
				<PadGlyph button='LT' />
			</dt>
			<dd>Give up an ability you are aiming</dd>
		</dl>
	)
}

/** What buys and sells, under the shop */
export const ShopHelp = (): JSX.Element => (
	<p class='rc-bag-help'>
		<Show when={inputDevice() === 'gamepad'} fallback='Right click or double click buys. Click what you carry to sell it.'>
			<PadGlyph button='X' /> buys. <PadGlyph button='A' /> looks, or picks what you carry to sell it. <PadGlyph button='B' /> closes.
		</Show>
	</p>
)
