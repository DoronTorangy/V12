import { type Camp, spawnCamp } from './camps'
import { type AreaShape, shapeAt } from './areas'
import type { Entity, PlayerId } from './entity'
import { MAP_CREEPS, MAP_NEUTRAL } from './map'
import { cos, sin } from './exactMath'
import { hashText, type Vec2 } from './math'
import type { World } from './world'

/*
 * Prefabs in code (master plan FA4): a group of things a game spawns as one, at a place, for a player: a camp of a
 * kind, a base for the computer's expansion, a wave's fortress. The same shape the editor's prefab files have of their
 * contents, in the map's plain terms (no client types): the editor places one as a designer would, and a game spawns
 * one at tick 300, and they look the same. A game's own are `definePrefab`; the files a designer made are
 * `prefabsFrom(import.meta.glob('./prefabs/*.prefab.json', { eager: true }))`.
 *
 * What a prefab spawns at runtime is what the engine has at runtime: units and buildings (`world.spawn`), camps of
 * creeps (`spawnCamp`) and areas the rules watch (`world.areas.add`). Scenery, points and paths are the map's own
 * and have no life at runtime: a file's are left out, and said so once.
 */

/** A unit or a building of a prefab, where it stands around the prefab's middle *
 * @beta
 */
export interface PrefabObject {
	/** The unit type id to spawn */
	type: string
	/**
	 * Whose: the player the prefab is spawned for (`'owner'`, the default), neutral, the creeps, or a player of the
	 * map's by id (a file's objects say the id they had; one that is a player's becomes `'owner'` as the file is read)
	 */
	owner?: 'owner' | 'neutral' | 'creeps' | PlayerId
	/** Where it stands east-west, in cells from the prefab's middle before the prefab's turn and size */
	x: number
	/** Where it stands north-south, in cells from the prefab's middle before the prefab's turn and size */
	z: number
	/** Radians, the way entities face */
	facing?: number
	/** Size of the entity as a multiple of its type's own; the prefab's scale is applied on top */
	scale?: number
	/** The id of the look the entity is drawn with, in place of its type's own */
	look?: string
	/** A name of its own, for the rules to find it by: made free where it is taken (a number added) */
	name?: string
	/** 0..1 of its health, less than whole */
	health?: number
	/** Structures: as a construction site */
	underConstruction?: boolean
}

/** A camp of creeps of a prefab *
 * @beta
 */
export interface PrefabCamp {
	/** East-west position of the camp from the prefab's middle, in cells */
	x: number
	/** North-south position of the camp from the prefab's middle, in cells */
	z: number
	/** Unit type ids of the creeps the camp holds */
	units: string[]
	/** A name for the camp, for the rules to find it by */
	name?: string
}

/** An area the rules watch, of a prefab: its id gets the spawn's own suffix, so that two of one prefab are two areas *
 * @beta
 */
export interface PrefabArea {
	/** The area's id before the spawn's own suffix is added, so two spawns of one prefab give two areas */
	id: string
	/** The area's shape, placed around the prefab's middle */
	shape: AreaShape
}

/** A prefab inside a prefab: spawned with it, its middle where it says from the outer one's, turned and sized with it *
 * @beta
 */
export interface PrefabInside {
	/** The prefab's id */
	prefab: string
	/** East-west position of the inner prefab's middle, from the outer one's middle, in cells */
	x: number
	/** North-south position of the inner prefab's middle, from the outer one's middle, in cells */
	z: number
	/** Radians, the way facings turn: on top of the outer prefab's turn */
	facing?: number
	/** Size of the inner prefab as a multiple, on top of the outer prefab's scale */
	scale?: number
}

/** What a prefab is made of, around its middle (0, 0) *
 * @beta
 */
export interface PrefabContents {
	/** The units and buildings it spawns */
	objects?: PrefabObject[]
	/** The camps of creeps it spawns */
	camps?: PrefabCamp[]
	/** The areas it adds for the rules to watch */
	areas?: PrefabArea[]
	/** Prefabs inside it, spawned with it (a prefab that holds itself, at any depth, is not spawned past the first) */
	prefabs?: PrefabInside[]
}

