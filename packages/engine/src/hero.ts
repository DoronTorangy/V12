import { heroLevelUp, heroRevived, xpGained } from '#engine/engineEvents'
import { type CallingDef, defaultCallings } from './callings'
import { defineComponent, snapshotOf } from './components'
import type { Cost } from './defs'
import { type Entity, type EntityId, fighting, moving, type PlayerId } from './entity'
import { defineEngineEvent } from './events'
import type { Vec2 } from './math'
import { refreshVitals, statsOf } from './stats'
import { readyAgain } from './abilities/charges'
import type { World } from './world'
import { agentParamsOf } from './navigation/agentParams'
import { engineMessage } from './messages'
import type { EntityState, LearnableInfo, XpInfo } from './session/protocol'
import { currencyOf } from './player'
import type { GamePack } from './packs/pack'
import { replicateEvent } from './replication'
import type { HeroSummary } from './session/protocol'
import { giveBack, productionOf } from './systems/productionQueue'
import { learnedInForm, learnsOf } from './formState'

/**
 * The id of the heroes pack (`heroesPack`): `hasPack(game, HEROES)`
 *
 * @beta
 */
export const HEROES = 'core.heroes'

/**
 * The numbers and formulas of heroes, the heroes pack's (`heroesPack(rules)`): how many heroes a player may
 * have, how much experience a level takes, what bringing one back costs. The classic RTS numbers for
 * those left out
 *
 * @beta
 */
export interface HeroSettings {
	/** Heroes a player can have at once, fallen ones and ones being trained included */
	maxHeroes: number
	/** The level heroes stop at, unless their type says otherwise (`HeroDef.maxLevel`) */
	maxHeroLevel: number
	/** Heroes this close to a kill get a share of the experience */
	xpRange: number
	/** Experience needed in total to be of a level. Level 1 must need none */
	xpForLevel(level: number): number
	/** Experience a kill is worth, for units whose type does not say (`UnitTypeDef.xp`) */
	killXp(world: World, dead: Entity): number
	/** What it costs to bring a fallen hero back, in the game's money, and how long it takes in seconds */
	revive(world: World, hero: Entity): { cost: Cost; time: number }
	/** Ability points a hero gets for reaching a level. One, when left out */
	pointsForLevel(level: number): number
	/** Seconds a fallen hero is remembered as it fell (`fallenHeroes`): 8 when left out */
	fallenFor: number
	/**
	 * Seconds within which a hero that hurt a hero, or healed, shielded or buffed the hero that killed it, assists the
	 * kill (`heroAssists`): it shares the kill's experience wherever it is, and is paid `assistGold`. 10 when left out;
	 * 0 for no assists
	 */
	assistTime: number
	/**
	 * Which heroes assist a hero's kill, of those the engine found (`foundAssists`: who hurt it and who helped its
	 * killer within `assistTime`): all of them when left out. A game's own rule (only those near, only damage)
	 */
	assists(world: World, victim: Entity, killer: Entity | undefined, found: readonly Entity[]): readonly Entity[]
	/**
	 * Gold the player of each hero that assists a hero's kill is paid. Half of what the kill is worth (its bounty's
	 * middle, or 100 and 25 a level of the victim's: `heroKillWorth`), shared out among them, when left out
	 */
	assistGold(world: World, victim: Entity, killer: Entity | undefined, assists: readonly Entity[]): number
	/**
	 * Gold a hero's death pays its killer's player on top of the kill, for the kills it made in a row without dying
	 * (`streak`): the shutdown that ends a streak. None under 3, then 100, and 50 more for each kill past it, 500 at
	 * most, when left out
	 */
	shutdownGold(world: World, victim: Entity, streak: number): number
	/**
	 * What buying a fallen hero back costs its player (`buyBack`): 100 and 40 a level of its, in the game's money, when
	 * left out. Nothing for a hero that cannot be bought back: a game without buyback says `() => undefined`
	 */
	buybackCost(world: World, hero: Entity): Cost | undefined
	/** Seconds a hero bought back waits before it may be again: 120 when left out */
	buybackCooldown: number
	/**
	 * The callings a hero may have (`HeroDef.callings`): the engine's when left out (`defaultCallings`), or a game's
	 * own, some of them, renamed or added to: `heroesPack({ callings: [...] })`
	 *
	 * @beta
	 */
	callings: readonly CallingDef[]
}

