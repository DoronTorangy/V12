/**
 * A figure of the trophy room shows how it fights: its own attacks one after the other and an ability of its own at the end,
 * another each time. All of it is what the game draws of them: the streak behind the blade, what is shot and what it does where it
 * lands, the ability by the very style that draws it in a mission (`wildsSpell`), the sounds. Each blow stops for a moment as it lands
 */
import type { CutProp, FxDef, FxHandle, FxPlay, LiteRenderKit, MissileSight, ShotFx, SpellStyle, UnitLook } from '@v12-engine/client'
import { type Flight, flightsOf } from '../../cinematics/kit/casts'
import { shotFx } from '../../cinematics/kit/effects'
import { ruleOf, spellOf } from '../../cinematics/kit/looks'
import { soundsOf, soundsOfSpell } from '../../look/sounds'
import { wildsSpell } from 'folk/view'
import { clamp, type Point } from '../stage/motion'

export interface ShowDef {
	kit: LiteRenderKit
	prop: CutProp
	/** Whose look it has, and which it is */
	look: UnitLook
	id: string
	/** The clips it strikes with, in their order, and the ability it casts after them, if it has one */
	strikes: readonly string[]
	ability?: string
	/** How far in front of it a blow or an ability is aimed, and how far a shot */
	reach: number
	far: number
	/** Where it stands and which way it faces now, and how high it is */
	stands(): Point & { facing: number }
	tall: number
	sound(name: string, volume: number): void
}

interface Move {
	clip: string
	/** Seconds into the clip that the blow falls, and that the next move begins */
	hit: number
	until: number
	ability?: string
}

/** How long a blow that lands holds everything still, and how slowly that goes */
const HOLD = { seconds: 0.085, rate: 0.07 }
/** Seconds of a clip after its blow before the next one comes out of it */
const FOLLOWS = 0.42
/** An ability is drawn as wide as this at the most, in cells: a whole battlefield's does not fit on a stone */
const WIDEST = 3.4

const cut = (fx: ShotFx | undefined | false): { play: string | FxDef; params?: FxPlay['params']; scale?: number } | undefined => {
	if (!fx) return undefined
	return typeof fx === 'string'
		? { play: fx }
		: 'fx' in fx
			? { play: fx.fx as string | FxDef, params: fx.params as FxPlay['params'], scale: fx.scale }
			: undefined
}

export class Show {
	private readonly moves: Move[]
	private index = 0
	private age = 0
	private held = 0
	private time = 0
	private readonly attack: NonNullable<UnitLook['attacks']>[number] | undefined
	/** What is on its way, and what stops when the show does */
	private flying: { age: number; seconds: number; from: Point; to: Point; arc: number; played: (FxHandle | undefined)[]; lands(): void }[] = []
	private streak: FxHandle | undefined
	/** Every effect it played that is still to be seen, or has left a mark on the ground */
	private played = new Set<FxHandle>()
	private casting:
		| {
				style: SpellStyle
				look: NonNullable<ReturnType<typeof spellOf>>
				ability: string
				flights: Flight[]
				to: Point
				over: number
				zones: FxHandle[]
				worn: string[]
		  }
		| undefined
	/** How hard the last blow shook the picture, 0 to 1, dying away */
	kick = 0
	/** Where the last thing landed: a light flashes there with the kick */
	flash: Point | undefined

	constructor(private readonly def: ShowDef) {
		const { prop, look, strikes, ability } = def
		this.attack = look.attacks?.[0]
		this.moves = strikes.map((clip) => this.move(clip, false))
		const named = ability ? [spellOf(ability)?.cast?.clip ?? []].flat().find((clip) => prop.clips.includes(clip)) : undefined
		if (ability && named) this.moves.push({ ...this.move(named, true), ability })
		// (who has one way to strike and no more does it twice)
		if (this.moves.length === 1) this.moves.push({ ...this.moves[0] })
		// (the last of them is seen to its end)
		const last = this.moves.at(-1)
		if (last) last.until = prop.seconds(last.clip) ?? 1
	}