/**
 * A prefab of a game's own: what `world.spawnPrefab` puts down as one. Its contents as data, or made for the place
 * and the world (a camp the stronger the farther from the starts)
 *
 * @beta
 */
export interface PrefabDef {
	/** Shared by every game: give it a prefix of the game's (`'td.fortress'`) */
	id: string
	/** A readable name for the prefab, for tools that list prefabs */
	name?: string
	/** What the prefab is made of: plain data, or a function of the spawn point and the world that returns it */
	contents: PrefabContents | ((at: Vec2, world: World) => PrefabContents)
}

/**
 * Typed help for writing a prefab
 *
 * @public
 */
export const definePrefab = (def: PrefabDef): PrefabDef => def

/** How a prefab is spawned: where its middle goes, for whom, turned and sized *
 * @beta
 */
export interface SpawnPrefabOptions {
	/** Where the prefab's middle goes, in world coordinates */
	at: Vec2
	/** The player the prefab's `'owner'` objects are spawned for: neutral when left out */
	owner?: PlayerId
	/** Radians, the way facings turn: the prefab turned around its middle */
	facing?: number
	/** Size multiplier of the prefab around its middle; whole size when left out */
	scale?: number
	/** Parts left out, by their index in the prefab's lists: a gate without its towers */
	without?: { objects?: number[]; camps?: number[]; areas?: number[]; prefabs?: number[] }
}

/** What a prefab spawned became *
 * @beta
 */
export interface SpawnedPrefab {
	/** The units and buildings spawned */
	entities: Entity[]
	/** The camps of creeps spawned */
	camps: Camp[]
	/** The ids of the areas added */
	areas: string[]
}

/**
 * A prefab put down in the world as one: its objects spawned (`world.spawn`, for the owner given or as each says),
 * its camps (`spawnCamp`: a world with camps seats the creeps, `PlayerInit.creeps`), its areas added under ids of
 * their own; turned and sized around its middle as asked
 *
 * @beta
 */
export function spawnPrefab(world: World, prefab: PrefabDef | string, options: SpawnPrefabOptions): SpawnedPrefab {
	return spawnWithin(world, prefab, options, [])
}

/** `spawnPrefab`, told the prefabs it is inside of: one inside itself is not spawned again */
function spawnWithin(world: World, prefab: PrefabDef | string, options: SpawnPrefabOptions, within: readonly string[]): SpawnedPrefab {
	const def = typeof prefab === 'string' ? world.registry.prefab(prefab) : prefab
	const contents = typeof def.contents === 'function' ? def.contents(options.at, world) : def.contents
	const turn = options.facing ?? 0
	const scale = options.scale ?? 1
	const c = cos(turn)
	const s = sin(turn)
	// the way facings turn: a quarter takes what was ahead (+z) to the right (+x)
	const place = (p: Vec2): Vec2 => {
		const x = p.x * scale
		const z = p.z * scale
		return { x: options.at.x + x * c + z * s, z: options.at.z - x * s + z * c }
	}
	const ownerOf = (owner: PrefabObject['owner']): PlayerId =>
		owner === 'neutral' ? MAP_NEUTRAL : owner === 'creeps' ? MAP_CREEPS : typeof owner === 'number' ? owner : (options.owner ?? MAP_NEUTRAL)
	const out: SpawnedPrefab = { entities: [], camps: [], areas: [] }
	// the areas' ids are the world's: the same in every world played the same way, and in one loaded from a save
	let suffix: number | undefined
	contents.objects?.forEach((object, i) => {
		if (options.without?.objects?.includes(i)) return
		const entity = world.spawn(object.type, ownerOf(object.owner), place(object), {
			facing: (object.facing ?? 0) + turn,
			...(object.scale !== undefined && { scale: object.scale * scale }),
			...(object.look !== undefined && { look: object.look }),
			...(object.name !== undefined && { name: freeName(world, object.name) }),
			...(object.underConstruction && { underConstruction: true })
		})
		if (object.health !== undefined && object.health < 1) entity.health = Math.max(1, Math.round(entity.maxHealth * object.health))
		out.entities.push(entity)
	})
	contents.camps?.forEach((camp, i) => {
		if (options.without?.camps?.includes(i)) return
		const made = spawnCamp(world, MAP_CREEPS, place(camp), camp.units)
		if (camp.name) made.name = freeName(world, camp.name)
		out.camps.push(made)
	})
	contents.areas?.forEach((area, i) => {
		if (options.without?.areas?.includes(i)) return
		const at = place(area.shape)
		const shape: AreaShape = shapeAt(area.shape, at, scale)
		const id = `${area.id}#${(suffix ??= world.newId())}`
		world.areas.add({ id, shape })
		out.areas.push(id)
	})
	contents.prefabs?.forEach((inside, i) => {
		if (options.without?.prefabs?.includes(i) || inside.prefab === def.id || within.includes(inside.prefab)) return
		const made = spawnWithin(
			world,
			inside.prefab,
			{
				at: place(inside),
				...(options.owner !== undefined && { owner: options.owner }),
				facing: turn + (inside.facing ?? 0),
				scale: scale * (inside.scale ?? 1)
			},
			[...within, def.id]
		)
		out.entities.push(...made.entities)
		out.camps.push(...made.camps)
		out.areas.push(...made.areas)
	})
	return out
}