/**
 * What the kill of a hero is worth in the game's money, as the engine's rules have it (what assists share,
 * `HeroSettings.assistGold`): the middle of its bounty (`UnitTypeDef.bounty`), or 100 and 25 a level
 *
 * @beta
 */
export function heroKillWorth(victim: Entity): number {
	const bounty = victim.def.bounty
	if (bounty) return (bounty[0] + bounty[1]) / 2
	return 100 + 25 * (heroOf(victim)?.level ?? 1)
}

/**
 * The heroes pack's rules where a game says nothing: the classic RTS numbers
 *
 * @internal
 */
export const defaultHeroSettings: Readonly<HeroSettings> = Object.freeze({
	maxHeroes: 3,
	maxHeroLevel: 10,
	xpRange: 20,
	// 200, 500, 900, 1400, ...
	xpForLevel: (level: number) => 50 * (level - 1) * (level + 2),
	killXp(world: World, dead: Entity) {
		const hero = heroOf(dead)
		if (hero) return 100 * hero.level
		if (!dead.isUnit) return 0
		// a quarter of what it cost in the game's money
		return Math.max(Math.round(currencyOf(world.registry, dead.def.cost) / 4), 10)
	},
	revive(world: World, hero: Entity) {
		const level = heroOf(hero)?.level ?? 1
		const { currency } = world.registry
		const paid = currencyOf(world.registry, hero.def.cost)
		const cost: Cost = currency ? { [currency]: Math.min(Math.round(paid * (0.4 + 0.1 * level)), 700) } : {}
		return { cost, time: Math.min((hero.def.buildTime ?? 30) * 0.5 + 4 * level, 110) }
	},
	pointsForLevel: () => 1,
	fallenFor: 8,
	assistTime: 10,
	assists: (_world: World, _victim: Entity, _killer: Entity | undefined, found: readonly Entity[]) => found,
	assistGold: (_world: World, victim: Entity, _killer: Entity | undefined, assists: readonly Entity[]) =>
		assists.length ? Math.round(heroKillWorth(victim) / 2 / assists.length) : 0,
	shutdownGold: (_world: World, _victim: Entity, streak: number) => (streak < 3 ? 0 : Math.min(100 + 50 * (streak - 3), 500)),
	buybackCost(world: World, hero: Entity) {
		const { currency } = world.registry
		return currency ? { [currency]: 100 + 40 * (heroOf(hero)?.level ?? 1) } : undefined
	},
	buybackCooldown: 120,
	callings: Object.freeze(defaultCallings())
})

/**
 * The heroes pack, as `heroesPack` makes it: its rules beside its parts
 *
 * @beta
 */
export interface HeroesPack extends GamePack {
	/** What the game says of heroes, over the engine's (`defaultHeroSettings`): what the pack was made with (`RuleSettings.heroes`) */
	options: Partial<HeroSettings>
	/** The callings its heroes may have: the game's (`heroesPack({ callings })`) or the engine's (`defaultCallings`) @beta */
	callings: readonly CallingDef[]
}

/**
 * What a hero has earned: its level, its experience, the points it has to put into abilities (`heroState`)
 *
 * @beta
 */
export interface HeroState {
	/** The hero's level */
	level: number
	/** Experience in total */
	xp: number
	/** Points that can be put into abilities */
	points: number
}

/**
 * What a player is told of a hero (`heroState`): its level, to everyone who sees it; its experience to its side, and to
 * everyone where the rules share it (`RuleSettings.hud.shareXp`); the points it has to spend and what it can learn, to its
 * side
 *
 * @beta
 */
