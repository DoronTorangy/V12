/**
 * The settings of a brain (design review B2): every number and switch its areas play by, in one schema keyed by area,
 * each under the area's own names (`{ economy: { workers }, defence: { radius, towers }, micro: { unitsFlee } }`). Every
 * layer speaks it, lowest first:
 *
 *   the brain's definition (`BrainDef.settings`)  →  the game's defaults (`GameAi.defaults`)  →  the race's
 *   (`GameAi.races`)  →  the difficulty  →  the personality  →  the map (`MapAi.settings`, `MapAi.races`)  →  the seat
 *   (`AiOptions.settings`)
 *
 * and `resolveSettings` layers them once: an area's values key by key, the higher layer's over the lower's. What a
 * module was made with (`economy({ workers })`) is under all of them, and what no layer says is the area's own default
 * (`Economy`'s 8 workers). An area reads what it plays by from `ai.settings` and nothing else.
 *
 * The classic flags (`AiFlags`) are a section of their own, for a lobby and the editor's flags list: a flag that says what
 * an area has a name for (Kite: `micro.kite`, Units Flee: `micro.unitsFlee`) is taken into that area in the layer that
 * says it, so that a higher layer's word goes over it either way. A flag may be a function of the brain: worked out each
 * think, as `ai.settings` is
 */
import type { DefenceOptions } from './defence'
import type { EconomyOptions } from './economy'
import type { Brain } from './brain'
import type { LanesPlayOptions } from './lanes'
import type { MeleeArmyOptions } from './melee/goals'
import type { MeleeHeroesOptions } from './melee/heroes'
import type { MicroOptions } from './micro'
import type { PlansOptions } from './plans/plans'
import type { AiFlags } from './profiles'
import type { ScoutingOptions } from './scouting'
import type { SquadsOptions } from './squads'
import type { TeamOptions } from './team'
import type { WavesOptions } from './waves'

/**
 * What a brain's areas play by, by area, each under its own names (see the file's comment): what every layer gives, from
 * the brain's definition to the seat. Plain data where a lobby, a map or a save holds it; a function in it is code, not
 * kept in a save
 *
 * @beta
 */
export interface AiSettings {
	/** The workers and the bases (`Economy`) */
	economy?: EconomyOptions
	/** What it defends and how (`Defence`) */
	defence?: DefenceOptions
	/** How often it looks and with whom (`Scouting`) */
	scouting?: ScoutingOptions
	/** How its units fight (`Micro`) */
	micro?: MicroOptions
	/** How its squads go, and the tasks they may be given (`Squads`) */
	squads?: SquadsOptions
	/** How it plays with its team (`Team`) */
	team?: TeamOptions
	/** The waves it was given (`Waves`) */
	waves?: WavesOptions
	/** What it builds, trains and researches, and in what order (`Plans`) */
	plans?: PlansOptions
	/** The melee army: when it attacks, how many go, how a wave goes (`melee.army`) */
	army?: MeleeArmyOptions
	/** The melee player's heroes: how many, and from when (`melee.heroes`) */
	heroes?: MeleeHeroesOptions
	/** A lanes brain's play (`lanes`) */
	lanes?: LanesPlayOptions
	/** How much each goal weighs, by its id (1 when left out): the picker's (`Goals`) */
	weights?: Record<string, number>
	/** The classic flags (see the file's comment) */
	flags?: AiFlags
}

/**
 * Where each flag that an area has a name for goes in it, and whether it is a share (`true`: the share a lower layer or
 * the area gives; a number: that share; `false`: never)
 */
