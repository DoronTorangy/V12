/**
 * The screen for abilities on the renderer of our own: the client's `AbilityScreen` (`client/spells/screen.ts`, E2E-PLAN
 * AB19), what every ability gets without a style of its own, with the same rules and numbers:
 *
 * - **the ground it covers** for everyone: a cast's shape while it winds up (filling in as it nears, held up with its
 *   caster by a stun, gone at once when it is called off), a cast with a shape flashed as it goes off, a delayed blast
 *   until it goes off and a zone for its life (`Snapshot.areas`), each drawn by `LiteAimIndicator.drawArea` (the aim's
 *   pieces of the kit, a copy painted its colour and opacity: the client's one drawing a colour and a step of opacity
 *   is one drawing here);
 * - **the effects**: a zone's look's effect for its life, a trail behind a unit rushing or pulled (a trail part of the
 *   effects) and its look's effect on it, a link from each a bouncing missile strikes to the next (`LINK_FX` of
 *   `lite/fx/links.ts`, or the game's effect of that name), what arrived playing the effect its look names;
 * - **over the units**: a pip a stack of a buff whose look counts them (`AbilityLook.counter`), the mark of a control
 *   (a ring turning, three beads round it), shapes of the kit drawn in their colour with no light.
 *
 * Made by `LiteSpells` the first time a snapshot shows anything of abilities, as the client's was fetched then.
 */
import { type AbilityDef, type AreaState, aimOf, type AimShape, effectAt, type SessionEvent, type Vec2 } from '@v12-engine/engine'
import type { FxDef, FxHandle } from '#client/client/fx/types'
import type { EntityView } from '#client/client/GameState'
import type { AbilityLook } from '#client/client/looks'
import { areaEnds, areaShape, castGround } from '#client/client/spells/areas'
import type { Rgb } from '#client/client/spells/types'
import { LiteAimIndicator, Pool } from '../client/marks'
import type { KitLook, KitPaint } from '../kit/draw'
import type { LiteRenderKit } from '../kit/kit'
import { sphere, torus } from '../kit/shapes'
import { LINK_FX } from '../fx/links'

/** What the screen for abilities draws with and asks of the game it shows */
export interface LiteAbilityScreenHost {
	readonly kit: Pick<LiteRenderKit, 'state' | 'terrain' | 'draw' | 'fx' | 'drawn' | 'visualOf'>
	/** How an ability, or an effect of it, looks this time (`AbilityLook.effects`) */
	lookOf(ability: string, caster?: number, level?: number, effect?: number): AbilityLook
	/** How a buff looks, where the view gives it a look */
	buffLook(buff: string): AbilityLook | undefined
}

/** How long a cast's shape stays as it goes off, in seconds */
const FLASH = 0.45
/** Seconds a zone fades out over at its end */
const ZONE_FADE = 0.5
/** The colours of the marks of the engine's controls, where the buff has no look */
const CONTROL_COLORS: Record<string, Rgb> = { fear: [0.62, 0.32, 1], charm: [1, 0.45, 0.78], taunt: [1, 0.32, 0.2] }
/** The marks of a control: beads going round over the carrier's head */
const BEADS = 3
/** Pips of a counter drawn at most, when its look says no `max` */
const PIPS = 5
/** How tall a unit is taken to be whose look says not */
const HEIGHT = 1.8
/** The pips, rings and beads: their colour as it is, no light on them */
const OVER: KitLook = { unlit: true }

/** A colour as CSS hex, for an effect's knobs */
const hex = ([r, g, b]: Rgb) =>
	`#${[r, g, b]
		.map((c) =>
			Math.round(Math.min(Math.max(c, 0), 1) * 255)
				.toString(16)
				.padStart(2, '0')
		)
		.join('')}`

/** One shape on the ground for a while: a cast's while it winds up, or as it goes off */
interface Shown {
	area: AimShape
	from: Vec2
	to: Vec2
	color: Rgb
	start: number
	until: number
	/** Fills in as its time runs (a wind-up), or fades out (a flash) */
	grows: boolean
	/** Who winds it up: gone with them, or as they cast */
	caster?: number
}

