import {
	type AbilityDef,
	defineComponent,
	defineEffect,
	defineEvent,
	defineHook,
	type EffectType,
	type Entity,
	type GamePack,
	type World
} from '@v12-engine/engine'
import { MSG, UNIT } from '../../ids'

/*
 * Fire (`book-one.md` §5, `campaign.md` I.5): a building of thatch or timber set alight (`ignite`: a fire-arrow, a
 * torch, Brannoc's Burn) burns: it loses a part of itself every second, the more the fiercer the fire, and the fire
 * leaps to what stands beside it. Kinsmen douse it (`douse`: a bucket from water near them, a few seconds a throw); a
 * fire doused enough goes out. What burns is sent to everyone, so the view draws its flames (`look/fire.ts`)
 */

/** A fire on a building: how fierce (a throw of water takes one off), and how long it has burned */
export interface Burning {
	strength: number
	since: number
}

/** The fire on a building, sent to everyone */
export const burning = defineComponent<Burning>({ id: 'warden.burning', replicate: 'everyone', index: true })

/** A building caught, or went out */
export const caught = defineEvent<{ building: number; type: string; owner: number }>({ id: 'warden.caught', replicate: 'everyone' })
export const wentOut = defineEvent<{ building: number }>({ id: 'warden.wentOut', replicate: 'everyone' })

/** What burns: thatch, canvas, timber; stone does not */
export const BURNS = new Set<string>([
	UNIT.granary,
	UNIT.tent,
	UNIT.tentHall,
	UNIT.hall,
	UNIT.house,
	UNIT.byre,
	UNIT.hut,
	UNIT.chiefHut,
	UNIT.watchPost,
	UNIT.door,
	UNIT.cattlePen,
	UNIT.pavilion,
	UNIT.mill,
	UNIT.school,
	UNIT.hospital,
	UNIT.fence
])

/** How fierce a fire is set, and the fiercest it gets */
export const FIRE = { start: 2, most: 4, spreadEvery: 8, spreadReach: 3.5, spreadChance: 0.35, grows: 20, waterReach: 10 }

/** The part of a building a fire of strength 1 takes each second */
const BURN_RATE = 0.008

/** Sets a building alight; true if it caught */
export function ignite(world: World, building: Entity, strength = FIRE.start): boolean {
	if (!building.alive || !BURNS.has(building.def.id)) return false
	const was = building.get(burning)
	if (was) {
		building.set(burning, { ...was, strength: Math.min(FIRE.most, Math.max(was.strength, strength)) })
		return true
	}
	building.set(burning, { strength: Math.min(FIRE.most, strength), since: world.time })
	world.events.emit(caught, { building: building.id, type: building.def.id, owner: building.owner })
	return true
}

/** A throw of water on a fire: a strength off it, out at none */
export function douseOnce(world: World, building: Entity): void {
	const fire = building.get(burning)
	if (!fire) return
	if (fire.strength <= 1) {
		building.remove(burning)
		world.events.emit(wentOut, { building: building.id })
	} else building.set(burning, { ...fire, strength: fire.strength - 1 })
}

/** Whether water is near enough to fill a bucket at */
export function waterNear(world: World, at: { x: number; z: number }, reach = FIRE.waterReach): boolean {
	const { width, depth, water } = world.terrain
	const cx = Math.floor(at.x)
	const cz = Math.floor(at.z)
	for (let dz = -reach; dz <= reach; dz++)
		for (let dx = -reach; dx <= reach; dx++) {
			const x = cx + dx
			const z = cz + dz
			if (x >= 0 && z >= 0 && x < width && z < depth && water[z * width + x] !== 0) return true
		}
	return false
}

/** What burns, every second: each building loses a part of itself, the fire grows, and leaps to what stands beside it */
const fireSystem = {
	name: 'warden.fire',
	phase: 'cleanup' as const,
	every: 30,
	update(world: World) {
		const fires = [...world.index.with(burning)].filter((each) => each.alive)
		for (const building of fires) {
			const fire = building.get(burning)!
			world.damage(building, Math.max(4, building.maxHealth * BURN_RATE * fire.strength), undefined, { damageType: 'true', tags: ['fire'] })
			if (!building.alive) continue
			const burned = world.time - fire.since
			// a fire left alone grows
			if (fire.strength < FIRE.most && burned > 0 && Math.floor(burned) % FIRE.grows === 0)
				building.set(burning, { ...fire, strength: fire.strength + 1 })
			if (Math.floor(burned) % FIRE.spreadEvery !== 0 || burned < 1) continue
			for (const other of world.spatial.queryStatic(building.pos.x, building.pos.z, building.def.radius + FIRE.spreadReach + 2, [])) {
				if (other === building || other.get(burning) || !BURNS.has(other.def.id)) continue
				const gap = Math.hypot(other.pos.x - building.pos.x, other.pos.z - building.pos.z) - other.def.radius - building.def.radius
				if (gap <= FIRE.spreadReach && world.rng.next() < FIRE.spreadChance) ignite(world, other, 1)
			}
		}
	}
}

declare module '@v12-engine/engine' {
	interface EffectTypes {
		'warden.ignite': object
		'warden.douse': object
	}
}

export const fireAbilities: AbilityDef[] = [
	{
		id: 'douse',
		name: 'Douse',
		description: 'A bucket from the water near and onto the fire: a throw takes some of it out',
		hotkey: 'W',
		target: 'unit',
		targets: { allies: true, enemies: true, kinds: ['building'] },
		range: 2.5,
		castTime: 2,
		cooldown: 1,
		effects: [{ type: 'warden.douse' }]
	}
]

export const fireEffects: EffectType[] = [
	/** A torch to a building: it burns (Brannoc's Burn, a fire-arrow) */
	defineEffect({ type: 'warden.ignite', run: ({ world, target }) => {
		if (target) ignite(world, target, FIRE.start + 1)
	} }),
	defineEffect({ type: 'warden.douse', run: ({ world, target }) => {
		if (target) douseOnce(world, target)
	} })
]

/** Water is fetched from water near: no bucket for a fire far from any */
const bucketFromWater = defineHook({
	hook: 'beforeCast',
	id: 'warden.bucketFromWater',
	run(world, event) {
		if (event.ability.id !== 'douse' || event.cancelled) return
		if (!event.target?.get(burning)) event.cancelled = true
		else if (!waterNear(world, event.caster.pos)) {
			event.cancelled = true
			event.reason = MSG['warden.noWater']
		}
	}
})

/** Fire, as a pack of the rules */
export function withFire(): GamePack {
	return { id: 'warden.fire', components: [burning], events: [caught, wentOut], systems: [fireSystem], hooks: [bucketFromWater] }
}
