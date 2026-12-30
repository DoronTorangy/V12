/**
 * The markstones: old stones that say whose the land round them is. Whoever has somebody by one for a while, and no enemy, holds it: it is
 * drawn in their colour, sees for them, pays them, and mends their own who stand by it. A map puts one down as any unit (`markstone`);
 * each is a capture point (`capturePack`) by the name it has on the map, or `markstone-<id>`:
 *
 *     captureOf(world, 'northstone')?.owner // the player who holds it, null while nobody does
 *     capturePoint(world, 'northstone', ENEMY) // theirs, as the mission begins
 */
import {
	type AbilityDef,
	captures,
	defineHook,
	earn,
	type Entity,
	type HookDef,
	type SystemDef,
	type UnitTypeDef,
	type World
} from '@v12-engine/engine'
import { BASE_RULE } from './rule'

const { markstone: rule } = BASE_RULE

export const MARKSTONE = 'markstone'
/** What its capture point is called */
export const markstone = (world: World, stone: Entity): string => world.nameOf(stone) ?? `${MARKSTONE}-${stone.id}`

const standing = (id: string, name: string, description: string, own: Partial<UnitTypeDef>): UnitTypeDef => ({
	id,
	name,
	description,
	kind: 'building',
	radius: 1,
	footprint: { w: 2, d: 2 },
	stats: { health: 1000 },
	sight: 0,
	invulnerable: true,
	ignored: true,
	...own
})

export const defs: UnitTypeDef[] = [
	standing(MARKSTONE, 'Markstone', `Whoever holds it sees round it, is paid ${rule.gold} gold every ${rule.every} seconds, and is mended by it`, {
		sight: 12,
		abilities: ['markhold']
	}),
	standing('meetstone', 'Meetstone', 'Where the four peoples swore to keep to their own quarter', { radius: 1.5, footprint: { w: 3, d: 3 } }),
	standing('meetstone_broken', 'The Broken Meetstone', 'What is left of where the four peoples swore to keep to their own quarter', {
		radius: 1.5,
		footprint: { w: 3, d: 3 }
	}),
	standing('heartstone', 'Heartstone', 'The first stone, under the mountain: what every markstone was cut from', {
		radius: 1.5,
		footprint: { w: 3, d: 3 }
	})
]

export const abilities: AbilityDef[] = [
	{
		id: 'markhold',
		name: 'Whose land it is',
		description: `Stand by it for ${rule.time} seconds with no enemy near, and it is yours: ${rule.gold} gold every ${rule.every} seconds, and ${rule.heals} health a second to your own within ${rule.healReach}`,
		target: 'passive',
		effects: []
	}
]

export const hooks: HookDef[] = [
	defineHook({
		hook: 'spawn',
		id: 'folk.markstone',
		run(world, stone) {
			if (stone.def.id !== MARKSTONE) return
			const id = markstone(world, stone)
			const held = !world.player(stone.owner).neutral
			world.state(captures)[id] ??= {
				id,
				x: stone.pos.x,
				z: stone.pos.z,
				radius: rule.reach,
				time: rule.time,
				contested: 'pause',
				owner: held ? stone.owner : null,
				by: null,
				progress: 0
			}
		}
	})
]

/** Once a second: whose each is, what it pays, whom it mends */
export const system: SystemDef = {
	name: 'folk.markstones',
	phase: 'resolve',
	every: 30,
	over: (entity) => entity.def.id === MARKSTONE,
	each(world, stone) {
		const point = world.state(captures)[markstone(world, stone)]
		if (!point) return
		const owner = point.owner ?? world.neutral
		if (stone.owner !== owner) world.setOwner(stone, owner)
		if (point.owner === null) return
		if (Math.round(world.time) % rule.every === 0) earn(world.player(point.owner).resources, 'gold', rule.gold)
		for (const unit of world.query({ near: stone, radius: rule.healReach, is: 'ally', of: point.owner, kinds: ['unit'] }))
			if (unit.health < unit.maxHealth) world.heal(unit, rule.heals)
	}
}