/** A name of the prefab's, free on this world: as it is, or with a number */
function freeName(world: World, name: string): string {
	if (!world.named(name)) return name
	for (let n = 2; ; n++) if (!world.named(`${name} ${n}`)) return `${name} ${n}`
}

/** What a prefab's file holds, as far as the engine reads it: the editor's shape (a copy with a name and a version), or the first files' bare copy */
interface PrefabFileLike {
	name?: string
	version?: number
	contents?: ClipLike
	/** A variant of another prefab of the files, by its name: the fields it overrides and the parts it leaves out, by kind and id */
	variant?: { of: string; over?: Overrides; without?: Without }
	/** Prefabs of the files inside it, by name: where, turned and sized, and what it overrides and leaves out of each */
	prefabs?: { id: number; prefab: string; x: number; z: number; turn?: number; scale?: number; over?: Overrides; without?: Without }[]
}

type Overrides = Partial<Record<string, Record<number, Record<string, unknown>>>>
type Without = Partial<Record<string, number[]>>

interface ClipObject {
	id?: number
	type: string
	owner: PlayerId
	x: number
	z: number
	facing?: number
	scale?: number
	look?: string
	name?: string
	health?: number
	underConstruction?: boolean
}

interface ClipLike {
	kind?: string
	objects?: ClipObject[]
	camps?: { id?: number; x: number; z: number; units: string[]; name?: string }[]
	regions?: { id?: number; name: string; shape: AreaShape }[]
}

/** The lists of a file's copy the engine reads */
const KINDS = ['objects', 'camps', 'regions'] as const

/**
 * The id a part of a prefab inside another has in the outer one's copy, as the editor and `prefabsFrom` number it:
 * made from the inner prefab's id there and the part's id in it (itself one of these, a level down), the same each
 * time it is read; below zero, where a prefab's own parts (the map's ids they had) never are
 *
 * @beta
 */
export function nestedPartId(nested: number, id: number): number {
	return -(parseInt(hashText(`${nested}/${id}`), 16) || 1)
}

/**
 * A file read through the others it names, as the editor places it: a variant's source with its overrides, the file's
 * own parts, the prefabs inside it unpacked where it says; what holds itself or names a file there is not is left out
 */
