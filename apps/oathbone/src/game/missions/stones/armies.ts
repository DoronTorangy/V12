/**
 * The three armies, each at war with the other two as well: small bands while the stones are being taken, one after another until midday,
 * and in the last minute all of them at once into the middle. Whoever falls stays lying where they fell
 */
import { applyBuff, entityDied, type Mission, type World } from '@v12-engine/engine'
import { PLAYER } from '../../../ids'
import { type Band, byDifficulty, order, reinforce, sendWave } from '../../lib/index'
import { ARMIES, BANK, BRINE, calls, FORGE, HUB, MOTH, POSTS, STONES } from './places'
import { BEARER, gone, lose } from './types'

type Army = (typeof ARMIES)[number]
const WAY: Record<Army, string> = { [BRINE]: 'brine-way', [FORGE]: 'forge-way', [MOTH]: 'moth-way' }

type Wave = readonly [after: number, army: Army, units: Band]

/** While the stones are being taken: seconds after the first is, and who */
const PROBES: readonly Wave[] = [
	[40, BRINE, { shoalguard: 2, barbcaster: 1 }],
	[95, FORGE, { shardrunner: 3 }],
	[150, BRINE, { shoalguard: 3, barbcaster: 2 }],
	[205, FORGE, { shardrunner: 3, slagbarrel: 2 }]
]
/** From the fifth stone to midday, in seconds from then */
const WAVES: readonly Wave[] = [
	[6, FORGE, { shardrunner: 4, slagbarrel: 2 }],
	[24, BRINE, { shoalguard: 4, barbcaster: 3 }],
	[52, MOTH, { gloomstitch: 4, duskneedle: 2 }],
	[74, FORGE, { shardrunner: 4, slagbarrel: 2, embermaw: 1 }],
	[96, BRINE, { shoalguard: 4, reefpiker: 2, barbcaster: 2, pearlseer: 1 }],
	[118, MOTH, { gloomstitch: 5, duskneedle: 3, veildancer: 1 }],
	[146, FORGE, { shardrunner: 5, slagbarrel: 3, emberwright: 1 }],
	[166, BRINE, { shoalguard: 5, reefpiker: 2, barbcaster: 3 }],
	// everything they have, for the hour everybody has been told: they are at the hub as it strikes
	[206, MOTH, { gloomstitch: 7, duskneedle: 4, veildancer: 2 }],
	[208, FORGE, { shardrunner: 8, slagbarrel: 4, embermaw: 2 }],
	[210, BRINE, { shoalguard: 7, reefpiker: 4, barbcaster: 4 }]
]
/** How many of each of those before the last come, against somebody who has learnt this or has not */
const SHARE = { easy: 0.45, normal: 0.6, hard: 0.8 }
const LAST = 200
/** Whoever is on the field at once of one army: more wait at its post */
const MOST = 26

export function theArmies(mission: Mission) {
	const bearer = mission.component<number>({ id: 'bearer', default: () => 0 })
	/** It is midday: nobody sends anybody any more */
	const ended = mission.component<boolean>({ id: 'sentAll', default: () => false })
	const quest = mission.objective({ id: 'bearer', text: 'quest.stones.bearer', detail: 'quest.stones.bearer.detail', required: false })

	const flagStands = (world: World) => !!world.get(world.state(bearer))?.alive
	const living = (world: World, army: Army) => world.find({ owner: army }).filter((one) => one.alive && one.isUnit && one.def.id !== 'tidesworn')

	const comes = mission.timer<{ army: Army; units: Band }>({
		id: 'comes',
		run(world, { army, units }) {
			if (world.state(ended) || living(world, army).length > MOST) return
			const ids = sendWave(world, { player: army, path: WAY[army], then: HUB }, units)
			if (army === BRINE && flagStands(world)) for (const id of ids) applyBuff(world, world.get(id)!, 'under-the-flag')
		}
	})
	/** `noon`: how many seconds later than on normal midday comes, and with it the last of them */
	const send = (world: World, plan: readonly Wave[], noon = 0) => {
		const share = byDifficulty(world, SHARE)
		for (const [after, army, all] of plan) {
			const some = Object.fromEntries(Object.entries(all).map(([type, count]) => [type, Math.max(1, Math.round(count * share))]))
			world.timers.after(after < LAST ? after : after + noon, comes, { army, units: after < LAST ? some : all })
		}
	}

	mission.on(entityDied, (world, { entity }) => {
		if (entity.id !== world.state(bearer)) return
		for (const one of living(world, BRINE)) lose(world, one, 'under-the-flag')
		if (world.objectives.has(PLAYER, quest.id) && world.objectives.get(PLAYER, quest.id).status === 'open')
			world.objectives.complete(PLAYER, quest.id)
	})

	return {
		quest,
		/** The king on his bank, and his flag on the road */
		settle(world: World): void {
			const orsen = world.spawn('tidesworn', BRINE, BANK, { facing: Math.PI / 2, name: 'orsen' })
			applyBuff(world, orsen, 'lies-wounded')
			const flag = world.spawn(BEARER, BRINE, { x: POSTS[BRINE].x + 16, z: POSTS[BRINE].z }, { facing: Math.PI / 2 })
			world.setState(bearer, flag.id)
			reinforce(world, {
				player: BRINE,
				units: { shoalguard: 3, barbcaster: 2 },
				at: { x: POSTS[BRINE].x + 13, z: POSTS[BRINE].z },
				facing: Math.PI / 2
			})
			for (const one of living(world, BRINE)) applyBuff(world, one, 'under-the-flag')
		},
		probe: (world: World) => send(world, PROBES),
		begin: (world: World, hold: number) => send(world, WAVES, hold - 240),
		askBearer(world: World): void {
			if (!flagStands(world)) return
			world.objectives.add(PLAYER, quest)
			calls(world, 'tidesworn', 'stones.orsen.saddles', 5)
		},
		/** What comes over the river's ford for Kell: more than he can hold */
		againstKell(world: World): void {
			const band = reinforce(world, { player: MOTH, units: { gloomstitch: 5, duskneedle: 3, veildancer: 1 }, at: POSTS[MOTH], facing: -Math.PI / 2 })
			order(world, band, { type: 'attackMove', point: STONES.river })
		},
		living,
		over(world: World): void {
			world.setState(ended, true)
			gone(world, world.named('orsen'))
			if (world.objectives.has(PLAYER, quest.id) && world.objectives.get(PLAYER, quest.id).status === 'open') world.objectives.fail(PLAYER, quest.id)
		}
	}
}
export type Armies = ReturnType<typeof theArmies>
