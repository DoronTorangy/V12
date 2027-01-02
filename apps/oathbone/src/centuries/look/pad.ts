/**
 * The mode by a controller. The left stick walks the hero, the right one aims, the right trigger strikes whoever is locked on to: the one aimed at, else
 * who was last hit, else the nearest hero, else the minion about to fall. An ability's button pressed short casts it at them; held, it is aimed (by the
 * right stick, or by the left one, as the thumb is on the button) and goes off as it is let go of. What each button is, is an action (`padActions`), to be
 * put elsewhere like any key
 */
import {
	abilityAim,
	type AbilityAim,
	type ActionDef,
	type EntityView,
	type GameClient,
	type GameClientApi,
	type GameFramePhase,
	inputDevice,
	onInputDevice,
	type PadPlay,
	type PadPress,
	snapAim,
	StickWalk
} from '@v12-engine/client'
import type { Vec2 } from '@v12-engine/engine'
import { createSignal } from 'solid-js'
import { HERO_IDS } from '../heroes/index'
import { VOW_IDS } from '../vows'
import { ownHero } from './hand'
import { OWN_BUTTONS, PAD_BUTTONS_OF } from './padButtons'
import { toggleShop } from './shop'

const whole = (client: unknown) => client as GameClient
type Own = keyof typeof OWN_BUTTONS extends `rc.pad.${infer Id}` ? Id : never
const own = (id: Own, label: string, more: Partial<ActionDef<GameClientApi>> = {}): ActionDef<GameClientApi> => ({
	id: `rc.pad.${id}`,
	label,
	group: 'Controller',
	default: [],
	pad: OWN_BUTTONS[`rc.pad.${id}`],
	...more
})
const HELD = { held: true, run: () => true }

/** What the buttons do that no key does: a list of their own among the keys */
export const padActions: ActionDef<GameClientApi>[] = [
	own('attack', 'Attack', {
		hint: 'Strikes whoever is marked, for as long as it is held. Walk between the blows with the left stick',
		...HELD
	}),
	own('minions', 'Attack minions', { hint: 'Strikes the minion nearest to falling', ...HELD }),
	own('towers', 'Attack buildings', { hint: 'Strikes the nearest tower or gate', ...HELD }),
	own('vow', 'Your vow'),
	own('home', 'The way home'),
	own('ping', 'Ping wheel', { hint: 'Hold it, point with the right stick, let go', held: true }),
	own('look', 'Back to your hero', {
		run: (client) => {
			const hero = ownHero(client)
			if (hero) whole(client).follow(hero.id)
			return true
		}
	}),
	own('practice', 'The practice panel', {
		run: ({ state }) => !!(state.report as { match?: { practice?: unknown } }).match?.practice && (setPanel(true), true)
	})
]

/** Whether the practice field's panel has the controller */
const [panel, setPanel] = createSignal(false)
export const panelHeld = panel
export const leavePanel = (): void => void setPanel(false)

/** The key of an action to show, or, while a controller is used, its button */
export const keyOr = (client: { keys: { key(id: string): string } }, action: string, key: string): string =>
	inputDevice() === 'gamepad' ? client.keys.key(action) : key

/** Seconds a button is down before it is held, and not tapped: from then on the left stick aims too */
const HOLD = 0.22
/** Cells an aim goes to where the reach has no end */
const FAR = 14
/** And where it has none of its own */
const SHORT = 5
/** Cells about a spot within which it goes to somebody who stands there */
const NEAR = 1.6
/** Cells past the hero's own reach within which somebody is locked on to */
const SIGHT = 4.5
/** Seconds between two looks at who that is, and what is added to a swing before it is walked away from */
const LOOKS = 0.1
const SWUNG = 0.12

