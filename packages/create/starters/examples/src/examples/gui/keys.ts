/**
 * Keys of the game's own: actions with a name, a label, a group and default keys (`ActionDef`), added to the client's
 * while the game runs (`client.keys.define`; a game says them once in its view: `input.keys.actions.add`). The player
 * can rebind them on the Keys screen of the pause menu as any of the client's; here a button rebinds one in code
 * (`client.keys.bind`). A legend of the HUD's (`hud.widgets`) lists them with the keys they are on now, and follows a
 * rebinding (`client.keys.onChange`)
 */
import type { GameClientApi, HudWidgetDef } from '@v12-engine/client'
import { PLAYER } from '../common/units'
import { gather } from './index'

/** The example's actions, by id: what each does, and the keys it comes with */
export const ACTIONS = [
	{
		id: 'gui.gather',
		label: 'Gather the army where the camera looks',
		default: ['KeyR'],
		run: (client: GameClientApi) => {
			const { x, z } = client.camera.pose()
			client.session.send(gather.make({ at: { x, z } }))
			client.ping(x, z, [0.4, 0.8, 1])
		}
	},
	{
		id: 'gui.cheer',
		label: 'Everyone jumps for joy',
		default: ['KeyC'],
		run: (client: GameClientApi) => {
			for (const unit of client.session.snapshot().entities) if (unit.owner === PLAYER && unit.health > 0) client.renderer.kit.playClip(unit.id, 'Jump_Full_Short')
		}
	},
	{
		id: 'gui.hero',
		label: 'Select the knight and look at him',
		default: ['KeyZ'],
		run: (client: GameClientApi) => {
			const hero = client.session.snapshot().entities.find((each) => each.name === 'hero')
			if (!hero) return
			client.controller.select([hero.id])
			client.camera.lookAt({ x: hero.x, z: hero.z }, { seconds: 0.5 })
		}
	}
] as const

/** Adds the actions to the client's keys; gives back what takes them away */
export function defineKeys(client: GameClientApi): () => void {
	for (const action of ACTIONS)
		client.keys.define({ id: action.id, label: action.label, group: 'Examples', default: action.default, run: action.run })
	return () => {
		for (const action of ACTIONS) client.keys.forget(action.id)
	}
}

/** The legend: each action with its keys as the player's keyboard shows them, drawn again when a binding changes */
export function keysLegend(client: GameClientApi): HudWidgetDef {
	return {
		id: 'gui.keys',
		place: 'left',
		mount(element) {
			const panel = document.createElement('div')
			panel.style.cssText =
				'pointer-events:auto;width:270px;padding:12px 14px;border-radius:8px;background:rgba(12,14,20,.88);border:1px solid #3c4252;color:#e8e2d0;font:13px/1.35 system-ui,sans-serif'
			element.append(panel)
			const draw = () => {
				panel.innerHTML = '<div style="font:600 15px system-ui;color:#f2d58a;margin-bottom:8px">Your keys</div>'
				for (const action of ACTIONS) {
					const row = document.createElement('div')
					row.style.cssText = 'display:flex;gap:10px;align-items:center;margin:6px 0'
					const key = document.createElement('kbd')
					key.textContent = client.keys.keys(action.id).join(' / ') || '—'
					key.style.cssText =
						'min-width:28px;text-align:center;padding:4px 7px;border-radius:5px;background:linear-gradient(#3a3f4c,#1d2028);border:1px solid #5a6070;box-shadow:0 2px 0 #0a0b0e;font:700 13px system-ui;color:#ffe9a8'
					const words = document.createElement('span')
					words.textContent = action.label
					row.append(key, words)
					panel.append(row)
				}
				const note = document.createElement('div')
				note.style.cssText = 'margin-top:8px;color:#8a8f9c;font-size:11px'
				note.textContent = 'Rebind them on the Keys screen of the menu (F10), or with the buttons on the card'
				panel.append(note)
			}
			draw()
			const stop = client.keys.onChange(draw)
			return () => {
				stop()
				panel.remove()
			}
		}
	}
}