	private move(clip: string, slow: boolean): Move {
		const { prop, look } = this.def
		const long = prop.seconds(clip) ?? 1
		const model = look.model as { clips?: Record<string, { marks?: { name: string; at: number }[] }> } | undefined
		const hit = (model?.clips?.[clip]?.marks?.find((each) => each.name === 'hit')?.at ?? 0.45) * long
		return { clip, hit, until: Math.min(long, hit + FOLLOWS + (slow ? 0.4 : 0)) }
	}

	/** Whether what it strikes with flies */
	get shoots(): boolean {
		return !!this.attack?.shot
	}

	/** Whether it is seen better from the side: how far, 0 to 1. What flies needs the room, and an ability some of it */
	get aside(): number {
		if (this.shoots) return this.over ? 0 : 1
		return this.moves[this.index]?.ability || this.casting ? 0.75 : 0
	}

	/** Whether it is still at it: the last of its clips not over */
	get going(): boolean {
		return this.index < this.moves.length
	}

	/** Whether anything of it is still to be seen */
	get over(): boolean {
		return !this.going && !this.flying.length && !this.casting
	}

	/** The clip it is in, and where in it */
	now(): { clip: string; at: number; blend: number } | undefined {
		const move = this.moves[this.index]
		return move && { clip: move.clip, at: this.age, blend: 0.16 }
	}

	frame(real: number): void {
		// (a blow that has just landed holds: what flies goes on)
		const dt = this.held > 0 ? real * HOLD.rate : real
		this.held = Math.max(0, this.held - real)
		this.kick *= Math.exp(-real * 7)
		this.time += dt
		const move = this.moves[this.index]
		if (move) {
			const [before, now] = [this.age, this.age + dt]
			this.age = now
			const past = (at: number) => before <= at && now > at
			if (move.ability) {
				if (past(0)) this.gathers(move)
				if (past(move.hit)) this.goesOff()
			} else {
				const sounds = soundsOf(this.def.id)
				const shot = this.attack?.shot
				if (past(Math.max(0, move.hit - (shot ? 0 : 0.26)))) this.hear(sounds.attack, 0.9)
				if (past(Math.max(0, move.hit - 0.32))) this.swings()
				if (past(move.hit)) {
					if (shot) this.looses()
					else this.lands()
				}
				if (past(move.hit + 0.13)) this.sheathes()
			}
			if (this.age >= move.until) {
				this.sheathes()
				this.index++
				this.age = 0
			}
		}
		this.fly(real)
		this.cast(dt)
	}

	stop(): void {
		this.sheathes()
		for (const each of this.flying) for (const played of each.played) played?.stop()
		this.flying = []
		this.endCast()
		this.index = this.moves.length
	}

	/** Stops it, with nothing of it left: no effect burns out, no mark stays on the ground. For when who showed it goes */
	clear(): void {
		this.stop()
		for (const each of this.played) each.stop({ mode: 'at-once', clear: true })
		this.played.clear()
	}

	private endCast(): void {
		if (!this.casting) return
		this.casting.style.dispose?.()
		for (const zone of this.casting.zones) zone.stop()
		this.casting = undefined
		// (in a mission what goes on by itself ends with the state or the unit it is on: here with the ability)
		for (const each of this.played) if (each.length === Number.POSITIVE_INFINITY) each.stop()
	}

	/** Plays an effect, and remembers it until nothing of it is left */
	private start(effect: string | FxDef, play: FxPlay): FxHandle | undefined {
		const started = this.def.kit.fx?.play(effect, play)
		for (const each of this.played) if (!each.alive && !each.marks) this.played.delete(each)
		if (started) this.played.add(started)
		return started
	}

	// ---- its blows

	private play(fx: ShotFx | undefined | false, play: FxPlay): FxHandle | undefined {
		const said = cut(fx)
		return said && this.start(said.play, { ...play, ...(said.params && { params: said.params }), ...(said.scale && { scale: said.scale }) })
	}

	private hear(sound: unknown, volume: number): void {
		if (typeof sound === 'string') this.def.sound(sound, volume)
	}

	/** So far before it, so high */
	private ahead(far: number, high: number): Point {
		const { x, y, z, facing } = this.def.stands()
		return { x: x + Math.sin(facing) * far, y: y + high, z: z + Math.cos(facing) * far }
	}

