/**
 * The interface examples on the client's side: their controls, and what each puts up as it is opened (`ready`) and
 * takes down as it is left. Each interface is a file of its own beside this one: a HUD part in Solid
 * (`solidPart.ts`) and one in plain HTML (`htmlPart.ts`), the HUD's own parts rearranged (`layout.ts`), plates over
 * units (`plates.ts`), a minimap (`minimap.ts`), a radial menu (`radial.ts`), a whole interface of the game's own
 * (`ownInterface.ts`) and keys (`keys.ts`)
 */
import type { GameClientApi } from '@v12-engine/client'
import { button, type CategoryLooks, select, slider, toggle } from '../../shell/look'
import { aim } from '../cinematics/looks'
import { rosterPart } from './htmlPart'
import { charge, resetCamp } from './index'
import { ACTIONS, defineKeys, keysLegend } from './keys'
import { hideAll, PARTS, restoreHud, THEMES } from './layout'
import { minimapLayer, ownMinimap } from './minimap'
import { ownInterface } from './ownInterface'
import { DESIGNS, restorePlates, setDesign } from './plates'
import { closeRadial, radialRightClick } from './radial'
import { armyPart } from './solidPart'

/** The camp from the south, both sides in the picture */
const overTheCamp = (client: GameClientApi, distance = 30) => aim(client, { x: 24, z: 23 }, distance)

/** The two buttons every camp has: the battle, and the camp laid out again */
const battle = [
	button(
		'Charge',
		(client) => client.session.send(charge.make({})),
		'Sends both camps at each other: watch the interface follow the fight, health falling and units dying.'
	),
	button(
		'Lay it out again',
		(client) => client.session.send(resetCamp.make({})),
		'Puts both camps back as they started, everyone whole, for another charge.'
	)
]

/** What the minimap example has up now: the game's own minimap, or a layer on the client's */
const minimapNow: { off?: () => void } = {}

/** The interface of the game's own while it is up: what takes it down */
const own: { off?: () => void } = {}

