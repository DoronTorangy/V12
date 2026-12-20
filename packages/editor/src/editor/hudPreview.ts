import { HUD_PREVIEW_KNOBS, type HudPreviewKnobs } from './stageValues'
import type { EntityState, OwnEntityState, PlayerState, Registry, Snapshot, Terrain } from '@v12-engine/engine'
import { baseStats, constructionSite, type HeroSent, heroState } from '@v12-engine/engine'
import type { FrameList } from '@v12-engine/client/common'
import { GameState } from '@v12-engine/client/common'
import type { DrawOp, HudRelation, UnitHudPlate, UnitHudEntry, UnitHudDef, UnitHudLook, UnitHudSource } from '@v12-engine/client'
import { UnitHudLayer } from '@v12-engine/client/common'
import type { ProjectTo } from '@v12-engine/client/internal'
import { Overlay } from '@v12-engine/client/common'
import type { IconSet } from '@v12-engine/client'

/*
 * A unit's HUD looked at alone (indicators-plan U5): the client's own `UnitHudLayer`, drawing on an `Overlay` over a
 * stage, for a stand-in of one unit of a type whose state is knobs (how hurt, how much mana, its level, its buffs,
 * selected, under the pointer, whose it is to who looks). What the Unit HUD panel draws over its model; a test makes
 * one without a canvas and reads the ops.
 */

/** The id of the stand-in */
const UNIT = 1
/** The players: the one who looks (1), an ally, an enemy, the neutral; the stand-in is whose the knob says */
const OWNERS: Record<HudRelation, number> = { self: 1, ally: 2, enemy: 3, neutral: 4 }
/** Somewhere on the screen: for what asks which plate is drawn, not where */
const anywhere: ProjectTo = (_x, _y, _z, out) => {
	out.x = out.y = 0
	return true
}
/** Ground that is flat at 0 */
const FLAT = { heightAt: () => 0 } as unknown as Terrain

const player = (id: number, relation: HudRelation, team: number, color: [number, number, number]): PlayerState => ({
	id,
	name: relation,
	team,
	color,
	neutral: relation === 'neutral',
	defeated: false,
	relation
})

/**
 * A unit's HUD drawn by the client's own layer for a stand-in of a type, its state set by knobs: what a panel shows
 * over a stage (`draw`), or reads (`collect`)
 *
 * @beta
 */
export class HudPreview {
	/** The stand-in's game: one unit of the type shown, its state from the knobs */
	readonly state: GameState
	/** The client's own plate layer that lays out and draws the HUD */
	readonly layer: UnitHudLayer
	private readonly overlay?: Overlay
	private type = ''
	private knobs: HudPreviewKnobs = HUD_PREVIEW_KNOBS
	private tick = 0
	private size = { width: 0, height: 0, ratio: 0 }

	constructor(
		private readonly registry: Registry,
		options: {
			/** The canvas over the stage it draws on: none to only collect */
			canvas?: HTMLCanvasElement
			/** The game's pictures of abilities, buffs and unit types (`GameView.hud.icons`) */
			icons?: IconSet
			/** Where the camera is, for `within` and a plate not `fixedSize` */
			camera?: () => { x: number; y: number; z: number } | undefined
			/** How high the unit is drawn (its `UnitLook.height`), for the plate to go over it */
			height?: () => number
			/** The defaults of every HUD (`GameView.units.hud.look`) */
			look?: UnitHudLook
			/** The clock, seconds: the page's when left out */
			now?: () => number
			/** How wide words are, for a preview drawn on a canvas of another's (`FloatPreview`): its own canvas's when left out */
			measure?: (font: string, text: string) => number
		} = {}
	) {
		this.state = new GameState(registry, OWNERS.self, 1)
		this.overlay = options.canvas ? new Overlay(options.canvas) : undefined
		const height = options.height ?? (() => 1.6)
		this.layer = new UnitHudLayer(this.state, FLAT, height, {
			camera: options.camera,
			look: options.look,
			icons: options.icons,
			now: options.now,
			measure: this.overlay ? (font, text) => this.overlay!.measure(font, text) : options.measure
		})
	}

	/**
	 * Shows a unit type with a HUD, in a state: the HUD as being edited (`undefined`: the client's own plate, `null`:
	 * none), the stand-in's state as the knobs say
	 */
	show(type: string, hud: UnitHudSource | null | undefined, knobs: HudPreviewKnobs = this.knobs): void {
		this.type = type
		this.knobs = knobs
		if (hud === undefined) this.layer.typeDefs.delete(type)
		else this.layer.typeDefs.set(type, hud)
		this.apply()
	}

