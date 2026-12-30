/**
 * The four clearings: soldiers stand on one, the loggers follow from the last and fell it, tree by tree, for good. While somebody is at
 * their throats they do not work; those who are gone are made up for by others from the road, one at a time
 */
import { changeScenery, defineEvent, type Entity, entityDied, gathering, type MapDoodad, type Mission, type World } from '@v12-engine/engine'
import { ALLY, ENEMY, PLAYER } from '../../../ids'
import { away, byDifficulty, isSomeone, order } from '../../lib/index'
import { rules } from '../../rules'
import { CLEARINGS, FELLED, LOGGER } from './places'

const RULE = {
	crew: 6,
	/** Seconds of one logger's work at a tree of this size */
	chop: 13,
	/** Trees that may stand at the end: they come down with the last */
	spare: 4,
	/** How near soldiers have to be for the loggers to come, how near an enemy for them to stop */
	held: 15,
	fears: 7,
	/** What each tree they fell brings the player */
	lumber: 12
} as const
/** Seconds until another comes for one who is gone */
const NEXT = { easy: 16, normal: 24, hard: 34 }
const STUMP_IDS = 1_400_000_000

/** A clearing is cut: which, from 1 */
export const cleared = defineEvent<{ nth: number }>({ id: 'wood.cleared' })
rules.event(cleared)

interface Fell {
	/** Which is being cut, from 1; 0 before the first and between two */
	nth: number
	/** Whether somebody has taken it, so that the loggers come */
	held: boolean
	/** How many trees it had */
	all: number
	crew: number[]
	/** Seconds each has been at a tree */
	at: Record<number, { tree: number; worked: number }>
	next: number
}

export const middleOf = (nth: number) => CLEARINGS[nth - 1]

/** Taken out of the world without having died */
export function gone(world: World, one: Entity | undefined): void {
	if (!one?.alive) return
	world.setHidden(one, true)
	world.kill(one, undefined, false, 'removed')
}

