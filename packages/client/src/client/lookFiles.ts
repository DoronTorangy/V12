/*
 * Which files a game wants first (LD3), from its rules and its looks alone: what the client preloads, and what `app.warm`
 * fetches ahead with no client made yet. Nothing of Babylon here.
 */
import { type GameMap, type UnitTypeDef, upgradesOf } from '@v12-engine/engine'
import type { GameView } from './view'

/** What is known of a unit type: none for one the game does not have */
export type UnitLookup = (type: string) => Pick<UnitTypeDef, 'trains' | 'builds' | 'upgradesTo' | 'abilities'> | undefined

/** A lookup of a game's unit types, from a registry of them */
export const lookedFor =
	(registry: { unit(id: string): UnitTypeDef }): UnitLookup =>
	(type) => {
		try {
			return registry.unit(type)
		} catch {
			return undefined
		}
	}

/** These unit types, and all that they make: what they train and build, what they turn into, and what those make */
export function scopedTypes(seeds: Iterable<string>, unit: UnitLookup): Set<string> {
	const scope = new Set(seeds)
	// (a set goes on over what is added to it as it is walked)
	for (const type of scope) {
		const def = unit(type)
		if (!def) continue
		for (const made of [...(def.trains ?? []), ...(def.builds ?? []), ...upgradesOf(def)]) scope.add(made)
	}
	return scope
}

/** The unit types a map and its game start with, as told before a world is made: what stands on it, and a start's base */
export function typesOfMap(map: GameMap | undefined, start?: { hall?: string; workers?: { type: string }; units?: { type: string }[] }): Set<string> {
	const types = new Set<string>()
	for (const object of map?.objects ?? []) types.add(object.type)
	for (const camp of map?.camps ?? []) for (const type of camp.units) types.add(type)
	if (start?.hall) types.add(start.hall)
	if (start?.workers) types.add(start.workers.type)
	for (const unit of start?.units ?? []) types.add(unit.type)
	return types
}

/**
 * Which sounds to have before the game starts (`SoundSet.preload`): all a view names but those only of unit types and
 * abilities out of `scope`. The rest come behind it
 */
export function scopedSounds(view: GameView, scope: ReadonlySet<string>, unit: UnitLookup): (name: string) => boolean {
	const { types = {}, abilities = {}, ...others } = view.sounds ?? ({} as NonNullable<GameView['sounds']>)
	const ownAbilities = new Set([...scope].flatMap((type) => unit(type)?.abilities ?? []))
	const elsewhere = new Set<string>()
	const wanted = new Set<string>()
	const names = (value: unknown, into: Set<string>) => {
		if (typeof value === 'string') into.add(value)
		else if (Array.isArray(value)) for (const each of value) names(each, into)
		else if (value && typeof value === 'object') for (const each of Object.values(value)) names(each, into)
	}
	for (const [type, sounds] of Object.entries(types)) names(sounds, scope.has(type) ? wanted : elsewhere)
	for (const [ability, sound] of Object.entries(abilities)) names(sound, ownAbilities.has(ability) ? wanted : elsewhere)
	names(others, wanted)
	// (one that something wanted has is had, whoever else has it; one named nowhere of these is the game's own)
	return (name) => wanted.has(name) || !elsewhere.has(name)
}
