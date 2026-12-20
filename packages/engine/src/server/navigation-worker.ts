/**
 * A worker thread of a server's that builds navigations (S37): told what to build, it sends back what it built. Built
 * next to `server.js`, and not one of the engine's names: `nodeNavigationBuilder` starts it
 */
import { parentPort } from 'node:worker_threads'
import { serveNavigationBuilds } from '#engine/navigation/builds'

if (parentPort) serveNavigationBuilds(parentPort as never)
