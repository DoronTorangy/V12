/**
 * Chapter 4, "The Black Accord": Ashka of the Coldforge has let a stranger light her furnaces, and pays for it with Gallowmere. She and Oma break
 * into Brinehold's border fortress beside the Dreadmarrow, who are strong, useful, and horrible. This file is the day in its order; the rest has a
 * file each: how the fortress falls (`stone.ts`), the ally (`ally.ts`), who is on the walls (`defenders.ts`), those who give up (`people.ts`),
 * the four kilnbacks (`beasts.ts`), Ashka and Oma (`heroes.ts`), what stands here alone (`types.ts`)
 */
import { applyBuff, cinematic, ping, type Step, stance, talk, type Vec2, wait, waitUntil, type World } from '@v12-engine/engine'
import { ALLY, ENEMY, PLAYER, RIVAL } from '../../../ids'
import { type Band, bringDown, byDifficulty, onItsMap, openWay, reinforce, ring, silence } from '../../lib/index'
import { rules } from '../../rules'
import { theAlly } from './ally'
import { theKilnbacks } from './beasts'
import { theDefenders } from './defenders'
import { theHeroes } from './heroes'
import { ashkaOf, BELL, CAMP, CHAPEL, GATE, GREAT_GATE, HARBOR_GATE, OUTER_Z, piece, says, SOUTH_DOOR, TOWERS, WEAK } from './places'
import { thePeople } from './people'
import { theStone } from './stone'
import { theTown } from './town'
import { gone } from './types'

/** Who has marched here with them */
const ARMY: Record<'easy' | 'normal' | 'hard', Band> = {
	easy: { shardrunner: 10, slagbarrel: 7, emberwright: 2, glazewarden: 2, kilnhurler: 1 },
	normal: { shardrunner: 8, slagbarrel: 6, emberwright: 2, glazewarden: 1, kilnhurler: 1 },
	hard: { shardrunner: 8, slagbarrel: 6, emberwright: 1, glazewarden: 1, kilnhurler: 1 }
}
/** Who comes after them once the wall is down, and once two towers are */
const MORE: Band = { shardrunner: 5, slagbarrel: 4, emberwright: 1 }
/** What the camp feeds beside its stores, and the most there may be */
const CAME = 50
const ROOM = 90
/** How near the chapel one of the two has to be, and how many may still stand there */
const AT_CHAPEL = 11
const FEW = 4

/** A film, the world held while it plays. Whoever is still speaking stops: a line of the rules would stand under all of it */
function film(id: string): Step<undefined>[] {
	const [begin, ...over] = cinematic<undefined>(`gallowmere.${id}`, { to: PLAYER, hold: true, wait: 'ended' })
	const quietly: Step<undefined> = (world, data, run) => {
		world.dialog.skip(PLAYER)
		if (typeof begin === 'function') begin(world, data, run)
	}
	return [quietly, ...over]
}
const look = (world: World, spot: Vec2) => ping(world, PLAYER, spot, 'look')