export interface HeroSent {
	/** The hero's level, which everyone who sees the hero is told */
	level: number
	/** Its experience: its side's, and everyone's where the rules share it */
	xp?: XpInfo
	/** Points it has to put into abilities: its side's */
	points?: number
	/** The abilities it can put points into, how far and whether now: its side's */
	learnable?: LearnableInfo[]
}

/** A hero's experience: what it has, what its level took and what the next takes */
function xpOf(world: World, entity: Entity, hero: HeroState): XpInfo {
	return {
		xp: Math.floor(hero.xp),
		levelXp: world.settings.heroes.xpForLevel(hero.level),
		nextXp: world.settings.heroes.xpForLevel(Math.min(hero.level + 1, maxLevelOf(world, entity)))
	}
}

const sameXp = (a: XpInfo | undefined, b: XpInfo | undefined) =>
	a === b || (!!a && !!b && a.xp === b.xp && a.levelXp === b.levelXp && a.nextXp === b.nextXp)

/**
 * A hero: what it has earned (`HeroState`). Set as a unit of a type that says it is one (`UnitTypeDef.hero`) is made,
 * filed by owner (`world.index.with(heroState, player)`, `heroesOf`). What is a hero is what has it: a fallen hero stays
 * in the world's entities, out of the world, to be brought back
 *
 * @beta
 */
export const heroState = defineComponent<HeroState, HeroSent>({ id: 'core.hero', replicate: 'everyone',
	index: 'owner',
	snapshot(hero, entity, { world, ally }) {
		const sent: HeroSent = { level: hero.level }
		const def = entity.def.hero
		if (!def) return sent
		const shareXp = world.settings.hud.shareXp
		const shared =
			shareXp !== undefined && (typeof shareXp === 'function' ? (shareXp as (world: World, entity: Entity) => boolean)(world, entity) : shareXp)
		if (ally || shared) sent.xp = xpOf(world, entity, hero)
		if (!ally) return sent
		sent.points = hero.points
		sent.learnable = learnsOf(entity).map((id) => ({
			id,
			level: entity.abilities.find((ability) => ability.id === id)?.level ?? 0,
			maxLevel: world.registry.ability(id).maxLevel ?? 3,
			needs: levelNeeded(world, entity, id),
			available: canLearn(world, entity, id)
		}))
		return sent
	},
	same: (a, b) =>
		a.level === b.level &&
		sameXp(a.xp, b.xp) &&
		a.points === b.points &&
		(a.learnable === b.learnable ||
			(!!a.learnable &&
				!!b.learnable &&
				a.learnable.length === b.learnable.length &&
				a.learnable.every((info, i) => {
					const other = b.learnable![i]
					return (
						info.id === other.id &&
						info.level === other.level &&
						info.maxLevel === other.maxLevel &&
						info.needs === other.needs &&
						info.available === other.available
					)
				}))) })

/**
 * What a hero has earned: none for what is no hero (`heroState`)
 *
 * @public
 */
export const heroOf = (entity: Entity): HeroState | undefined => entity.get(heroState)

/**
 * What a player was told of a hero in their snapshot (`heroState`): its level to everyone, its experience, points and
 * what it can learn to its side. None for what is no hero
 *
 * @beta
 */
export const heroOfState = (state: EntityState): HeroSent | undefined => snapshotOf(state, heroState)

/**
 * The level a hero stops at
 *
 * @beta
 */
export const maxLevelOf = (world: World, entity: Entity) => entity.def.hero?.maxLevel ?? world.settings.heroes.maxHeroLevel

/**
 * Gives a hero experience: `from` what was killed, when that is where it comes from. The `beforeXp` hook has its say
 *
 * @beta
 */