	/** The stand-in's state as the knobs say, told to the layer as a snapshot is */
	private apply(): void {
		const { registry, knobs } = this
		if (!registry.units.has(this.type)) {
			this.state.apply(this.snapshot([]))
			return
		}
		const def = registry.unit(this.type)
		const stats = baseStats(def, registry)
		const owner = OWNERS[knobs.viewedAs]
		const mine = knobs.viewedAs === 'self' || knobs.viewedAs === 'ally'
		const maxMana = stats.mana
		const health = Math.max(1, Math.round(stats.health * (1 - knobs.hurt)))
		const level = knobs.level || (def.hero ? 1 : 0)
		const unit: EntityState = {
			id: UNIT,
			type: def.id,
			owner,
			x: 0,
			z: 0,
			facing: 0,
			health,
			maxHealth: stats.health,
			visible: !knobs.remembered,
			...(maxMana > 0 && { mana: Math.round(maxMana * knobs.mana), maxMana }),
			...(knobs.buffs.length && { buffs: [...knobs.buffs] }),
			...(knobs.asleep && { asleep: true })
		}
		// what the components say of it, as a snapshot carries them: a hero's level (and its side's experience), a site's progress
		const components: Record<string, unknown> = {}
		if (level > 0) {
			const hero: HeroSent = { level, ...(mine && def.hero && { xp: { xp: 60, levelXp: 0, nextXp: 200 }, points: 0, learnable: [] }) }
			components[heroState.id] = hero
		}
		if (knobs.constructing) components[constructionSite.id] = 0.5
		if (Object.keys(components).length) unit.components = components
		if (mine) {
			const own: OwnEntityState = {
				hidden: false,
				order: null,
				orders: 0,
				passive: false,
				fighting: false,
				waypoints: [],
				abilities: (def.abilities ?? []).map((id) => ({ id, level: 1, cooldown: 0, autocast: false }))
			}
			unit.own = own
		}
		this.state.apply(this.snapshot([unit]))
	}

	private snapshot(entities: EntityState[]): Snapshot {
		return {
			tick: ++this.tick,
			outcome: 'playing',
			entities,
			players: [
				player(OWNERS.self, 'self', 1, [0.25, 0.45, 0.95]),
				player(OWNERS.ally, 'ally', 1, [0.3, 0.8, 0.4]),
				player(OWNERS.enemy, 'enemy', 2, [0.9, 0.25, 0.2]),
				player(OWNERS.neutral, 'neutral', 0, [0.6, 0.6, 0.6])
			],
			projectiles: [],
			missiles: [],
			items: [],
			reveals: [],
			events: []
		}
	}

	/** The plate the stand-in shows now: picked for who looks, its state and the camera's distance */
	plate(): UnitHudPlate | null {
		const selected = this.knobs.selected ? new Set([UNIT]) : new Set<number>()
		const [entry] = this.layer.entries(1, selected, this.knobs.hovered ? UNIT : undefined, anywhere, this.entries)
		return entry?.plate ?? null
	}
	private readonly entries: UnitHudEntry[] = []

	/** The HUD the stand-in has, as said (a function's worked out for it now), before a plate is picked: `null` for none */
	resolved(): UnitHudDef | UnitHudPlate | null {
		const unit = this.state.get(UNIT)
		return unit ? this.layer.hudOf(unit, this.knobs.selected, this.knobs.hovered, false) : null
	}

	/** What the layer draws this frame, where `project` puts the world on the screen */
	collect(project: ProjectTo): FrameList<DrawOp> {
		const selected = this.knobs.selected ? new Set([UNIT]) : new Set<number>()
		return this.layer.collect(1, selected, this.knobs.hovered ? UNIT : undefined, false, project)
	}

	/** Draws it on the canvas, `width` by `height` CSS pixels (resized as they change, at the page's pixel ratio) */
	draw(project: ProjectTo, width: number, height: number): FrameList<DrawOp> {
		const ops = this.collect(project)
		const { overlay } = this
		if (overlay) {
			const ratio = window.devicePixelRatio || 1
			if (this.size.width !== width || this.size.height !== height || this.size.ratio !== ratio) {
				overlay.resize(width, height)
				this.size = { width, height, ratio }
			}
			overlay.draw(ops, null)
		}
		return ops
	}

	/** Lets go of the layer and what it drew with */
	dispose(): void {
		this.layer.dispose()
	}
}

export { HUD_PREVIEW_KNOBS, type HudPreviewKnobs } from './stageValues'
