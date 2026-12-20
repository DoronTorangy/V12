import { FLOAT_SAMPLES } from './stageValues'
import type { Registry, SessionEvent, Terrain } from '@v12-engine/engine'
import type { Ease } from '@v12-engine/client'
import { FrameList } from '@v12-engine/client/common'
import { FloatingText } from '@v12-engine/client/internal-common'
import type { FloatRule, FloatSet } from '@v12-engine/client'
import { floatOfEvent } from '@v12-engine/client/common'
import type { FloatEase, FloatInput } from '@v12-engine/client'
import type { DrawOp, UnitHudLook, UnitHudSource } from '@v12-engine/client'
import type { ProjectTo } from '@v12-engine/client/internal'
import type { ScreenText } from '@v12-engine/client/common'
import { Overlay } from '@v12-engine/client/common'
import type { IconSet } from '@v12-engine/client'
import { HUD_PREVIEW_KNOBS, type HudPreviewKnobs } from './stageValues'
import { HudPreview } from './hudPreview'

/*
 * Floating words looked at alone (indicators-plan F5): the client's own `FloatingText` over the stand-in of a unit type
 * (`HudPreview`'s, its plate drawn under them where asked), fired by kind with a sample amount as the game would float
 * the event, drawn on an `Overlay` over a stage. What the Words panel draws over its model; a test makes one without a
 * canvas and reads what is up.
 */

/** The id of the stand-in (`HudPreview`'s) */
const UNIT = 1
/** Who hit it: no entity, a number for merges keyed by the source */
const SOURCE = 99
/** Ground that is flat at 0 */
const FLAT = { heightAt: () => 0 } as unknown as Terrain

/**
 * A preview's fire: a number to float, a buff's or a pool's name, the game's knobs of a game event
 *
 * @beta
 */
export interface FloatFire {
	/** The number floated: the kind's sample when left out */
	amount?: number
	/** The buff put on (`buff`), the pool (`resource`): the registry's first buff, `rage` when left out */
	name?: string
	/** A game event's payload over the stand-in's id and the amount */
	payload?: Record<string, unknown>
}

/**
 * Floating words over a stand-in of a unit type, fired by kind as the game floats each event, drawn on a canvas over a
 * stage (`draw`), or read (`floats.shown`)
 *
 * @beta
 */
export class FloatPreview {
	/** The stand-in, its state as the knobs say, and its plate */
	readonly hud: HudPreview
	/** The floating words, the client's own: `shown` is what is up @internal */
	readonly floats: FloatingText
	private readonly overlay?: Overlay
	private readonly noOps = new FrameList<DrawOp>()
	private size = { width: 0, height: 0, ratio: 0 }
	private kinds: readonly string[] = []
	private last?: FrameList<ScreenText>

	constructor(
		private readonly registry: Registry,
		options: {
			/** The canvas over the stage it draws on: none to only read what is up */
			canvas?: HTMLCanvasElement
			/** The element words drawn as elements go in (`render: 'dom'`): on the canvas when left out */
			layer?: () => HTMLElement | undefined
			/** What words drawn in the world are drawn in (`render: 'world'`, `FloatingOptions.scene`): on the canvas when left out */
			scene?: () => object | undefined
			icons?: IconSet
			look?: UnitHudLook
			camera?: () => { x: number; y: number; z: number } | undefined
			/** How high the unit is drawn, for the words over its head */
			height?: () => number
			/** The eases a motion may name (the client's and the game's): the client's own curves when left out */
			eases?: (ease?: FloatEase) => Ease
			/** Where a float starts within its spread: `Math.random` when left out */
			random?: () => number
			/** Told when a def's code throws: the kind floats no more until it is set again */
			fail?: (part: string, error: unknown) => void
		} = {}
	) {
		this.overlay = options.canvas ? new Overlay(options.canvas) : undefined
		const height = options.height ?? (() => 1.6)
		this.hud = new HudPreview(registry, {
			icons: options.icons,
			look: options.look,
			camera: options.camera,
			height,
			measure: this.overlay ? (font, text) => this.overlay!.measure(font, text) : undefined
		})
		this.floats = new FloatingText(this.hud.state, FLAT, {
			heightOf: () => height(),
			eases: options.eases,
			layer: options.layer,
			scene: options.scene,
			random: options.random,
			fail: options.fail
		})
	}

	/** The stand-in: a unit type, the HUD drawn over it (`null`: none), its state as the knobs say */
	show(type: string, hud: UnitHudSource | null | undefined, knobs: HudPreviewKnobs = HUD_PREVIEW_KNOBS): void {
		this.hud.show(type, hud, knobs)
	}

