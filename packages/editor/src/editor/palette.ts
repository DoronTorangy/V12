import {
	availableTo,
	hasPack,
	HEROES,
	MAP_CREEPS,
	MAP_NEUTRAL,
	type MapPaletteGroup,
	RANDOM_RACE,
	type Registry,
	type UnitTypeDef
} from '@v12-engine/engine'

/**
 * The palette's groups when neither the page nor the game says (S34): units, heroes, buildings, resources (nobody's)
 * and creeps (the creeps', making camps); heroes and camps where the game has the heroes pack. A group says whose its units are and whether it makes camps, never its name
 *
 * @beta
 */
export function defaultPalette(registry: Registry): MapPaletteGroup[] {
	const all = registry.units.all()
	// heroes and camps are the heroes pack's (`heroesPack`): without it a hero's type is a unit, creeps no camp
	const heroes = hasPack(registry.module, HEROES)
	const groups: MapPaletteGroup[] = [
		{ name: 'Units', types: all.filter((def) => def.kind === 'unit' && !(heroes && def.hero) && !def.bounty) },
		{ name: 'Heroes', types: heroes ? all.filter((def) => !!def.hero) : [] },
		{ name: 'Buildings', types: all.filter((def) => def.kind === 'building') },
		{ name: 'Resources', types: all.filter((def) => def.kind === 'resource'), owner: MAP_NEUTRAL },
		{ name: 'Creeps', types: all.filter((def) => def.kind === 'unit' && !!def.bounty), owner: MAP_CREEPS, camps: heroes }
	]
	return groups.filter((group) => group.types.length)
}

/**
 * Whose what is put down from a group is: the group's, nobody's for a resource, or the player picked
 *
 * @internal
 */
export const paletteOwner = (group: MapPaletteGroup, def: UnitTypeDef, picked: number): number =>
	group.owner ?? (def.kind === 'resource' ? MAP_NEUTRAL : picked)

/**
 * What camps are made of: the types of the groups that say so
 *
 * @internal
 */
export const campTypes = (groups: readonly MapPaletteGroup[]): UnitTypeDef[] => groups.flatMap((group) => (group.camps ? group.types : []))

/**
 * What of a group can be put down for a player of a race (`MapPlayer.race`): what their race may have (`availableTo`),
 * with what is nobody's (resources). All of it for a group whose units are someone else's (creeps), and for a player
 * whose race is not fixed (chosen in the lobby, drawn)
 */
export const placeableFor = (group: MapPaletteGroup, race: string | undefined): UnitTypeDef[] =>
	group.owner !== undefined || race === undefined || race === RANDOM_RACE
		? group.types
		: group.types.filter((def) => def.kind === 'resource' || availableTo(def, race))