export const category: CategoryLooks = {
	looks: {
		'gui-solid': {
			controls: battle,
			ready: (client) => {
				overTheCamp(client)
				return client.hud.widgets.add(armyPart(client))
			}
		},
		'gui-html': {
			controls: battle,
			ready: (client) => {
				overTheCamp(client)
				return client.hud.widgets.add(rosterPart(client))
			}
		},
		'gui-hud-layout': {
			controls: [
				select(
					'Console',
					['centered', 'corners'],
					'centered',
					(client, layout) => client.hud.setConsole(layout as 'centered' | 'corners'),
					'How the bottom console is laid out: one centred bar, or the minimap and the card apart in the corners.'
				),
				select(
					'Theme',
					THEMES,
					'classic',
					(client, theme) => client.theme.set(theme),
					'The HUD’s theme: its colours, the metal of its frames and its typefaces change at once.'
				),
				slider(
					'Size',
					{ min: 0.7, max: 1.3, step: 0.05, value: 1 },
					(client, size) => client.hud.setScale(size),
					'How big the whole HUD is drawn, from 70% to 130%.'
				),
				slider(
					'Minimap size',
					{ min: 150, max: 320, step: 10, value: 212 },
					(client, size) => client.hud.setMinimap({ size }),
					'How big the minimap is, in pixels: the console makes room for it.'
				),
				...PARTS.map(([id, words]) =>
					toggle(
						words,
						true,
						(client, on) => client.hud.hide(id, !on),
						`Shows or hides this one part of the HUD, the ${words.toLowerCase()}: the rest stays where it is.`
					)
				),
				button('Title: “The Camp”', (client) => client.hud.setTitle('The Camp'), 'Sets the title the top bar shows to “The Camp”.'),
				toggle(
					'Hide the whole HUD',
					false,
					(client, on) => hideAll(client, on),
					'Hides the whole HUD at once, for a clean picture (client.hideHud); off, it comes back as it was.'
				),
				button('Put it all back', (client) => restoreHud(client), 'Undoes every change above: the HUD as the game’s view says it.')
			],
			ready: (client) => {
				overTheCamp(client)
				// the knight selected: the selection's panel has him to show
				const hero = client.session.snapshot().entities.find((each) => each.name === 'hero')
				if (hero) client.controller.select([hero.id])
				return () => restoreHud(client)
			}
		},
		'gui-plates': {
			controls: [
				select(
					'Design',
					Object.keys(DESIGNS),
					'Hero card',
					(client, design) => setDesign(client, design),
					'What the plate over each unit shows: a thin bar only while hurt, a name over a bar, a hero’s card… Charge to see the bars fall.'
				),
				select(
					'Drawn as',
					['canvas', 'dom'],
					'canvas',
					(client, render) => (client.unitHud.look.render = render as 'canvas' | 'dom'),
					'What draws the plates: one canvas over the picture, or an HTML element each. They look the same; what it costs differs.'
				),
				toggle(
					'Bars over everyone',
					false,
					(client, on) => (client.showAllBars = on),
					'Shows the plates over every unit, not only the selected, hovered or hurt, as holding Alt does: plain to see with the Bars when hurt design, which shows none till then.'
				),
				...battle
			],
			ready: (client) => {
				overTheCamp(client, 24)
				setDesign(client, 'Hero card')
				return () => restorePlates(client)
			}
		},
		'gui-minimap': {
			controls: [
				select(
					'Minimap',
					['ours', 'the client’s with a layer', 'the client’s'],
					'ours',
					(client, which) => {
						minimapNow.off?.()
						minimapNow.off = which === 'ours' ? ownMinimap(client) : which === 'the client’s' ? undefined : minimapLayer(client)
					},
					'Which minimap shows, bottom left: one the game draws itself, the client’s with the camps and a ring round the knight drawn on it, or the client’s as it is.'
				),
				...battle
			],
			ready: (client) => {
				overTheCamp(client)
				minimapNow.off = ownMinimap(client)
				return () => {
					minimapNow.off?.()
					minimapNow.off = undefined
				}
			}
		},
		'gui-radial': {
			view: (view) => ({ ...view, input: { ...view.input, onRightClick: radialRightClick } }),
			controls: [
				button(
					'Select your army',
					(client) =>
						client.controller.select(
							client.session
								.snapshot()
								.entities.filter((each) => each.owner === client.session.playerId)
								.map((each) => each.id)
						),
					'Selects all your units: then right-click the ground to open the radial menu of orders round the pointer.'
				),
				...battle
			],
			ready: (client) => {
				overTheCamp(client)
				client.controller.select(
					client.session
						.snapshot()
						.entities.filter((each) => each.owner === client.session.playerId)
						.map((each) => each.id)
				)
				return () => closeRadial()
			}
		},
		'gui-own-interface': {
			controls: [
				toggle(
					'Ours in place of the HUD',
					true,
					(client, on) => {
						own.off?.()
						own.off = on ? ownInterface(client) : undefined
					},
					'Whether the game’s own interface replaces the client’s HUD: off, the client’s HUD is back.'
				),
				...battle
			],
			ready: (client) => {
				overTheCamp(client)
				own.off = ownInterface(client)
				return () => {
					own.off?.()
					own.off = undefined
				}
			}
		},
		'gui-keys': {
			controls: [
				...ACTIONS.map((action) =>
					button(
						action.label,
						(client) => client.keys.press(action.id),
						`Runs this action as pressing its key does (${action.default[0].slice(3)} at first): the legend lists each with its key.`
					)
				),
				button(
					'Put Gather on G',
					(client) => client.keys.bind('gui.gather', ['KeyG']),
					'Moves the Gather action from R to G, in code (client.keys.bind): the legend changes, and G now gathers.'
				),
				button(
					'Keys back',
					(client) => ACTIONS.forEach((action) => client.keys.reset(action.id)),
					'Puts every action back on its first key: the legend follows.'
				)
			],
			ready: (client) => {
				overTheCamp(client)
				const forget = defineKeys(client)
				const legend = client.hud.widgets.add(keysLegend(client))
				return () => {
					legend()
					forget()
				}
			}
		}
	}
}
