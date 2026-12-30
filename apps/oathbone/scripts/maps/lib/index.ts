/**
 * What the game's maps are made with. A script (`scripts/maps/<id>.ts`, listed in `make.ts`) gives a map:
 *
 *	export default function harbor(): GameMap {
 *		const map = fresh({ id: 'harbor', name: 'Harbor', played: { width: 120, depth: 100 }, tile: 'meadow', environment: environments.harbor })
 *		raise(map, not(water), (x, z) => hills(x, z) * 4)            the land's shape first
 *		sea(map, water, 1)                                           then water
 *		base(map, { name: 'home', at, back: 0, wood: 'green' })      then what stands, and roads: they keep their place free
 *		const way = road(map, [at, gate, bridge], { name: 'way' })
 *		paint(map, shore, 'seaSand', ['shingle', 0.2])               then paint, grass
 *		wood(map, blob(60, 90, 25), 'green')                         then what grows, last
 *		beside(map, way, 'harrowfell/lantern', { every: 9, aside: 3 })
 *		alive(map, blob(60, 90, 25), 'falling-leaves-green')
 *		effect(map, 'campfire', at)
 *		return finish(map, { names: ['home', 'way'] })
 *	}
 *
 * What `effect` takes is any effect of the client's (`campfire`, `smoke`, `torch`, `embers`…), of the land's own
 * (`src/look/effects.ts`) or of the races'; `alive` strews the land's own over a field: `fireflies`, `moths`, `petals`,
 * `falling-leaves` (gold), `falling-leaves-green`, `dragonflies` over ponds, `snow-drift`, `ash-fall`, `ground-mist` in
 * hollows, `sea-spray` at rocks in the surf. A name nobody knows is refused by `finish`.
 *
 * Where a thing goes is a field (`fields.ts`). `npm run maps -w oathbone -- <id>` writes the map; with `PICTURES=<folder>`
 * in the environment its picture from above too
 */
export * from './base'
export * from './cover'
export * from './dressing'
export * from './fields'
export * from './finish'
export * from './growth'
export * from './keep'
export * from './land'
export * from './life'
export * from './map'
export * from './noise'
export { GRASS, STYLE } from '../../../src/game/plants'
export * from './paint'
export { covers, type CoverKind, type Plant, type WoodKind, woods } from './plants'
export * from './standing'
export * from './water'
