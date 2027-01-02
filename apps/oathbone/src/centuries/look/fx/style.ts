/**
 * When each effect of an ability is played, and where: the folk's own way of it (`wildsSpell`), and what this mode adds. An ability's look names its
 * effects by what they are for (`Options`); `spell`, `wears` write one
 */
import type { AbilityLook, CastLook, FxDef, FxHandle, LiteRenderKit, SpellContext, SpellStyle } from '@v12-engine/client'
import type { AreaState } from '@v12-engine/engine'
import { hex } from 'folk/fx/parts'
import { wildsSpell } from 'folk/view'

/** The moments of an ability, each an effect by name. All are turned the way it is aimed (+z of the effect is ahead) */
export interface Options {
	/** While it is being cast: in the caster's hand or weapon, round their feet, and on the ground where it is aimed. Each is told how long (`p.time`) */
	winds?: string
	stirs?: string
	omen?: string
	/** In both the caster's hands meanwhile */
	hands?: string
	/** As it goes off: where it was aimed, or on whom it was cast (`on: 'target'`), or on whoever casts (`on: 'caster'`) */
	cast?: string
	on?: 'target' | 'caster'
	/** As it goes off, on the ground whoever casts stood on: it stays there as they leap or step away */
	leaves?: string
	/** Cast again within so many seconds, nothing is shown: a second cast that must not give away who it was (Malcor among his likenesses) */
	secret?: number
	/** Where something it sent arrives (a missile's hit, a delayed blast), or on whom it hits (`on: 'target'`) */
	strike?: string
	/** Done once more by itself, a moment later (Ebbe's fourth beat): on the ground whoever casts stands on by then, turned the way it was aimed */
	again?: string
	/** Carried by what it sends on its way; `flat`: how high it flies, level; `offBody`: it sets off from the body, not from the hand */
	flies?: string
	flat?: number
	offBody?: boolean
	/** The same by what is sent later, by the game and not by the ability itself: a wave on its way back */
	flies2?: string
	/** Between the caster's hand and what it sent, as long as that flies */
	line?: string
	/** Between the caster's hand and whoever it is cast on, or hits; `anchored`: the near end stays; `holds`: as long as they are on the caster's side */
	tie?: string
	anchored?: boolean
	holds?: boolean
	/** Between where it struck last and where it strikes now */
	leaps?: string
	/** On each one it hurts, turned the way the blow came. For what hits many at once, or is done in code */
	hits?: string
	/** On whoever rushes by it, turned the way they go, until they are there; and where they come down */
	rushes?: string
	lands?: string
	/** On the ground it leaves for a while (a zone), turned its way, as long as it lasts; and as it ends */
	zone?: string
	over?: string
	/** Of ground that goes with somebody: the bits that fly off it the way they face, let go anew as they turn */
	turns?: string
	/** On the ground of a blast that is still to come, told how long that is (`p.time`) */
	waits?: string
	/** Where that blast then goes off, turned its way: for one that is no circle */
	falls?: string
	/** Of a state: on whoever has it, as long as they do; as it goes; and between them and whoever put it there, as long as it lasts */
	worn?: string
	gone?: string
	bond?: string
	/** With a `bond`: on each of those two, turned to the other all the while */
	faces?: string
	/** Nobody has to step out of it: its ground is not marked */
	quiet?: boolean
	/** Its own effect draws the ground it lies on: no mark is laid over that, but for a thin line round it for whoever has to step out of it */
	ownGround?: boolean
}
export const optionsOf = (look: AbilityLook | undefined) => (look?.options ?? {}) as Options

/** What a hand or a weapon does as it casts: clips that every hero has in one form or another */
export const RAISE = 'Ranged_Magic_Raise'
export const ULTIMATE = 'Ultimate'
export const CHOP = 'Melee_2H_Attack_Chop'
export const SLICE = 'Melee_2H_Attack_Slice'
export const SPIN = 'Melee_2H_Attack_Spin'
export const STAB = 'Melee_2H_Attack_Stab'
export const THROW = 'Throw'
export const CHEER = 'Cheer'
/** The hands themselves, whatever is in them */
const HANDS = ['hand.r', 'hand.l']

