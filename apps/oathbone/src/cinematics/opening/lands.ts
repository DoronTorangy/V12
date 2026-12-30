/**
 * The opening's four countries, shots 2 to 5: each seen once as land, and once as its people doing the one thing that is theirs: a net
 * hauled under the lighthouse, children at a fire that burns low, a herd run through the high grass, a lamp lit in the moth wood
 * (`design/opening.md`). The places are the map's own (`scripts/maps/meeting.ts`): its shore and wreck, its four named points, its lamp posts
 */
import type { ModelDef } from '@v12-engine/client'
import type { GameMap, Vec2 } from '@v12-engine/engine'
import { looks } from 'folk/view'
import { ALLY, ENEMY, PLAYER, RIVAL } from '../../ids'
import { chance, type Film } from '../kit'
import { out, toward } from './cast'

/** The shore below the wreck, the lighthouse beyond it; the lamp post on the moth road */
const SHORE = { x: 67.5, z: 67.5 }
const LIGHTHOUSE = { x: 51, z: 72.8 }
const LAMP = { x: 73, z: 123 }
/** How small a child of the kilns is beside a grown one */
const CHILD = 0.62

export async function lands(film: Film, land: GameMap): Promise<void> {
	const { cut } = film
	const point = (name: string, otherwise: Vec2): Vec2 => land.points?.find((each) => each.name === name) ?? otherwise
	/** The kilns' fire, and where the herd passes */
	const hearth = point('kiln', out(45, 46))
	const pasture = point('grass', out(135, 46))
	const model = (type: keyof typeof looks) => looks[type].model as ModelDef
	const south = Math.PI

	// 2: the salt coast, flying in over the bay; then three of them hauling a net up the shingle
	const menders = await film.crowd(model('netmender'), [SHORE, { x: SHORE.x + 1.5, z: SHORE.z - 1 }, { x: SHORE.x - 1.3, z: SHORE.z + 1.2 }], {
		facing: south,
		owner: PLAYER
	})
	menders.forEach((each, i) => each.play(-1e6, 'Pickaxing', { loop: true, rate: 0.7 + i * 0.08, from: each.seed }).fade(9, 0, 0))
	const toLight = (toward(SHORE, LIGHTHOUSE) * 180) / Math.PI
	film.shot(3, 5.5, { ...out(225, 80), h: 3.6, distance: 14, yaw: 45, pitch: 6, lens: 40 }, { to: { ...out(225, 70), h: 3.2 }, ease: 'steady' })
	// (from the land side of them and north of the wreck, whose ribs would stand before the lens)
	film.shot(5.5, 9, { ...SHORE, h: 1.5, distance: 8.5, yaw: toLight - 26, pitch: 2, lens: 30 }, { to: { distance: 7.5 }, aperture: 4 })

	// 3: the kiln mountains, through a long lens up their road; then their children round a fire that is going out
	const round = [20, 110, 200, 290].map((degrees) => out(degrees, 1.5, hearth))
	const children = await film.crowd(model('ashraker'), round, { owner: ENEMY, scale: CHILD })
	children.forEach((each, i) => each.stand(-1e6, round[i], toward(round[i], hearth)).fade(15, 0, 0))
	children[1].play(12.9, 'Hammering', { then: 'Idle_A', blend: 0.4 })
	film.during(8.25, 15, () => {
		const fire = cut.fx('campfire', { at: hearth, scale: 1.2 })
		const low = setTimeout(() => fire?.stop(), Math.max(13.05 - film.time, 0) * 1000)
		return () => {
			clearTimeout(low)
			fire?.stop()
		}
	})
	film.at(13.2, () => cut.fx('embers', { at: hearth, scale: 0.8 }))
	film.shot(9, 11.5, { ...out(45, 72), h: 5, distance: 62, yaw: 45, pitch: -3, lens: 18 }, { to: { h: 9 } })
	film.shot(11.5, 15, { ...hearth, h: 0.9, distance: 6.2, yaw: 45, pitch: 3, lens: 30 }, { to: { distance: 5.4 }, aperture: 2.8 })

	// 4: the high grass, along its top; then the herd through it, and the two who run it
	const across = toward(out(118, 46), out(150, 46))
	const run = (from: Vec2, far: number): Vec2 => ({ x: from.x + Math.sin(across) * far, z: from.z + Math.cos(across) * far })
	const starts = [0, 1, 2, 3, 4].map((i) => ({ x: pasture.x + 13 + (i % 2) * 2.2 + chance(i) * 1.5, z: pasture.z + 14 - i * 1.9 }))
	const herd = await film.crowd(model('thunderram'), starts, { facing: across, owner: ALLY, scale: 0.8 })
	const herders = await film.crowd(model('flockhand'), [run(starts[0], -5), run(starts[4], -6.5)], { facing: across, owner: ALLY })
	for (const each of [...herd, ...herders]) {
		const from = each.place(-1e6)
		each.walk(16.88 + each.seed * 0.5, [run(from, 45)], { clip: 'Running_A', speed: 5.2 + each.seed * 0.5 })
		each.fade(21, 0, 0)
	}
	film.shot(15, 17.5, { ...out(118, 46), h: 1.3, distance: 12, yaw: 135, pitch: 0, lens: 34 }, { to: out(134, 46), ease: 'steady' })
	film.shot(17.5, 21, { on: herd[2], h: 1.3, distance: 9, yaw: 150, pitch: -1, lens: 34 }, { handheld: 0.3, to: { yaw: 128 } })

	// 5: the moth wood, in under its trees; then one of them lights the lamp on their road
	const lighter = await film.actor(model('silkspinner'), { at: { x: LAMP.x + 4.5, z: LAMP.z - 2.2 }, owner: RIVAL })
	const reaches = lighter.walk(22.12, [{ x: LAMP.x + 0.9, z: LAMP.z - 0.5 }], { speed: 1.5 })
	lighter
		.face(reaches, LAMP, 0.3)
		.play(reaches + 0.2, 'Hammering', { then: 'Idle_A', blend: 0.3 })
		.fade(27, 0, 0)
	film.during(reaches + 0.9, 33, () => {
		const lit = cut.fx('glow', { at: LAMP, offset: [0, 3, 0], scale: 1.3 })
		return () => lit?.stop()
	})
	film.shot(21, 23.5, { ...out(316, 38), h: 1.6, distance: 10, yaw: 316, pitch: 3, lens: 36 }, { to: out(316, 46), ease: 'steady' })
	film.shot(23.5, 27, { ...LAMP, h: 2.2, distance: 7, yaw: 300, pitch: -2, lens: 30 }, { to: { distance: 6 }, aperture: 2.8 })
}
