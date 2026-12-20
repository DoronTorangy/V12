/**
 * A game's worker file (check.mjs): the simulation off the thread that asks for it. In a page it is a `Worker` of the
 * page's own; here a worker thread of Node's, which hears on its `parentPort`
 */
import { parentPort } from 'node:worker_threads'
import { serveWorld } from '@v12-engine/engine'
import simulation from './simulation.mjs'

serveWorld(simulation.rules, { port: parentPort, onStart: (world) => simulation.onStart(world) })