/**
 * An ability's look: the colour its ground is marked in, the clip of who casts it (none: the hero's own), its effects. `quiet`: nobody has to step
 * out of it, so that its ground is not marked as it is cast
 */
export const spell = (
	color: string,
	clip: string | undefined,
	options: Options,
	more: Partial<AbilityLook> & { quiet?: boolean } = {}
): AbilityLook => {
	const { quiet = options.quiet, ...rest } = more
	const cast: CastLook | undefined = clip ? { clip, ...(options.hands && { fx: options.hands, at: HANDS }) } : undefined
	return { color: hex(color), style: 'centuries', trail: false, ground: false, options: { ...options, quiet }, ...(cast && { cast }), ...rest }
}
/** A state's look: what is on whoever has it, and as it goes. Nothing at all for one that nobody has to know of */
export const wears = (color: string, worn?: string, gone?: string, more: Omit<Options, 'worn' | 'gone'> = {}): AbilityLook => ({
	color: hex(color),
	aura: 'centuries',
	marker: false,
	options: { worn, gone, ...more }
})

interface Spot {
	x: number
	y: number
	z: number
}
type Looks = Readonly<Record<string, AbilityLook | undefined>>

/** Who rushes now: where they were first seen on it, and what is on them once they move */
interface Rush {
	ability: string
	x: number
	z: number
	rotation?: number
	played?: FxHandle
}
/** Who the parts are made for, how high; and the highest that a state is drawn for */
const MAN = 2.2
const MOST = MAN * 1.6
/** How much larger than that somebody is */
export const sizeOf = (kit: Pick<LiteRenderKit, 'state' | 'visualOf'>, id: number): number => {
	const entity = kit.state.get(id)
	return Math.max(0.8, Math.min(MOST, (entity && kit.visualOf(entity)?.height) || MAN) / MAN)
}
/** So far somebody has gone before the way they go is known */
const MOVED = 0.05
/** A blast that was this near to going off as it was last heard of has gone off */
const SOON = 0.15
/** So near to the way bits were let go (its cosine) they still look it */
const TURNED = 0.985
/** What ties two hangs between their breasts */
const BREAST = 1.2