export function theFelling(mission: Mission) {
	const state = mission.component<Fell>({ id: 'fell', default: () => ({ nth: 0, held: false, all: 0, crew: [], at: {}, next: 0 }) })
	// (an area knows who walks in it, not what stands there)
	const treesOf = (world: World, nth: number) => world.query({ near: middleOf(nth), radius: FELLED + 2, type: 'tree' })
	const crewOf = (world: World) =>
		world
			.state(state)
			.crew.flatMap((id) => world.get(id) ?? [])
			.filter((one) => one.alive)

	/** How many trees of the one being cut are down, and how many have to be */
	const count = (world: World) => {
		const { nth, all } = world.state(state)
		return { down: nth ? all - treesOf(world, nth).length : 0, most: Math.max(all - RULE.spare, 1) }
	}

	const topples = mission.timer<{ tree: number }>({
		id: 'topples',
		run: (world, { tree }) => {
			const one = world.get(tree)
			if (one?.alive) world.kill(one, undefined, false, 'felled')
		}
	})

	/** What is left of a tree, for good */
	mission.on(entityDied, (world, { entity, reason }) => {
		if (entity.def.id !== 'tree' || reason === 'burnt' || reason === 'removed') return
		const { x, z } = entity.pos
		const size = 1.1 + (entity.id % 5) * 0.09
		const stump: MapDoodad = {
			id: STUMP_IDS + entity.id,
			model: `wilds/stump_${1 + (entity.id % 2)}.glb`,
			x,
			z,
			yaw: entity.facing,
			scale: [size, size, size]
		}
		changeScenery(world, { put: [stump] })
	})

	const joins = (world: World) => {
		const one = world.spawn(LOGGER, ALLY, world.map.point('road-end'), { facing: Math.PI / 2 })
		const now = world.state(state)
		world.setState(state, { ...now, crew: [...now.crew, one.id] })
		return one
	}

	const works = mission.timer({
		id: 'works',
		run(world) {
			const now = world.state(state)
			if (!now.nth) return
			const middle = middleOf(now.nth)
			const foes = world
				.query({ near: middle, radius: RULE.held + 3, is: 'enemy', of: PLAYER, kinds: ['unit'] })
				.filter((one) => one.def.attacks?.length)
			if (!now.held) {
				const here = world.find({ owner: PLAYER }).filter((one) => isSomeone(one) && one.def.id !== LOGGER && away(one.pos, middle) < RULE.held)
				if (here.length < 2 || foes.length) return
				world.setState(state, { ...now, held: true })
				order(world, crewOf(world), { type: 'move', point: world.map.point(`clearing-${now.nth}`) })
				return
			}
			const crew = crewOf(world)
			let next = now.next - 1
			if (crew.length < RULE.crew && next <= 0) {
				order(world, [joins(world)], { type: 'move', point: world.map.point(`clearing-${now.nth}`) })
				next = byDifficulty(world, NEXT)
			}
			const at = { ...now.at }
			const trees = treesOf(world, now.nth)
			const taken = new Set<number>()
			for (const one of crew) {
				if (away(one.pos, middle) > 17) {
					if (!one.currentOrder) order(world, [one], { type: 'move', point: world.map.point(`clearing-${now.nth}`) })
					continue
				}
				// (they fear for their necks: back to where the wagon is to stand, and wait)
				if (foes.some((foe) => away(foe.pos, one.pos) < RULE.fears)) {
					delete at[one.id]
					if (one.currentOrder?.type !== 'move') order(world, [one], { type: 'move', point: world.map.point(`clearing-${now.nth}`) })
					continue
				}
				let tree = trees.find(({ id }) => id === at[one.id]?.tree && !taken.has(id))
				if (!tree) {
					// (from the open side in: the ones they can walk up to)
					tree = trees.filter(({ id }) => !taken.has(id)).sort((a, b) => away(a.pos, one.pos) - away(b.pos, one.pos) || a.id - b.id)[0]
					if (!tree) continue
					at[one.id] = { tree: tree.id, worked: 0 }
				}
				taken.add(tree.id)
				const near = away(tree.pos, one.pos) < 2.6
				const load = one.get(gathering)
				// (nobody carries a load home: the wagon takes it)
				if (load && (load.carrying || one.currentOrder?.type !== 'harvest')) {
					one.set(gathering, { ...load, carrying: 0 })
					order(world, [one], { type: 'harvest', target: tree.id })
				}
				if (!near) continue
				const worked = at[one.id].worked + 1
				at[one.id] = { tree: tree.id, worked }
				if (worked < RULE.chop) continue
				delete at[one.id]
				world.kill(tree, one, false, 'felled')
				world.player(PLAYER).resources.lumber += RULE.lumber
				const { down, most } = count(world)
				if (down % 5 === 0 && down < most) world.hint(PLAYER, { key: 'wood.felled', params: { nth: now.nth, count: down, most } }, { seconds: 4 })
			}
			world.setState(state, { ...world.state(state), at, next })
			const { down, most } = count(world)
			if (down < most) return
			// the last of them come down one after the other
			treesOf(world, now.nth).forEach((tree, i) => world.timers.after(0.4 + i * 0.7, topples, { tree: tree.id }))
			world.setState(state, { ...world.state(state), nth: 0, held: false, at: {} })
			world.events.emit(cleared, { nth: now.nth })
		}
	})

	return {
		crewOf,
		count,
		/** The first crew comes along the road behind the soldiers */
		begin(world: World): void {
			for (let i = 0; i < RULE.crew; i++) joins(world)
			order(world, crewOf(world), { type: 'move', point: world.map.point('camp') })
			world.timers.every(1, works, {})
		},
		/** The next one to be cut */
		cut(world: World, nth: number): void {
			world.setState(state, { ...world.state(state), nth, held: false, all: treesOf(world, nth).length, at: {} })
		},
		isHeld: (world: World) => world.state(state).held,
		/** Whether so much of the clearing that is being cut is down, 0 to 1: true once it is all down */
		share: (nth: number, part: number) => (world: World) => {
			const now = world.state(state)
			if (now.nth !== nth) return !treesOf(world, nth).length || now.nth > nth
			const { down, most } = count(world)
			return down >= part * most
		},
		/** The one farthest from everybody's eyes is not there any more. Gives where they were */
		oneIsGone(world: World) {
			const crew = crewOf(world)
			const [last] = crew.sort((a, b) => b.pos.z - a.pos.z || a.id - b.id)
			if (!last) return undefined
			const { x, z } = last.pos
			gone(world, last)
			return { x, z }
		},
		/** They go home: nothing more is cut */
		stop(world: World): void {
			world.setState(state, { ...world.state(state), nth: 0, held: false, at: {} })
			for (const one of crewOf(world)) order(world, [one], { type: 'move', point: world.map.point('camp') })
		},
		enemies: (world: World) => world.find({ owner: ENEMY }).filter((one) => one.alive && one.isUnit && !one.def.ignored)
	}
}
export type Felling = ReturnType<typeof theFelling>
