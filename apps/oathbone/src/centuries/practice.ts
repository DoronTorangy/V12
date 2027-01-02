/**
 * The practice field: the whole map with nobody on it but the player, and what they ask for. Any hero at any level, everything ready again at once, and
 * somebody to try it on: a dummy of straw, or a hero of either side who stands there or fights. Each is a command of the debug tools, which a match that is
 * no practice refuses (`practiceOf`), whoever sends it
 */
import {
	applyBuff,
	bool,
	type BuffDef,
	changePool,
	createItem,
	damaged,
	defineComponent,
	defineHook,
	defineListener,
	type Entity,
	exactMath,
	fighting,
	giveItem,
	grantAbility,
	heroOf,
	heroState,
	homeOf,
	inventorySlots,
	learn,
	number,
	oneOf,
	optional,
	type PlayerId,
	restoreCharges,
	reviveHero,
	setHeroLevel,
	string,
	type SystemDef,
	type UnitTypeDef,
	type Vec2,
	type World
} from '@v12-engine/engine'
import { defineDebugCommand } from '@v12-engine/engine/debug'
import { isHeroId } from './heroes/index'
import { begin, heroOfPlayer, type Pick } from './match'
import { LAST_LEVEL, sideOf, SIDES } from './numbers'
import { VOW_IDS } from './vows'

/** The dummy of straw */
export const DUMMY = 'rc.strawman'
const STRAW = 'rc.straw'
/** The level one begins at: everything a hero can do is there to be tried */
const BEGINS = 6
/** Seconds unhurt until whoever stands there is whole again and back in their place */
const MENDS = 3
/** The most dummies at once */
const DUMMIES = 10
/** How far from the hero somebody is put, and how far beside each other */
const PUT = { ahead: 4.5, beside: 1.7 }
/** Seconds a hero is down here */
export const SOON = 3

interface Practice {
	/** Whose it is: none in a match */
	player?: PlayerId
	/** Whether minions walk */
	waves: boolean
	/** What the hero has done since they last began to hit: over when nothing was hurt for `MENDS` */
	dealt: { total: number; from: number; at: number }
}
const practice = defineComponent<Practice>({
	id: 'rc.practice',
	default: () => ({ waves: false, dealt: { total: 0, from: 0, at: -Infinity } })
})
/** Stands where they were put, and is put back there */
const stands = defineComponent<Vec2>({ id: 'rc.stands' })
/** A hero taken off the field, who has not fallen and does not wait to come back */
const replaced = defineComponent<true>({ id: 'rc.replaced' })

/** The practice this is, if it is one */
export const practiceOf = (world: World): (Practice & { player: PlayerId }) | undefined => {
	const now = world.state(practice)
	return now.player === undefined ? undefined : (now as Practice & { player: PlayerId })
}
export const spotOf = (hero: Entity): Vec2 | undefined => hero.get(stands)

/** Everything a hero's points go into, one after the other, as far as they go */
function learnAll(world: World, hero: Entity): void {
	for (let spent = true; spent;) spent = hero.def.hero!.learns!.map((id) => learn(world, hero, id)).some(Boolean)
}
const vowOf = (hero: Entity): string | undefined => hero.abilities.find(({ id }) => VOW_IDS.includes(id))?.id

/** Out of the world for good, with no death told of it */
function away(world: World, one: Entity): void {
	// (a hero who is down waits out of the world: only who stands can be taken out of it)
	if (!one.alive && one.has(heroState)) reviveHero(world, one, one.pos)
	one.set(replaced, true)
	world.kill(one, undefined, false, 'removed')
}

/** A hero put down at a level with all they can have learned by it. At the first the one point is the player's to spend */
function put(world: World, player: PlayerId, { hero, vow }: Pick, level: number, at: Vec2): Entity {
	const one = world.spawn(hero, player, at)
	grantAbility(world, one, VOW_IDS.includes(vow) ? vow : VOW_IDS[0])
	setHeroLevel(world, one, level)
	if (level > 1) learnAll(world, one)
	one.health = one.maxHealth
	one.mana = one.maxMana
	return one
}

/** The player's hero made anew, as somebody else or at another level, where they stood and with what they carried */
function remake(world: World, player: PlayerId, asked: { hero?: string; vow?: string; level?: number }): void {
	const before = heroOfPlayer(world, player)
	if (!before) return
	const at = before.alive ? { ...before.pos } : (homeOf(world, player) ?? { ...before.pos })
	const { facing } = before
	const carried = (before.get(inventorySlots) ?? []).flatMap((slot) => (slot ? [{ item: slot.item, charges: slot.charges }] : []))
	const level = Math.min(Math.max(Math.round(asked.level ?? heroOf(before)?.level ?? 1), 1), LAST_LEVEL)
	const pick = { hero: isHeroId(asked.hero) ? asked.hero : before.def.id, vow: asked.vow ?? vowOf(before) ?? VOW_IDS[0] }
	// what the one before called goes with them
	for (const one of [...world.index.ownedBy(player)]) if (one.alive && one !== before) away(world, one)
	away(world, before)
	const hero = put(world, player, pick, level, at)
	hero.facing = facing
	for (const { item, charges } of carried) giveItem(world, hero, createItem(world, item, charges))
	hero.health = hero.maxHealth
	hero.mana = hero.maxMana
}

