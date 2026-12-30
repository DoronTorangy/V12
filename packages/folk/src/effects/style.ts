/** Draws an ability by the effects its look names (`AbilityLook.options`): what goes off when, what flies and how it points, what is on whom */
import { type AbilityLook, type FxHandle, type MissileSight, service, type SpellStyleFactory } from '@v12-engine/client'
import type { EffectName } from './index'
import { hex } from './parts'

export interface SpellOptions {
	/** While it is being cast: at the caster's hand or weapon, round their feet, and on the ground where it is aimed. Each is told how long (`time`) */
	winds?: EffectName
	stirs?: EffectName
	omen?: EffectName
	/** In both the caster's hands meanwhile (`CastLook.fx`), for who casts with more than what is in one of them */
	hands?: EffectName
	/** Played where it goes off, on whoever it was cast on (`on: 'target'`) or whoever casts */
	cast?: EffectName
	on?: 'target' | 'caster'
	/** Played where what it sent arrives, or on whom it hits (`on: 'target'`) */
	strike?: EffectName
	/** Carried by what it sends on its way */
	flies?: EffectName
	/** It flies flat, this high, rather than up from the hands and down on the spot */
	flat?: number
	/** It sets off where whoever casts stands (a wave, a herd, rockets off a back), and not from the hand or weapon */
	offBody?: boolean
	/** Between the caster's hand and what it sent, for as long as that flies */
	line?: EffectName
	/** Between the caster's hand and whoever it is cast on, or hits */
	tie?: EffectName
	/** The tie's near end stays where the caster's hand was, for one who goes along it */
	anchored?: boolean
	/** The tie is there for as long as whoever it was cast on fights for the caster's side, and is stopped then */
	holds?: boolean
	/** Between where it struck last (first: the caster) and where it strikes now */
	leaps?: EffectName
	/** Of a buff: on whoever carries it, for as long as they do; and played as it goes */
	worn?: EffectName
	gone?: EffectName
}

interface Spot {
	x: number
	y: number
	z: number
}
const optionsOf = (look: AbilityLook) => (look.options ?? {}) as SpellOptions
/** The point of a model its shots leave from (`looks.ts`): a hand, a muzzle, the head of a staff */
const HAND = 'launch'
/** The hands themselves, whatever is in them */
const HANDS = ['hand.r', 'hand.l']
/** The units' view, as far as this asks it: where a point of one's model is now */
const UNITS = service<{ point(id: number, name: string): Spot | undefined }>('units')

/** How high over the ground what an ability sent is: flat, in the arc it was thrown in, or up from the hands and down on the spot */
function heightOf(one: MissileSight, flat: number | undefined): number {
	if (flat !== undefined) return flat
	if (one.arc !== undefined) return one.arc + 0.3
	return 1.2 + Math.sin((one.progress ?? 0.5) * Math.PI) * 1.6
}

/** How far it goes, in cells, before nothing is left of its having set off from a hand: in fewer it would dive */
const FROM_HAND = 5
/** What is first seen farther than this from the hand was not sent by it (one that leaps on from who was hit) */
const AT_HAND = 3

/** How long after a cast whoever it takes over is given to have changed sides, in seconds */
const TURNS_IN = 0.4

/** Something on its way: where it is, and how it points there, the way it goes and as steep as it goes */
interface Flight {
	at: Spot
	/** Where the simulation had it first, and how far from there the hand was that it left */
	start: Spot
	hand: Spot
	pitch: number
	played: FxHandle
	line?: FxHandle
}
/** Moves it to where it is now, its nose along the way it came */
function fly(flight: Flight, one: MissileSight, to: Spot): void {
	const { at } = flight
	const gone = Math.hypot(to.x - at.x, to.z - at.z)
	if (gone > 0.001) flight.pitch = Math.atan2(at.y - to.y, gone)
	Object.assign(at, to)
	flight.played.move({ at, rotation: one.heading, pitch: flight.pitch })
}

