/**
 * What the lite client's units are made with beside their looks, for a game whose units are models: where the
 * models' files are, how the types are baked, how anything dies, an ability's look of casting, the levels of detail
 * by distance, the rally flag and the buff's ball, each read off the game's view as `GameClient` hands them to its
 * `EntityRenderer`; and a look of several models (`UnitLook.looks`, `mix`, `vary`: a forest's trees) made one look
 * a model, which the client's `StaticModels` and `kit.modelOf` do.
 */
import type { MapDetail } from '@v12-engine/engine'
import type { Assets } from '#client/client/assets'
import { resolveFeel } from '#client/client/feel'
import type { EntityView } from '#client/client/GameState'
import type { AbilityLook, AbilityLooks, ModelDef, UnitLook } from '#client/client/looks'
import { polymorphsOf, typeDrawnAs } from '#client/client/lookModels'
import type { GameView } from '#client/client/view'
import { hasLiteAura } from '../spells/LiteSpells'
import type { Placement, UnitsOptions, UnitVisual } from '../units'

/** The same number for the same entity and salt, 0 to 1 (the client's `chance`, `render/kit.ts`) */
export function chance(id: number, salt: number): number {
	let h = Math.imul(id ^ (salt * 0x9e3779b9), 0x85ebca6b)
	h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
	return ((h ^ (h >>> 16)) >>> 0) / 0xffffffff
}

/** A look as far as it says several models: the client's `UnitLook.looks`, `mix` and `vary` */
type Varied = UnitVisual & { looks?: Record<string, ModelDef>; mix?: readonly string[]; vary?: { scale?: number; lean?: number } }

/** The name of the model an entity of a look of several is drawn with: the one it names, else one of the mix, the same for the same entity (`kit.modelOf`) */
export function variantOf(visual: Varied, entity: Pick<EntityView, 'id' | 'look'>): string | undefined {
	const { looks } = visual
	if (!looks) return undefined
	if (entity.look && looks[entity.look]) return entity.look
	const mix = visual.mix ?? Object.keys(looks)
	return mix[Math.floor(chance(entity.id, 5) * mix.length) % mix.length]
}

/**
 * How one of a varied look stands (`StaticModels.add`): turned by its id, leaning a little, wider or narrower and
 * taller or shorter than the next, written on its placement
 */
export function variedInto(entity: Pick<EntityView, 'id' | 'scale'>, vary: { scale?: number; lean?: number }, place: Placement): void {
	const { id } = entity
	const scale = vary.scale ?? 0
	const width = (1 + (chance(id, 1) * 2 - 1) * scale) * entity.scale
	place.yaw = chance(id, 2) * Math.PI * 2
	place.pitch = chance(id, 3) * (vary.lean ?? 0)
	place.sx = place.sz = width
	place.sy = width * (1 + (chance(id, 4) * 2 - 1) * scale * 0.6)
}

/**
 * What an entity looks like, by the look of the type it is drawn as (the client's `typeDrawnAs`: the type a buff it
 * carries draws it as, `polymorphs`, the one it looks like, its likeness, or its own): itself, or, for a look of several
 * models, a look of the one model the entity is drawn with (made once a model), standing as `vary` says
 *
 * @beta
 */
export function visualsOf(
	visuals: Readonly<Record<string, UnitVisual | undefined>>,
	polymorphs: ReadonlyMap<string, string> = new Map()
): (entity: EntityView) => UnitVisual | undefined {
	// (each made of the type's look as it was: made again once that is another, `client.looks.set`)
	const made = new Map<string, UnitVisual>()
	const madeOf = new Map<string, UnitVisual>()
	return (entity) => {
		const type = typeDrawnAs(entity, polymorphs)
		const visual = visuals[type] as Varied | undefined
		if (!visual?.looks) return visual
		const name = variantOf(visual, entity)
		const model = name === undefined ? undefined : visual.looks[name]
		if (!model) return visual
		const key = `${type}|${name}`
		let one = madeOf.get(key) === visual ? made.get(key) : undefined
		if (!one) {
			madeOf.set(key, visual)
			const { vary, pose } = visual
			one = {
				...visual,
				model,
				...(vary && {
					pose: (each: EntityView, place: Placement, frame: { dt: number; time: number }) => {
						variedInto(each, vary, place)
						pose?.(each, place, frame)
					}
				})
			}
			made.set(key, one)
		}
		return one
	}
}

/**
 * A type's look given in code (`client.looks.set`, the client's `UnitLook`) as the renderer draws it, over what it was
 * drawn with (`GameView.lite.visuals`): its model, its other looks, how it is baked, its levels, its size, its attacks
 * and the rest as the look says; its parts, its pose, its motion and its going up its visual's own (the look's are
 * Babylon's)
 */
