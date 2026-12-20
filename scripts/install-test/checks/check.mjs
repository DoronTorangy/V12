/**
 * The installed packages, in Node as it is (no bundler, nothing of this repository): the engine runs a game, a server
 * of it seats a player over a socket, games are played in worker threads, and the client is read where there is no page
 */
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { Worker } from 'node:worker_threads'
import { buildNavigationData, checkPackSchema, connect, createGame, createMap, openSocket, Terrain, workerSession } from '@v12-engine/engine'
import { nodeNavigationBuilder, startServer, mergePackFiles } from '@v12-engine/engine/server'
import { order, run, simulate, testWorld } from '@v12-engine/engine/testing'
import { checkGame, loadGame } from '@v12-engine/client'

const rules = {
	id: 'skirmish-of-knights',
	name: 'A skirmish of knights',
	units: [
		{
			id: 'knight',
			name: 'Knight',
			kind: 'unit',
			radius: 0.5,
			stats: { health: 400, attackDamage: 25, attackSpeed: 1, attackRange: 0.6, moveSpeed: 4 },
			sight: 12,
			attacks: [{ damagePoint: 0.4, acquisitionRange: 8 }]
		}
	]
}

// the engine: a world of the game, a unit that walks where it is sent
const world = await testWorld(rules)
const knight = world.spawn('knight', 1, { x: 10, z: 10 })
order(world, [knight], { type: 'move', point: { x: 30, z: 10 } })
const took = run(world, 20, () => knight.pos.x > 29)
assert.ok(took < 20 && knight.pos.x > 29, 'the knight walked where it was sent')
world.dispose()
console.log(`engine: a knight walked 20 cells in ${took.toFixed(1)} seconds of the game`)

// a pack of content (campaign plan RC6): read as a server reads one, checked against the installed schema, composed
// into the game, and the unit it adds trained
{
	const game = mergePackFiles(rules, ['packs/squires/pack.json'])
	assert.equal(game.id, 'skirmish-of-knights+squires')
	const schema = JSON.parse(readFileSync(fileURLToPath(import.meta.resolve('@v12-engine/engine/schemas/pack.schema.json')), 'utf8'))
	assert.equal(checkPackSchema(JSON.parse(readFileSync('packs/squires/pack.json', 'utf8')), schema), undefined)
	const packed = await testWorld(game)
	const stable = packed.spawn('stable', 1, { x: 20, z: 20 })
	run(packed, 0.1)
	packed.issue({ type: 'train', player: 1, building: stable.id, unitType: 'squire' })
	run(packed, 5)
	assert.ok([...packed.entities.values()].some((entity) => entity.def.id === 'squire'), 'the pack’s squire was trained')
	packed.dispose()
	console.log('engine: a pack of content read, checked against its schema, composed, and its unit trained')
}

// the server: a game of it for whoever joins
const map = createMap({ name: 'The field', width: 48, depth: 48, game: rules.id })
map.players = [
	{ id: 1, name: 'Red', team: 1, color: [1, 0, 0], start: { x: 12, z: 24 } },
	{ id: 2, name: 'Blue', team: 2, color: [0, 0, 1], start: { x: 36, z: 24 } }
]
const server = await startServer({
	rules,
	map,
	port: 0,
	ai: [2],
	computer: null,
	onStart: (made) => void made.spawn('knight', 1, { x: 12, z: 24 })
})
const transport = await openSocket(`ws://localhost:${server.port}`)
const joining = connect(transport, { rules: rules })
transport.send(JSON.stringify({ type: 'join', name: 'Tester' }))
const session = await joining
assert.equal(session.playerId, 1)
assert.ok(
	session.snapshot().entities.some((entity) => entity.type === 'knight'),
	'the player was sent their knight'
)
session.dispose()
await server.close()
console.log(`server: a player joined a game on port ${server.port} and was sent the world`)

