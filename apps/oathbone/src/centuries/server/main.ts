/**
 * The server of the mode: matches on one port, a player a seat.
 *
 *     npm run centuries            (one lane, one against one, on 8787)
 *     npm run centuries -- --ai 6  (the computer sits there)
 *
 * Told thirty times a second, not the engine's twenty: a third of what a click waits for is the time between two tellings
 */
import { parseArgs } from 'node:util'
import { GameServer } from '@v12-engine/engine/server'
import { laneMap } from '../maps/lane'
import { LINE } from '../numbers'
import { matchOn } from '../picks'

const { values } = parseArgs({ options: { port: { type: 'string', default: process.env.PORT ?? '8787' }, ai: { type: 'string', default: '' } } })
const server = await GameServer.start({
	mode: matchOn(laneMap()),
	port: Number(values.port),
	sendRate: LINE.sendRate,
	ai: values.ai.split(',').filter(Boolean).map(Number)
})
console.log(`The Red Centuries on ws://localhost:${server.port}`)
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => void server.close().then(() => process.exit(0)))
