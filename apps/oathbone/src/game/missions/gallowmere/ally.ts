/**
 * The Dreadmarrow, who fight beside the player and are nobody's to command. They wait until somebody has begun, break in at the west, and go from
 * tower to tower: first those of the west, then whatever still stands. They take no prisoners, whoever falls near them gets up on their side
 * (`folk`'s own rule), and the land they stand on dies. Skarneth walks among them, and does not stay down
 */
import { type Entity, type Mission, talk, type Vec2, type World } from '@v12-engine/engine'
import { unburiedRose } from 'folk'
import { ALLY, ENEMY, PLAYER } from '../../../ids'
import { away, type Band, byDifficulty, order, reinforce, wither } from '../../lib/index'
import { CHAPEL, DREAD_CAMP, GREAT_GATE, INNER_Z, says, SQUARE, TOWERS, WEAK } from './places'
import type { People } from './people'
import type { Stone } from './stone'

/** Who stands in their camp as the siege begins, and who follows, one band after another */
const FIRST: Band = { fleshhook: 9, spitejaw: 6, goreram: 3, bonewright: 1 }
const MORE: readonly Band[] = [
	{ fleshhook: 5, spitejaw: 3 },
	{ fleshhook: 4, spitejaw: 3, goreram: 1 },
	{ fleshhook: 5, bonewright: 1, liarmouth: 1 },
	{ fleshhook: 4, spitejaw: 4, dreadhulk: 1 }
]
/** Seconds between two bands, and how many of them there are at most, the risen not counted */
const EVERY = { easy: 46, normal: 54, hard: 60 }
const MOST = 26
/** They begin when the player has broken in, or after so many seconds */
const PATIENCE = { easy: 150, normal: 130, hard: 110 }
/** Seconds from one tower they have taken until they turn to the next: the player may be faster */
const RESTS = { easy: 90, normal: 75, hard: 60 }

/** Whose rising the player is told of: their own */
const OURS = new Set(['shardrunner', 'slagbarrel', 'emberwright', 'embermaw', 'glazewarden', 'pyrecantor'])

export function theAlly(mission: Mission, stone: Stone, people: People) {
	const since = mission.component<number>({ id: 'allySince', default: () => 0 })
	const sent = mission.component<number>({ id: 'allySent', default: () => 0 })
	/** Until when they stand over what they have taken */
	const rests = mission.component<number>({ id: 'allyRests', default: () => 0 })
	const orrin = mission.component<boolean>({ id: 'orrin', default: () => false })

	const theirs = (world: World) => world.find({ owner: ALLY }).filter((one) => one.alive && one.isUnit)
	const skarneth = (world: World) => world.named('skarneth')

	/** What they are after now: a part of the fortress, or a place */
	function goal(world: World): { part?: Entity; at: Vec2 } {
		if (!stone.isDown(world, 'stone-west')) return { part: stone.part(world, 'stone-west'), at: { x: WEAK.west.x, z: WEAK.west.z - 5 } }
		for (const k of [0, 2, 3, 1]) {
			const part = stone.part(world, `stone-tower-${k + 1}`)
			if (part?.alive) return { part, at: { x: TOWERS[k].x, z: TOWERS[k].z - 5 } }
		}
		if (!stone.isDown(world, 'stone-great-gate'))
			return { part: stone.part(world, 'stone-great-gate'), at: { x: GREAT_GATE.x - 5, z: GREAT_GATE.z - 7 } }
		return { at: { x: SQUARE.x, z: SQUARE.z } }
	}

	const lead = mission.timer({
		id: 'allyLead',
		run(world) {
			const begun = stone.breached(world) || world.time - world.state(since) > byDifficulty(world, PATIENCE)
			if (!begun || world.time < world.state(rests)) return
			const { part, at } = goal(world)
			const band = theirs(world).filter((one) => !people.hunting(world, one))
			const near = (one: Entity) => away(one.pos, at) < 15
			// (who has somebody to fight fights on: they are only told where to go once they have nobody)
			const busy = (one: Entity) => world.query({ near: one, radius: 8, owner: ENEMY, kinds: ['unit'], limit: 1 }).length > 0
			const free = band.filter((one) => !busy(one))
			order(
				world,
				free.filter((one) => !near(one)),
				{ type: 'attackMove', point: at }
			)
			if (part?.alive) order(world, free.filter(near), { type: 'attack', target: part.id })
		}
	})

	const comes = mission.timer({
		id: 'allyComes',
		run(world) {
			const nth = world.state(sent)
			const living = theirs(world).filter((one) => !one.def.tags?.includes('unburied')).length
			if (living < MOST) {
				world.setState(sent, nth + 1)
				reinforce(world, { player: ALLY, units: MORE[nth % MORE.length], at: DREAD_CAMP, facing: 0, exact: true })
			}
			world.timers.after(byDifficulty(world, EVERY), comes, {})
		}
	})

	/** The first of the player's own who gets up on the other side of the road */
	const thatWasOrrin = mission.sequence({
		id: 'orrinTalk',
		steps: talk<undefined>(PLAYER, [
			says('glazemother', 'gallowmere.orrin.oma', 3.6),
			says('skarneth', 'gallowmere.orrin.skarneth', 4),
			says('cinderhart', 'gallowmere.orrin.ashka', 2.4)
		])
	})
	mission.on(unburiedRose, (world, { entity, owner }) => {
		const risen = world.get(entity)
		if (owner !== ALLY || world.state(orrin) || !risen || !OURS.has(risen.def.id)) return
		world.setState(orrin, true)
		world.setName(risen, 'orrin')
		world.sequences.start(thatWasOrrin)
	})

	// he does not stay down: he looks at what has been done to him, and goes on
	mission.before('beforeDeath', (_, dying) => {
		const { entity } = dying
		if (entity.owner !== ALLY || entity.def.id !== 'skarneth') return
		dying.cancel()
		entity.health = entity.maxHealth * 0.5
	})

	return {
		goal,
		took(world: World, tower: number): void {
			world.setState(rests, world.time + byDifficulty(world, RESTS))
			// (where they have stood nothing grows any more)
			wither(world, { id: `tower-${tower + 1}`, from: TOWERS[tower], reach: 24, speed: 0.3 })
		},
		intoWard(world: World): void {
			wither(world, { id: 'ward', from: { x: CHAPEL.x, z: INNER_Z + 10 }, reach: 40, speed: 0.35 })
		},
		settle(world: World): void {
			world.setState(since, world.time)
			reinforce(world, { player: ALLY, units: FIRST, at: { x: DREAD_CAMP.x + 2, z: DREAD_CAMP.z + 7 }, facing: 0, exact: true })
			world.spawn('skarneth', ALLY, { x: DREAD_CAMP.x + 6, z: DREAD_CAMP.z + 11 }, { facing: 0.4, name: 'skarneth' })
			// the land has died round their camp, and it goes on: over the road, to the player's own tents
			wither(world, { id: 'dread-camp', from: DREAD_CAMP, reach: 52, grown: 15, speed: 0.045 })
			world.timers.after(byDifficulty(world, EVERY), comes, {})
			world.timers.every(4, lead, {})
		},
		skarneth
	}
}
export type Ally = ReturnType<typeof theAlly>
