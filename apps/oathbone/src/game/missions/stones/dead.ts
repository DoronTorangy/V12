/**
 * The turn. Whoever fell on this field today gets up, from the middle outwards, a few at a time: the player's own among them, and Kell's.
 * From then on it does not matter who kills whom. Who dies gets up, who was up gets up again, and more come from beyond the good grass,
 * where eleven thousand others lie. What is left of the three armies runs, and the land dies outwards from the stones
 */
import { applyBuff, corpses, type Entity, entityDied, type Mission, talk, type Vec2, type World } from '@v12-engine/engine'
import { isUnburied, raise, raiseField, setGrip, takeBody } from 'folk'
import { environments } from '../../../look/environments'
import { deadFx } from '../../../look/stonesDead'
import { PLAYER } from '../../../ids'
import { away, burn, byDifficulty, order, wither } from '../../lib/index'
import { ARMIES, BRINE, calls, DEAD, FORD, FORGE, FROM, HUB, KIN, MOTH, OVER, says, STONES, STONE_NAMES } from './places'
import { COW, gone } from './types'

/** Seconds from the first who gets up to the last, and how many at most */
const RISES = { over: 44, most: { easy: 32, normal: 42, hard: 56 }, radius: 96 }
/** Seconds until who has just been killed is up, and until who was up already is up again */
const SOON = 4
const AGAIN = { easy: 20, normal: 16, hard: 11 }
/** How many of them are up at once */
const MOST = { easy: 32, normal: 42, hard: 50 }
/** They keep coming from where nobody has looked: so many, every so often */
const MORE = { every: 13, each: { easy: 3, normal: 4, hard: 5 } }
const BEYOND: Vec2[] = [
	{ x: 58, z: 128 },
	{ x: 104, z: 92 },
	{ x: 150, z: 66 },
	{ x: 190, z: 92 },
	{ x: 214, z: 128 },
	{ x: 104, z: 164 }
]
const OF_THEM = ['shoalguard', 'shardrunner', 'gustcleaver', 'barbcaster', 'gloomstitch', 'slagbarrel', 'hornrider'] as const
/** How far off one of them knows of somebody. One in three knows of everybody and goes after them; the others stand where they got up until somebody comes by */
const SMELLS = 26

