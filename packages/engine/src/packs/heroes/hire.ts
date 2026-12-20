import { unitHired } from '#engine/engineEvents'
import type { Entity, PlayerId } from '#engine/entity'
import { heroesOf } from '#engine/hero'
import { atShop } from '#engine/items'
import { engineMessage } from '#engine/messages'
import { shortOf, spend } from '#engine/player'
import type { World } from '#engine/world'

/**
 * Whether someone of a player's stands at a place that hires (`UnitTypeDef.hires`) to hire there: any unit of theirs
 * close enough, as at a shop. The first one found
 *
 * @internal
 */
export function hirerAt(world: World, shop: Entity, player: PlayerId): Entity | undefined {
	for (const entity of world.index.ownedBy(player))
		if (entity.alive && !entity.hidden && entity.def.kind === 'unit' && atShop(entity, shop)) return entity
	return undefined
}

/**
 * Why a player cannot hire a unit at a place now, as the message the player is told: none of theirs there, a hero
 * they have already (a hero is hired once), as many heroes as they may have, what it costs. Nothing when they can
 *
 * @internal
 */
export function hireRefusal(world: World, shop: Entity, unit: string, player: PlayerId) {
	if (!shop.def.hires?.includes(unit) || !world.registry.units.has(unit)) return engineMessage('cannotDoThat')
	if (!shop.alive || !shop.operational || world.areEnemies(shop.owner, player)) return engineMessage('cannotDoThat')
	const def = world.registry.unit(unit)
	if (def.hero && heroesOf(world, player).some((hero) => hero.def.id === unit)) return engineMessage('alreadyHired', { unit })
	// no more heroes than the game lets a player have, however they come (`HeroSettings.maxHeroes`)
	if (def.hero && heroesOf(world, player).length >= world.settings.heroes.maxHeroes) return engineMessage('tooManyHeroes')
	if (!hirerAt(world, shop, player)) return engineMessage('unitAtShop')
	const short = shortOf(world.player(player).resources, def.cost)
	if (short) return engineMessage('notEnough', { resource: short })
	return undefined
}

/**
 * Hires a unit at a place that hires for a player: a tavern's hero, a dock's boat. Paid for, and made next to the
 * place, a boat on the water nearest it. The unit, or nothing with the player told why
 *
 * @beta
 */
export function hire(world: World, shop: Entity, unit: string, player: PlayerId): Entity | undefined {
	const refusal = hireRefusal(world, shop, unit, player)
	if (refusal) {
		world.message(player, refusal)
		return undefined
	}
	const def = world.registry.unit(unit)
	spend(world, player, def.cost, 'hire', unit)
	const hired = world.spawn(unit, player, { x: shop.pos.x, z: shop.pos.z + shop.def.radius + def.radius + 0.5 })
	world.events.emit(unitHired, { shop, unit: hired, player })
	return hired
}
