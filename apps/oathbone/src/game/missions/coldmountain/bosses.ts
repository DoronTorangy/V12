/** Those of the story who stand against a whole army: a hero by name, seasoned, larger than their kind, who uses what they know */
import { applyBuff, type Entity, type Mission, stance, type Vec2, type World } from '@v12-engine/engine'
import { type Folk, season } from 'folk'
import { byDifficulty } from '../../lib/index'

export interface Boss {
	type: Folk
	name: string
	owner: number
	at: Vec2
	facing?: number
	/** Fifths of health more than another of their kind, on normal */
	fifths: number
}

const LEVEL = { easy: 6, normal: 8, hard: 10 }
const TIMES = { easy: 0.65, normal: 1, hard: 1.7 }

export function boss(world: World, { type, name, owner, at, facing = Math.PI, fifths }: Boss): Entity {
	const one = world.spawn(type, owner, { x: at.x, z: at.z }, { facing, name })
	season(world, one, byDifficulty(world, LEVEL))
	for (let i = 0; i < Math.round(fifths * byDifficulty(world, TIMES)); i++) applyBuff(world, one, 'unbowed')
	one.health = one.maxHealth
	one.mana = one.maxMana
	for (const state of one.abilities) state.autocast = true
	one.set(stance, 'defensive')
	return one
}

/** They are never beaten past a point the story needs them at: `floor` gives it, a part of their health, or nothing while there is none */
export function neverBelow(mission: Mission, floor: (world: World, one: Entity) => number | undefined): void {
	mission.before('beforeDamage', (world, event) => {
		if (!event.target.isUnit) return
		const least = floor(world, event.target)
		if (least !== undefined) event.amount = Math.max(0, Math.min(event.amount, event.target.health - event.target.maxHealth * least))
	})
}