export const gallowmere = rules.mission('gallowmere', (everywhere) => {
	const mission = onItsMap(everywhere)
	const wall = mission.objective({ id: 'wall', text: 'quest.gallowmere.wall', detail: 'quest.gallowmere.wall.detail' })
	const towers = mission.objective({ id: 'towers', text: 'quest.gallowmere.towers', detail: 'quest.gallowmere.towers.detail' })
	const chapel = mission.objective({ id: 'chapel', text: 'quest.gallowmere.chapel', detail: 'quest.gallowmere.chapel.detail' })
	const heroes = theHeroes(mission, [wall, towers, chapel])
	const kilnbacks = theKilnbacks(mission)
	const stone = theStone(mission)
	const people = thePeople(mission, stone)
	const ally = theAlly(mission, stone, people)
	const defenders = theDefenders(mission, stone)
	const town = theTown(mission)

	/** Whoever is out in front: the nearest to a place of the player's */
	const isNear = (world: World, spot: Vec2, far: number) =>
		world.query({ near: spot, radius: far, owner: PLAYER, kinds: ['unit'], limit: 1 }).length > 0
	const more = (world: World) =>
		reinforce(world, { player: PLAYER, units: MORE, at: { x: CAMP.x + 14, z: CAMP.z + 14 }, to: { x: GATE.x, z: GATE.z - 14 }, exact: true })

	const day = mission.sequence({
		id: 'day',
		steps: [
			// (nobody's screen is there yet as the mission is set up: a film asked for then is never seen, and never over)
			wait(0),
			...film('offer'),
			(world) => {
				world.objectives.add(PLAYER, wall)
				world.objectives.add(PLAYER, kilnbacks.quest)
				openWay(world, 'road', 16, { from: 'camp', seconds: 20 })
				look(world, GATE)
				look(world, WEAK.east)
				world.hint(PLAYER, 'gallowmere.hint.siege', { seconds: 16 })
				ring(world, BELL)
			},
			wait(5),
			...talk<undefined>(PLAYER, [says('cinderhart', 'gallowmere.side.ashka', 4)]),
			wait(14),
			(world) => world.hint(PLAYER, 'gallowmere.hint.camp', { seconds: 12 }),
			waitUntil((world) => isNear(world, { x: GATE.x, z: OUTER_Z - 6 }, 17) || isNear(world, WEAK.east, 17) || stone.breached(world)),
			...talk<undefined>(PLAYER, [says('castellan', 'gallowmere.castellan', 4.6)]),
			waitUntil((world) => stone.breached(world)),
			wait(2),
			(world) => {
				// (the next before the one that is done: with nothing left to do the mission would be won)
				world.objectives.add(PLAYER, towers, { progress: { value: stone.towers(world), max: TOWERS.length } })
				world.objectives.complete(PLAYER, wall.id)
				gone(world, world.named('castellan'))
				defenders.inTown(world)
				town.flee(world)
				heroes.grow(world, 5)
				heroes.rest(world, 0.35)
				more(world)
				for (const tower of TOWERS) look(world, tower)
				world.hint(PLAYER, 'gallowmere.hint.towers', { seconds: 16 })
				world.checkpoint('gallowmere.checkpoint.wall')
			},
			waitUntil((world) => stone.towers(world) >= 1),
			wait(3),
			(world) => {
				people.ask(world)
				look(world, SOUTH_DOOR)
			},
			wait(16),
			(world) => world.hint(PLAYER, 'gallowmere.hint.relief', { seconds: 10 }),
			waitUntil((world) => stone.towers(world) >= 2),
			(world) => {
				heroes.grow(world, 6)
				heroes.rest(world, 0.35)
				more(world)
				world.checkpoint('gallowmere.checkpoint.tower')
			},
			wait(9),
			(world) => {
				ring(world, BELL)
				look(world, HARBOR_GATE)
				world.hint(PLAYER, 'gallowmere.hint.strike', { seconds: 12 })
				defenders.strike(world, 0)
			},
			waitUntil((world) => stone.towers(world) >= TOWERS.length),
			wait(2),
			(world) => {
				world.objectives.add(PLAYER, chapel)
				world.objectives.complete(PLAYER, towers.id)
				heroes.grow(world, 7)
				heroes.rest(world, 0.4)
				more(world)
				look(world, GREAT_GATE)
				world.hint(PLAYER, 'gallowmere.hint.great', { seconds: 12 })
				world.hint(PLAYER, 'gallowmere.hint.halls', { seconds: 12 })
				world.checkpoint('gallowmere.checkpoint.towers')
			},
			wait(8),
			(world) => defenders.strike(world, 1),
			waitUntil((world) => stone.isDown(world, 'stone-great-gate')),
			(world) => {
				people.fromWard(world)
				ally.intoWard(world)
				look(world, CHAPEL)
				world.checkpoint('gallowmere.checkpoint.ward')
			},
			wait(3),
			...talk<undefined>(PLAYER, [
				says('glazemother', 'gallowmere.prisoners.oma', 2.6),
				says('cinderhart', 'gallowmere.prisoners.ashka', 3),
				says('skarneth', 'gallowmere.prisoners.skarneth', 3.8)
			]),
			waitUntil((world) => {
				const ashka = ashkaOf(world)
				const there = world.query({ near: { x: CHAPEL.x, z: CHAPEL.z - 6 }, radius: AT_CHAPEL, owner: PLAYER, kinds: ['unit'] })
				return !!ashka?.alive && there.some((one) => one.id === ashka.id) && defenders.inWard(world) <= FEW
			}),
			...film('chapel'),
			(world) => {
				silence(world)
				people.over(world)
				kilnbacks.over(world)
				bringDown(world, 'chapel', { look: true })
				stone.crumble(world, ['inner-w2', 'inner-e1', 'inner-e4', 'wall-w2', 'wall-e8', 'hall', 'barracks'])
			},
			wait(9),
			...film('furnaces'),
			(world) => world.objectives.complete(PLAYER, chapel.id)
		]
	})

	stone.onFell((world, { tower, by }) => {
		if (tower === undefined) return
		if (by === ALLY) ally.took(world, tower)
		else {
			// (whoever of them is left gives up to whom they can see: eight come out)
			defenders.leave(world, tower)
			people.fromTower(world, tower)
			if (stone.towers(world) === 1) world.hint(PLAYER, 'gallowmere.hint.people', { seconds: 12 })
		}
		if (world.objectives.has(PLAYER, towers.id)) world.objectives.progress(PLAYER, towers.id, stone.towers(world), { max: TOWERS.length })
	})

	mission.before('supplyCap', (_, asked) => {
		if (asked.player === PLAYER && asked.pool === 'supply') asked.cap = Math.min(asked.cap + CAME, ROOM)
	})

	mission.plays('gallowmere').onStart((world, { fresh }) => {
		if (!fresh) return
		world.sides.setRelation(PLAYER, ALLY, 'ally')
		world.sides.setRelation(PLAYER, RIVAL, 'ally')
		world.sides.setRelation(RIVAL, ENEMY, 'neutral')
		world.sides.setRelation(RIVAL, ALLY, 'enemy')
		stone.build(world)
		openWay(world, 'road', 14, { from: 'camp', long: 30 })
		const front = { x: CAMP.x + 10, z: CAMP.z + 22 }
		heroes.grow(world, 4)
		reinforce(world, { player: PLAYER, units: byDifficulty(world, ARMY), at: front, facing: 0, exact: true })
		reinforce(world, { player: PLAYER, units: { ashraker: 6 }, at: { x: CAMP.x + 4, z: CAMP.z - 5 }, facing: Math.PI, exact: true })
		kilnbacks.settle(world)
		ally.settle(world)
		defenders.settle(world)
		people.settle(world)
		town.settle(world)
		heroes.watch(world)
		const castellan = world.spawn('reefpiker', ENEMY, { x: piece('w', 1).x + 1, z: OUTER_Z + 2.4 }, { facing: Math.PI, name: 'castellan' })
		applyBuff(world, castellan, 'on-the-wall')
		castellan.set(stance, 'noAttack')
		world.sequences.start(day)
	})
})