interface Aiming {
	code: string
	id: string
	how: AbilityAim
	held: number
	/** The way aimed, once a stick said one: as long as it was pushed */
	way?: Vec2
	/** For what is aimed along two points: the way to the first, by the left stick, and the first once the right one draws the line from it */
	toward?: Vec2
	start?: Vec2
}
interface Play {
	walk: StickWalk
	aiming?: Aiming
	locked?: EntityView
	/** Who was aimed at by the stick, and who was last struck */
	chosen?: number
	struck?: number
	looked: number
	/** The blow under way: on whom, when it has fallen, and when the next one can */
	blow?: { on: number; falls: number; next: number }
	clock: number
	wheel?: string
	/** The view is on the hero by the controller, and goes back to how it was */
	follows?: boolean
	mark?: { id: number; off(): void }
}
const plays = new WeakMap<object, Play>()
const playOf = (client: GameClientApi): Play => {
	let play = plays.get(client.state)
	if (!play) {
		const made: Play = (play = { walk: new StickWalk(), looked: 0, clock: 0 })
		plays.set(client.state, made)
		const off = onInputDevice((device) => device === 'keyboard' && rest(client, made))
		client.onStop(off)
	}
	return play
}

const apart = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z)
const isHero = (one: EntityView) => HERO_IDS.includes(one.def.id)
const isMinion = (one: EntityView) => !!one.def.tags?.includes('minion')
const alive = (one: EntityView | undefined): one is EntityView => !!one && one.health > 0 && !one.hidden && one.state.visible
const ahead = (one: EntityView): Vec2 => ({ x: Math.sin(one.state.facing), z: Math.cos(one.state.facing) })

/** The controller put down, or taken by a window: nothing is aimed or marked by it any more */
function rest(client: GameClientApi, play: Play): void {
	play.walk.forget()
	play.blow = undefined
	if (play.aiming) cancel(client, play)
	mark(client, play, undefined)
	if (play.follows && inputDevice() === 'keyboard') {
		play.follows = false
		client.follow(null)
	}
}

// ---- who is struck

/** The enemies near enough to be struck soon */
function foes({ state }: GameClientApi, hero: EntityView, reach: number): EntityView[] {
	const found: EntityView[] = []
	for (const one of state.entities.values())
		if (alive(one) && (one.isUnit || one.isBuilding) && state.isEnemy(one) && apart(one.pos, hero.pos) - (one.def.radius ?? 0) <= reach)
			found.push(one)
	return found
}
const reachOf = (hero: EntityView) => (hero.stats.attackRange ?? 1) + (hero.def.radius ?? 0)
/** Hits left in somebody: a minion with one is there to be taken */
const hitsLeft = (hero: EntityView, one: EntityView) => one.health / Math.max((hero.stats.attackDamage ?? 1) * 0.85, 1)

function lockOn(client: GameClientApi, play: Play, hero: EntityView, only?: 'minions' | 'towers'): EntityView | undefined {
	const reach = reachOf(hero) + SIGHT
	const near = foes(client, hero, reach)
	const nearest = (some: EntityView[]) =>
		snapAim(
			hero.pos,
			undefined,
			some.map((entity) => ({ entity })),
			{ range: reach }
		)
	if (only === 'towers') return nearest(near.filter((one) => one.isBuilding))
	const weakest = (some: EntityView[]) => {
		const last = some.filter((one) => hitsLeft(hero, one) <= 1)
		return nearest(last.length ? last : some)
	}
	const minions = near.filter((one) => !isHero(one) && !one.isBuilding)
	if (only === 'minions') return weakest(minions)
	const way = play.aiming ? undefined : whole(client).pad.way('right')
	if (way) {
		const aimed = snapAim(
			hero.pos,
			way,
			near.map((entity) => ({ entity, weight: isHero(entity) ? 2 : hitsLeft(hero, entity) <= 1 ? 1.3 : 1 })),
			{ range: reach, cone: 0.5 }
		)
		play.chosen = aimed?.id
		if (aimed) return aimed
	}
	for (const id of [play.chosen, play.struck]) {
		const one = near.find((each) => each.id === id)
		if (one) return one
	}
	return nearest(near.filter(isHero)) ?? weakest(minions.filter(isMinion)) ?? weakest(minions) ?? nearest(near)
}

