/**
 * What abilities look like on the renderer of our own: the client's `Spells` and `SpellFx`
 * as a renderer of the lite kit, with every style the client
 * comes with and the game's own (`GameView.fx.abilities.styles`).
 *
 * As the client's: a windup, a cast and a strike are handed to the style the ability's look names (`ring` where it
 * names none), the look this time the game's code's (`GameView.fx.abilities.for`), an effect's own over the
 * ability's (`AbilityLook.effects`), a strike with a name of its own by that name's look; every frame each style is
 * told of the missiles drawn in it (`GameState.missiles`, between their last two ticks) and of the units in view that
 * carry a buff whose look names it as its `aura`, none included, so that it learns theirs are gone. A missile of a
 * style that draws none (`ring`, `burst`) is not drawn, as on the client.
 *
 * **The styles**: `ring` and `burst` are the client's own files (they reach no Babylon), handed this context in the
 * place of theirs; `tornado`, `smash`, `tether`, `sonar`, `missile`, `slam`, `mark`, `glow` and `barrage` are the
 * client's written again on the kit (`styles/`): the same numbers, the same pieces, drawn with
 * the kit's shapes and paints (`context.ts`), its particle systems the client's sparks on the effects. A style a game
 * gives in code (`GameView.fx.abilities.styles`) is made with the same context, over the client's of its name; a look
 * naming a style of neither is drawn as a ring where its ability is cast and strikes, said once by name.
 *
 * **The screen for abilities** (`screen.ts`: the ground an ability covers, the trails, the links, the counters, the marks
 * of controls) is made the first time a snapshot shows anything of abilities, as the client's was fetched then, and
 * hears every snapshot and frame after it.
 *
 * Not here: a reveal's sparks (`fx/marks.ts` has its edge).
 */
import { type AimShape, aimOf, lerp } from '@v12-engine/engine'
import type { EntityView, StateChanges } from '#client/client/GameState'
import type { AbilityLook, AbilityLooks } from '#client/client/looks'
import { burst } from '#client/client/spells/burst'
import { ring } from '#client/client/spells/ring'
import type { AuraSight, MissileSight, SpellStyle } from '#client/client/spells/types'
import type { LiteFeatureRenderer, LiteRendererFactory, LiteRenderKit } from '../kit/kit'
import { type LiteSpellContext, liteSpellContext } from './context'
import { effectLookOf } from './effectLook'
import { LiteAbilityScreen } from './screen'
import { barrage } from './styles/barrage'
import { glow } from './styles/glow'
import { mark } from './styles/mark'
import { missile } from './styles/missile'
import { slam } from './styles/slam'
import { smash } from './styles/smash'
import { sonar } from './styles/sonar'
import { tether } from './styles/tether'
import { tornado } from './styles/tornado'

/** The look of an ability nobody gave one (the client's) */
const FALLBACK: AbilityLook = { color: [0.8, 0.6, 1] }

/** The styles the client comes with, on the kit: eleven, a game's own of the same name in their place */
export const LITE_SPELL_STYLES: Readonly<Record<string, (context: LiteSpellContext) => SpellStyle>> = {
	ring: (context) => ring(context as never),
	burst: (context) => burst(context as never),
	tornado,
	smash,
	tether,
	sonar,
	missile,
	slam,
	mark,
	glow,
	barrage
}

export interface SpellsHost {
	/** How abilities look, by their id (`GameView.fx.abilities.looks`) */
	looks: AbilityLooks
	/** How an ability looks this time, decided in code (`GameView.fx.abilities.for`) */
	lookFor?: (ability: string, context: { caster?: EntityView; level?: number }) => AbilityLook | undefined
	/** The game's own styles, by name (`GameView.fx.abilities.styles`): over the client's of the same name */
	styles?: Readonly<Record<string, (context: LiteSpellContext) => SpellStyle>>
}

/**
 * Whether a buff is drawn on whoever carries it by a style (`SpellFx.hasAura`): no ball over them then. Of the client's
 * styles `glow` alone draws auras; a game's own style its look names is taken to draw it (`GameView.fx.abilities.styles`)
 */
export const hasLiteAura = (
	looks: Readonly<Record<string, AbilityLook | undefined>>,
	buff: string,
	styles?: Readonly<Record<string, unknown>>
): boolean => {
	const aura = looks[buff]?.aura
	return aura === 'glow' || (aura !== undefined && styles?.[aura] !== undefined)
}

/** What a style is told each frame, kept from frame to frame and written over: nothing is made a frame for it */
interface Told<T> {
	list: T[]
	count: number
	/** Whether it was told of any the frame before: it is told once that they are gone */
	had: boolean
}

