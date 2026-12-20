/**
 * A button over the map that switches whether a unit type's model has its parts merged into one mesh while the game
 * runs (`ModelDef.merge`), saying which it is now and how many draws a frame the picture takes. For the 100 footmen
 * scene (`src/main.ts`): zoom in, and the footmen up close are built again merged or in parts, a few a frame, their clip
 * going on. Made with what any game has: an action of its own (`input.keys.actions`, run with the client: here it calls
 * `client.looks.set`), a part of the HUD that presses it (`hud.widgets`, `client.keys.press`), and a phase of the frame
 * that reads the draws (`framePhases`)
 */
import type { GameClientApi, GameView, HudWidgetDef } from '@v12-engine/client'

/** The renderer the client draws with (`client.lite`), as far as the button reads it */
interface LiteRenderer {
	onFrame(callback: (deltaMs: number) => void): () => void
	stats(): { frames: number; draws: number }
}

/** The action's name: Alt+M too */
export const MERGE_ACTION = 'test.merge'

/**
 * The view with the button for a type's merging: off and on again with each press, from what the look says (merged
 * when it says nothing, as the game's `units.merge` does)
 */
export function withMergeToggle<U extends string>(view: GameView<U>, type: U): GameView<U> {
	/** What the button says, told whenever it changes */
	const shown = { merged: view.units.looks[type]?.model?.merge ?? view.units.merge ?? true, draws: 0 }
	const listeners = new Set<() => void>()
	const told = () => listeners.forEach((listener) => listener())
	let asked = false

	const toggle = (client: GameClientApi) => {
		const look = client.looks.get(type)
		if (!look?.model) return
		shown.merged = !shown.merged
		told()
		// the look the same but for its model's merge: the units up close get copies built the new way, none drawn anew
		void client.looks.set(type, { ...look, model: { ...look.model, merge: shown.merged } })
	}

	const widget: HudWidgetDef = {
		id: 'test.mergeToggle',
		place: 'top',
		mount: (element, client) => {
			const button = document.createElement('button')
			button.type = 'button'
			button.style.cssText =
				'pointer-events:auto;padding:6px 12px;border-radius:6px;border:1px solid #c9a35a;background:rgba(20,16,10,.85);color:#f1e4c3;font:600 13px system-ui,sans-serif;cursor:pointer'
			const update = () => {
				button.textContent = `Merge parts: ${shown.merged ? 'on' : 'off'}${shown.draws ? ` · ${shown.draws} draws` : ''}`
				button.dataset.merged = String(shown.merged)
			}
			button.addEventListener('click', () => client.keys.press(MERGE_ACTION))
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
						{ id: MERGE_ACTION, label: 'Merge parts on or off', group: 'Test', default: ['Alt+KeyM'], run: (client) => toggle(client) }
					]
				}
			}
		},
		hud: { ...view.hud, widgets: [...(view.hud?.widgets ?? []), widget] },
		framePhases: [
			...(view.framePhases ?? []),
			{
				name: 'test.draws',
				// the draws of each frame (the view, every shadow pass), counted as the scene is drawn: shown as their
				// average over half a second
				run: (_frame, client) => {
					if (asked) return
					asked = true
					// the draws the renderer counted of each frame (`renderer.stats()`)
					const renderer = (client as unknown as { lite: LiteRenderer }).lite
					let sum = 0
					let frames = 0
					let seen = renderer.stats().frames
					renderer.onFrame(() => {
						const stats = renderer.stats()
						if (stats.frames === seen) return
						seen = stats.frames
						sum += stats.draws
						if (++frames < 30) return
						const draws = Math.round(sum / frames)
						sum = frames = 0
						if (draws === shown.draws) return
						shown.draws = draws
						told()
					})
				}
			}
		]
	}
}