/** The mark on who is locked on to: a line around them and a sign over their head */
function mark(client: GameClientApi, play: Play, one: EntityView | undefined): void {
	if (play.mark?.id === one?.id) return
	play.mark?.off()
	play.mark = undefined
	if (!one) return
	const line = client.outline(one.id, { color: [1, 0.8, 0.3], width: 2.5, throughWalls: true })
	const sign = document.createElement('div')
	sign.dataset.rcLock = ''
	sign.innerHTML =
		'<svg width="34" height="24" viewBox="0 0 34 24" style="display:block;filter:drop-shadow(0 1px 2px #000)"><path d="M3 3 L17 20 L31 3 L17 9.5 Z" fill="#ffd257" stroke="#2a1602" stroke-width="2" stroke-linejoin="round"/></svg>'
	const pin = client.attach(sign, { entity: one.id, height: (one.def.radius ?? 0.5) * 2 + 3.2 })
	play.mark = {
		id: one.id,
		off: () => {
			line.remove()
			pin.remove()
		}
	}
}

// ---- what is cast

/** What a button casts: one of the four, what is carried, the vow, the way home */
function spellOf(client: GameClientApi, { code, held }: PadPress): { id: string; begin: () => void } | undefined {
	const is = (action: string) => client.keys.isPadAction(action, code, held)
	const told = client.ui.slot('hero')
	if (!told) return undefined
	const ability = (id: string | undefined) => (id === undefined ? undefined : { id, begin: () => client.controller.press(`ability:${id}`) })
	for (let i = 0; i < 4; i++) if (is(`hero.ability.${i + 1}`)) return ability(told.abilities[i]?.id)
	if (is('rc.pad.vow')) return ability(told.innate.find(({ id }) => VOW_IDS.includes(id))?.id)
	if (is('rc.pad.home')) return ability(told.innate.find(({ id }) => id === 'recall')?.id)
	for (let i = 0; i < 6; i++) {
		if (!is(`hero.slot.${i + 1}`)) continue
		const item = told.items[i]
		const cast = item?.usable ? client.session.registry.item(item.item).ability : undefined
		return item && cast ? { id: cast, begin: () => client.controller.useItem(item.id) } : undefined
	}
	return undefined
}

function cancel(client: GameClientApi, play: Play): void {
	play.aiming = undefined
	if (client.controller.mode.kind === 'ability') client.controller.cancel()
	whole(client).pointer = null
}

const LINE = 6
/** The first of two points: where the left stick says, else under who is locked on to, else ahead */
function firstOf(client: GameClientApi, play: Play, hero: EntityView, { how, toward }: Aiming): Vec2 {
	const range = Math.min(how.range, FAR)
	const { locked } = play
	if (!toward && locked && alive(locked)) {
		const far = apart(locked.pos, hero.pos)
		const share = Math.min(1, range / Math.max(far, 0.01))
		return { x: hero.pos.x + (locked.pos.x - hero.pos.x) * share, z: hero.pos.z + (locked.pos.z - hero.pos.z) * share }
	}
	const way = toward ?? whole(client).pad.way('left') ?? ahead(hero)
	const reach = toward ? range : range / 2
	return { x: hero.pos.x + way.x * reach, z: hero.pos.z + way.z * reach }
}
/** The second: the way the right stick draws it, else on away from the hero */
function secondOf(hero: EntityView, start: Vec2, way: Vec2 | undefined): Vec2 {
	const from = way ?? (apart(start, hero.pos) > 0.5 ? { x: start.x - hero.pos.x, z: start.z - hero.pos.z } : ahead(hero))
	const long = Math.hypot(from.x, from.z) || 1
	return { x: start.x + (from.x / long) * LINE, z: start.z + (from.z / long) * LINE }
}

