/**
 * The project's server (`npm run server`), joined as its page joins it (`/?server`), with its game's rules (`npx tsx`,
 * the project's own, reads them): the port is given, the player is seated at Red and sent the world, their own start in it
 */
import assert from 'node:assert/strict'
import { connect, openSocket } from '@v12-engine/engine'
import { game } from './src/game.ts'

const transport = await openSocket(`ws://localhost:${process.argv[2]}`)
const joining = connect(transport, { rules: game.toRules() })
transport.send(JSON.stringify({ type: 'join', name: 'Tester' }))
const session = await joining
assert.equal(session.playerId, 1)
const own = session.snapshot().entities.filter((entity) => entity.owner === session.playerId)
assert.ok(own.length >= 5, `the player was sent their start (${own.length} of their own)`)
session.dispose()
console.log(`server: a player joined the project's server on port ${process.argv[2]} and was sent ${own.length} things of their own`)
