/**
 * The buttons of the preview, over the map at the left (`controls.ts` says what they do). They are buttons of the command card kept off
 * the card (`slot: -1`), pressed from here: what aims (the dummy) waits for its click as any other of the card does, and puts itself
 * away with Esc or a right-click
 */
import type { GameView, HudWidgetDef } from '@v12-engine/client'
import { kit } from '@v12-engine/client/kit'
import { allies, FIGHT, massFight, putDummy } from './controls'

/** How many the next mass fight has */
let count: number = FIGHT.first

export const messages = { 'wilds.noFoe': 'This map has only one player: add another in the editor for someone to fight' }

export const cardButtons: NonNullable<NonNullable<GameView['hud']>['cardButtons']> = () => [
	{ id: 'allies', label: 'Command everyone', slot: -1, command: allies.make({}) },
	{
		id: 'dummy',
		label: 'Enemy dummy',
		slot: -1,
		target: {
			hint: 'Click where the dummy goes (Shift-click for several)',
			onTarget: ({ client, point }) => client.session.send(putDummy.make({ at: point }))
		}
	},
	{
		id: 'fight',
		label: 'Mass fight',
		slot: -1,
		onPress({ client }) {
			client.session.send(massFight.make({ count }))
			// the view on the middle of the field, where they meet, from as far as it goes
			const { camera, session } = client
			camera.lookAt({ x: session.terrain.width / 2, z: session.terrain.depth / 2 }, { seconds: 0.5 })
			camera.easeTo({ distance: camera.farthest, pitch: camera.pose().pitch })
		}
	}
]

export const panel: HudWidgetDef = {
	id: 'wilds.controls',
	place: 'left',
	mount(element, client) {
		const press = (id: string) => () => {
			// (a button that kept the focus would take the next space for a click)
			if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
			// what else was waiting for a click is put away first: the card has no other button meanwhile
			if (!client.controller.press(`game:${id}`)) {
				client.keys.press('back')
				client.controller.press(`game:${id}`)
			}
		}
		const box = kit.panel()
		box.style.cssText = 'display: flex; flex-direction: column; gap: 8px; width: 210px; pointer-events: auto'
		const everyone = kit.button('Make everyone my ally', press('allies'), { tip: 'All five races on your side, and yours to command' })
		const dummy = kit.button('Place enemy dummy', press('dummy'), { tip: 'Then click on the map. It cannot die; right-click it to attack' })
		const fight = kit.button('Start mass fight', press('fight'), {
			variant: 'primary',
			tip: 'Clears the map, and sends two equal armies at each other: yours and the enemy’s'
		})

		const label = document.createElement('label')
		label.style.cssText = 'display: flex; flex-direction: column; gap: 4px; font-size: 13px'
		const says = document.createElement('span')
		const slider = document.createElement('input')
		Object.assign(slider, { type: 'range', min: `${FIGHT.least}`, max: `${FIGHT.most}`, step: `${FIGHT.step}`, value: `${count}` })
		slider.style.cssText = 'width: 100%; accent-color: var(--vg-accent)'
		const say = () => (says.textContent = `Units in the fight: ${count} (${count / 2} a side)`)
		slider.addEventListener('input', () => {
			count = Number(slider.value)
			say()
		})
		slider.addEventListener('change', () => slider.blur())
		say()
		label.append(says, slider)
		box.append(everyone, dummy, label, fight)
		element.append(box)

		// everyone with the player already: nothing left for the button to do
		const stop = client.ui.watch(
			() => client.ui.resources().allies?.length ?? 0,
			(with_) => {
				const others = [...client.state.players.values()].filter((player) => !player.neutral && !player.creeps).length - 2
				everyone.disabled = others <= 0 || with_ >= others
				everyone.textContent = others > 0 && with_ >= others ? 'Everyone is your ally' : 'Make everyone my ally'
			},
			{ immediate: true }
		)
		return () => {
			stop()
			box.remove()
		}
	}
}
