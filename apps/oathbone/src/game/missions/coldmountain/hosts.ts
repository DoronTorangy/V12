/**
 * The two who hold the mountain, each a computer player with a camp of its own: the Coldforge in the yards, the Mothveil in its wood. They build,
 * train and come down the mountain as a player would. No heroes of their own: those of the story are the mission's
 */
import { entityDied, type Mission, stance, type World } from '@v12-engine/engine'
import { ENEMY, PLAYER, RIVAL } from '../../../ids'
import { type Band, byDifficulty, order, reinforce } from '../../lib/index'
import { DUSK, GUARD, spot, TEAM } from './places'

/** Seconds before they think of anything but their own camps */
const QUIET = { easy: 240, normal: 130, hard: 60 }

/** What each has under arms as the player comes: nobody climbs past an empty camp */
const STANDING: { owner: number; at: string; units: Band }[] = [
	{ owner: ENEMY, at: 'cinderyard', units: { shardrunner: 4, slagbarrel: 3, glazewarden: 1, emberwright: 1 } },
	{ owner: RIVAL, at: 'mothcamp', units: { gloomstitch: 5, duskneedle: 3, sporelobber: 1, lampkeeper: 1 } }
]

/** A blow of both at once, in the middle of the climb: the mothers of the mountain send all they have */
const SORTIE: { from: string; owner: number; units: Band }[] = [
	{ from: 'court', owner: ENEMY, units: { shardrunner: 5, slagbarrel: 4, kilnback: 1, emberwright: 1 } },
	{ from: 'lakehead', owner: RIVAL, units: { gloomstitch: 5, duskneedle: 4, sporelobber: 1, hushweaver: 1 } }
]
const HALLS = { ashhall: 1, ironhearth: 1, blackfurnace: 1, silkhollow: 1, duskcourt: 1, palepalace: 1 } as Record<string, number>

export function theHosts(mission: Mission) {
	const quest = mission.objective({ id: 'halls', text: 'quest.coldmountain.halls', detail: 'quest.coldmountain.halls.detail', required: false })
	const fallen = mission.component<number[]>({ id: 'halls', default: () => [] })

	const wakes = mission.timer({
		id: 'wakes',
		run(world) {
			for (const player of [ENEMY, RIVAL]) world.computers.resume(player)
		}
	})
	const sortie = mission.timer({
		id: 'sortie',
		run(world) {
			if (world.areEnemies(PLAYER, ENEMY))
				for (const { from, owner, units } of SORTIE)
					if (!isFallen(world, owner)) reinforce(world, { player: owner, units, at: from, to: 'beforeCamp' })
			world.message(PLAYER, 'coldmountain.sortie')
		}
	})
	const isFallen = (world: World, owner: number) => world.state(fallen).includes(owner)

	mission.on(entityDied, (world, { entity }) => {
		const { owner, def } = entity
		if ((owner !== ENEMY && owner !== RIVAL) || !HALLS[def.id] || isFallen(world, owner)) return
		if (world.find({ owner }).some((one) => one.alive && one !== entity && HALLS[one.def.id])) return
		const now = [...world.state(fallen), owner]
		world.setState(fallen, now)
		if (!world.objectives.has(PLAYER, quest.id)) return
		world.objectives.progress(PLAYER, quest.id, now.length)
		world.dialog.say(PLAYER, {
			speaker: owner === ENEMY ? 'tidesworn' : 'palewing',
			text: owner === ENEMY ? 'coldmountain.halls.kiln' : 'coldmountain.halls.moth',
			seconds: 3.5
		})
		if (now.length === 2) world.objectives.complete(PLAYER, quest.id)
	})

	return {
		quest,
		isFallen,
		/** Seated, and still: the opening plays over them */
		seat(world: World): void {
			for (const [player, brain] of [
				[ENEMY, 'folk.coldforge'],
				[RIVAL, 'folk.mothveil']
			] as const) {
				world.computers.seat(player, { brain, enemyBases: [spot(world, 'camp')], settings: { heroes: { most: 0 } } })
				world.computers.pause(player)
			}
			for (const { owner, at, units } of STANDING) reinforce(world, { player: owner, units, at })
			for (const owner of [GUARD, DUSK]) for (const one of world.find({ owner })) if (one.isUnit) one.set(stance, 'defensive')
		},
		wake(world: World): void {
			world.timers.after(byDifficulty(world, QUIET), wakes)
			world.timers.after(byDifficulty(world, { easy: 780, normal: 620, hard: 420 }), sortie)
		},
		give: (world: World) => world.objectives.add(PLAYER, quest, { progress: { value: 0, max: 2 } }),
		/** Ashka's word: the kilns' people stand with the player, and go for the moths' camp */
		turn(world: World): void {
			for (const owner of [ENEMY, GUARD]) world.sides.setTeam(owner, TEAM.player)
			for (const owner of [ENEMY, RIVAL]) world.computers.pause(owner)
			const host = world.find({ owner: ENEMY }).filter((one) => one.isUnit && one.def.attacks?.length && !one.def.tags?.includes('worker'))
			order(world, host, { type: 'attackMove', point: spot(world, 'mothcamp') })
			// Ashka's own stay before the kiln, and no longer wait to be struck first
			for (const one of world.find({ owner: GUARD })) if (one.isUnit) one.set(stance, 'aggressive')
		}
	}
}
export type Hosts = ReturnType<typeof theHosts>
