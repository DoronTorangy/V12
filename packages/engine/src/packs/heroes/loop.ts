/**
 * The hero loop of the heroes pack (items-and-spells plan, phase 4): assists, kill streaks and the shutdown that ends
 * one, and buyback. Who hurt a hero, or helped the hero that killed it (a heal, a shield, a buff), within the last
 * `HeroSettings.assistTime` seconds shares its kill's experience and is paid for it; a hero's kills in a row without
 * dying make its death worth more to whoever ends it; a fallen hero comes back at once, for gold that grows with its
 * level, then waits a while to do it again. Each a setting of the pack with the game's own rule in its place
 */
import { bounty as bountyEvent, buffApplied, damaged, healed } from '#engine/engineEvents'
import { defineComponent } from '#engine/components'
import type { Entity, PlayerId } from '#engine/entity'
import { defineListener } from '#engine/events'
import { boughtBack, heroAssisted, heroShutdown, heroState, killStreak, respawning, reviveHero } from '#engine/hero'
import { homeOf } from '#engine/home'
import { engineMessage, type Message } from '#engine/messages'
import { earn, shortOf, spend } from '#engine/player'
import { summoned } from '#engine/summoned'
import { worthless } from '#engine/summons'
import type { World } from '#engine/world'

/**
 * Who of the heroes did a hero harm or good a moment ago, by id, and when (the game's time): `hurt` by its enemies,
 * `helped` by its allies (a heal, a shield, a buff). What its assists are found from (`heroAssists`). Saved with it
 *
 * @beta
 */
export interface AssistLog {
	/** The enemy heroes that hurt it, by id, and the last time each did */
	hurt: Record<string, number>
	/** The allied heroes that healed, shielded or buffed it, by id, and the last time each did */
	helped: Record<string, number>
}

/**
 * What a hero's harm and help a moment ago was (`AssistLog`), on the hero, while assists count (`HeroSettings.assistTime`)
 *
 * @beta
 */
export const assistLog = defineComponent<AssistLog>({ id: 'heroes.assists' })

/**
 * A hero's kills, deaths and assists, and its kills since it last died (`streak`): its tally, sent to everyone who
 * sees it, for a scoreboard
 *
 * @beta
 */
export interface HeroTally {
	/** Heroes it killed */
	kills: number
	/** Times it fell */
	deaths: number
	/** Heroes' kills it assisted (`heroAssists`) */
	assists: number
	/** Heroes it killed since it last died */
	streak: number
	/** The game's time it may buy itself back again (`buyBack`): none until it has */
	buybackAt?: number
}

/**
 * A hero's tally (`HeroTally`): kills, deaths, assists, its streak and when it may buy itself back
 *
 * @beta
 */
export const heroTally = defineComponent<HeroTally>({
	id: 'heroes.tally',
	replicate: 'everyone',
	same: (a, b) => a.kills === b.kills && a.deaths === b.deaths && a.assists === b.assists && a.streak === b.streak && a.buybackAt === b.buybackAt
})

/** The tally of a hero, made as it is first asked for */
function tallyOf(hero: Entity): HeroTally {
	let record = hero.get(heroTally)
	if (!record) hero.set(heroTally, (record = { kills: 0, deaths: 0, assists: 0, streak: 0 }))
	return record
}

/**
 * The hero behind what did something: itself, or the hero whose summon it is (`summoned.by`). None for what no hero
 * is behind (a tower, a creep)
 *
 * @beta
 */
export function heroBehind(world: World, entity: Entity | undefined): Entity | undefined {
	if (!entity) return undefined
	if (entity.has(heroState)) return worthless(entity) ? undefined : entity
	const master = world.get(entity.get(summoned)?.by)
	return master?.has(heroState) && !worthless(master) ? master : undefined
}

/** Writes down that `by` did `hero` harm or good now, and forgets what is past counting */
function note(world: World, hero: Entity, kind: keyof AssistLog, by: Entity): void {
	const window = world.settings.heroes.assistTime
	if (!(window > 0) || by === hero) return
	let log = hero.get(assistLog)
	if (!log) hero.set(assistLog, (log = { hurt: {}, helped: {} }))
	const list = log[kind]
	for (const id in list) if (list[id] < world.time - window) delete list[id]
	list[by.id] = world.time
}

/**
 * The heroes who assisted the kill of `victim` by `killer` as the engine counts them: the enemies of the victim that
 * hurt it within the last `HeroSettings.assistTime` seconds, and the allies of the killer's hero that healed, shielded
 * or buffed it within as long; neither the killer nor its hero, nor what is no hero (an illusion). By id, the same on
 * every machine. What `HeroSettings.assists` is given to keep or change
 *
 * @beta
 */
export function foundAssists(world: World, victim: Entity, killer: Entity | undefined): Entity[] {
	const window = world.settings.heroes.assistTime
	if (!(window > 0)) return []
	const since = world.time - window
	const killerHero = heroBehind(world, killer)
	const ids = new Set<number>()
	const hurt = victim.get(assistLog)?.hurt
	for (const id in hurt) if (hurt[id] >= since) ids.add(Number(id))
	const helped = killerHero?.get(assistLog)?.helped
	for (const id in helped) if (helped[id] >= since) ids.add(Number(id))
	const found: Entity[] = []
	for (const id of [...ids].sort((a, b) => a - b)) {
		const hero = world.entities.get(id)
		if (!hero || hero === killer || hero === killerHero || hero === victim || !hero.has(heroState) || worthless(hero)) continue
		if (!world.areEnemies(hero.owner, victim.owner)) continue
		found.push(hero)
	}
	return found
}

/**
 * The heroes who assist the kill of `victim` by `killer`: those the engine found (`foundAssists`), as the game's rule
 * keeps them (`HeroSettings.assists`). None for a victim that is no hero, nor in a game without the heroes pack
 *
 * @beta
 */
