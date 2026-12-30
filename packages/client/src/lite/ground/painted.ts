/**
 * The ground's looks cut down to the tiles a map is painted with (`GameView.ground.load`): a game's tiles may be dozens,
 * a map's a few, and every one of them is a layer of the ground's textures, on the card and in the time it takes to
 * load. The tiles kept come in the order they were first wanted, so that one more never moves those there are
 */
import type { GroundLooks } from '#client/client/groundLooks'

/** Looks of some of the tiles, and which layer each tile of the paint has in them */
export interface PaintedLooks {
	looks: GroundLooks
	/** By the tile's index in the paint: its index in these looks, 0 for one there is none of (and for no paint) */
	layerOf: Uint8Array
}

/** Every tile of the paint, each once, in the order it is first met there; none for no paint */
export function tilesIn(paint: ArrayLike<number>, from = 0, to = paint.length, into = new Set<number>()): Set<number> {
	let last = 0
	for (let c = from; c < to; c++) {
		const tile = paint[c]
		if (tile === last || !tile) continue
		into.add((last = tile))
	}
	return into
}

/** The looks of `tiles` alone (by their index in the paint), with those they are mixed of */
export function paintedLooks(looks: GroundLooks, tiles: Iterable<number>): PaintedLooks {
	const kept = new Set<number>()
	const keep = (tile: number): void => {
		const texture = looks.textures[tile - 1]
		if (!texture || kept.has(tile)) return
		kept.add(tile)
		if ('mix' in texture) [texture.mix.first, texture.mix.second].forEach(keep)
	}
	for (const tile of tiles) keep(tile)
	const order = [...kept]
	const layerOf = new Uint8Array(256)
	order.forEach((tile, i) => (layerOf[tile] = i + 1))
	// (water is the one past the last tile: `GroundLooks.transitions`)
	const water = looks.textures.length + 1
	const edgeOf = (tile: number) => (tile === water ? order.length + 1 : layerOf[tile])
	const there = (tile: number) => tile === 0 || tile === water || kept.has(tile)
	return {
		layerOf,
		looks: {
			...looks,
			textures: order.map((tile) => {
				const texture = looks.textures[tile - 1]
				return 'mix' in texture
					? { ...texture, mix: { ...texture.mix, first: layerOf[texture.mix.first], second: layerOf[texture.mix.second] } }
					: texture
			}),
			repeats: looks.repeats && order.map((tile) => looks.repeats![tile - 1]),
			walls: looks.walls?.filter((wall) => kept.has(wall.tile)).map((wall) => ({ ...wall, tile: layerOf[wall.tile] })),
			transitions: looks.transitions
				?.filter(({ between }) => between.every(there))
				.map((transition) => ({ ...transition, between: [edgeOf(transition.between[0]), edgeOf(transition.between[1])] }))
		}
	}
}