export const centuriesSpell =
	(looks: () => Looks) =>
	(context: SpellContext): SpellStyle => {
		const base = wildsSpell(context)
		const kit: LiteRenderKit = context.kit
		const rushes = new Map<number, Rush>()
		const zones = new Map<number, { played?: FxHandle; over?: string; at: Spot; rotation: number; bits?: FxHandle; thrown?: number }>()
		const waits = new Map<string, { played?: FxHandle; told: boolean; left: number; falls?: string; at: Spot; rotation: number }>()
		const bonds = new Map<string, { played: FxHandle; told: boolean; two?: readonly { on: number; to: number; played: FxHandle }[] }>()
		/** When each secret one (`secret`) was last cast for all to see, by caster and ability; and the seconds gone by */
		const openly = new Map<string, number>()
		let now = 0
		/** The looks of what is sent later (`flies2`), by the ability's */
		const later = new WeakMap<AbilityLook, AbilityLook>()
		const ground = (x: number, z: number): Spot => ({ x, y: kit.terrain.heightAt(x, z), z })
		/** The looks that say anything of a state's bond: few do, and the rest need not be gone through */
		let bonding: Set<string> | undefined

		/** The way from whoever casts to whom it is for */
		const aimed = ({ caster, x, z }: { caster: number; x: number; z: number }) => {
			const from = kit.state.get(caster)?.pos
			return from ? Math.atan2(x - from.x, z - from.z) : 0
		}

		/** What goes along with whoever rushes: started once they have moved, so that it points the way they go */
		const rushing = () => {
			const over = new Set(rushes.keys())
			for (const entity of kit.state.entities.values()) {
				const dash = entity.state.components?.['core.dashing'] as { ability: string } | undefined
				if (!dash) continue
				const options = optionsOf(looks()[dash.ability])
				if (!options.rushes && !options.lands) continue
				let rush = rushes.get(entity.id)
				if (!rush || rush.ability !== dash.ability) {
					rush?.played?.stop()
					rushes.set(entity.id, (rush = { ability: dash.ability, x: entity.prevPos.x, z: entity.prevPos.z }))
				}
				over.delete(entity.id)
				const [dx, dz] = [entity.pos.x - rush.x, entity.pos.z - rush.z]
				if (rush.rotation !== undefined || Math.hypot(dx, dz) < MOVED) continue
				rush.rotation = Math.atan2(dx, dz)
				if (options.rushes) rush.played = context.fx.play(options.rushes, { on: entity.id, rotation: rush.rotation })
			}
			for (const id of over) {
				const { ability, rotation = 0, played } = rushes.get(id)!
				played?.stop()
				rushes.delete(id)
				const { lands } = optionsOf(looks()[ability])
				const drawn = kit.drawn(id)
				if (lands && drawn?.visible) context.fx.play(lands, { at: ground(drawn.x, drawn.z), rotation })
			}
		}
		const lying = (areas: readonly AreaState[]) => {
			const over = new Set(zones.keys())
			for (const one of waits.values()) one.told = false
			for (const area of areas) {
				const options = optionsOf(looks()[area.ability])
				if (area.kind === 'zone' && area.id !== undefined) {
					if (!options.zone && !options.over) continue
					over.delete(area.id)
					const lies = zones.get(area.id)
					if (lies) {
						// (one that goes with somebody turns as they do)
						if (area.follows !== undefined && lies.rotation !== area.heading) lies.played?.move({ rotation: (lies.rotation = area.heading) })
						if (options.turns && area.follows !== undefined && Math.cos(area.heading - (lies.thrown ?? area.heading + 1)) < TURNED) {
							lies.bits?.stop()
							lies.thrown = area.heading
							lies.bits = context.fx.play(options.turns, { on: area.follows, rotation: area.heading })
						}
						continue
					}
					const at = ground(area.x, area.z)
					const played =
						options.zone === undefined
							? undefined
							: context.fx.play(options.zone, {
									...(area.follows !== undefined ? { on: area.follows } : { at }),
									rotation: area.heading,
									params: { time: area.left }
								})
					zones.set(area.id, { played, over: options.over, at, rotation: area.heading })
				} else if (area.kind === 'delayed' && (options.waits || options.falls)) {
					const key = `${area.ability} ${area.x} ${area.z}`
					const one = waits.get(key)
					if (one) Object.assign(one, { told: true, left: area.left })
					else {
						const at = ground(area.x, area.z)
						const params = { time: area.left }
						waits.set(key, {
							told: true,
							left: area.left,
							falls: options.falls,
							at,
							rotation: area.heading,
							played: options.waits === undefined ? undefined : context.fx.play(options.waits, { at, rotation: area.heading, params })
						})
					}
				}
			}
			for (const id of over) {
				const { played, bits, over: ends, at, rotation } = zones.get(id)!
				played?.stop()
				bits?.stop()
				if (ends) context.fx.play(ends, { at, rotation })
				zones.delete(id)
			}
			for (const [key, { played, told, left, falls, at, rotation }] of waits)
				if (!told) {
					played?.stop()
					// (not one that has only gone out of sight)
					if (falls && left < SOON) context.fx.play(falls, { at, rotation })
					waits.delete(key)
				}
		}
		/** The way from one to another, as they are drawn */
		const turned = (on: number, to: number) => {
			const [a, b] = [on, to].map((id) => kit.drawn(id) ?? kit.state.get(id)?.pos)
			return a && b ? Math.atan2(b.x - a.x, b.z - a.z) : 0
		}
		/** From whoever put a state on somebody to who has it */
		const bound = () => {
			bonding ??= new Set(Object.keys(looks()).filter((id) => optionsOf(looks()[id]).bond))
			for (const one of bonds.values()) one.told = false
			if (bonding.size)
				for (const entity of kit.state.entities.values())
					for (const buff of entity.state.buffs ?? []) {
						if (!bonding.has(buff)) continue
						const key = `${entity.id} ${buff}`
						const known = bonds.get(key)
						if (known) known.told = true
						else {
							const from = putBy.get(key)
							if (from === undefined || !kit.state.get(from)) continue
							const offset = [0, BREAST, 0] as const
							const { bond, faces } = optionsOf(looks()[buff])
							const two = (faces ? [from, entity.id] : []).map((on, at) => {
								const to = at ? from : entity.id
								return { on, to, played: context.fx.play(faces!, { on, rotation: turned(on, to), scale: sizeOf(kit, on) }) }
							})
							bonds.set(key, { told: true, played: context.fx.play(bond!, { on: from, toward: entity.id, offset }), two })
						}
					}
			for (const [key, { played, told, two }] of bonds)
				if (!told) {
					played.stop()
					for (const one of two ?? []) one.played.stop()
					bonds.delete(key)
				} else for (const one of two ?? []) one.played.move({ rotation: turned(one.on, one.to) })
		}
		return {
			...base,
			auras(all) {
				for (const one of all) one.height = Math.min(one.height, MOST)
				base.auras?.(all)
			},
			cast(event, look) {
				const { secret } = optionsOf(look)
				if (secret) {
					const key = `${event.caster} ${event.ability}`
					const last = openly.get(key)
					if (last !== undefined && now - last < secret) return
					openly.set(key, now)
				}
				// (one that takes no time was never wound up, and one that is aimed at nothing goes the way its caster faces)
				const caster = kit.state.get(event.caster)
				if (caster) {
					const { pos, facing } = caster
					const far = Math.hypot(event.x - pos.x, event.z - pos.z)
					const aim = far > 0.3 ? { x: event.x, z: event.z } : { x: pos.x + Math.sin(facing), z: pos.z + Math.cos(facing) }
					base.windup?.({ ...event, x: pos.x, z: pos.z, aim, duration: 0, size: 1 }, { color: look.color })
				}
				const { on, cast, leaves } = optionsOf(look)
				if (leaves && caster) {
					// (where they are drawn still: the rules may have them over there already)
					const stood = kit.drawn(event.caster) ?? caster.pos
					context.fx.play(leaves, { at: ground(stood.x, stood.z), rotation: aimed(event) })
				}
				// (what is played on somebody is as large as they are)
				if (on === 'target' && cast && event.target !== undefined) {
					context.fx.play(cast, { on: event.target, rotation: aimed(event), scale: sizeOf(kit, event.target) })
					base.cast?.(event, { ...look, options: { ...look.options, cast: undefined } })
				} else base.cast?.(event, look)
			},
			strike(event, look) {
				const { on, strike, again } = optionsOf(look)
				const caster = again ? kit.state.get(event.caster) : undefined
				if (again && caster) context.fx.play(again, { at: ground(caster.pos.x, caster.pos.z), rotation: aimed(event) })
				if (on === 'target' && strike && event.target !== undefined) {
					context.fx.play(strike, { on: event.target, rotation: aimed(event), scale: sizeOf(kit, event.target) })
					base.strike?.(event, { ...look, options: { ...look.options, strike: undefined } })
				} else base.strike?.(event, look)
			},
			missiles(all) {
				for (const one of all) {
					const { flies2 } = optionsOf(one.visual)
					if (flies2 === undefined || one.effect !== undefined) continue
					let look = later.get(one.visual)
					if (!look) later.set(one.visual, (look = { ...one.visual, options: { ...one.visual.options, flies: flies2, flies2: undefined } }))
					one.visual = look
				}
				base.missiles?.(all)
			},
			update(dt) {
				now += dt
				base.update?.(dt)
				rushing()
				lying(kit.state.areas)
				bound()
			},
			dispose() {
				base.dispose?.()
				for (const { played } of rushes.values()) played?.stop({ mode: 'at-once' })
				for (const { played, bits } of zones.values()) for (const one of [played, bits]) one?.stop({ mode: 'at-once' })
				for (const { played } of waits.values()) played?.stop({ mode: 'at-once' })
				for (const { played, two } of bonds.values()) for (const one of [played, ...(two ?? []).map((of) => of.played)]) one.stop({ mode: 'at-once' })
			}
		}
	}

/** Who put which state on whom (`<who has it> <state>`), told by `happens.ts` as it happens */
export const putBy = new Map<string, number>()
export type Effects = Record<string, FxDef>
export type Spells = Record<string, AbilityLook>