export function theDead(mission: Mission) {
	/** Whether they are up */
	const up = mission.component<boolean>({ id: 'up', default: () => false })
	const told = mission.component<string[]>({ id: 'told', default: () => [] })
	const theirs = (world: World) => world.find({ owner: DEAD }).filter((one) => one.alive && one.isUnit)
	const isFull = (world: World, more = 0) => theirs(world).length >= byDifficulty(world, MOST) + more
	/** Once, and never again */
	const first = (world: World, what: string): boolean => {
		const before = world.state(told)
		if (before.includes(what)) return false
		world.setState(told, [...before, what])
		return true
	}

	const getsUp = mission.timer<{ body: number }>({
		id: 'getsUp',
		run(world, { body }) {
			const lies = world.state(corpses).find(({ id }) => id === body)
			if (!lies) return
			// (who has fallen just now before the player's eyes does not wait for room)
			if (isFull(world, 14)) return void world.timers.after(SOON, getsUp, { body })
			raise(world, lies, DEAD, { lasts: true })
		}
	})
	const upAgain = mission.timer<{ type: string; x: number; z: number; facing: number }>({
		id: 'upAgain',
		run(world, { type, x, z, facing }) {
			if (isFull(world)) return
			raise(world, world.spawn(type, DEAD, { x, z }, { facing }), DEAD, { lasts: true, health: 0.7 })
		}
	})
	mission.on(entityDied, (world, { entity, reason }) => {
		if (!world.state(up) || !entity.isUnit || reason === 'removed') return
		const { x, z } = entity.pos
		if (entity.owner === DEAD) {
			if (isUnburied(entity)) world.timers.after(byDifficulty(world, AGAIN), upAgain, { type: entity.def.id, x, z, facing: entity.facing })
			return
		}
		world.timers.after(SOON, getsUp, { body: entity.id })
		if (entity.owner === PLAYER && first(world, 'lie')) calls(world, 'skyquiver', 'stones.after.ilka.lie', 4)
	})

	/** Each goes for whoever is nearest; once it is about the ford, all of them, however far off they are */
	const hunt = mission.timer({
		id: 'hunt',
		run(world) {
			const living = world.find({}).filter((one) => one.alive && one.isUnit && !one.hidden && one.owner !== DEAD && world.areEnemies(DEAD, one.owner))
			const all = world.state(told).includes('last')
			for (const one of theirs(world)) {
				if (one.currentOrder?.type === 'attack') continue
				let [near, best] = [undefined as Entity | undefined, all || one.id % 3 === 0 ? Infinity : SMELLS]
				for (const other of living) {
					const far = away(one.pos, other.pos)
					if (far < best) [near, best] = [other, far]
				}
				// (who already has somebody before it is left to it)
				if (near && best > 3) order(world, [one], { type: 'attackMove', point: near.pos })
			}
		}
	})

	const more = mission.timer({
		id: 'more',
		run(world) {
			const eyes = world.find({ owner: PLAYER }).filter((one) => one.alive && one.isUnit)
			const unseen = BEYOND.filter((place) => !eyes.some((one) => away(one.pos, place) < 24))
			if (!unseen.length || isFull(world)) return
			come(world, unseen[Math.floor(world.rng.next() * unseen.length)], byDifficulty(world, MORE.each))
		}
	})
	function come(world: World, from: Vec2, count: number): void {
		for (let i = 0; i < count; i++) {
			const type = OF_THEM[Math.floor(world.rng.next() * OF_THEM.length)]
			const at = { x: from.x + ((i % 3) - 1) * 2, z: from.z + Math.floor(i / 3) * 2 }
			raise(world, world.spawn(type, DEAD, at, { facing: world.rng.next() * 6 }), DEAD, { lasts: true })
		}
	}

	/** The land is dead as far as the outer stones: what burns under it shows there too */
	const splits = mission.timer({ id: 'splits', run: (world) => world.setEnvironment({ fx: deadFx.all }) })

	/** What is left of the armies is out of the picture once it is off the field */
	const runs = mission.timer({
		id: 'runs',
		run(world) {
			for (const army of ARMIES)
				for (const one of world.find({ owner: army })) {
					if (!one.alive || !one.isUnit) continue
					const to = goesTo(army)
					if (away(one.pos, to) < 7) gone(world, one)
					else if (one.currentOrder?.type !== 'move') order(world, [one], { type: 'move', point: to })
					else if (army === BRINE && !world.state(told).includes('soldier') && passes(world, one)) {
						first(world, 'soldier')
						world.sequences.start(today)
					}
				}
		}
	})
	const goesTo = (army: number) => (army === MOTH ? FROM[MOTH] : { x: OVER.x + (army === FORGE ? 6 : -6), z: OVER.z + 4 })
	const passes = (world: World, one: Entity) =>
		world.find({ owner: PLAYER }).some((mine) => mine.alive && mine.isUnit && away(mine.pos, one.pos) < 11)
	const today = mission.sequence({
		id: 'today',
		steps: [
			...talk<undefined>(PLAYER, [
				says('soldier', 'stones.after.soldier', 3),
				says('skyquiver', 'stones.after.ilka.shoot', 2.5),
				says('stormshepherd', 'stones.after.torrun.run', 3)
			])
		]
	})

	return {
		up,
		theirs,
		first,
		/** All at once for the rules; a few every second for whoever watches */
		getUp(world: World): void {
			world.setState(up, true)
			setGrip(world, DEAD, 0)
			// (Kell is not one of these: he comes to the ford by himself)
			for (const body of [...world.state(corpses)]) if (body.type === 'hornrider_kell' || body.type === COW) takeBody(world, body.id)
			for (const army of ARMIES) {
				for (const other of [PLAYER, KIN, ...ARMIES]) if (other !== army) world.sides.setRelation(army, other, 'neutral')
				for (const one of world.find({ owner: army })) if (one.alive && one.isUnit) applyBuff(world, one, 'routed')
			}
			raiseField(world, DEAD, { ...HUB, radius: RISES.radius }, { over: RISES.over, lasts: true, most: byDifficulty(world, RISES.most) })
			for (const name of STONE_NAMES)
				wither(world, {
					id: `from-${name}`,
					from: STONES[name],
					reach: name === 'north' ? 32 : 66,
					speed: name === 'hub' ? 1.1 : 0.5,
					grown: name === 'hub' ? 6 : 1
				})
			world.setEnvironment(environments.stonesDead, { over: 70 })
			for (const name of STONE_NAMES) {
				const stone = world.named(name)
				if (stone) stone.look = 'dead'
			}
			world.timers.after(72, splits, {})
			world.timers.every(2, hunt, {})
			world.timers.every(MORE.every, more, {})
			world.timers.every(1, runs, {})
			burn(world, 'camp-ground', { over: 70, from: 'before-camp' })
		},
		/** At the ford, once most of the herds are over: those who were never anybody are among them now */
		last(world: World): void {
			first(world, 'last')
			for (const [x, z] of [
				[128, 184],
				[174, 184],
				[150, 180]
			]) {
				come(world, { x, z }, byDifficulty(world, { easy: 3, normal: 4, hard: 5 }))
				for (let i = 0; i < byDifficulty(world, { easy: 1, normal: 1, hard: 1 }); i++)
					world.spawn('fleshhook', DEAD, { x: x + i * 1.8, z: z - 5 }, { facing: 0 })
			}
			order(world, theirs(world), { type: 'attackMove', point: { x: FORD.x, z: FORD.z - 10 } })
		}
	}
}
export type TheDead = ReturnType<typeof theDead>