export function grantXp(world: World, entity: Entity, amount: number, from?: Entity): void {
	const hero = heroOf(entity)
	const max = maxLevelOf(world, entity)
	const { xpForLevel, pointsForLevel } = world.settings.heroes
	if (!hero || !entity.alive || hero.level >= max) return
	if (world.hooks.has('beforeXp')) amount = world.hooks.run('beforeXp', { hero: entity, from, amount }).amount
	if (amount <= 0) return
	hero.xp += amount
	while (hero.level < max && hero.xp >= xpForLevel(hero.level + 1)) {
		hero.level++
		hero.points += pointsForLevel(hero.level)
		refreshVitals(world, entity)
		keepInnate(world, entity)
		world.events.emit(heroLevelUp, { hero: entity, level: hero.level })
		world.message(entity.owner, engineMessage('heroLevel', { unit: entity.def.id, level: hero.level }), 'info')
	}
	if (hero.level >= max) hero.xp = xpForLevel(max)
	world.events.emit(xpGained, { hero: entity, amount, level: hero.level, from })
}

/**
 * The level of a hero's innate (`HeroDef.innate`) at a level of the hero: one for each of `innateLevels` it reached,
 * or the hero's own level where it says none; never past the ability's `maxLevel` where it says one. 0 before the first
 *
 * @beta
 */
export function innateLevel(world: World, entity: Entity, heroLevel = heroOf(entity)?.level ?? 1): number {
	const def = entity.def.hero
	if (!def?.innate) return 0
	const own = def.innateLevels ? def.innateLevels.filter((at) => heroLevel >= at).length : heroLevel
	return Math.max(Math.min(own, world.registry.ability(def.innate).maxLevel ?? Infinity), 0)
}

/**
 * Gives a hero its innate (`HeroDef.innate`) where it has it not, at the level its own level says (`innateLevel`): as it
 * is made, as it gains a level, as it takes another form. It costs no point, and is none of those it learns
 *
 * @beta
 */
export function keepInnate(world: World, entity: Entity): void {
	const id = entity.def.hero?.innate
	if (!id || !entity.has(heroState)) return
	const level = innateLevel(world, entity)
	const state = entity.abilities.find((each) => each.id === id)
	if (!state) entity.addAbility({ id: world.registry.ability(id).id, level, cooldown: 0, autocast: world.registry.ability(id).autocast ?? false })
	else if (state.level !== level) state.level = level
}

/**
 * Puts a hero at a level as if it had got there: the points to spend, the stats that grew, the experience of that
 * level. No message, no event and no `beforeXp`: for a hero that starts a map at that level, not one that earns it.
 * Never down
 *
 * @beta
 */
export function setHeroLevel(world: World, entity: Entity, level: number): void {
	const hero = heroOf(entity)
	if (!hero) return
	const to = Math.min(Math.floor(level), maxLevelOf(world, entity))
	if (to <= hero.level) return
	while (hero.level < to) {
		hero.level++
		hero.points += world.settings.heroes.pointsForLevel(hero.level)
	}
	hero.xp = world.settings.heroes.xpForLevel(to)
	refreshVitals(world, entity)
	keepInnate(world, entity)
}

/**
 * Experience a kill is worth
 *
 * @beta
 */
export function xpWorth(world: World, entity: Entity): number {
	return entity.def.xp ?? world.settings.heroes.killXp(world, entity)
}

/**
 * Hero level needed to put the next point into an ability
 *
 * @beta
 */
export function levelNeeded(world: World, hero: Entity, ability: string): number {
	const def = world.registry.ability(ability)
	const state = hero.abilities.find((a) => a.id === ability)
	return (def.requiresLevel ?? (def.ultimate ? 6 : 1)) + (def.levelStep ?? 2) * (state?.level ?? 0)
}

/**
 * Whether a hero may put a point into an ability now: by points, levels and its learning, and the `canLearn` hook
 *
 * @beta
 */