function readThrough(file: PrefabFileLike, name: string, read: (name: string) => PrefabFileLike | undefined, within: readonly string[]): ClipLike {
	const path = [...within, name]
	const out: Required<Omit<ClipLike, 'kind'>> = { objects: [], camps: [], regions: [] }
	const join = (more: ClipLike) => {
		for (const kind of KINDS) {
			const taken = new Set(out[kind].map((part) => part.id))
			for (const part of more[kind] ?? []) {
				if (part.id !== undefined && taken.has(part.id)) {
					let next = 1
					while (taken.has(next)) next++
					part.id = next
				}
				taken.add(part.id)
				;(out[kind] as unknown[]).push(part)
			}
		}
	}
	const through = (of: string): ClipLike | undefined => {
		const other = !path.includes(of) ? read(of) : undefined
		return other && readThrough(other, of, read, path)
	}
	if (file.variant) {
		const source = through(file.variant.of)
		if (source) join(overriddenClip(source, file.variant.over, file.variant.without))
	}
	join(structuredClone(file.contents ?? {}))
	for (const nested of file.prefabs ?? []) {
		const inner = through(nested.prefab)
		if (!inner) continue
		const turn = nested.turn ?? 0
		const scale = nested.scale ?? 1
		// the engine's own sines: a prefab read on any machine is the same prefab
		const c = cos(turn)
		const s = sin(turn)
		const place = <T extends { x: number; z: number }>(p: T): T => {
			const x = p.x * scale
			const z = p.z * scale
			return { ...p, x: nested.x + x * c + z * s, z: nested.z - x * s + z * c }
		}
		const placed = overriddenClip(inner, nested.over, nested.without)
		join({
			objects: (placed.objects ?? []).map((object) => ({
				...place(object),
				id: nestedPartId(nested.id, object.id ?? 0),
				facing: (object.facing ?? 0) + turn,
				...(scale !== 1 && { scale: (object.scale ?? 1) * scale })
			})),
			camps: (placed.camps ?? []).map((camp) => ({ ...place(camp), id: nestedPartId(nested.id, camp.id ?? 0) })),
			regions: (placed.regions ?? []).map((region) => ({
				...region,
				id: nestedPartId(nested.id, region.id ?? 0),
				shape: shapeAt(region.shape, place(region.shape), scale)
			}))
		})
	}
	return out
}

/** A copy with fields of its parts overridden and parts left out, by kind and id */
function overriddenClip(clip: ClipLike, over: Overrides | undefined, without: Without | undefined): ClipLike {
	const out: ClipLike = {}
	for (const kind of KINDS) {
		const left = new Set(without?.[kind] ?? [])
		const fields = over?.[kind] ?? {}
		;(out[kind] as unknown[]) = (clip[kind] ?? [])
			.filter((part) => part.id === undefined || !left.has(part.id))
			.map((part) => ({ ...structuredClone(part), ...(part.id !== undefined && structuredClone(fields[part.id])) }))
	}
	return out
}

/**
 * The prefabs a designer made in the editor (`prefabs/<name>.prefab.json` of the game's folder), as prefabs of the
 * game's, by their file names: `prefabsFrom(import.meta.glob('./prefabs/*.prefab.json', { eager: true }))`, or any
 * record of name to file. An object of a player's becomes the owner's; scenery, points and paths are left out. A
 * variant is read through its source and a prefab with prefabs inside through those, as the editor places them, from
 * the files given
 *
 * @public
 */
export function prefabsFrom(files: Record<string, unknown>, options: { prefix?: string } = {}): PrefabDef[] {
	const byName = new Map<string, PrefabFileLike>()
	for (const [path, data] of Object.entries(files)) {
		const file = ((data as { default?: unknown })?.default ?? data) as PrefabFileLike
		if (file?.contents?.kind !== 'v12-clip') continue
		byName.set(file.name ?? path.replace(/^.*[\\/]/, '').replace(/\.prefab\.json$/, ''), file)
	}
	const out: PrefabDef[] = []
	for (const [name, file] of byName) {
		const clip = file.variant || file.prefabs?.length ? readThrough(file, name, (of) => byName.get(of), []) : file.contents!
		out.push({
			id: `${options.prefix ?? ''}${name}`,
			name,
			contents: {
				objects: (clip.objects ?? []).map(({ owner, ...object }) => ({
					...object,
					owner: owner === MAP_NEUTRAL ? 'neutral' : owner === MAP_CREEPS ? 'creeps' : 'owner'
				})),
				camps: (clip.camps ?? []).map(({ x, z, units, name }) => ({ x, z, units, ...(name && { name }) })),
				areas: (clip.regions ?? []).map((region) => ({ id: region.name, shape: region.shape }))
			}
		})
	}
	return out
}
