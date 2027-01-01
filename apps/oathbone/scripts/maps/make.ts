/**
 * Writes the game's maps to `src/maps` (`npm run maps -w oathbone -- [map…]`): each a script of this folder that gives a map, by its
 * file's name. With `PICTURES=<folder>` in the environment, each map's picture from above too, for whoever makes it
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { deflateSync } from 'node:zlib'
import { type GameMap, mapText } from '@v12-engine/engine'
import { encodePng, mapPicture } from '@v12-engine/client'
import { ground } from '../../src/look/ground'
import { registry } from './lib/map'

const SCRIPTS: Record<string, () => Promise<{ default: () => GameMap }>> = {
	proving: () => import('./proving'),
	workshop: () => import('./workshop'),
	scenery: () => import('./scenery'),
	meeting: () => import('./meeting'),
	windsteads: () => import('./windsteads'),
	causeway: () => import('./causeway'),
	wood: () => import('./wood'),
	stones: () => import('./stones'),
	gallowmere: () => import('./gallowmere'),
	drowned: () => import('./drowned'),
	harbor: () => import('./harbor'),
	mothwood: () => import('./mothwood'),
	coldmountain: () => import('./coldmountain'),
	blight: () => import('./blight'),
	prologue: () => import('./prologue'),
	duel: () => import('./duel'),
	tithefield: () => import('./tithefield'),
	'menu-title': () => import('./menu-title'),
	'menu-campaign': () => import('./menu-campaign'),
	'menu-campaign-lost': () => import('./menu-campaign-lost'),
	'menu-settings': () => import('./menu-settings'),
	'menu-films': () => import('./menu-films'),
	'menu-credits': () => import('./menu-credits'),
	'menu-trophy-brinehold': () => import('./menu-trophy-brinehold'),
	'menu-trophy-coldforge': () => import('./menu-trophy-coldforge'),
	'menu-trophy-windhollow': () => import('./menu-trophy-windhollow'),
	'menu-trophy-mothveil': () => import('./menu-trophy-mothveil'),
	'menu-trophy-dreadmourn': () => import('./menu-trophy-dreadmourn'),
	'menu-centuries-night': () => import('./menu-centuries').then(({ night }) => ({ default: night })),
	'menu-centuries-chapel': () => import('./menu-centuries').then(({ chapel }) => ({ default: chapel })),
	'menu-centuries-dark': () => import('./menu-centuries').then(({ dark }) => ({ default: dark }))
}

const folder = join(import.meta.dirname, '../../src/maps')
/** The five-a-side mode keeps its map with its own code: the campaign knows nothing of it */
const folders: Record<string, string> = { tithefield: join(import.meta.dirname, '../../src/centuries/maps') }
const pictures = process.env.PICTURES
await mkdir(folder, { recursive: true })
const asked = process.argv.slice(2)
const names = asked.length ? asked : Object.keys(SCRIPTS)
const unknown = names.find((name) => !SCRIPTS[name])
if (unknown) throw new Error(`There is no map "${unknown}": ${Object.keys(SCRIPTS).join(', ')}`)
// (every script before any map: a mission's script brings types of its own, and the rules are read once, at the first map)
const scripts = await Promise.all(names.map(async (name) => ({ name, make: (await SCRIPTS[name]()).default })))
for (const { name, make } of scripts) {
	const map = make()
	await writeFile(join(folders[name] ?? folder, `${name}.vgmap.json`), mapText(map))
	console.log(`${name}: ${map.width} × ${map.depth}, ${map.doodads.length} doodads, ${map.objects.length} units and buildings`)
	if (!pictures) continue
	const picture = mapPicture(map, registry(), { scale: 6, tiles: ground.tiles, doodads: true })
	await writeFile(join(pictures, `${name}.png`), encodePng(picture, deflateSync))
}