export function canLearn(world: World, hero: Entity, ability: string): boolean {
	const state = heroOf(hero)
	if (!state || !hero.alive || state.points <= 0) return false
	if (!hero.def.hero || !learnsOf(hero).includes(ability) || !world.registry.abilities.has(ability)) return false
	const learned = hero.abilities.find((a) => a.id === ability)
	if (!learned || learned.level >= (world.registry.ability(ability).maxLevel ?? 3)) return false
	const allowed = state.level >= levelNeeded(world, hero, ability)
	return world.hooks.has('canLearn') ? !world.hooks.run('canLearn', { hero, ability, cancelled: !allowed }).cancelled : allowed
}

/**
 * Teaches the hero one level of an ability and spends a point on it; returns false when `canLearn` says it cannot
 *
 * @public
 */
export function learn(world: World, hero: Entity, ability: string): boolean {
	if (!canLearn(world, hero, ability)) return false
	const state = hero.abilities.find((a) => a.id === ability)!
	state.level++
	heroOf(hero)!.points--
	if (state.level === 1) state.autocast = world.registry.ability(ability).autocast ?? false
	// in a form, its own whose level it has too
	learnedInForm(hero, ability)
	return true
}

/**
 * Heroes a player has, fallen ones included
 *
 * @beta
 */
export function heroesOf(world: World, player: number): Entity[] {
	return [...world.index.with(heroState, player)]
}

/**
 * What it costs to bring a hero back, in the game's money, and how long it takes
 *
 * @beta
 */
export function reviveCost(world: World, hero: Entity): { cost: Cost; time: number } {
	return world.settings.heroes.revive(world, hero)
}

/**
 * Calls off what is reviving a hero at its player's altars (`enqueueRevive`), given back as a revive cancelled is: for a
 * hero back some other way first
 */
function dropRevives(world: World, hero: Entity): void {
	for (const entity of world.index.ownedBy(hero.owner)) {
		const production = productionOf(entity)
		if (!production) continue
		for (let i = production.queue.length - 1; i >= 0; i--) {
			const item = production.queue[i]
			if (item.kind !== 'revive' || Number(item.id) !== hero.id) continue
			production.queue.splice(i, 1)
			giveBack(world, entity, item)
		}
	}
}

/**
 * Puts a fallen hero back into the world. One an altar was reviving (back by itself, bought back, by code) is taken out
 * of the altar's queue, what was paid for it given back
 *
 * @beta
 */
export function reviveHero(world: World, hero: Entity, at: Vec2): void {
	if (hero.alive || !hero.has(heroState)) return
	// what an altar was doing for it would come to nothing, holding the altar's queue, and paid for
	if (hero.reviving) dropRevives(world, hero)
	const point = (hero.flying ? world.air : world.nav).closestPoint(at, 8) ?? at
	hero.setAlive(true)
	hero.setInside(false)
	hero.reviving = false
	hero.health = hero.maxHealth
	hero.mana = hero.maxMana
	hero.clearBuffs()
	hero.keepOrders()
	for (const ability of hero.abilities) readyAgain(ability)
	hero.moveTo(point.x, point.z)
	hero.prevPos.x = point.x
	hero.prevPos.z = point.z
	const m = hero.get(moving)
	if (m) {
		m.status = 'idle'
		m.anchored = false
		m.ghost = false
		delete m.phased
		m.finalFacing = null
		m.speed = statsOf(world, hero).moveSpeed
		world.nav.addAgent(hero.id, point, agentParamsOf(hero, m.speed))
	}
	if (hero.get(fighting))
		Object.assign(hero.get(fighting)!, { cooldown: 0, swing: 0, swingTarget: 0, autoTarget: 0, lastAttacker: 0, guard: null, passive: false })
	world.events.emit(heroRevived, hero)
}

/**
 * A fallen hero waiting to come back: when it fell, and how long it waits, in seconds of the game
 *
 * @internal
 */
export const respawning = defineComponent<{ since: number; wait: number }>({ id: 'core.respawning' })

/**
 * How long until a fallen hero comes back by itself, in seconds: none for one that is not waiting
 *
 * @beta
 */
