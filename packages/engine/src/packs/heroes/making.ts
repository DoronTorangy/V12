/**
 * What the heroes pack does as heroes are made and as things die: a hero of a hero's type made one, and the
 * experience of a kill shared out (the pack's `made` and `death` handlers)
 */
import type { Entity } from '#engine/entity'
import { grantXp, heroOf, heroState, keepInnate, maxLevelOf, xpWorth } from '#engine/hero'
import { distSq } from '#engine/math'
import type { World } from '#engine/world'

/**
 * Makes a unit just made a hero, as its type says (`UnitTypeDef.hero`): level 1, a point to spend, the abilities it can
 * learn (none learned), the spells it starts with and its innate (`HeroDef.innate`), those it has not got already. What `World.spawn` does for a
 * hero's type, and `morph` for what becomes one
 *
 * @beta
 */
export function makeHero(world: World, entity: Entity): void {
	const def = entity.def.hero
	if (!def) return
	entity.set(heroState, { level: 1, xp: 0, points: 1 })
	// what it has already (a unit turned into a hero, `morph`) as it was
	const add = (id: string, level: number) => {
		if (!entity.abilities.some((state) => state.id === id))
			entity.addAbility({ id: world.registry.ability(id).id, level, cooldown: 0, autocast: false })
	}
	for (const id of def.learns) add(id, 0)
	for (const id of def.spells ?? []) add(id, 1)
	// its innate, from level 1, for no point
	keepInnate(world, entity)
}

/**
 * Shares the experience for a kill between the heroes of the killer's side that were around, and those that assisted it
 * wherever they are (`heroAssists`), alive and short of their last level
 */
export function awardKill(world: World, dead: Entity, killer: Entity | undefined, assists: readonly Entity[] = []): void {
	if (!killer || !world.areEnemies(killer.owner, dead.owner)) return
	const worth = xpWorth(world, dead)
	if (worth <= 0) return
	const heroes: Entity[] = []
	const { xpRange } = world.settings.heroes
	const growing = (entity: Entity) => entity.alive && heroOf(entity)!.level < maxLevelOf(world, entity)
	for (const player of world.players.values()) {
		if (!world.areAllies(player.id, killer.owner)) continue
		for (const entity of world.index.with(heroState, player.id)) {
			if (!growing(entity)) continue
			if (distSq(entity.pos, dead.pos) <= xpRange * xpRange) heroes.push(entity)
		}
	}
	for (const hero of assists) if (growing(hero) && !heroes.includes(hero)) heroes.push(hero)
	for (const hero of heroes) grantXp(world, hero, worth / heroes.length, dead)
}