type Drawn = { x: number; y: number; z: number; visible: boolean; height: number }

/**
 * What every ability looks like on the ground and over its units, beside what its style draws
 *
 * @beta
 */
export class LiteAbilityScreen {
	private time = 0
	/** The ground drawn: every shape of every colour */
	private readonly ground: LiteAimIndicator
	private readonly shown: Shown[] = []
	/** The effects a zone's look plays, by the zone's id, for its life */
	private readonly zoneFx = new Map<number, FxHandle>()
	/** The trail and effect of each unit rushing, by its id */
	private readonly rushes = new Map<number, FxHandle[]>()
	/** Of each bouncing missile: what it struck last, to link the next to */
	private readonly struck = new Map<number, number>()
	/** What each missile seen is, kept past the snapshot it went in: its last hit comes as it goes */
	private readonly missiles = new Map<number, { ability: string; effect?: number; caster?: number; level: number }>()
	/** The seconds a delayed blast was first seen with, for how far along it is */
	private readonly waits = new Map<string, number>()
	/** Units that carry something drawn over them, or rush: looked at every frame */
	private readonly watched = new Set<number>()
	private readonly pips: Pool
	private readonly rings: Pool
	private readonly beads: Pool
	/** A paint a colour, kept: nothing made a frame */
	private readonly paints = new Map<string, KitPaint>()

	constructor(private readonly host: LiteAbilityScreenHost) {
		const { draw, terrain } = host.kit
		this.ground = new LiteAimIndicator(draw, terrain)
		this.pips = new Pool(draw.shape('ability-pip', () => sphere({ diameter: 0.22, segments: 6 }), OVER))
		this.rings = new Pool(draw.shape('ability-control-ring', () => torus({ diameter: 0.9, thickness: 0.05, tessellation: 24 }), OVER))
		this.beads = new Pool(draw.shape('ability-control-bead', () => sphere({ diameter: 0.16, segments: 6 }), OVER))
	}

	/** How many of each it draws now: pieces of the ground, pips, rings, beads; effects it keeps playing */
	get stats(): { ground: number; pips: number; rings: number; beads: number; zones: number; rushes: number } {
		return { ground: this.ground.shown, pips: this.pips.shown, rings: this.rings.shown, beads: this.beads.shown, zones: this.zoneFx.size, rushes: this.rushes.size }
	}

	private ability(id: string): AbilityDef | undefined {
		const { registry } = this.host.kit.state
		return registry.abilities.has(id) ? registry.ability(id) : undefined
	}

	/** Hears what happened: wind-ups, casts, hits, strikes; and which units carry something to draw */
	sync(events: readonly SessionEvent[], entities: Iterable<EntityView>): void {
		for (const event of events) {
			if (event.type === 'windup') this.windup(event)
			else if (event.type === 'cast') this.cast(event)
			// called off before it went off (killed, its order dropped): its shape goes at once (B46)
			else if (event.type === 'castCancelled') this.dropWindup(event.id)
			else if (event.type === 'missileHit') this.hit(event.missile, event.target)
			else if (event.type === 'strike') this.strike(event)
		}
		for (const entity of entities) if (this.carries(entity)) this.watched.add(entity.id)
	}

	/** Whether a unit has something drawn over it or behind it now */
	private carries(entity: EntityView): boolean {
		const { components, buffs } = entity.state
		if (components?.['core.dashing'] || components?.['core.controlled']) return true
		return !!buffs?.some((buff) => this.host.buffLook(buff)?.counter)
	}

	/** A cast wound up: its shape on the ground for everyone who sees it, filling in until it goes off */
	private windup(event: Extract<SessionEvent, { type: 'windup' }>): void {
		const def = this.ability(event.ability)
		const caster = this.host.kit.state.get(event.id)
		if (!def || !caster || def.target === 'unit' || event.duration <= 0) return
		const look = this.host.lookOf(event.ability, event.id, event.level)
		const area = castGround(def, event.level)
		if (!area || look.ground === false) return
		const from = { x: caster.pos.x, z: caster.pos.z }
		this.dropWindup(event.id)
		this.shown.push({ area, from, to: { x: event.x, z: event.z }, color: look.color, start: this.time, until: this.time + event.duration, grows: true, caster: event.id })
	}