/** Ready for anything: whole, with all their mana, and everything they can do and carry ready */
function whole(world: World, hero: Entity): void {
	if (!hero.alive) reviveHero(world, hero, homeOf(world, hero.owner) ?? hero.pos)
	hero.health = hero.maxHealth
	hero.mana = hero.maxMana
	for (const [pool, { max, regen }] of Object.entries(hero.def.pools ?? {})) if (regen) changePool(world, hero, pool, max)
	for (const state of hero.abilities) {
		state.cooldown = 0
		restoreCharges(world, hero, state.id)
	}
	for (const slot of hero.get(inventorySlots) ?? []) if (slot?.state) slot.state.cooldown = 0
}

/** A free place before the hero, the next ones beside it */
function ahead(world: World, hero: Entity, nth: number): Vec2 {
	const beside = Math.ceil(nth / 2) * (nth % 2 ? 1 : -1) * PUT.beside
	const [x, z] = [exactMath.sin(hero.facing), exactMath.cos(hero.facing)]
	const at = { x: hero.pos.x + x * PUT.ahead + z * beside, z: hero.pos.z + z * PUT.ahead - x * beside }
	return world.nav.closestPoint(at, 6) ?? { ...hero.pos }
}

const dummiesOf = (world: World): Entity[] => [...world.units.values()].filter((one) => one.alive && one.def.id === DUMMY)
/** The heroes who were asked for, by the seats they sit in */
const guests = (world: World, mine: PlayerId): Entity[] => [...world.index.with(heroState)].filter((one) => one.def.hero && one.owner !== mine)

/** A practice, and its player with the hero they picked; nobody else is there */
export function beginPractice(world: World, player: PlayerId, pick?: Partial<Pick>): void {
	const now = world.state(practice)
	now.player = player
	world.debugPlayers.add(player)
	begin(world, { [player]: pick ?? {} }, [player])
	remake(world, player, { level: BEGINS })
}

/** A command of the practice's own: nothing where there is none, or from anybody but its player */
const inPractice = (world: World, player: PlayerId): boolean => practiceOf(world)?.player === player

/** Another hero, vow or level: what is left out stays */
export const asCommand = defineDebugCommand(
	'rc.practice.as',
	{ hero: optional(string), vow: optional(string), level: optional(number) },
	(world, player, { hero, vow, level }) => {
		if (inPractice(world, player)) remake(world, player, { hero, vow, level })
	}
)
export const wholeCommand = defineDebugCommand('rc.practice.whole', {}, (world, player) => {
	const hero = heroOfPlayer(world, player)
	if (hero && inPractice(world, player)) whole(world, hero)
})
export const dummyCommand = defineDebugCommand('rc.practice.dummy', {}, (world, player) => {
	const hero = heroOfPlayer(world, player)
	const there = dummiesOf(world).length
	if (!hero?.alive || !inPractice(world, player) || there >= DUMMIES) return
	const foes = SIDES[sideOf(world.player(player).team) === 'sworn' ? 'forsworn' : 'sworn']
	const dummy = world.spawn(DUMMY, foes.keeper, ahead(world, hero, there))
	dummy.facing = hero.facing + Math.PI
	dummy.set(stands, { ...dummy.pos })
	applyBuff(world, dummy, STRAW, Infinity, dummy)
})
/** A hero of either side, as strong as one's own, who stands there or fights */
export const guestCommand = defineDebugCommand(
	'rc.practice.guest',
	{ hero: string, side: oneOf('foe', 'friend'), fights: bool },
	(world, player, { hero: id, side, fights }) => {
		const hero = heroOfPlayer(world, player)
		if (!hero?.alive || !inPractice(world, player) || !isHeroId(id)) return
		const own = sideOf(world.player(player).team)
		const seats: readonly number[] = SIDES[(side === 'friend') === (own === 'sworn') ? 'sworn' : 'forsworn'].seats
		const seat = seats.find((one) => world.players.has(one) && !heroOfPlayer(world, one))
		if (seat === undefined) return
		const guest = put(world, seat, { hero: id, vow: VOW_IDS[0] }, heroOf(hero)!.level, ahead(world, hero, guests(world, player).length))
		guest.facing = side === 'foe' ? hero.facing + Math.PI : hero.facing
		if (fights) world.computers.seat(seat)
		else guest.set(stands, { ...guest.pos })
	}
)
/** Everybody who was asked for goes again */
export const clearCommand = defineDebugCommand('rc.practice.clear', {}, (world, player) => {
	if (!inPractice(world, player)) return
	for (const dummy of dummiesOf(world)) away(world, dummy)
	for (const guest of guests(world, player)) {
		world.computers.unseat(guest.owner)
		for (const one of [...world.index.ownedBy(guest.owner)]) if (one.alive && one !== guest) away(world, one)
		away(world, guest)
	}
})
/** Minions walk, or those there are go and no more come */
export const wavesCommand = defineDebugCommand('rc.practice.waves', { on: bool }, (world, player, { on }) => {
	if (!inPractice(world, player)) return
	world.state(practice).waves = on
	if (!on) for (const one of [...world.units.values()]) if (one.alive && one.def.tags?.includes('minion')) away(world, one)
})
/** To where one buys, or to the middle of the field */
export const goCommand = defineDebugCommand('rc.practice.go', { to: oneOf('home', 'middle') }, (world, player, { to }) => {
	const hero = heroOfPlayer(world, player)
	if (!hero?.alive || !inPractice(world, player)) return
	const middle = { x: world.terrain.width / 2, z: world.terrain.depth / 2 }
	const at = to === 'home' ? homeOf(world, player) : world.nav.closestPoint(middle, 12)
	if (at) world.place(hero, at)
})