export function visualOfLook(look: UnitLook, was: UnitVisual | undefined): UnitVisual {
	const { shapes: _shapes, pose: _pose, motion: _motion, construction: _construction, ...rest } = look
	return { ...was, ...(rest as Partial<UnitVisual>), shapes: was?.shapes ?? [], pose: was?.pose, motion: was?.motion, construction: was?.construction } as UnitVisual
}

/** The buffs that draw their carrier as another unit type (`AbilityLook.drawnAs`), to that type, where there is a look for it */
export function polymorphsOfView(view: GameView, visuals: Readonly<Record<string, UnitVisual | undefined>>): Map<string, string> {
	return polymorphsOf((view.fx?.abilities?.looks ?? {}) as AbilityLooks, visuals as never)
}

/** What `unitsOptionsOf` reads of the client */
export interface ModelUnitsHost {
	view: GameView
	assets: Pick<Assets, 'modelUrl' | 'levelsOf'> & Partial<Pick<Assets, 'textureUrl'>>
	canvas: HTMLCanvasElement
	/** Whether an entity is selected: a selected building's rally point is flagged */
	selected(id: number): boolean
	/** The map's say on the levels of detail, over the game's */
	mapDetail?: () => MapDetail | undefined
	/** The picker of levels (`client.detail`, the client's `WorldDetail`): the units' levels its say, `mapDetail` and the game's unread */
	picker?: NonNullable<UnitsOptions['detail']>['picker']
}

/** The units' options a game's view and the client give (`LiteWorldOptions.unitsOptions`) */
export function unitsOptionsOf(host: ModelUnitsHost): Partial<UnitsOptions> {
	const { view, assets, canvas } = host
	const units = view.units
	const abilities = view.fx?.abilities
	const looks = (abilities?.looks ?? {}) as Record<string, AbilityLook | undefined>
	const detail = typeof view.world?.detail === 'object' ? (view.world.detail as MapDetail) : undefined
	const dataOf = <T>(look: T): Exclude<T, (...given: never[]) => unknown> | undefined =>
		typeof look === 'function' || !look ? undefined : (look as Exclude<T, (...given: never[]) => unknown>)
	const baked = units.baked
	return {
		assets: { modelUrl: (src) => assets.modelUrl(src), levelsOf: (src) => assets.levelsOf(src), ...(assets.textureUrl && { textureUrl: (path: string) => assets.textureUrl!(path) }) },
		aspect: () => (canvas.height ? canvas.width / canvas.height : 1),
		// every type baked by default as the client's (`bakedChoice`, FH4: past `DEFAULT_BAKED_NEAR` cells where the game
		// says nothing either); a type's own `baked` has the last word: the units' view reads it off the look
		baked: baked === false ? false : baked === true ? {} : baked,
		deathFor: units.deathFor,
		unseen: units.unseen,
		standOut: units.standOut,
		castLookOf: (ability, cast) => (abilities?.for?.(ability, cast as never) ?? looks[ability])?.cast,
		detail: {
			// a model's levels as the client's `WorldDetail` resolves them: the map's for its file, the game's for it, its own
			// (`ModelDef.detail`), then the map's for all, the game's for all (its look's own, `UnitVisual.detail`, over all)
			levels: (_entity, model) => {
				const map = host.mapDetail?.()
				return (map?.models?.[model.src] ?? detail?.models?.[model.src] ?? model.detail ?? map?.levels ?? detail?.levels) as never
			},
			scale: host.mapDetail?.()?.scale ?? detail?.scale,
			shadowBias: host.mapDetail?.()?.shadowBias ?? detail?.shadowBias,
			picker: host.picker
		},
		// the trees and the mines too: no view of statics is on this path
		resources: true,
		// the game's word on merging every model's parts, where the model says nothing
		...(units.merge !== undefined && { merge: units.merge }),
		selected: (id) => host.selected(id),
		rallyFlag: dataOf(units.rallyFlag),
		buffMarker: dataOf(units.buffMarker),
		// how hits feel (`GameView.feel`, on by default): the flash, the flinch, the hit-stop, the streaks, the shakes, the
		// impact looks (`lite/units/feel.ts`); what plays outside the units is the client's (`UnitsOptions.feelHost`)
		feel: resolveFeel(view.feel),
		// the ball over a unit with a buff that has a look, but where a style draws the buff on the unit itself (its `aura`:
		// `lite/spells`), as the client's `unitAppearance` asks `SpellsApi.hasAura`
		buffColour: (buff) => {
			const look = looks[buff]
			return look?.color && !hasLiteAura(looks, buff, view.fx?.abilities?.styles) ? look.color : undefined
		}
	}
}