/** The hero's own of what an ability goes off from, as its rules pick it (`ProxyOrigin`) */
function originsOf(client: GameClientApi, hero: EntityView, { proxy, pick }: NonNullable<AbilityAim['origin']>): EntityView[] {
	const own = [...client.state.entities.values()].filter((one) => one.def.id === proxy && one.owner === hero.owner && one.health > 0)
	own.sort((a, b) => a.id - b.id)
	return pick === 'newest' ? own.slice(-1) : pick === 'oldest' ? own.slice(0, 1) : own
}

/** Where what is aimed goes, and on whom: where the stick says, else to who is locked on to, else ahead */
function aimedAt(client: GameClientApi, play: Play, hero: EntityView, { how, way }: Aiming): { point: Vec2; target?: EntityView } {
	// (a jump says no reach: only the way counts)
	const range = how.range > 0.5 ? Math.min(how.range, FAR) : SHORT
	const fitting = () =>
		[...client.state.entities.values()].filter(
			(one) => alive(one) && (one.isUnit || one.isBuilding) && apart(one.pos, hero.pos) - (one.def.radius ?? 0) <= range + 0.5 && how.fits(one)
		)
	const weigh = (some: EntityView[]) => some.map((entity) => ({ entity, weight: isHero(entity) ? 2 : 1 }))
	const to = (one: EntityView) => ({ point: { x: one.pos.x, z: one.pos.z }, target: one })
	const long = way ? Math.hypot(way.x, way.z) : 0
	const { locked } = play
	if (how.origin) {
		const own = originsOf(client, hero, how.origin)
		// (to one of its own: that one is pointed at)
		if (how.origin.target) {
			const one = snapAim(
				hero.pos,
				long ? way : undefined,
				own.map((entity) => ({ entity })),
				{ range: how.range, cone: Math.PI }
			)
			if (one) return to(one)
		} else if (own.length === 1 && how.range > FAR) {
			// (the reach has no end: what counts is the way from where it stands)
			const from = own[0].pos
			if (!long && locked && alive(locked)) return to(locked)
			return { point: secondOf(hero, { x: from.x, z: from.z }, long ? way : undefined) }
		}
	}
	if (way && long) {
		const along = { x: way.x / long, z: way.z / long }
		if (how.kind === 'unit') {
			const one = snapAim(hero.pos, way, weigh(fitting()), { range, cone: 0.7 })
			if (one) return to(one)
		}
		const foesThere = foes(client, hero, range + 1)
		if (how.kind === 'point') {
			const point = { x: hero.pos.x + along.x * range * long, z: hero.pos.z + along.z * range * long }
			const on = foesThere
				.filter((one) => apart(one.pos, point) < NEAR)
				.sort((a, b) => Number(isHero(b)) - Number(isHero(a)) || apart(a.pos, point) - apart(b.pos, point))[0]
			return on ? to(on) : { point }
		}
		const on = snapAim(hero.pos, way, weigh(foesThere), { range: range + 1, cone: 0.14 })
		return on ? to(on) : { point: { x: hero.pos.x + along.x * range, z: hero.pos.z + along.z * range } }
	}
	if (how.kind === 'unit') {
		if (locked && alive(locked) && how.fits(locked)) return to(locked)
		const some = fitting()
		// (what is for one's own goes to who needs it most)
		const friends = some.filter((one) => isHero(one) && !client.state.isEnemy(one)).sort((a, b) => a.health / a.maxHealth - b.health / b.maxHealth)
		const one = friends[0] ?? snapAim(hero.pos, undefined, weigh(some), { range })
		if (one) return to(one)
	} else if (locked && alive(locked) && apart(locked.pos, hero.pos) <= range + 1) return to(locked)
	const along = whole(client).pad.way('left') ?? ahead(hero)
	const far = Math.hypot(along.x, along.z) || 1
	const reach = Math.min(range, how.kind === 'point' ? 6 : range)
	return { point: { x: hero.pos.x + (along.x / far) * reach, z: hero.pos.z + (along.z / far) * reach } }
}

