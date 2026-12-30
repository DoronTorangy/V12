/** The game's maps, by file: `scripts/maps` writes them (`npm run maps -w oathbone`), and the map editor's Save over them. Each is fetched as it is played */
import { mapsFrom } from '@v12-engine/engine'

export const maps = mapsFrom(import.meta.glob('./maps/*.vgmap.json', { import: 'default' }))
