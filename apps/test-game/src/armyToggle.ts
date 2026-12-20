/**
 * A button over the map that switches the footmen scene's army between 100 and 1000 footmen (`armyCommand` in
 * `src/rules.ts`: the footmen taken away and laid out again at the other size), saying which it is now. Made as the merge
 * button is (`src/mergeToggle.ts`): an action of the game's own (Alt+F too) that sends the command through the
 * client's session, and a part of the HUD that presses it
 */
import type { GameClientApi, GameView, HudWidgetDef } from '@v12-engine/client'
import { ARMY_SIZES, armyCommand } from './rules'

/** The action's name: Alt+F too */
export const ARMY_ACTION = 'test.army'

/** The view with the button: 100 footmen at first, as the scene starts, then the other size with each press */
export function withArmyToggle<U extends string>(view: GameView<U>): GameView<U> {
	const shown = { count: ARMY_SIZES[0] as (typeof ARMY_SIZES)[number] }
	const listeners = new Set<() => void>()

	const toggle = (client: GameClientApi) => {
		shown.count = shown.count === ARMY_SIZES[0] ? ARMY_SIZES[1] : ARMY_SIZES[0]
		listeners.forEach((listener) => listener())
		client.session.send(armyCommand.make({ count: shown.count }))
	}

	const widget: HudWidgetDef = {
		id: 'test.armyToggle',
		place: 'top',
		mount: (element, client) => {
			const button = document.createElement('button')
			button.type = 'button'
			button.style.cssText =
				'pointer-events:auto;margin-left:8px;padding:6px 12px;border-radius:6px;border:1px solid #c9a35a;background:rgba(20,16,10,.85);color:#f1e4c3;font:600 13px system-ui,sans-serif;cursor:pointer'
			const update = () => {
				const other = shown.count === ARMY_SIZES[0] ? ARMY_SIZES[1] : ARMY_SIZES[0]
				button.textContent = `Footmen: ${shown.count} (to ${other})`
				button.dataset.count = shown.count
			}
			button.addEventListener('click', () => client.keys.press(ARMY_ACTION))
			update()
			listeners.add(update)
			element.append(button)
			return () => {
				listeners.delete(update)
				button.remove()
			}
		}
	}

	return {
		...view,
		input: {
			...view.input,
			keys: {
				...view.input?.keys,
				actions: {
					...view.input?.keys?.actions,
					add: [
						...(view.input?.keys?.actions?.add ?? []),
						{ id: ARMY_ACTION, label: '100 or 1000 footmen', group: 'Test', default: ['Alt+KeyF'], run: (client) => toggle(client) }
					]
				}
			}
		},
		hud: { ...view.hud, widgets: [...(view.hud?.widgets ?? []), widget] }
	}
}