	private tip(): Point {
		return this.def.prop.point?.('edge') ?? this.ahead(this.def.reach * 0.6, this.def.tall * 0.5)
	}

	private swings(): void {
		const trail = this.attack?.trail
		if (!trail) return
		const color = Array.isArray(trail.color) ? trail.color : [0.8, 0.84, 0.9]
		this.streak = this.start('film-swing', {
			on: this.def.prop.id,
			point: 'edge',
			params: { color: [...color] as never, width: this.def.tall * 0.13 }
		})
	}

	private sheathes(): void {
		this.streak?.stop()
		this.streak = undefined
	}

	/** A blow by hand: it lands where the far end of what it holds is, never under what it stands on */
	private lands(): void {
		const { stands, tall, prop } = this.def
		const [tip, { y, facing }] = [this.tip(), stands()]
		this.play(this.attack?.impact, { at: { ...tip, y: Math.max(tip.y, y + tall * 0.12) }, rotation: facing })
		this.play(this.attack?.launch, { on: prop.id, point: 'edge' })
		this.hear(soundsOf(this.def.id).hit, 0.8)
		this.flash = tip
		this.kick = 1
		this.held = HOLD.seconds
	}

	/** What it shoots: from the muzzle, the string or the hand, to a place before it */
	private looses(): void {
		const { prop, far, tall, stands } = this.def
		const shot = this.attack!.shot!
		const from = prop.point?.(shot.from ?? 'launch') ?? this.tip()
		// (what goes straight goes level, what is lobbed comes down on the ground)
		const { y } = stands()
		const to = this.ahead(far, shot.arc && shot.arc > 0.2 ? 0.1 : Math.min((from.y - y) * 0.88, tall * 0.9))
		const rotation = stands().facing
		this.play(this.attack?.launch, { on: prop.id, point: shot.from ?? 'launch' })
		this.flying.push({
			age: 0,
			seconds: Math.hypot(to.x - from.x, to.z - from.z) / 15,
			from,
			to,
			arc: shot.arc ?? 0,
			played: [shot.model ? shotFx(shot.model) : undefined, shot.fx].map((fx) => this.play(fx, { at: from, rotation })),
			lands: () => {
				this.play(shot.impact, { at: to, rotation })
				this.hear(soundsOf(this.def.id).hit, 0.8)
				this.flash = to
				this.kick = 0.7
			}
		})
		this.flash = from
		this.kick = 0.45
		this.held = HOLD.seconds * 0.5
	}

	private fly(dt: number): void {
		this.flying = this.flying.filter((each) => {
			each.age += dt
			const { from, to, played } = each
			if (each.age >= each.seconds) {
				for (const one of played) one?.stop()
				each.lands()
				return false
			}
			const t = each.age / each.seconds
			const [dx, dy, dz] = [to.x - from.x, to.y - from.y, to.z - from.z]
			const flat = Math.hypot(dx, dz)
			const high = flat * each.arc
			const at = { x: from.x + dx * t, y: from.y + dy * t + Math.sin(t * Math.PI) * high, z: from.z + dz * t }
			const pitch = -Math.atan2(dy + Math.cos(t * Math.PI) * Math.PI * high, flat)
			for (const one of played) one?.move({ at, rotation: Math.atan2(dx, dz), pitch })
			return true
		})
	}

	// ---- its ability, drawn by the game's own style

