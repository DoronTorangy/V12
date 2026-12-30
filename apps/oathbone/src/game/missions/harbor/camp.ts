/** Fusewick and his camp: he fights for it until it hurts, and is gone on a rocket, delighted. It is broken once its hall and its store are */
import { type Entity, entityDied, heroOf, type Mission, type World } from '@v12-engine/engine'
import { season } from 'folk'
import { ENEMY, PLAYER, RIVAL } from '../../../ids'
import { away, byDifficulty, placeOf } from '../../lib/index'
import { hasHall } from './aside'

const HIM = 'harbor-fusewick'

/** How many of theirs are at work: the camps are there from the first minute, and a whole evening's growth would be more than a town can break */
const HANDS = { easy: { gold: 1, lumber: 1 }, normal: { gold: 2, lumber: 1 }, hard: { gold: 4, lumber: 2 } }

/** The ways up to the two bases, and how near them neither builds: a camp shut in by its own houses could not be broken */
const WAYS_IN = ['northRoad', 'bayRoad', 'beach']
const KEPT_FREE = 5

/** The odds nobody has: a base that wants them stays at home */
const NEVER = { strikeAt: 2 }

/** The bases are played by the computer, in the given temper */
function seat(world: World, temper: { strikeAt?: number }, players = [ENEMY, RIVAL]): void {
	for (const player of players)
		world.computers.seat(player, {
			settings: {
				heroes: { most: 0 },
				economy: { workersPer: byDifficulty(world, HANDS) },
				folk: { patience: byDifficulty(world, { easy: 4, normal: 2.6, hard: 1.7 }), ...temper }
			},
			enemyBases: [placeOf(world, 'home')]
		})
}

export function theCamp(mission: Mission) {
	const quests = {
		camp: mission.objective({ id: 'camp', text: 'quest.harbor.camp', detail: 'quest.harbor.camp.detail' }),
		fuse: mission.objective({ id: 'fuse', text: 'quest.harbor.fuse', required: false })
	}
	const isHim = (world: World, one: Entity) => one.def.id === 'fusewick' && world.nameOf(one) === HIM
	const isOpen = (world: World) => world.objectives.of(PLAYER).some(({ id, status }) => id === quests.fuse.id && status === 'open')

	mission.before('beforeDeath', (world, death) => {
		const him = death.entity
		if (!death.fromDamage || !isHim(world, him)) return
		death.cancel()
		him.health = 1
		world.fx('rockethop', { at: { x: him.pos.x, z: him.pos.z } })
		world.setHidden(him, true)
		world.dialog.say(PLAYER, { speaker: 'fusewick', text: 'harbor.fusewick.gone', seconds: 4 })
	})
	mission.on(entityDied, (world, { entity }) => {
		if (entity.def.id === 'powderstore' && isOpen(world)) world.objectives.complete(PLAYER, quests.fuse.id)
	})
	// the heroes of this mission are those who came: no altar calls another, on either side
	mission.before('available', (world, asked) => {
		if (asked.kind === 'unit' && world.named('great-lamp') && world.registry.unit(asked.id).hero && !['tidesworn', 'whalebane'].includes(asked.id))
			asked.available = false
	})

	mission.before('canPlace', (world, asked) => {
		const { site, player } = asked
		if ((player !== ENEMY && player !== RIVAL) || !world.named('great-lamp')) return
		const free = KEPT_FREE + Math.max(site.hw, site.hd)
		if (WAYS_IN.some((way) => away(world.map.path(way).nearest(site).at, site) < free)) asked.cancel()
	})

	return {
		quests,
		begin(world: World): void {
			const him = world.spawn('fusewick', RIVAL, { ...placeOf(world, 'camp'), z: placeOf(world, 'camp').z - 5 }, { name: HIM })
			if (heroOf(him)) season(world, him, byDifficulty(world, { easy: 3, normal: 4, hard: 6 }))
			// the evening's attacks are enough to hold: only on hard do the bases strike for themselves beside them
			seat(world, byDifficulty<{ strikeAt?: number }>(world, { easy: NEVER, normal: NEVER, hard: {} }))
		},
		/** The camp is what is left to do, and from now on it comes to the harbour as well */
		offer(world: World): void {
			// (the upper kilns, which nobody has to take, come by themselves on hard alone)
			seat(world, {}, byDifficulty(world, { normal: [RIVAL], hard: [ENEMY, RIVAL] }))
			world.objectives.add(PLAYER, quests.camp)
			if (world.named('store')?.alive) world.objectives.add(PLAYER, quests.fuse)
		},
		isBroken: (world: World): boolean => !world.named('store')?.alive && !hasHall(world, RIVAL),
		close(world: World): void {
			if (isOpen(world)) world.objectives.fail(PLAYER, quests.fuse.id)
			world.objectives.complete(PLAYER, quests.camp.id)
		}
	}
}