	/** What each kind floats, as the panel has it now: kinds no longer in it float nothing */
	take(set: FloatSet): void {
		const now = Object.keys(set)
		for (const kind of this.kinds) if (!(kind in set)) this.floats.set(kind, null)
		for (const kind of now) this.floats.set(kind, set[kind] ?? null)
		this.kinds = now
	}

	/**
	 * Floats a kind over the stand-in as the game floats its event: a sample event of the kind (a hit, healing, a level)
	 * read as the client reads it, and the kind's def (or what its function gives) put up. What was put up's words, or
	 * nothing where the kind floats nothing
	 */
	fire(kind: string, fire: FloatFire = {}): string | undefined {
		const unit = this.hud.state.get(UNIT)
		if (!unit) return undefined
		const amount = fire.amount ?? FLOAT_SAMPLES[kind.startsWith('resource.') ? 'resource' : kind] ?? 10
		const event = this.eventOf(kind, amount, unit.pos, fire)
		const read = floatOfEvent(event, this.hud.state)
		// (no event of the client's reads as it: a float at the stand-in, as code puts one up)
		const input: FloatInput & { x?: number; z?: number } = read?.input ?? { kind, entity: unit, amount, state: this.hud.state }
		input.kind = kind.startsWith('resource.') ? 'resource' : kind
		const rule: FloatRule | null | undefined = this.floats.def(kind) ?? (kind.startsWith('resource.') ? this.floats.def('resource') : undefined)
		if (!rule) return undefined
		const def = typeof rule === 'function' ? rule(input) : rule
		if (!def) return undefined
		const floater = this.floats.put(def, input, true)
		return floater?.screen.text
	}

	/** The event of the session a kind is floated for, about the stand-in */
	private eventOf(kind: string, amount: number, at: { x: number; z: number }, fire: FloatFire): SessionEvent {
		const damage = (crit: boolean): SessionEvent => ({
			type: 'damage',
			id: UNIT,
			amount,
			damageType: 'physical',
			source: SOURCE,
			attack: true,
			crit
		})
		switch (kind) {
			case 'damage':
			case 'damageTaken':
				return damage(false)
			case 'crit':
				return damage(true)
			case 'heal':
				return { type: 'heal', id: UNIT, amount, source: SOURCE }
			case 'miss':
				return { type: 'miss', x: at.x, z: at.z }
			case 'bounty':
				return { type: 'bounty', x: at.x, z: at.z, amount }
			case 'xp':
				return { type: 'xp', id: UNIT, amount, level: 3 }
			case 'mana':
				return { type: 'mana', id: UNIT, amount }
			case 'levelUp':
				return { type: 'levelUp', id: UNIT, level: Math.max(1, Math.round(amount)) }
			case 'buff':
				return { type: 'buff', id: UNIT, buff: fire.name ?? this.registry.buffs.all()[0]?.id ?? 'haste', on: true, source: SOURCE }
			case 'deny':
				return { type: 'death', id: UNIT, attack: true, how: 'denied' }
			default:
				if (kind === 'resource' || kind.startsWith('resource.'))
					return { type: 'resource', id: UNIT, kind: kind.startsWith('resource.') ? kind.slice('resource.'.length) : (fire.name ?? 'rage'), amount }
				return { type: 'game', event: kind, payload: { id: UNIT, amount, ...fire.payload } }
		}
	}

	/** The words drawn last, as the overlay drew them: their words, colour, place, size, opacity */
	get drawn(): readonly ScreenText[] {
		return this.last ? this.last.items.slice(0, this.last.count) : []
	}

	/** Whether any words are up: the stage draws while there are */
	get busy(): boolean {
		return this.floats.counts.up > 0
	}

	/**
	 * Moves the words on by `dt` seconds and draws them, with the stand-in's plate under them where `plate` says, on the
	 * canvas `width` by `height` CSS pixels (resized as they change, at the page's pixel ratio). What was drawn
	 */
	draw(project: ProjectTo, width: number, height: number, dt: number, plate = true): { ops: FrameList<DrawOp>; texts: FrameList<ScreenText> } {
		const ops = plate ? this.hud.collect(project) : this.noOps
		const texts = this.floats.update(dt, project)
		this.last = texts
		const { overlay } = this
		if (overlay) {
			const ratio = window.devicePixelRatio || 1
			if (this.size.width !== width || this.size.height !== height || this.size.ratio !== ratio) {
				overlay.resize(width, height)
				this.size = { width, height, ratio }
			}
			overlay.draw(ops, null, [], texts)
		}
		return { ops, texts }
	}

	/** Takes every float down and lets go of what it drew with */
	dispose(): void {
		this.floats.dispose()
		this.hud.dispose()
	}
}

export { FLOAT_SAMPLES } from './stageValues'
