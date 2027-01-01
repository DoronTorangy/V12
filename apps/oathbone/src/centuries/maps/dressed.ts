/**
 * The Tithefield as it is played: what `tithefield()` lays out, painted, planted and built over by `scripts/maps/tithefield.ts`. Fetched when a match
 * begins; the server reads the same file (`server/main.ts`) and tells it to everybody who joins
 */
import { type GameMap, mapsFrom } from '@v12-engine/engine'

const files = mapsFrom(import.meta.glob('./*.vgmap.json', { import: 'default' }))

export const dressed = (): Promise<GameMap> => files.tithefield()
