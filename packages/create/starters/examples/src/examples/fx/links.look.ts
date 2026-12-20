/**
 * Beams, tethers and chains, on the client's side: the link effects (`linkFx`: `ray`, `tether`, `chain`) played on one
 * unit `toward` another, which the effect asks where it is every frame, so both ends follow. A ray and a rope play
 * until stopped (`time: 0`); a link of a chain lasts its `time`. Chain lightning is links played one after another,
 * each from the last struck to the next, with a spark where it lands
 */
import type { FxHandle, GameClientApi } from '@v12-engine/client'
import { button, type ExampleLook, toggle } from '../../shell/look'
import { UNIT } from '../common/units'
import { LINK_MAGE_AT, ray } from './links'
import { aim, idsOf } from './stage'

/** The beam and the rope while they are on */
const held: { beam?: FxHandle; rope?: FxHandle } = {}
/** The leaps of a chain still to come */
let leaps: number[] = []

/** Lightning from the mage to the first dummy, and on from each to the next, 0.18 s apart */
function chainLightning(client: GameClientApi): void {
	for (const leap of leaps) window.clearTimeout(leap)
	const [mage] = idsOf(client, UNIT.mage)
	const dummies = idsOf(client, UNIT.dummy)
	if (mage === undefined) return
	const hops = [mage, ...dummies]
	leaps = hops.slice(1).map((to, i) =>
		window.setTimeout(() => {
			client.fx.play('chain', { on: hops[i], toward: to, params: { time: 0.5, width: 0.12 } })
			client.fx.play('spark-burst', { on: to, point: 'chest', params: { count: 16, color: '#bfe0ff', size: 0.6 } })
			// each struck flashes as the bolt lands
			client.renderer.kit.flash(to, [0.6, 0.8, 1], 0.2)
		}, i * 180)
	)
}

export const linksLook: ExampleLook = {
	controls: [
		toggle(
			'Beam',
			true,
			(client, on) => {
				held.beam?.stop({ mode: 'fade', fade: 0.3 })
				held.beam = undefined
				const [mage] = idsOf(client, UNIT.mage)
				const [footman] = idsOf(client, UNIT.footman)
				if (on && mage !== undefined) held.beam = client.fx.play('ray', { on: mage, toward: footman })
			},
			'A ray from the mage to the first footman, held as he walks'
		),
		toggle(
			'Tether',
			true,
			(client, on) => {
				held.rope?.stop({ mode: 'fade', fade: 0.3 })
				held.rope = undefined
				const [mage] = idsOf(client, UNIT.mage)
				const footmen = idsOf(client, UNIT.footman)
				if (on && mage !== undefined) held.rope = client.fx.play('tether', { on: mage, toward: footmen[1], params: { color: '#ff7a8a' } })
			},
			'A rope that sags as he comes near and pulls tight as he goes'
		),
		button('Chain lightning', (client) => chainLightning(client), 'Links one after another, along the dummies'),
		button(
			'A ray from the rules',
			(client) => client.session.send(ray.make({})),
			'A ray played by the rules (`world.fx`) rather than the screen: every player sees it'
		)
	],
	ready: (client) => {
		aim(client, { x: LINK_MAGE_AT.x, z: LINK_MAGE_AT.z + 4 }, 32, 0.8)
		const [mage] = idsOf(client, UNIT.mage)
		const footmen = idsOf(client, UNIT.footman)
		if (mage !== undefined) {
			held.beam = client.fx.play('ray', { on: mage, toward: footmen[0] })
			held.rope = client.fx.play('tether', { on: mage, toward: footmen[1], params: { color: '#ff7a8a' } })
		}
		return () => {
			held.beam?.stop({ mode: 'at-once' })
			held.rope?.stop({ mode: 'at-once' })
			held.beam = held.rope = undefined
			for (const leap of leaps) window.clearTimeout(leap)
		}
	}
}