	/** A cast with a shape went off: its shape flashed on the ground (a circle is the `ring` style's) */
	private cast(event: Extract<SessionEvent, { type: 'cast' }>): void {
		// what wound up is gone off: its wind-up's shape gives way
		if (event.id !== undefined) this.dropWindup(event.id)
		const def = this.ability(event.ability)
		if (!def || def.target === 'unit') return
		const area = aimOf(def, event.level)
		if (!area || area.shape === 'circle') return
		const look = this.host.lookOf(event.ability, event.id, event.level)
		const caster = event.id === undefined ? undefined : this.host.kit.state.get(event.id)
		if (look.ground === false || !caster) return
		const from = { x: caster.pos.x, z: caster.pos.z }
		this.shown.push({ area, from, to: { x: event.x, z: event.z }, color: look.color, start: this.time, until: this.time + FLASH, grows: false })
	}

	/**
	 * Whether a caster's wind-up is held up now, as the rules hold it (`orderSystem`): stunned, thrown up, suppressed, or
	 * dragged by a pull. Its shape waits with it. A buff that stuns only at times (`stun` in code) is not known here
	 */
	private held(caster: number): boolean {
		const { state } = this.host.kit
		const seen = state.get(caster)?.state
		if (!seen) return false
		if ((seen.components?.['core.dashing'] as { pulled?: boolean } | undefined)?.pulled) return true
		const { registry } = state
		return !!seen.buffs?.some((id) => {
			if (!registry.buffs.has(id)) return false
			const def = registry.buff(id)
			return !!def.airborne || !!def.suppress || def.stun === true
		})
	}

	/** A caster's wind-up taken off the ground: it went off, was called off, or another began */
	private dropWindup(caster: number): void {
		for (let i = this.shown.length - 1; i >= 0; i--) if (this.shown[i].caster === caster) this.shown.splice(i, 1)
	}

	/** Where an entity is drawn and how tall it stands */
	private drawn(id: number): Drawn | undefined {
		const { kit } = this.host
		const at = kit.drawn(id)
		if (!at) return undefined
		const entity = kit.state.get(id)
		return { x: at.x, y: at.y, z: at.z, visible: at.visible, height: (entity && kit.visualOf(entity)?.height) || HEIGHT }
	}

	/** A missile struck: a link from what it struck before, for one that springs on (`AbilityLook.link`) */
	private hit(missile: number, target: number): void {
		const seen = this.missiles.get(missile)
		const before = this.struck.get(missile)
		this.struck.set(missile, target)
		const { fx } = this.host.kit
		if (!seen || before === undefined || before === target || !fx) return
		const def = this.ability(seen.ability)
		const effect = def && seen.effect !== undefined ? effectAt(def, seen.effect) : undefined
		const look = this.host.lookOf(seen.ability, seen.caster, seen.level, seen.effect)
		const name = look.link ?? (effect && 'bounce' in effect && effect.bounce ? 'chain' : false)
		if (!name) return
		const from = this.host.kit.drawn(before)
		if (!from) return
		const link = fx.get?.(name) ?? LINK_FX[name as keyof typeof LINK_FX]
		if (!link) return
		fx.play(link, { at: { x: from.x, y: from.y, z: from.z }, toward: target, params: { color: hex(look.color) } })
	}

	/** What arrived plays the effect its look names (`AbilityLook.fx`), where it is not a zone's, which plays for its life */
	private strike(event: Extract<SessionEvent, { type: 'strike' }>): void {
		const { fx } = this.host.kit
		if (event.effect === undefined || !fx) return
		const def = this.ability(event.ability)
		if (def && effectAt(def, event.effect)?.type === 'zone') return
		const look = this.host.lookOf(event.ability, event.id, event.level, event.effect)
		if (look.fx) fx.play(look.fx, event.target !== undefined ? { on: event.target } : { at: { x: event.x, z: event.z } })
	}