function cast(client: GameClientApi, play: Play): void {
	const { aiming } = play
	const hero = ownHero(client)
	play.aiming = undefined
	const { controller } = client
	if (!aiming || !hero || controller.mode.kind !== 'ability') return cancel(client, play)
	if (aiming.how.kind === 'vector') {
		const start = aiming.start ?? firstOf(client, play, hero, aiming)
		if (!aiming.start) controller.confirmAbility(start, undefined, false)
		controller.confirmAbility(secondOf(hero, start, aiming.start && aiming.way), undefined, false)
	} else {
		const { point, target } = aimedAt(client, play, hero, aiming)
		controller.confirmAbility(point, target, false)
	}
	if (controller.mode.kind === 'ability') controller.cancel()
	whole(client).pointer = null
	// (it stops for the cast: the stick, still pushed, walks on with an order of its own)
	play.walk.forget()
	play.blow = undefined
	whole(client).pad.rumble({ weak: 0.35, seconds: 0.07 })
}

// ---- the buttons

function hear(press: PadPress, client: GameClientApi): boolean {
	const play = playOf(client)
	const { code, button, down, repeat, held } = press
	if (!down) {
		if (play.aiming?.code === code) cast(client, play)
		if (play.wheel === code) {
			play.wheel = undefined
			client.pingWheel.release()
		}
		return false
	}
	if (play.aiming) {
		// (another button gives it up: B, or the trigger that strikes nobody)
		if (!repeat && button !== 'RT' && (button === 'B' || button === 'LT')) cancel(client, play)
		return true
	}
	if (repeat) return true
	const hero = ownHero(client)
	if (!hero || hero.health <= 0) return false
	if (client.keys.isPadAction('rc.pad.ping', code, held)) {
		const { pad } = whole(client)
		const over = play.locked ?? hero
		pad.aim(over.pos)
		const at = whole(client).pointer
		if (at && client.pingWheel.show(at, over.pos)) play.wheel = code
		whole(client).pointer = null
		return true
	}
	// (it opens anywhere: the client's own way opens it only where it sells)
	if (client.keys.isPadAction('hero.shop', code, held)) return toggleShop(client)
	const spell = spellOf(client, press)
	if (!spell) return false
	const how = abilityAim(client, hero, spell.id)
	spell.begin()
	if (client.controller.mode.kind === 'ability') play.aiming = { code, id: spell.id, how, held: 0 }
	return true
}

export const padPlay: PadPlay = { cursor: false, actions: PAD_BUTTONS_OF, hear }

// ---- the frame