	private gathers(move: Move): void {
		const { kit, prop, reach, id, stands } = this.def
		const ability = move.ability!
		const [look, rule] = [spellOf(ability), ruleOf(ability)]
		if (!look || !rule) return
		const size = Math.max(0, ...Array.from(JSON.stringify(rule.effects).matchAll(/"radius":([\d.]+)/g), (found) => Number(found[1]))) || 2
		const scale = clamp(WIDEST / size, 0.45, 1)
		const context = {
			fx: { play: (name: string, play: FxPlay) => this.start(name, play.on === undefined ? { ...play, scale: (play.scale ?? 1) * scale } : play) },
			terrain: kit.terrain,
			kit: { optional: () => ({ point: (_id: number, name: string) => prop.point?.(name) }), state: { get: () => ({ owner: 0 }) } }
		}
		const style = wildsSpell(context as unknown as Parameters<typeof wildsSpell>[0])
		const sounds = soundsOfSpell(ability, id)
		this.hear(sounds.gathers, 0.8)
		const [here, to] = [stands(), this.ahead(reach, 0)]
		style.windup?.({ caster: prop.id, ability, x: here.x, z: here.z, aim: to, duration: move.hit, size } as never, look)
		for (const at of look.cast?.fx ? [look.cast.at ?? 'launch'].flat() : [])
			if (prop.point?.(at)) this.play(look.cast!.fx as ShotFx, { on: prop.id, point: at, params: { time: move.hit } })
		this.casting = { style, look, ability, flights: [], to, over: this.time + (prop.seconds(move.clip) ?? 1) + 1.2, zones: [], worn: [] }
	}

	private goesOff(): void {
		const { casting } = this
		if (!casting) return
		const { prop, stands, id } = this.def
		const { style, look, ability, to } = casting
		const rule = ruleOf(ability)!
		const here = stands()
		const spot = rule.effects.some((each) => ['missile', 'abreast', 'dash'].includes(each.type)) ? here : to
		style.cast?.({ caster: prop.id, ability, x: spot.x, z: spot.z, size: WIDEST } as never, look)
		if (look.fx) this.start(look.fx as string, { on: prop.id })
		// (as far as there is room for it, whatever the ability's own reach)
		casting.flights = flightsOf(rule, here, to, this.time).map((each) => ({ ...each, arrives: Math.min(each.arrives, each.leaves + 0.9) }))
		casting.over = Math.max(casting.over, ...casting.flights.map((each) => each.arrives + 1))
		if (!casting.flights.length) style.strike?.({ caster: prop.id, ability, x: to.x, z: to.z } as never, look)
		// (what it leaves on the ground, and what is for its own it wears itself)
		const said = JSON.stringify(rule.effects)
		const zone = said.includes('"type":"zone"') && look.effects?.zone?.fx
		const lies = zone && this.start(zone as string, { at: { x: to.x, z: to.z }, rotation: here.facing, scale: 0.7 })
		if (lies) casting.zones.push(lies)
		if (!/"type":"(damage|knockback|convert)"/.test(said))
			casting.worn = Array.from(said.matchAll(/"type":"buff","buff":"(\w+)"/g), (found) => found[1])
		const sounds = soundsOfSpell(ability, id)
		this.hear(sounds.cast, 0.9)
		this.hear(sounds.lands, 0.7)
		this.flash = { ...to, y: to.y + 1 }
		this.kick = 1
		this.held = HOLD.seconds
	}

	private cast(dt: number): void {
		const { casting, time } = this
		if (!casting) return
		const { style, look, ability, flights } = casting
		const { prop } = this.def
		style.missiles?.(
			flights.flatMap((each, id): MissileSight[] => {
				if (time < each.leaves || time >= each.arrives) return []
				const gone = time - each.leaves
				return [
					{
						id,
						ability,
						caster: prop.id,
						radius: each.radius,
						progress: gone / Math.max(each.arrives - each.leaves, 1e-3),
						visual: look,
						...each.at(gone)
					}
				]
			})
		)
		for (const each of flights) {
			if (time < each.arrives || !Number.isFinite(each.arrives)) continue
			const at = each.ends ?? each.at(each.arrives - each.leaves)
			style.strike?.({ caster: prop.id, ability, x: at.x, z: at.z } as never, look)
			this.kick = Math.max(this.kick, 0.5)
			each.arrives = Number.POSITIVE_INFINITY
			each.leaves = Number.POSITIVE_INFINITY
		}
		style.auras?.(
			casting.worn.flatMap((buff) => {
				const visual = spellOf(buff)
				const { x, y, z } = this.def.stands()
				return visual ? [{ id: prop.id, buff, x, y, z, height: this.def.tall, radius: 0.6, visual }] : []
			}) as never
		)
		style.update?.(dt)
		if (time > casting.over) this.endCast()
	}
}