// the server builds navigations in a worker thread of its own, from the file next to its own; the same as here
const builder = nodeNavigationBuilder()
assert.ok(builder, 'the built engine has the worker of its navigation builds')
const ground = new Terrain(32, 32, new Float32Array(33 * 33))
const build = {
	...ground.buildMesh(true),
	config: {
		cs: 0.25,
		ch: 0.2,
		tileSize: 48,
		walkableSlopeAngle: 38,
		walkableHeight: 10,
		walkableClimb: 3,
		walkableRadius: 2,
		maxSimplificationError: 1.1,
		mergeRegionArea: 20,
		maxVertsPerPoly: 6,
		detailSampleDist: 4,
		detailSampleMaxError: 0.5,
		expectedLayersPerTile: 1,
		maxObstacles: 8192
	}
}
assert.deepEqual(await builder(build), await buildNavigationData(build))
console.log('server: a navigation was built in a worker thread, as it is built here')

// many games at once, in worker threads, each importing the simulation from its file; the same seed, the same game
const games = await simulate(new URL('./simulation.mjs', import.meta.url), { seeds: [1, 2, 1], workers: 2 })
assert.deepEqual(
	games.map((played) => played.seed),
	[1, 2, 1]
)
assert.ok(games[0].measured.standing < 4, 'the knights fought')
assert.deepEqual({ ...games[2], took: 0 }, { ...games[0], took: 0 })
console.log(`simulate: ${games.length} games in 2 worker threads, ${games[0].measured.standing} knights left standing`)

// a game in a worker of its own, played from here as a page plays one: held, saved, and gone when ended
const { default: simulation } = await import('./simulation.mjs')
const gameWorker = new Worker(new URL('./game.worker.mjs', import.meta.url))
const played = await workerSession(gameWorker, { rules: simulation.rules, map: simulation.map, seed: 1 })
const tickOf = () => (played.update(1), played.snapshot().tick)
for (let waited = 0; tickOf() < 10 && waited < 100; waited++) await new Promise((resolve) => setTimeout(resolve, 50))
assert.ok(tickOf() >= 10, 'the game in the worker goes on')
played.speed = 0
const kept = await played.save()
assert.ok(kept.tick >= 10 && kept.entities.length === 4, 'the game in the worker was saved, its four knights in it')
played.dispose()
await gameWorker.terminate()
console.log(`worker: a game was played in a worker thread, held at tick ${kept.tick} and saved`)

// the client, where there is no page: a game put together and checked
const game = await loadGame(createGame(rules).view(() => Promise.resolve({ view: { units: { looks: { knight: { height: 1.6, shapes: [] } } } } })))
assert.deepEqual(checkGame(game), [])
assert.equal(
	checkGame({ rules, view: { units: { looks: { knigt: { height: 1, shapes: [] } } } } })[0].message.includes('Did you mean "knight"?'),
	true
)
console.log('client: a game was made, its view fetched, and checked, with no page')

// every entry of the installed packages resolves, to a file that is there (a `*` of an entry is its own folder's files)
for (const name of ['engine', 'client', 'editor', 'assets', 'create']) {
	const { exports } = JSON.parse(readFileSync(new URL(`./node_modules/@v12-engine/${name}/package.json`, import.meta.url), 'utf8'))
	for (const entry of Object.keys(exports).filter((each) => !each.includes('*'))) {
		const specifier = `@v12-engine/${name}${entry.slice(1)}`
		assert.ok(existsSync(fileURLToPath(import.meta.resolve(specifier))), `${specifier} resolves to a file that is there`)
	}
}
console.log('packages: every entry of the five resolves to a file')

// and one name of each entry the checks above do not reach is imported: the computer player's, the debug tools', the client's test tools
const { AI_PHASES } = await import('@v12-engine/engine/ai')
assert.ok(AI_PHASES.includes('act'), '@v12-engine/engine/ai gives the brain’s phases')
const { cheatCommand } = await import('@v12-engine/engine/debug')
assert.equal(cheatCommand.make({ cheat: 'noCooldowns', on: true }).type, 'debug.cheat')
const { testStage } = await import('@v12-engine/client/testing')
assert.equal(typeof testStage, 'function', '@v12-engine/client/testing gives its test stage')
console.log('packages: @v12-engine/engine/ai, @v12-engine/engine/debug and @v12-engine/client/testing are imported')
