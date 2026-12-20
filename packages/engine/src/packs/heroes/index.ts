import type { CommandDef } from '#engine/commands'
import { heroCommands } from './commands'
import { campHooks, campListeners, campRespawnSystem } from '#engine/camps'
import { defineHook, type HookDef } from '#engine/hooks'
import { defaultHeroSettings, HEROES, type HeroesPack, type HeroSettings, heroOf, heroState, keepInnate } from '#engine/hero'
import { awardKill, makeHero } from './making'
import { fallen, rememberFallen } from './fallen'
import { assistListeners, assistLog, heroAssists, heroTally, settleHeroKill } from './loop'
import { shopStock } from '#engine/items'
import { corpseSystem, worthless } from '#engine/summons'
import type { System } from '#engine/registry'
import type { StatField } from '#engine/stats'
import type { Entity } from '#engine/entity'
import type { World } from '#engine/world'

/** A shop's wares, each as many as it stocks; what it stocked already as it was, where it sells it still */
function stockShop(world: World, entity: Entity): void {
	const sells = entity.def.sells ?? []
	const had = entity.get(shopStock)
	if (!sells.length) {
		if (had) entity.remove(shopStock)
		return
	}
	entity.set(
		shopStock,
		sells.map((item) => {
			const kept = had?.find((stock) => stock.item === item)
			if (kept) return kept
			const stock = world.registry.item(item).stock
			return { item, count: stock?.max ?? 1, restock: stock?.restock ?? 60 }
		})
	)
}

/** What the pack does as things are made, change type, die and fall: heroes, their experience, shops' wares */
const heroHooks: HookDef[] = [
	defineHook({
		hook: 'made',
		id: 'hero',
		run(world, entity) {
			// a hero of a hero's type: level 1, a point to spend, what it learns
			if (entity.def.hero) makeHero(world, entity)
			stockShop(world, entity)
		}
	}),
	defineHook({
		hook: 'morphed',
		id: 'hero',
		run(world, { entity }) {
			// what became a hero's type is a hero from level 1; a hero that stays one keeps its level and what it learned,
			// and has the innate of the form it took (`HeroDef.innate`)
			if (entity.def.hero && !entity.has(heroState)) makeHero(world, entity)
			else if (entity.def.hero) keepInnate(world, entity)
			// what became a shop stocks its wares; one that sells no more has none
			if (entity.def.sells?.length || entity.has(shopStock)) stockShop(world, entity)
		}
	}),
	defineHook({
		hook: 'death',
		id: 'experience',
		run(world, { entity, killer }) {
			// an illusion gains its killer nothing
			if (worthless(entity)) return
			// a hero's kill is shared with those who assisted it (`HeroSettings.assistTime`), and settles the streaks
			const assists = heroAssists(world, entity, killer)
			awardKill(world, entity, killer, assists)
			if (entity.has(heroState)) settleHeroKill(world, entity, killer, assists)
		}
	}),
	defineHook({
		hook: 'death',
		id: 'fallen',
		run(world, { entity, killer }) {
			// a hero is remembered a while as it fell (`fallenHeroes`); an illusion is nobody
			if (entity.has(heroState) && !worthless(entity)) rememberFallen(world, entity, killer)
		}
	}),
	defineHook({
		hook: 'fallenHero',
		id: 'heroesStay',
		run(_world, event) {
			// a fallen hero waits out of the world to be brought back: at an altar, by its own time (`respawnPack`)
			if (event.entity.has(heroState)) event.stays = true
		}
	}),
	...campHooks
]

/**
 * A hero's stats grow with its level, as its type says (`UnitTypeDef.hero.growth`): stamped with the level past the
 * first, so that a level set however it is set is added up again
 */
const heroGrowth: StatField = {
	id: 'heroGrowth',
	stamp(entity) {
		if (!entity.def.hero) return 0
		const level = heroOf(entity)?.level ?? 1
		return level > 1 ? level : 0
	},
	add(_world, entity, sum) {
		const growth = entity.def.hero?.growth
		const hero = growth && heroOf(entity)
		if (hero && hero.level > 1) sum.add(growth, hero.level - 1)
	}
}

/** Camps come back as the engine's own did: in the clean-up, before the corpses go */
const campsComeBack: System = { ...campRespawnSystem, before: [corpseSystem.name] }

/**
 * The heroes pack: what makes a game a classic hero RTS, opted into (`Rules.packs: [heroesPack()]`). Heroes, with
 * their experience, levels, points and abilities to learn, brought back at an altar (`revive`) or bought back
 * (`buyback`), their kills shared with those who assisted, their streaks paid for when they end (`HeroSettings`); creeps' camps that guard
 * their ground, sleep at night and come back (`Camp.respawn`); shops that sell (`buy`, `sell`) and places that hire
 * (`hire`). `rules` change its numbers (`HeroSettings`: how many heroes, the experience a level takes), the classic RTS numbers for
 * those left out. A game without it pays nothing for any of it: no hero is made of a hero's type, no command of these
 * is taken, no camp is looked at
 *
 * @public
 */
export function heroesPack(rules: Partial<HeroSettings> = {}): HeroesPack {
	for (const key of Object.keys(rules)) if (!(key in defaultHeroSettings)) throw new Error(`"${key}" is not a rule of the heroes pack`)
	return {
		id: HEROES,
		options: rules,
		callings: rules.callings ?? defaultHeroSettings.callings,
		settings: () => ({ heroes: rules }),
		commands: [...heroCommands] as unknown as CommandDef[],
		systems: [campsComeBack],
		hooks: heroHooks,
		listeners: [...campListeners, ...assistListeners],
		components: [fallen, assistLog, heroTally],
		statFields: [heroGrowth]
	}
}