export function respawnIn(world: World, hero: Entity): number | undefined {
	const waiting = hero.get(respawning)
	return waiting && !hero.alive ? Math.max(0, waiting.since + waiting.wait - world.time) : undefined
}

/** A hero back, to those who see it */
export const toldRevived = replicateEvent(heroRevived, 'revived', (hero, view) => (view.knows(hero) ? { type: 'revived', id: hero.id } : undefined))

/** A hero's new level, to those who see it */
export const toldLevelUp = replicateEvent(heroLevelUp, 'levelUp', ({ hero, level }, view) =>
	view.knows(hero) ? { type: 'levelUp', id: hero.id, level } : undefined
)

/** Experience gained: its side's alone, an enemy sees a bar move, not why */
export const toldXp = replicateEvent(xpGained, 'xp', ({ hero, amount, level }, view) =>
	view.isAlly(hero.owner) ? { type: 'xp', id: hero.id, amount, level } : undefined
)

/**
 * A player's heroes, as their portraits show them (`PlayerState.own.heroes`): their level, health and mana, and how far
 * a fallen one is through being brought back, at an altar or by itself
 *
 * @beta
 */
export function heroSummaries(world: World, player: PlayerId): HeroSummary[] {
	const reviving = new Map<number, number>()
	for (const entity of world.index.ownedBy(player)) {
		const production = productionOf(entity)
		if (!production) continue
		for (const item of production.queue) if (item.kind === 'revive') reviving.set(Number(item.id), item.progress / item.duration)
	}
	return heroesOf(world, player).map((entity) => ({
		id: entity.id,
		type: entity.def.id,
		level: heroOf(entity)!.level,
		alive: entity.alive,
		health: entity.alive ? entity.health / entity.maxHealth : 0,
		mana: entity.alive && entity.maxMana > 0 ? entity.mana / entity.maxMana : 0,
		points: heroOf(entity)!.points,
		reviving: reviving.get(entity.id) ?? respawnProgress(world, entity),
		...(respawnIn(world, entity) !== undefined && { respawnIn: respawnIn(world, entity) }),
		reviveCost: entity.alive ? undefined : reviveCost(world, entity).cost
	}))
}

/** How far a fallen hero is through its wait to come back by itself, 0..1: none for one that is not waiting */
function respawnProgress(world: World, hero: Entity): number | undefined {
	const waiting = hero.get(respawning)
	if (!waiting || hero.alive) return undefined
	return waiting.wait > 0 ? Math.min(1, (world.time - waiting.since) / waiting.wait) : 1
}

// ---- the hero loop's events (the heroes pack's `packs/heroes/loop.ts`), here for the score to count

/**
 * A hero shared a kill as an assist (`heroAssists`): who, of whom, who killed it, and the gold its player was paid for it
 *
 * @beta
 */
export const heroAssisted = defineEngineEvent<{ hero: EntityId; type: string; player: PlayerId; victim: EntityId; killer?: EntityId; gold: number }>({
	id: 'core.heroAssisted',
	replicate: 'everyone'
})

/**
 * A hero killed another and is on a streak of this many since it last died
 *
 * @beta
 */
export const killStreak = defineEngineEvent<{ hero: EntityId; type: string; player: PlayerId; streak: number }>({
	id: 'core.killStreak',
	replicate: 'everyone'
})

/**
 * A hero on a streak fell (`HeroSettings.shutdownGold`): whose streak of how many, and the gold its killer's player was
 * paid on top of the kill for ending it
 *
 * @beta
 */
export const heroShutdown = defineEngineEvent<{ hero: EntityId; streak: number; killer?: EntityId; player?: PlayerId; gold: number }>({
	id: 'core.shutdown',
	replicate: 'everyone'
})

/**
 * A fallen hero was bought back (`buyBack`): who, for whom, at what cost
 *
 * @beta
 */
export const boughtBack = defineEngineEvent<{ hero: EntityId; type: string; player: PlayerId; cost: Cost }>({
	id: 'core.boughtBack',
	replicate: 'everyone'
})