export const padPhase: GameFramePhase = {
	name: 'rc.pad',
	run({ dt }, api) {
		const client = whole(api)
		const play = plays.get(api.state)
		if (inputDevice() !== 'gamepad') return
		const now = play ?? playOf(api)
		const { pad } = client
		if (!pad.on || client.inputLocked) return rest(api, now)
		now.clock += dt
		const hero = ownHero(api)
		if (!hero || hero.health <= 0) {
			rest(api, now)
			// (down: the land is looked over meanwhile)
			if (now.follows) {
				now.follows = false
				client.follow(null)
			}
			const { x, y } = Math.hypot(pad.right.x, pad.right.y) ? pad.right : pad.left
			if (x || y) client.camera.pan(x * client.camera.distance * dt, -y * client.camera.distance * dt)
			return
		}
		if (!now.follows || client.followedId === undefined) {
			now.follows = true
			client.follow(hero.id)
		}
		if (now.wheel) {
			const { state } = client.pingWheel
			const at = state()?.at
			const { x, y } = Math.hypot(pad.right.x, pad.right.y) ? pad.right : pad.left
			if (at) client.pingWheel.aim({ x: at.x + x * 90, y: at.y + y * 90 })
			return
		}
		const { keys } = client
		const only = keys.held('rc.pad.minions') ? 'minions' : keys.held('rc.pad.towers') ? 'towers' : undefined
		const strikes = !!only || keys.held('rc.pad.attack')
		now.looked += dt
		if (now.looked >= LOOKS || !alive(now.locked)) {
			now.looked = 0
			now.locked = lockOn(api, now, hero, only)
			mark(api, now, now.locked)
		}
		let way = pad.way('left')
		const { aiming } = now
		if (client.controller.steering()) {
			// (what flies and is steered: by the right stick, or by the left one while the hero stands)
			const turns = pad.way('right') ?? way
			if (turns === way) way = undefined
			if (turns) steer(api, turns)
		}
		if (aiming) {
			aiming.held += dt
			const right = pad.way('right')
			const aims = right ?? (aiming.held > HOLD ? way : undefined)
			// (by the left stick it is aimed standing)
			if (!right && aims) way = undefined
			const { controller } = client
			if (controller.mode.kind !== 'ability') now.aiming = undefined
			else if (aiming.how.kind === 'vector') {
				if (right) aiming.way = right
				else if (aims && !aiming.start) aiming.toward = aims
				if (right && !aiming.start) controller.confirmAbility((aiming.start = firstOf(api, now, hero, aiming)), undefined, false)
				pad.aim(aiming.start ? secondOf(hero, aiming.start, aiming.way) : firstOf(api, now, hero, aiming), hero.pos)
			} else {
				if (aims) aiming.way = aims
				pad.aim(aimedAt(api, now, hero, aiming).point, hero.pos)
			}
		} else if (strikes && now.locked && strike(api, now, hero, now.locked, !!way)) way = undefined
		if (!strikes) now.blow = undefined
		if (!way && (now.blow || aiming?.way)) return now.walk.forget()
		now.walk.frame(dt, api, hero, way)
	}
}

/** Cells ahead of what is steered the spot lies it is turned to: so far that it never comes there, and round it */
const ONWARD = 40
/** Turns what the hero steers as it flies (`EffectFields.steer`) */
function steer(client: GameClientApi, way: Vec2): void {
	for (const missile of client.state.missiles.values()) {
		if (!missile.steered || missile.source === undefined || client.state.entities.get(missile.source)?.owner !== client.state.playerId) continue
		const long = Math.hypot(way.x, way.z)
		client.controller.steer({ x: missile.x + (way.x / long) * ONWARD, z: missile.z + (way.z / long) * ONWARD })
		return
	}
}

/** Strikes somebody, and says whether the hero is at it: between two blows they are the stick's to walk */
function strike(client: GameClientApi, play: Play, hero: EntityView, one: EntityView, walks: boolean): boolean {
	const near = apart(one.pos, hero.pos) - (one.def.radius ?? 0) <= reachOf(hero) + 0.1
	// (out of reach, the stick says where to; with the stick at rest they go there themselves)
	if (!near && walks) {
		play.blow = undefined
		return false
	}
	const { blow, clock } = play
	if (blow?.on === one.id && clock < blow.falls) return true
	if (blow && walks && clock < blow.next) return false
	// (at it already, and standing: the rules strike on by themselves)
	if (blow?.on === one.id && !walks && !play.walk.walking && hero.own?.order) return true
	const timing = hero.attackTiming()
	play.struck = one.id
	play.blow = { on: one.id, falls: clock + (near ? (timing?.swing ?? 0.3) + SWUNG : 0), next: clock + (near ? (timing?.period ?? 1) : 0) }
	play.walk.forget()
	client.session.send({ type: 'attack', entities: [hero.id], point: { x: one.pos.x, z: one.pos.z }, target: one.id })
	return true
}