const FLAGGED: Readonly<Partial<Record<keyof AiFlags, readonly [path: readonly string[], kind: 'switch' | 'share' | 'off']>>> = {
	defendUsers: [['team', 'defendUsers'], 'switch'],
	say: [['team', 'say'], 'switch'],
	targetHeroes: [['micro', 'targetHeroes'], 'switch'],
	ignoreInjured: [['micro', 'ignoreInjured'], 'switch'],
	removeInjuries: [['micro', 'removeInjuries'], 'switch'],
	takeItems: [['micro', 'takeItems'], 'switch'],
	buyItems: [['micro', 'buyItems'], 'switch'],
	smartArtillery: [['micro', 'smartArtillery'], 'switch'],
	kite: [['micro', 'kite'], 'switch'],
	unitsFlee: [['micro', 'unitsFlee'], 'share'],
	heroesFlee: [['micro', 'heroesFlee'], 'share'],
	groupsFlee: [['squads', 'retreatAt'], 'share'],
	workersFlee: [['economy', 'workersFlee'], 'switch'],
	repairStructures: [['plans', 'build', 'repair'], 'switch'],
	rebuild: [['plans', 'build', 'rebuild'], 'switch'],
	// only its no: the scouting's `scout` is who goes, where it is not `false`
	scout: [['scouting', 'scout'], 'off']
}

/** Of what a layer gives, the lists that add to the lower layers' rather than replace them */
const ADDED = new Set(['plans.build.wants', 'waves.groups'])

/** Of what a layer gives, the tables merged key by key with the lower layers' rather than replaced */
const MERGED = new Set(['plans', 'plans.build', 'plans.production', 'plans.build.placement'])

type Loose = Record<string, unknown>

const isObject = (value: unknown): value is Loose => typeof value === 'object' && value !== null && !Array.isArray(value)

/** A copy of a layer with its flags taken into the areas they name, the area's own value of the same layer over it */
function folded(layer: AiSettings, ai: Brain | undefined): Loose {
	const copy: Loose = { ...layer }
	for (const [flag, value] of Object.entries(layer.flags ?? {})) {
		const where = FLAGGED[flag as keyof AiFlags]
		if (!where) continue
		const said = typeof value === 'function' ? (ai ? (value as (ai: Brain) => unknown)(ai) : undefined) : value
		if (said === undefined) continue
		const [path, kind] = where
		const word = kind === 'switch' ? !!said : kind === 'off' ? (said === false ? false : undefined) : said
		if (word === undefined) continue
		let at = copy
		for (const key of path.slice(0, -1)) {
			at[key] = { ...(at[key] as Loose | undefined) }
			at = at[key] as Loose
		}
		const key = path[path.length - 1]
		if (at[key] === undefined) at[key] = word
	}
	return copy
}

/** A layer's values over the lower layers', key by key: see `ADDED`, `MERGED`; `true` over a share keeps the share */
function over(under: Loose, given: Loose, path: string): Loose {
	const merged: Loose = { ...under }
	for (const [key, value] of Object.entries(given)) {
		if (value === undefined) continue
		const at = path ? `${path}.${key}` : key
		const below = merged[key]
		if (ADDED.has(at) && Array.isArray(value)) merged[key] = [...((below as unknown[] | undefined) ?? []), ...value]
		else if ((MERGED.has(at) || !path) && isObject(value) && isObject(below)) merged[key] = over(below, value, at)
		else if (value === true && typeof below === 'number') continue
		else merged[key] = value
	}
	return merged
}

/**
 * The settings layered, lowest first (see the file's comment): each area's values key by key, a flag taken into the area
 * it names in its own layer. A flag that is a function of the brain is asked of `ai`, and left out where none is given
 *
 * @beta
 */
export function resolveSettings(layers: readonly (AiSettings | undefined)[], ai?: Brain): AiSettings {
	let resolved: Loose = {}
	for (const layer of layers) if (layer) resolved = over(resolved, folded(layer, ai), '')
	// a share left at `true` is the area's own
	for (const [path, kind] of Object.values(FLAGGED)) {
		if (kind !== 'share') continue
		const area = resolved[path[0]] as Loose | undefined
		if (area?.[path[1]] === true) resolved[path[0]] = { ...area, [path[1]]: undefined }
	}
	return resolved as AiSettings
}