export function heroAssists(world: World, victim: Entity, killer: Entity | undefined): Entity[] {
	if (!victim.has(heroState) || worthless(victim) || !(world.settings.heroes.assistTime > 0)) return []
	return [...world.settings.heroes.assists(world, victim, killer, foundAssists(world, victim, killer))]
}

/** Pays a player gold for a kill, told as a bounty is (the score counts it as one) */
function pay(world: World, player: PlayerId, victim: Entity, amount: number): number {
	const { currency } = world.registry
	const gold = Math.round(amount)
	if (!currency || !(gold > 0)) return 0
	earn(world.player(player).resources, currency, gold)
	world.events.emit(bountyEvent, { entity: victim, player, amount: gold })
	return gold
}

/**
 * A hero fell to `killer`, with these assisting: their records, the streaks (the killer's hero one more, the victim's
 * ended, its killer paid the shutdown for it), and the assists' gold. The pack's `death` hook, after the experience
 *
 * @beta
 */
export function settleHeroKill(world: World, victim: Entity, killer: Entity | undefined, assists: readonly Entity[]): void {
	const settings = world.settings.heroes
	const own = tallyOf(victim)
	const streak = own.streak
	own.deaths++
	own.streak = 0
	// the victim's log is of this life
	victim.remove(assistLog)
	const enemy = killer && world.areEnemies(killer.owner, victim.owner) ? killer : undefined
	const killerHero = heroBehind(world, enemy)
	if (killerHero) {
		const record = tallyOf(killerHero)
		record.kills++
		record.streak++
		world.events.emit(killStreak, { hero: killerHero.id, type: killerHero.def.id, player: killerHero.owner, streak: record.streak })
	}
	// what ending its streak is worth, to whoever ended it
	const worth = streak > 0 ? settings.shutdownGold(world, victim, streak) : 0
	if (worth > 0) {
		const gold = enemy ? pay(world, enemy.owner, victim, worth) : 0
		world.events.emit(heroShutdown, { hero: victim.id, streak, ...(enemy && { killer: enemy.id, player: enemy.owner }), gold })
	}
	const each = assists.length ? settings.assistGold(world, victim, killer, assists) : 0
	for (const hero of assists) {
		tallyOf(hero).assists++
		const gold = pay(world, hero.owner, victim, each)
		world.events.emit(heroAssisted, {
			hero: hero.id,
			type: hero.def.id,
			player: hero.owner,
			victim: victim.id,
			...(killer && { killer: killer.id }),
			gold
		})
	}
}

/**
 * What a hero's harm and help is noted from, while assists count: a hero hurt by an enemy hero (or its summon), healed
 * by an ally's, given a buff (a shield among them) by an ally's that is no harm
 */
export const assistListeners = [
	defineListener({
		id: 'heroes.assists.hurt',
		event: damaged,
		run(world, { target, source, amount }) {
			if (amount <= 0 || !target.has(heroState) || !source) return
			const by = heroBehind(world, source)
			if (by && world.areEnemies(by.owner, target.owner)) note(world, target, 'hurt', by)
		}
	}),
	defineListener({
		id: 'heroes.assists.healed',
		event: healed,
		run(world, { target, source, amount }) {
			if (amount <= 0 || !target.has(heroState) || !source) return
			const by = heroBehind(world, source)
			if (by && world.areAllies(by.owner, target.owner)) note(world, target, 'helped', by)
		}
	}),
	defineListener({
		id: 'heroes.assists.buffed',
		event: buffApplied,
		run(world, { target, source, buff }) {
			if (!target.has(heroState) || !source || world.registry.buff(buff).harmful) return
			const by = heroBehind(world, source)
			if (by && world.areAllies(by.owner, target.owner)) note(world, target, 'helped', by)
		}
	})
]

/**
 * Why a fallen hero cannot be bought back now, or undefined when it can: a living one, one being revived at an altar,
 * one the game has no buyback for, one waiting out its last, one whose player is short of its price
 *
 * @beta
 */
export function buybackRefusal(world: World, hero: Entity): Message | undefined {
	if (hero.alive || !hero.has(heroState) || hero.reviving) return engineMessage('cannotDoThat')
	const cost = world.settings.heroes.buybackCost(world, hero)
	if (!cost) return engineMessage('noBuyback')
	const at = hero.get(heroTally)?.buybackAt
	if (at !== undefined && at > world.time) return engineMessage('buybackNotReady', { seconds: Math.ceil(at - world.time) })
	const short = shortOf(world.player(hero.owner).resources, cost)
	if (short) return engineMessage('notEnough', { resource: short })
	return undefined
}

/**
 * Buys a fallen hero back (`HeroSettings.buybackCost`): its player pays, it is back at once at its side's home (where it
 * fell when there is none), its wait to come back by itself over, and it may not again for `buybackCooldown`
 * seconds. False, and the player told why, where it cannot (`buybackRefusal`)
 *
 * @beta
 */
export function buyBack(world: World, hero: Entity): boolean {
	const refusal = buybackRefusal(world, hero)
	if (refusal) {
		world.message(hero.owner, refusal)
		return false
	}
	const cost = world.settings.heroes.buybackCost(world, hero)!
	spend(world, hero.owner, cost, 'buyback', hero.def.id)
	tallyOf(hero).buybackAt = world.time + world.settings.heroes.buybackCooldown
	// the timer of its coming back by itself comes to nothing (`respawnPack`)
	hero.remove(respawning)
	reviveHero(world, hero, homeOf(world, hero.owner, hero.pos) ?? hero.pos)
	world.events.emit(boughtBack, { hero: hero.id, type: hero.def.id, player: hero.owner, cost })
	return true
}