	/** Every frame: the ground, the rushes, what is over the units */
	frame(dt: number): void {
		this.time += dt
		this.drawShown(dt)
		this.drawAreas(this.host.kit.state.areas)
		this.ground.end()
		this.keepMissiles()
		this.drawUnits()
	}

	private drawShown(dt: number): void {
		for (let i = this.shown.length - 1; i >= 0; i--) {
			const one = this.shown[i]
			// a wind-up held up (a stun): no time goes by for it, as none goes by for the cast
			if (one.grows && one.caster !== undefined && this.held(one.caster)) {
				one.start += dt
				one.until += dt
			}
			// over, or its caster gone (dead, out of sight)
			if (this.time >= one.until || (one.caster !== undefined && !this.host.kit.state.get(one.caster))) {
				this.shown.splice(i, 1)
				continue
			}
			const t = (this.time - one.start) / Math.max(one.until - one.start, 1e-6)
			// a wind-up comes in stronger as it nears; a flash fades out
			this.ground.drawArea(one.area, one.from, one.to, one.color, one.grows ? 0.4 + 0.6 * t : 1 - t)
		}
	}

	/** Zones for their life and delayed blasts until they go off (`Snapshot.areas`), and what a zone's look plays */
	private drawAreas(areas: readonly AreaState[]): void {
		const { fx } = this.host.kit
		const zones = new Set<number>()
		const waits = new Set<string>()
		for (const area of areas) {
			const look = this.host.lookOf(area.ability, area.source, area.level, area.effect)
			if (area.kind === 'zone' && area.id !== undefined) {
				zones.add(area.id)
				if (fx && look.fx && !this.zoneFx.has(area.id))
					this.zoneFx.set(area.id, fx.play(look.fx, area.follows !== undefined ? { on: area.follows } : { at: { x: area.x, z: area.z } }))
			}
			if (look.ground === false) continue
			let alpha = 1
			if (area.kind === 'zone') alpha = Math.min(1, area.left / ZONE_FADE)
			else {
				const key = `${area.ability}|${area.x}|${area.z}`
				waits.add(key)
				const total = this.waits.get(key) ?? area.left
				this.waits.set(key, total)
				alpha = 0.4 + 0.6 * (1 - area.left / Math.max(total, 1e-6))
			}
			const { from, to } = areaEnds(area)
			this.ground.drawArea(areaShape(area), from, to, look.color, alpha)
		}
		for (const [id, handle] of this.zoneFx)
			if (!zones.has(id)) {
				handle.stop({ mode: 'fade', fade: 0.4 })
				this.zoneFx.delete(id)
			}
		for (const key of this.waits.keys()) if (!waits.has(key)) this.waits.delete(key)
	}

	/** What each missile in the air is, kept: its last hit comes in the snapshot it is gone from */
	private keepMissiles(): void {
		const { missiles } = this.host.kit.state
		for (const missile of missiles.values())
			this.missiles.set(missile.id, { ability: missile.ability, effect: missile.effect, caster: missile.source, level: missile.level })
		for (const id of this.missiles.keys())
			if (!missiles.has(id)) {
				this.missiles.delete(id)
				this.struck.delete(id)
			}
	}

	private paint(color: Rgb): KitPaint {
		const key = color.join(',')
		let paint = this.paints.get(key)
		if (!paint) this.paints.set(key, (paint = { colour: color }))
		return paint
	}

	/** The rushes, counters and marks of the units watched */
	private drawUnits(): void {
		const { state } = this.host.kit
		for (const id of this.watched) {
			const entity = state.get(id)
			if (!entity || !this.carries(entity)) {
				this.watched.delete(id)
				this.endRush(id)
				continue
			}
			const drawn = this.drawn(id)
			this.rush(entity, drawn)
			if (!drawn?.visible) continue
			this.counters(entity, drawn)
			this.marker(entity, drawn)
		}
		// the copies not used this frame put away
		this.pips.end()
		this.rings.end()
		this.beads.end()
		for (const id of this.rushes.keys()) if (!this.watched.has(id)) this.endRush(id)
	}

