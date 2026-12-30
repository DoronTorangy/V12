/**
 * Vesh Silkreaver. She is heard as the first cocoon opens, seen over the water as the second does (a film), and after the third she goes through the wood
 * herself: a red light goes with her that shows who is faded, and every alarm calls her. She is not to be beaten there: hurt enough she is gone
 * on her thread, and comes again. Only at the moon-lamp she stays to the end
 */
import { type Mission, type World } from '@v12-engine/engine'
import { season } from 'folk'
import { ENEMY, PLAYER } from '../../../ids'
import { alarmed, away, byDifficulty, keepWatch, lure, noticed, order, placeOf, standDown } from '../../lib/index'
import { mine, sylieOf } from './places'

type Phase = 'away' | 'hunts' | 'hurt' | 'last' | 'beaten'

const LIGHT = { range: 6 }
/** Under this part of her health she leaves, and for how many seconds */
const LEAVES = { easy: 0.75, normal: 0.66, hard: 0.6 }
const BACK = { easy: 80, normal: 60, hard: 45 }
const LEVEL = { easy: 4, normal: 5, hard: 6 }
/** This near to somebody of the player's, who does not see her, she is heard */
const HEARD = 19

export function theHunter(mission: Mission) {
	const hunter = mission.component<{ phase: Phase; near?: boolean }>({ id: 'vesh', default: () => ({ phase: 'away' }) })
	const phase = (world: World) => world.state(hunter).phase
	const turn = (world: World, to: Phase) => world.setState(hunter, { phase: to })
	const say = (world: World, text: string, seconds = 2.5) => world.dialog.say(PLAYER, { speaker: 'silkreaver', text, seconds })

	const comes = (world: World, at: { x: number; z: number }) => {
		const known = world.named('vesh')
		if (known?.alive) {
			world.setHidden(known, false, at)
			known.health = known.maxHealth
			return known
		}
		const vesh = world.spawn('silkreaver', { at, owner: ENEMY, name: 'vesh' })
		season(world, vesh, byDifficulty(world, LEVEL))
		for (const ability of vesh.abilities) ability.autocast = true
		return vesh
	}
	/** The end of her way through the wood that is further from the player */
	const farEnd = (world: World) => {
		const path = world.map.path('hunt')
		const [first, last] = [path.at(0), path.at(1)]
		const { pos } = sylieOf(world) ?? { pos: first }
		return away(first, pos) > away(last, pos) ? first : last
	}
	const hunts = (world: World) => {
		turn(world, 'hunts')
		const vesh = comes(world, farEnd(world))
		keepWatch(world, [vesh], { group: 'vesh', sight: LIGHT, shows: true, rounds: 'hunt', notices: 1.2, calms: 8 })
	}

	const back = mission.timer({
		id: 'veshBack',
		run(world) {
			if (phase(world) === 'hurt') hunts(world)
		}
	})
	/** On her thread, up and away */
	const leaves = (world: World) => {
		const vesh = world.named('vesh')
		if (!vesh) return
		world.fx('cocoon-tears', { at: { x: vesh.pos.x, z: vesh.pos.z } })
		standDown(world, [vesh])
		vesh.health = vesh.maxHealth
		world.setHidden(vesh, true)
	}

	const looks = mission.timer({
		id: 'veshLooks',
		run(world) {
			const vesh = world.named('vesh')
			if (phase(world) !== 'hunts' || !vesh?.alive) return
			if (vesh.health < vesh.maxHealth * byDifficulty(world, LEAVES)) {
				say(world, 'mothwood.vesh.leaves')
				leaves(world)
				turn(world, 'hurt')
				world.timers.after(byDifficulty(world, BACK), back)
				return
			}
			const near = mine(world).some((one) => away(one.pos, vesh.pos) < HEARD)
			if (near && !world.state(hunter).near) world.hint(PLAYER, 'mothwood.hint.near', { seconds: 4 })
			if (near !== !!world.state(hunter).near) world.setState(hunter, { phase: 'hunts', near })
		}
	})
	mission.before('beforeDeath', (world, death) => {
		if (world.nameOf(death.entity) !== 'vesh' || phase(world) === 'beaten' || !death.fromDamage) return
		death.cancel()
		death.entity.health = 1
		if (phase(world) !== 'last') return
		say(world, 'mothwood.vesh.beaten', 3)
		leaves(world)
		turn(world, 'beaten')
	})
	mission.on(noticed, (world, { group, who }) => {
		const [vesh, one] = [world.named('vesh'), world.get(who)]
		if (group === 'vesh') say(world, 'mothwood.vesh.found', 2)
		// (the gate has guards enough: she does not come to their aid there)
		else if (phase(world) === 'hunts' && group !== 'gate' && vesh?.alive && one && !alarmed(world, 'vesh')) lure(world, [vesh], one.pos)
	})

	return {
		phase,
		hunts(world: World): void {
			hunts(world)
			world.timers.every(0.5, looks, { data: undefined })
		},
		/** She has lost them: gone until the moon-lamp */
		away(world: World): void {
			if (phase(world) === 'hunts') leaves(world)
			turn(world, 'away')
		},
		/** To the moon-lamp, to stay */
		last(world: World, from: string, to: string): void {
			turn(world, 'last')
			const vesh = comes(world, world.map.point(from))
			order(world, [vesh], { type: 'attackMove', point: placeOf(world, to) })
			say(world, 'mothwood.vesh.last', 3)
		}
	}
}
export type TheHunter = ReturnType<typeof theHunter>