export class LiteSpells implements LiteFeatureRenderer {
	private readonly styles = new Map<string, SpellStyle>()
	private readonly context: LiteSpellContext
	private readonly said = new Set<string>()
	private readonly missileSights: MissileSight[] = []
	private readonly auraSights: AuraSight[] = []
	private readonly missilesOf = new Map<SpellStyle, Told<MissileSight>>()
	private readonly aurasOf = new Map<SpellStyle, Told<AuraSight>>()
	private time = 0
	/** What every ability shows beside its style: made as the first ability is seen */
	private screen?: LiteAbilityScreen

	constructor(
		private readonly kit: LiteRenderKit,
		private readonly host: SpellsHost
	) {
		this.context = liteSpellContext(
			kit,
			{
				position: (id: number) => {
					const drawn = kit.drawn(id)
					return drawn?.visible ? drawn : undefined
				},
				hasBuff: (id: number, buff: string) => kit.state.get(id)?.state.buffs?.includes(buff) ?? false
			},
			() => this.time
		)
		for (const [name, make] of Object.entries({ ...LITE_SPELL_STYLES, ...host.styles })) {
			const style = make(this.context)
			this.styles.set(name, style)
			if (style.missiles) this.missilesOf.set(style, { list: [], count: 0, had: false })
			if (style.auras) this.aurasOf.set(style, { list: [], count: 0, had: false })
		}
	}

	/** The style a look is drawn with: its own where it is here (the client's or the game's), a ring otherwise, said once */
	private styleOf(visual: AbilityLook): SpellStyle | undefined {
		const name = visual.style ?? 'ring'
		const style = this.styles.get(name)
		if (style) return style
		if (!this.said.has(name)) {
			this.said.add(name)
			this.kit.log.warn('spells', `the abilities' style "${name}" is neither the client's nor the game's (\`GameView.fx.abilities.styles\`): a ring is drawn for it`)
		}
		return undefined
	}

	private visualOf(ability: string, caster?: number, level?: number, effect?: number): AbilityLook {
		const { state } = this.kit
		const chosen = this.host.lookFor?.(ability, { caster: state.get(caster ?? -1), level })
		return effectLookOf(chosen ?? this.host.looks[ability] ?? FALLBACK, state.registry, ability, effect)
	}

	/** The ground an ability covers, at the level it is cast at */
	private aimOf(ability: string, level: number): AimShape | undefined {
		const { registry } = this.kit.state
		return registry.abilities.has(ability) ? aimOf(registry.ability(ability), level) : undefined
	}

	/** Whether a buff is drawn on whoever carries it by a style here */
	hasAura(buff: string): boolean {
		const aura = this.host.looks[buff]?.aura
		return !!aura && !!this.styles.get(aura)?.auras
	}

	/** The screen for abilities, where it is made (for a test and the debug tools) */
	get abilityScreen(): LiteAbilityScreen | undefined {
		return this.screen
	}

	/** Whether a snapshot has anything of abilities in it: what makes the screen for abilities */
	private static abilityShown(changes: StateChanges, areas: number): boolean {
		if (areas) return true
		for (const event of changes.events)
			if (event.type === 'windup' || event.type === 'cast' || event.type === 'strike' || event.type === 'missileHit' || event.type === 'buff')
				return true
		return false
	}

	sync(changes: StateChanges): void {
		const { state } = this.kit
		if (this.screen) this.screen.sync(changes.events, changes.added.length || changes.changed.length ? [...changes.added, ...changes.changed] : [])
		else if (LiteSpells.abilityShown(changes, state.areas.length)) {
			const screen = (this.screen = new LiteAbilityScreen({
				kit: this.kit,
				lookOf: (ability, caster, level, effect) => this.visualOf(ability, caster, level, effect),
				buffLook: (buff) => this.host.looks[buff]
			}))
			// every unit looked at once: all of it is news to the screen
			screen.sync(changes.events, state.entities.values())
		}
		for (const event of changes.events) {
			if (event.type === 'windup') {
				const caster = state.get(event.id)
				if (!caster) continue
				const aim = this.aimOf(event.ability, event.level)
				const size = aim?.shape === 'line' ? aim.width : aim?.shape === 'circle' ? aim.radius : 1
				const visual = this.visualOf(event.ability, event.id, event.level)
				const { x, z } = caster.pos
				this.styleOf(visual)?.windup?.({ caster: event.id, ability: event.ability, level: event.level, x, z, aim: { x: event.x, z: event.z }, duration: event.duration, size }, visual)
			} else if (event.type === 'cast') {
				// 0: no one the player sees
				const cast = { caster: event.id ?? 0, ability: event.ability, level: event.level, x: event.x, z: event.z, target: event.target, radius: event.radius }
				const visual = this.visualOf(cast.ability, cast.caster, cast.level)
				const style = this.styleOf(visual)
				if (style) style.cast?.(cast, visual)
				else this.kit.ring(cast.x, cast.z, visual.color, 0.3, (cast.radius ?? 0.7) * 2)
			} else if (event.type === 'strike') {
				const strike = {
					caster: event.id ?? 0,
					ability: event.ability,
					level: event.level,
					x: event.x,
					z: event.z,
					target: event.target,
					radius: event.radius,
					impact: event.impact,
					effect: event.effect
				}
				// an arrival with a name of its own looks the way that name says, where there is a look for it
				const visual = (strike.impact && this.host.looks[strike.impact]) || this.visualOf(strike.ability, strike.caster, strike.level, strike.effect)
				const style = this.styleOf(visual)
				if (style) style.strike?.(strike, visual)
				else this.kit.ring(strike.x, strike.z, visual.color, 0.3, (strike.radius ?? 0.7) * 2)
			}
		}
	}