export const practiceCommands = [asCommand, wholeCommand, dummyCommand, guestCommand, clearCommand, wavesCommand, goCommand]
export const practiceComponents = [practice, stands, replaced]

export const practiceUnits: UnitTypeDef[] = [
	{
		id: DUMMY,
		name: 'Straw Man',
		kind: 'unit',
		radius: 0.55,
		tags: ['dummy'],
		stats: { health: 3000, armor: 40, magicResist: 40, moveSpeed: 0 },
		sight: 0
	}
]
export const practiceBuffs: BuffDef[] = [
	{ id: STRAW, name: 'Straw', description: 'It cannot be beaten, and is whole again a moment after', minHealth: 1, dispellable: false }
]

export const practiceHooks = [
	// (after the heroes pack has said that the fallen wait)
	defineHook({
		hook: 'fallenHero',
		id: 'rc.replaced',
		run(_world, event) {
			if (event.entity.has(replaced)) event.stays = false
		}
	})
]

export const practiceListeners = [
	defineListener({
		event: damaged,
		id: 'rc.practice.dealt',
		run(world, { target, source, amount }) {
			const now = practiceOf(world)
			if (!now || source?.owner !== now.player || amount <= 0 || !world.areEnemies(target.owner, source.owner)) return
			const { dealt } = now
			if (world.time - dealt.at > MENDS) [dealt.total, dealt.from] = [0, world.time]
			dealt.total += amount
			dealt.at = world.time
		}
	})
]

export const practiceSystems: SystemDef[] = [
	{
		name: 'rc.practice',
		every: 5,
		update(world) {
			if (!practiceOf(world)) return
			for (const one of world.index.with(stands)) {
				if (!one.alive) continue
				const combat = one.get(fighting)
				if (combat) combat.passive = true
				if (world.time - one.hurtAt < MENDS) continue
				one.health = one.maxHealth
				one.mana = one.maxMana
				const spot = one.get(stands)!
				if ((one.pos.x - spot.x) ** 2 + (one.pos.z - spot.z) ** 2 > 0.25) world.place(one, spot)
			}
		}
	}
]

/** What the panel shows of it (`look/practice.tsx`) */
export interface PracticeTold {
	waves: boolean
	noCooldowns: boolean
	noManaCosts: boolean
	invulnerable: boolean
	speed: number
	night: boolean
	dummies: number
	guests: number
	/** What the hero has done lately, and a second of it */
	dealt: { total: number; second: number }
}
export function practiceTold(world: World, player: PlayerId): PracticeTold | undefined {
	const now = practiceOf(world)
	if (now?.player !== player) return undefined
	const { noCooldowns, noManaCosts, invulnerable, speed } = world.cheats
	const { total, from, at } = now.dealt
	return {
		waves: now.waves,
		noCooldowns,
		noManaCosts,
		invulnerable,
		speed,
		night: world.clock.night,
		dummies: dummiesOf(world).length,
		guests: guests(world, player).length,
		// (a single blow is no time at all: told as what it did in a second)
		dealt: { total: Math.round(total), second: Math.round(total / Math.max(1, at - from)) }
	}
}