	/** A unit rushing: a trail behind it, and its look's effect on it, for as long as it rushes */
	private rush(entity: EntityView, drawn: Drawn | undefined): void {
		const dash = entity.state.components?.['core.dashing'] as { ability: string; effect?: number } | undefined
		if (!dash) {
			this.endRush(entity.id)
			return
		}
		const { fx } = this.host.kit
		if (this.rushes.has(entity.id) || !drawn || !fx) return
		const look = this.host.lookOf(dash.ability, undefined, undefined, dash.effect)
		const handles: FxHandle[] = []
		if (look.trail !== false) {
			const trail: FxDef = {
				about: 'A trail behind a unit rushing',
				parts: [
					{
						offset: [0, drawn.height * 0.5, 0],
						trail: { color: [...look.color, 0.9], width: Math.max(drawn.height * 0.6, 0.4), time: 0.6, soft: true, blend: 'add' }
					}
				]
			}
			handles.push(fx.play(trail, { on: entity.id }))
		}
		if (look.fx) handles.push(fx.play(look.fx, { on: entity.id }))
		this.rushes.set(entity.id, handles)
	}

	private endRush(id: number): void {
		const handles = this.rushes.get(id)
		if (!handles) return
		for (const handle of handles) handle.stop({ mode: 'fade', fade: 0.35 })
		this.rushes.delete(id)
	}

	/** The stacks of the buffs it carries that say so (`AbilityLook.counter`): a pip each in a row over its head */
	private counters(entity: EntityView, drawn: Drawn): void {
		const { buffs, stacks } = entity.state
		if (!buffs) return
		let row = 0
		for (const buff of buffs) {
			const look = this.host.buffLook(buff)
			if (!look?.counter) continue
			const max = typeof look.counter === 'object' && look.counter.max ? look.counter.max : PIPS
			const count = Math.min(stacks?.[buff] ?? 1, max)
			const y = drawn.y + drawn.height + 0.55 + row * 0.32
			const paint = this.paint(look.color)
			for (let i = 0; i < count; i++) this.pips.next({ x: drawn.x + (i - (count - 1) / 2) * 0.3, y, z: drawn.z }, paint)
			row++
		}
	}

	/** The mark of a control over its carrier (`BuffDef.control`): a ring turning, beads going round it */
	private marker(entity: EntityView, drawn: Drawn): void {
		const held = entity.state.components?.['core.controlled'] as { buff: string } | undefined
		if (!held) return
		const look = this.host.buffLook(held.buff)
		if (look?.marker === false) return
		const { registry } = this.host.kit.state
		const control = registry.buffs.has(held.buff) ? registry.buff(held.buff).control : undefined
		const color = look?.color ?? (typeof control === 'string' ? CONTROL_COLORS[control] : undefined) ?? [0.9, 0.9, 0.9]
		const paint = this.paint(color)
		const y = drawn.y + drawn.height + 0.45
		this.rings.next({ x: drawn.x, y, z: drawn.z, yaw: this.time * 2 }, paint)
		// fear runs about, a charm sways, a taunt pulses: how fast the beads go round
		const speed = control === 'fear' ? 6 : control === 'charm' ? 2 : 3.5
		for (let i = 0; i < BEADS; i++) {
			const angle = this.time * speed + (i / BEADS) * Math.PI * 2
			this.beads.next({ x: drawn.x + Math.sin(angle) * 0.45, y: y + Math.sin(this.time * 4 + i) * 0.06, z: drawn.z + Math.cos(angle) * 0.45 }, paint)
		}
	}

	dispose(): void {
		this.ground.dispose()
		for (const handle of this.zoneFx.values()) handle.stop({ clear: true })
		this.zoneFx.clear()
		for (const handles of this.rushes.values()) for (const handle of handles) handle.stop({ clear: true })
		this.rushes.clear()
		this.pips.clear()
		this.rings.clear()
		this.beads.clear()
	}
}