/** From the hand it left to where the simulation has it: all the way beside it at first, less with every step */
function eased({ start, hand }: Flight, to: Spot): Spot {
	const share = Math.min(1, Math.hypot(to.x - start.x, to.z - start.z) / FROM_HAND)
	const left = 1 - share * share * (3 - 2 * share)
	return { x: to.x + hand.x * left, y: to.y + hand.y * left, z: to.z + hand.z * left }
}

export const wildsSpell: SpellStyleFactory = (context) => {
	const flying = new Map<number, Flight>()
	/** What is on whoever carries a buff, by the two of them, and where they were last */
	const carried = new Map<string, { played?: FxHandle; gone?: EffectName; at: Spot }>()
	/** The way each caster last aimed, and where what leaps from one to the next was last */
	const aimed = new Map<number, number>()
	const leapt = new Map<number, Spot>()
	/** The ties that hold somebody: whose, whom, and for how long by now */
	const holding = new Set<{ caster: number; target: number; age: number; played: FxHandle }>()
	const ground = (x: number, z: number): Spot => ({ x, y: context.terrain.heightAt(x, z), z })
	/** How far the hand of whoever sent it is from where it is first seen: nothing for what sets off from somewhere else */
	const handFrom = (one: MissileSight, at: Spot): Spot => {
		const hand = one.caster === undefined ? undefined : context.kit.optional(UNITS)?.point(one.caster, HAND)
		const away = hand && { x: hand.x - at.x, y: hand.y - at.y, z: hand.z - at.z }
		return away && Math.hypot(away.x, away.z) < AT_HAND ? away : { x: 0, y: 0, z: 0 }
	}
	return {
		windup(event, look) {
			const { winds, stirs, omen } = optionsOf(look)
			const [dx, dz] = [event.aim.x - event.x, event.aim.z - event.z]
			const rotation = Math.hypot(dx, dz) > 0.05 ? Math.atan2(dx, dz) : 0
			aimed.set(event.caster, rotation)
			leapt.delete(event.caster)
			const params = { time: event.duration }
			if (winds) context.fx.play(winds, { on: event.caster, point: HAND, rotation, params })
			if (stirs) context.fx.play(stirs, { on: event.caster, rotation, params })
			if (omen) context.fx.play(omen, { at: ground(event.aim.x, event.aim.z), rotation, params })
		},
		cast(event, look) {
			const { cast, on, flies, tie, anchored, holds } = optionsOf(look)
			const { caster, target } = event
			const rotation = aimed.get(caster) ?? 0
			if (tie && !flies && target !== undefined) {
				const played = context.fx.play(tie, { on: caster, point: HAND, toward: target, rotation, follow: !anchored })
				if (holds) holding.add({ caster, target, age: 0, played })
			}
			if (!cast) return
			const who = on === 'target' ? target : on === 'caster' ? caster : undefined
			context.fx.play(cast, who === undefined ? { at: ground(event.x, event.z), rotation } : { on: who, rotation })
		},
		strike(event, look) {
			const { strike, on, flies, tie, leaps } = optionsOf(look)
			const at = ground(event.x, event.z)
			const rotation = aimed.get(event.caster) ?? 0
			if (strike) context.fx.play(strike, on === 'target' && event.target !== undefined ? { on: event.target, rotation } : { at, rotation })
			if (tie && flies && event.target !== undefined) context.fx.play(tie, { on: event.caster, point: HAND, toward: event.target })
			if (!leaps) return
			const to = { ...at, y: at.y + 1 }
			const last = leapt.get(event.caster)
			context.fx.play(leaps, { ...(last ? { at: last } : { on: event.caster, point: HAND, follow: false }), toward: to })
			leapt.set(event.caster, to)
		},
		missiles(all) {
			const gone = new Set(flying.keys())
			for (const one of all) {
				const { flies, flat, offBody, line } = optionsOf(one.visual)
				// (one that waits its turn is not there yet)
				if (!flies || one.forming !== undefined) continue
				gone.delete(one.id)
				const there = ground(one.x, one.z)
				there.y += heightOf(one, flat)
				const flight = flying.get(one.id)
				if (flight) fly(flight, one, eased(flight, there))
				else {
					const hand = offBody ? { x: 0, y: 0, z: 0 } : handFrom(one, there)
					const at = { x: there.x + hand.x, y: there.y + hand.y, z: there.z + hand.z }
					// (what is thrown in an arc sets off upwards)
					const pitch = flat === undefined ? -0.8 : 0
					const played = context.fx.play(flies, { at, rotation: one.heading, pitch })
					// (the line's other end is this very spot, which moves)
					const tied = line && one.caster !== undefined ? context.fx.play(line, { on: one.caster, point: HAND, toward: at }) : undefined
					flying.set(one.id, { at, start: there, hand, pitch, played, line: tied })
				}
			}
			for (const id of gone) {
				const { played, line } = flying.get(id)!
				played.stop()
				line?.stop()
				flying.delete(id)
			}
		},
		auras(all) {
			const over = new Set(carried.keys())
			for (const one of all) {
				const { worn, gone } = optionsOf(one.visual)
				const key = `${one.id} ${one.buff}`
				const at = { x: one.x, y: one.y, z: one.z }
				over.delete(key)
				const had = carried.get(key)
				if (had) had.at = at
				// (made for one of a man's size)
				else
					carried.set(key, { at, gone, played: worn && context.fx.play(worn, { on: one.id, scale: Math.max(0.8, Math.min(2, one.height / 2.2)) }) })
			}
			for (const key of over) {
				const { played, gone, at } = carried.get(key)!
				played?.stop()
				if (gone) context.fx.play(gone, { at })
				carried.delete(key)
			}
		},
		update(dt) {
			const { state } = context.kit
			for (const tie of holding) {
				tie.age += dt
				const [caster, target] = [state.get(tie.caster), state.get(tie.target)]
				if (caster && target && (caster.owner === target.owner || tie.age < TURNS_IN)) continue
				tie.played.stop()
				holding.delete(tie)
			}
		},
		dispose() {
			for (const { played, line } of flying.values()) {
				played.stop()
				line?.stop()
			}
			for (const { played } of carried.values()) played?.stop()
			for (const { played } of holding) played.stop()
		}
	}
}