	frame(alpha: number, dt: number): void {
		this.time += dt
		this.missiles(alpha)
		this.auras()
		for (const style of this.styles.values()) style.update?.(dt)
		this.screen?.frame(dt)
	}

	/** What flies, between its last two ticks, to the style that draws it */
	private missiles(alpha: number): void {
		const { missilesOf, missileSights } = this
		for (const told of missilesOf.values()) told.count = 0
		let used = 0
		for (const missile of this.kit.state.missiles.values()) {
			const visual = this.visualOf(missile.ability, missile.source, undefined, missile.effect)
			const style = this.styleOf(visual)
			const told = style && missilesOf.get(style)
			if (!told) continue
			const sight = (missileSights[used++] ??= { id: 0, ability: '', x: 0, z: 0, radius: 0, heading: 0, visual })
			sight.id = missile.id
			sight.ability = missile.ability
			sight.caster = missile.source
			sight.effect = missile.effect
			sight.radius = missile.radius
			sight.heading = missile.heading
			sight.forming = missile.forming
			sight.progress = missile.progress === undefined ? undefined : lerp(missile.prevProgress ?? missile.progress, missile.progress, alpha)
			sight.returning = missile.returning
			sight.arc = missile.arc === undefined && !missile.prevArc ? undefined : lerp(missile.prevArc ?? 0, missile.arc ?? 0, alpha)
			sight.x = lerp(missile.prevX, missile.x, alpha)
			sight.z = lerp(missile.prevZ, missile.z, alpha)
			sight.visual = visual
			told.list[told.count++] = sight
		}
		for (const [style, told] of missilesOf) {
			if (told.count === 0 && !told.had) continue
			told.had = told.count > 0
			told.list.length = told.count
			style.missiles!(told.list)
		}
	}

	/** The units in view that carry a buff a style draws on them, to that style */
	private auras(): void {
		const { aurasOf, auraSights, kit } = this
		const { looks } = this.host
		for (const told of aurasOf.values()) told.count = 0
		let used = 0
		if (aurasOf.size)
			for (const entity of kit.state.entities.values()) {
				const buffs = entity.state.buffs
				if (!buffs?.length) continue
				let drawn: ReturnType<LiteRenderKit['drawn']> | false = false
				for (const buff of buffs) {
					const visual = looks[buff]
					const style = visual?.aura ? this.styles.get(visual.aura) : undefined
					const told = style && aurasOf.get(style)
					if (!told) continue
					if (drawn === false) drawn = kit.drawn(entity.id)
					if (!drawn?.visible) break
					const sight = (auraSights[used++] ??= { id: 0, buff, x: 0, y: 0, z: 0, height: 0, radius: 0, visual: visual! })
					sight.id = entity.id
					sight.buff = buff
					sight.x = drawn.x
					sight.y = drawn.y
					sight.z = drawn.z
					sight.height = kit.visualOf(entity)?.height ?? 1.8
					sight.radius = entity.def.radius
					sight.visual = visual!
					told.list[told.count++] = sight
				}
			}
		for (const [style, told] of aurasOf) {
			if (told.count === 0 && !told.had) continue
			told.had = told.count > 0
			told.list.length = told.count
			style.auras!(told.list)
		}
	}

	dispose(): void {
		this.screen?.dispose()
		this.screen = undefined
		for (const style of this.styles.values()) style.dispose?.()
		this.styles.clear()
	}
}

/** The abilities' looks as a renderer of the kit's (`LiteFeatures` runs it with the game's own) */
export const liteSpells =
	(host: SpellsHost): LiteRendererFactory =>
	(kit) =>
		new LiteSpells(kit, host)
