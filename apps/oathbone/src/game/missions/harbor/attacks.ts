/**
 * The three attacks of the evening, each asking for another answer: a rush down the road, siege with flyers over the bay, and both ways at
 * once with powder on the water. Each is told by a sound (`look/voices.ts`) and a sight before it comes
 */
import { type Mission, ping, type World } from '@v12-engine/engine'
import { PLAYER } from '../../../ids'
import { away, type Band, placeOf, sendWave } from '../../lib/index'
import { RAID } from './places'
import type { Rafts } from './rafts'

type Attack = 'road' | 'sky' | 'sea'

interface Plan {
	/** Who comes by which path of the map */
	bands: [path: string, units: Band][]
	/** Who sees it first, and where there is something to be seen */
	speaker: string
	at: string
	/** What is seen there, and seconds after the sound begins */
	sight: { fx: string; params: Record<string, number | string>; after: number }
}
const PLANS: Record<Attack, Plan> = {
	road: {
		bands: [['raidNorth', { shardrunner: 8, slagbarrel: 2 }]],
		speaker: 'warden',
		at: 'fork',
		sight: { fx: 'smoke', params: { size: 2.6, darkness: 0.1, color: '#d9bd92' }, after: 0 }
	},
	sky: {
		bands: [
			['raidNorth', { shardrunner: 5, embermaw: 2, kilnhurler: 3 }],
			['raidSky', { slagdrifter: 4 }]
		],
		speaker: 'whalebane',
		at: 'northGate',
		// the first shell comes down as its whistle ends
		sight: { fx: 'explosion', params: { size: 1.4 }, after: 1.95 }
	},
	sea: {
		bands: [
			['raidNorth', { shardrunner: 7, embermaw: 3, kilnhurler: 2, kilnback: 1 }],
			['raidBay', { slagbarrel: 5, emberwright: 2 }]
		],
		speaker: 'warden',
		at: 'rafts',
		sight: { fx: 'fire', params: { size: 1.6 }, after: 0 }
	}
}

/** Seconds the sight of them stays in the air */
const STAYS = 18

/** Seconds after which only those near the town still count, and how near that is */
const LONG = 110
const NEAR = 62

export function theAttacks(mission: Mission, rafts: Rafts) {
	const out = mission.component<{ units: number[]; bySea: boolean; since: number }>({
		id: 'attack',
		default: () => ({ units: [], bySea: false, since: 0 })
	})

	const seen = mission.timer<{ attack: Attack }>({
		id: 'sight',
		run(world, { attack }) {
			const { at, sight } = PLANS[attack]
			const { x, z } = world.map.point(at)
			const playing = world.fx(sight.fx, { at: { x, z }, params: sight.params, overFog: true })
			world.timers.after(STAYS, gone, { playing })
		}
	})
	const gone = mission.timer<{ playing: number }>({ id: 'sightGone', run: (world, { playing }) => world.stopFx(playing) })

	return {
		warn(world: World, attack: Attack): void {
			const { speaker, at, sight } = PLANS[attack]
			const point = world.map.point(at)
			world.dialog.say(PLAYER, { speaker, text: `harbor.warn.${attack}`, seconds: 4 })
			ping(world, PLAYER, point)
			world.reveal(world.player(PLAYER).team, point, 12, 25)
			world.timers.after(sight.after || 0.05, seen, { attack })
		},
		send(world: World, attack: Attack): void {
			const units = PLANS[attack].bands.flatMap(([path, band]) => sendWave(world, { player: RAID, path, then: 'great-lamp' }, band))
			world.setState(out, { units, bySea: attack === 'sea', since: world.tick })
			if (attack === 'sea') rafts.put(world)
		},
		/** Whether the last of them has fallen: after a while one who got lost on the way does not keep the town awake */
		beaten(world: World): boolean {
			const { units, bySea, since } = world.state(out)
			if (bySea && rafts.coming(world)) return false
			const late = world.tick - since > LONG * world.tickRate
			const town = placeOf(world, 'market')
			return ![...units, ...(bySea ? rafts.ashore(world) : [])].some((id) => {
				const one = world.get(id)
				return !!one?.alive && (!late || away(one.pos, town) < NEAR)
			})
		}
	}
}
