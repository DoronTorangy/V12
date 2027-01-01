/**
 * The server of the mode: matches on one port, a player a seat.
 *
 *     npm run centuries                          (the whole map, on 8787)
 *     npm run centuries -- --ai 2,3,4,5,7,8,9,10  (the computer sits there: one against one, with four each beside them)
 *     npm run centuries -- --map lane            (one lane, one against one)
 *
 * Told thirty times a second, not the engine's twenty: a third of what a click waits for is the time between two tellings
 */
import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { parseMap } from '@v12-engine/engine'
import { GameServer } from '@v12-engine/engine/server'
import { laneMap } from '../maps/lane'
import { LINE } from '../numbers'
import { matchOn } from '../picks'

const { values } = parseArgs({
	options: {
		port: { type: 'string', default: process.env.PORT ?? '8787' },
		ai: { type: 'string', default: '' },
		map: { type: 'string', default: 'tithefield' }
	}
})
/** As the page fetches it (`maps/dressed.ts`): whoever joins is told the land by this server, its look with it */
const dressed = () => parseMap(JSON.parse(readFileSync(new URL('../maps/tithefield.vgmap.json', import.meta.url), 'utf8')))
const server = await GameServer.start({
	mode: matchOn(values.map === 'lane' ? laneMap() : dressed()),
	port: Number(values.port),
	sendRate: LINE.sendRate,
	ai: values.ai.split(',').filter(Boolean).map(Number)
})
console.log(`The Red Centuries on ws://localhost:${server.port}`)
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => void server.close().then(() => process.exit(0)))
