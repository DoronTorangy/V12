/**
 * Fusewick's powder. Whatever of it breaks goes off, and what stands near hears of it a moment later: along the row of kegs that he has
 * laid through his own camp, to the store, which takes most of the camp with it. His rafts carry the same across the bay
 */
import { type Entity, entityDied, type Mission, type Vec2, type World } from '@v12-engine/engine'
import { RIVAL } from '../../../ids'
import { away } from '../../lib/index'

interface Blast {
	radius: number
	/** To people, in full in the inner half and by half further out; and to walls and houses */
	hurts: number
	breaks: number
	/** How large it looks */
	size: number
}
const BLASTS = {
	keg: { radius: 4, hurts: 150, breaks: 420, size: 1.3 },
	raft: { radius: 4.5, hurts: 120, breaks: 460, size: 2 },
	store: { radius: 14, hurts: 700, breaks: 3600, size: 5 }
} satisfies Record<string, Blast>

/** How far one keg hears another, seconds a cell of that takes, and how long the store's own fuse burns */
const HEARS = 6.4
const RUNS = 0.09
const STORE_FUSE = 1.5

const isPowder = (one: Entity) => one.def.id === 'campkeg' || one.def.id === 'powderstore'

/** Everyone round it is hurt, whoever they are; powder is not: that goes up in its own time, one after the other */
function blast(world: World, at: Vec2, { radius, hurts, breaks, size }: Blast): void {
	const pos = { x: at.x, z: at.z }
	world.fx('kegburst', { at: pos })
	world.fx('explosion', { at: pos, params: { size, shake: size * 0.4, ...(size > 1.5 && { sound: 'wall-blown' }) }, overFog: size > 3 })
	for (const one of world.query({ near: pos, radius })) {
		if (isPowder(one) || one.def.invulnerable) continue
		const near = away(one.pos, pos) <= radius / 2
		world.damage(one, one.isBuilding ? breaks : near ? hurts : hurts / 2, undefined, { damageType: 'true', how: 'burnt', tags: ['powder'] })
	}
}

export function thePowder(mission: Mission) {
	const lit = mission.component<number[]>({ id: 'lit', default: () => [] })

	const goes = mission.timer<{ keg: number }>({
		id: 'powderGoes',
		run(world, { keg }) {
			const one = world.get(keg)
			if (one?.alive) world.kill(one)
		}
	})

	/** One of them has caught it: it goes in a moment */
	function light(world: World, one: Entity, seconds: number): void {
		if (world.state(lit).includes(one.id)) return
		world.setState(lit, [...world.state(lit), one.id])
		world.fx('crate-lit', { at: { x: one.pos.x, z: one.pos.z }, params: { time: seconds } })
		world.timers.after(seconds, goes, { keg: one.id })
	}

	mission.on(entityDied, (world, { entity }) => {
		const what = { campkeg: BLASTS.keg, powderraft: BLASTS.raft, powderstore: BLASTS.store }[entity.def.id]
		if (!what) return
		blast(world, entity.pos, what)
		if (entity.def.id === 'powderraft') return
		for (const other of world.query({ near: entity.pos, radius: HEARS, owner: RIVAL, type: ['campkeg', 'powderstore'] }))
			light(world, other, other.def.id === 'powderstore' ? STORE_FUSE : 0.12 + away(entity.pos, other.pos) * RUNS)
	})
}