// ---- how a race says what its abilities look like

export const RAISE = 'Ranged_Magic_Raise'
export const ULTIMATE = 'Ultimate'
export const CHOP = 'Melee_2H_Attack_Chop'
/** An ability's look: the colour its reach is marked in, what the caster does, its effects */
export const spell = (color: string, clip: string | undefined, options: SpellOptions, more: Partial<AbilityLook> = {}): AbilityLook => ({
	color: hex(color),
	style: 'wilds',
	// (who rushes or is thrown leaves what the ability says, `fx`, and no streak of light)
	trail: false,
	options: options as Record<string, unknown>,
	...(clip && { cast: { clip, ...(options.hands && { fx: options.hands, at: HANDS }) } }),
	...more
})
/** One for its own side: nobody has to step out of it, so its reach is not marked on the ground as it is cast */
export const BLESSING: Partial<AbilityLook> = { ground: false }
/** One that leaves something on the ground for a while (`zone`), which is that effect and nothing under it */
export const lasting = (zone: EffectName): Partial<AbilityLook> => ({ effects: { zone: { fx: zone, ground: false } } })
/** A state with an effect of its own on whoever has it (`worn`), and one as it goes (`gone`). Its sign is in that, so the engine's own mark over the head is not drawn */
export const wears = (color: string, worn: EffectName | undefined, gone?: EffectName): AbilityLook => ({
	color: hex(color),
	aura: 'wilds',
	marker: false,
	options: { worn, gone }
})
