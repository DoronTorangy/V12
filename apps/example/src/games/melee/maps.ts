import { presetTiles, type GameMap, type MapEditorDef, type MapPlayer, type MapProblem, type TileDef, type Vec2 } from '@v12-engine/engine'

/**
 * What the ground of a melee map can be painted with: the engine's tiles of an RTS (grass, dark grass, dirt, road,
 * sand, rock, snow), drawn with the client's `TILE_LOOKS`. In this order, the order maps of format 1 had them in
 */
export const tiles: TileDef[] = [...presetTiles]

/** A place at a map: a player with a town hall, and where that stands */
export interface Seat {
	player: MapPlayer
	base: Vec2
}

/** What a hall is, of either race, at whatever stage it has been built up to */
export const HALLS = new Set(['townhall', 'keep', 'castle', 'gravehold', 'hallOfBones', 'duskCitadel'])

/**
 * The players of a map who have a town hall on it, in the order of the map. One that was put down for them counts,
 * and so does a start location for a player with nothing on the map yet: that is who the game builds a base for
 */
export function seatsOf(map: GameMap): Seat[] {
	const seats: Seat[] = []
	for (const player of map.players) {
		const own = map.objects.filter((object) => object.owner === player.id)
		const hall = own.find((object) => HALLS.has(object.type))
		const base = hall ? { x: hall.x, z: hall.z } : own.length === 0 ? player.start : undefined
		if (base) seats.push({ player, base })
	}
	return seats
}

/**
 * What a melee map needs: someone with a town hall to play, which is an error without, and someone on another
 * team with one to play against, which is a warning without
 */
export function checkMeleeMap(map: GameMap): MapProblem[] {
	const seats = seatsOf(map)
	if (!seats.length) {
		return [{ message: `"${map.name}" has no town hall for anyone: give a player a start location, or put a town hall down for one`, error: true }]
	}
	if (!seats.some((seat) => seat.player.team !== seats[0].player.team)) {
		return [{ message: `"${map.name}" has no second team with a town hall: there is nobody to play against here`, at: seats[0].base }]
	}
	return []
}

/** What melee brings to the map editor */
export const meleeEditor: MapEditorDef = {
	check: checkMeleeMap,
	playersNote:
		'The first player is you, the others are played by the computer. Whoever has a start but nothing on the map gets a town hall and five workers.'
}
