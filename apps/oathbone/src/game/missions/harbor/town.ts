/**
 * The people of the harbour: they go from door to door, to the market and along the quay, and are at something where they stop. When the
 * horn sounds they run in at the nearest door, and come out once it is over. As it gets dark one lantern after the other is lit
 */
import { type Entity, type Mission, type Vec2, type World } from '@v12-engine/engine'
import { ALLY } from '../../../ids'
import { environments } from '../../../look/environments'
import { away, order } from '../../lib/index'
import { TOWNSFOLK, type Work } from './types'

interface Person {
	goal: Vec2
	/** The tick they set out at, and the one until which they are busy there (0 on the way) */
	since: number
	until: number
}
interface Town {
	people: Record<number, Person>
	hiding: boolean
	/** How many of the street's lanterns burn */
	lanterns: number
}

const PEOPLE = 24
/** Seconds one stays at a thing, and how long one tries to get somewhere */
const BUSY: [number, number] = [7, 18]
const GIVES_UP = 30
/** How near a place one is there, and how much of the street is lit at a time */
const THERE = 1.7
const LIT_AT_ONCE = 3
/** What the map calls the lanterns nobody has lit yet */
export const STREET = 'street'

const oneOf = <T>(world: World, all: readonly T[]): T => all[world.rng.int(0, all.length - 1)]

export function theTown(mission: Mission) {
	const town = mission.component<Town>({ id: 'town', default: () => ({ people: {}, hiding: false, lanterns: 0 }) })

	const doors = (world: World): Vec2[] => world.map.points.filter(({ name }) => name.startsWith('door-'))
	const places = (world: World): Vec2[] => [...doors(world), ...world.map.path('quay').points, ...world.map.path('round').points]

	const life = mission.timer({
		id: 'life',
		run(world) {
			const { hiding, people, ...rest } = world.state(town)
			const next: Record<number, Person> = {}
			for (const [key, person] of Object.entries(people)) {
				const one = world.get(Number(key))
				if (!one?.alive) continue
				next[one.id] = person
				if (hiding) {
					if (!one.hidden && away(one.pos, person.goal) < THERE) world.setHidden(one, true)
					continue
				}
				if (one.hidden) world.setHidden(one, false)
				if (person.until ? world.tick < person.until : away(one.pos, person.goal) > THERE && world.tick < person.since + GIVES_UP * world.tickRate)
					continue
				if (!person.until) {
					next[one.id] = { ...person, until: world.tick + world.rng.int(...BUSY) * world.tickRate }
					one.look = oneOf(world, ['mending', 'splitting'] satisfies Work[])
				} else {
					next[one.id] = goes(world, one, oneOf(world, places(world)))
				}
			}
			world.setState(town, { ...rest, hiding, people: next })
		}
	})

	/** They leave what they were at, and go there */
	function goes(world: World, one: Entity, to: Vec2): Person {
		one.look = undefined
		order(world, [one], { type: 'move', point: { x: to.x, z: to.z } })
		return { goal: { x: to.x, z: to.z }, since: world.tick, until: 0 }
	}

	/** The street's lanterns that burn now, with every other light of the map */
	function shine(world: World): void {
		const lights = world.map.environment?.lights ?? []
		const street = lights.filter(({ name }) => name === STREET).sort((a, b) => a.x - b.x)
		world.setEnvironment({ lights: [...lights.filter(({ name }) => name !== STREET), ...street.slice(0, world.state(town).lanterns)] })
	}
	const lighting = mission.timer({
		id: 'lanterns',
		run(world, _, timer) {
			const now = world.state(town)
			world.setState(town, { ...now, lanterns: now.lanterns + LIT_AT_ONCE })
			shine(world)
			if (now.lanterns > (world.map.environment?.lights?.length ?? 0)) world.timers.cancel(timer.id)
		}
	})

	return {
		begin(world: World): void {
			const all = doors(world)
			const people = Array.from({ length: PEOPLE }, (_, i) => {
				const door = all[(i * 5) % all.length]
				return world.spawn(
					TOWNSFOLK[i % TOWNSFOLK.length],
					ALLY,
					{ x: door.x, z: door.z },
					{ facing: (i * Math.PI) / 3, scale: 0.94 + (i % 4) * 0.04 }
				)
			})
			world.setState(town, {
				...world.state(town),
				people: Object.fromEntries(people.map(({ id, pos }) => [id, { goal: { x: pos.x, z: pos.z }, since: world.tick, until: 0 }]))
			})
			shine(world)
			world.timers.every(1.5, life, {})
		},
		/** The horn: everybody in */
		hide(world: World): void {
			const now = world.state(town)
			const people: Record<number, Person> = {}
			for (const key of Object.keys(now.people)) {
				const one = world.get(Number(key))
				if (!one?.alive) continue
				people[one.id] = goes(world, one, doors(world).sort((a, b) => away(a, one.pos) - away(b, one.pos))[0])
			}
			world.setState(town, { ...now, people, hiding: true })
		},
		/** It is over: out they come, and are glad for a while */
		out(world: World): void {
			const now = world.state(town)
			const people: Record<number, Person> = {}
			for (const [key, person] of Object.entries(now.people)) {
				const one = world.get(Number(key))
				if (!one?.alive) continue
				if (one.hidden) world.setHidden(one, false)
				one.look = 'cheering' satisfies Work
				people[one.id] = { ...person, until: world.tick + 6 * world.tickRate }
			}
			world.setState(town, { ...now, people, hiding: false })
		},
		/** The sun goes down over some minutes, and the lanterns are lit */
		dusk(world: World): void {
			world.setEnvironment(environments.harborDusk, { over: 60 })
			world.timers.every(4, lighting, {})
		},
		night(world: World): void {
			world.setEnvironment(environments.harborNight, { over: 45 })
		}
	}
}
