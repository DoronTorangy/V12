/**
 * The example's game server, from the command line: melee, on the library's server
 * (`@v12-engine/engine/server`, where a game of one's own is run with `startServer`):
 *
 *   npm run server -- --mode arena                 two players, melee on even ground
 *   npm run server -- --mode arena --ai 2          one player against the computer
 *   npm run server -- --mode arena --map my.json   on a map exported from the editor
 *   npm run server -- --relay                      a relay for games played in a page and watched from others
 *                                                  (a game shared with `shareGame`): port 8788
 *
 * Options: --port (8787), --admin-key (for pause, resume and stop), --results (a folder to keep results in),
 * --watch [key] (those who come once the seats are taken watch, without fog: anyone, or who brings the key),
 * --debug (the players may use the debug tools: cheats, spawning, the fog lifted),
 * --send-rate (snapshots a second, 20), --no-compress (send messages as they are, for comparing), --no-auto-start (wait for a player to say start), --stats [seconds] (a line of
 * where the time goes every so many seconds while a game runs: ticks a second, step and send times; 5 without a number),
 * --rooms arena (several modes on the one port, each at its name: ws://host:8787/arena; players make more games of
 * each mode from a list of the server's games, `findGameScene`, closed once empty), --metrics-key (what reading
 * /metrics takes), --drain (seconds a running game has to end once the server is told to stop: 30), --ratings file.json
 * (every player's rating in each mode, kept in the file, shown in the lobby and the list of games)
 *
 * It answers /health (200, or 503 once it is stopping) and /metrics (its numbers, as Prometheus reads them; ?json for
 * JSON) on its port. On SIGTERM it takes no new games, waits for the running one, then stops: see docs/multiplayer.md
 */
import { readFile } from 'node:fs/promises'
import { parseMap } from '@v12-engine/engine'
import { createRatings, GameRooms, GameServer, WatchRelay } from '@v12-engine/engine/server'
import { modes, meleeOnMap } from './modes'

/** The value after an option: the last time it is given, so that `npm run server -- --stats 2` wins over the script's own */
function argument(name: string): string | undefined {
	const index = process.argv.lastIndexOf(`--${name}`)
	return index >= 0 ? process.argv[index + 1] : undefined
}
const flag = (name: string) => process.argv.includes(`--${name}`)

async function main(): Promise<void> {
	const log = (line: string) => console.log(`[${new Date().toISOString().slice(11, 19)}] ${line}`)
	if (flag('relay')) {
		const relay = await WatchRelay.start({ port: Number(argument('port') ?? 8788), compress: !flag('no-compress'), log })
		const stop = () => void relay.close().then(() => process.exit(0))
		process.on('SIGINT', stop)
		process.on('SIGTERM', stop)
		return
	}
	const drain = Number(argument('drain') ?? 30)
	// ranks: every player's rating in each mode, kept in a file (features-plan H4)
	const ratingsFile = argument('ratings')
	const ratings = ratingsFile ? createRatings({ file: ratingsFile }) : undefined
	// a file that cannot be read stops the server here, rather than being written over
	await ratings?.ready
	const http = { metricsKey: argument('metrics-key') }
	const roomNames = argument('rooms')
	if (roomNames) {
		const rooms = await GameRooms.start({
			port: Number(argument('port') ?? 8787),
			rooms: Object.fromEntries(
				roomNames.split(',').map((name) => {
					if (!modes[name]) throw new Error(`There is no mode "${name}": ${Object.keys(modes).join(', ')}`)
					return [name, { mode: modes[name], adminKey: argument('admin-key'), resultsDir: argument('results'), autoStart: !flag('no-auto-start') }]
				})
			),
			// and players make games of their own of every mode, from a list of the server's games (features-plan H2)
			kinds: Object.fromEntries(
				Object.entries(modes).map(([id, mode]) => [
					id,
					{ name: mode.name, room: { mode, adminKey: argument('admin-key'), resultsDir: argument('results'), autoStart: !flag('no-auto-start') } }
				])
			),
			compress: !flag('no-compress'),
			http,
			ratings,
			log
		})
		log(`rooms ${[...rooms.rooms.keys()].join(', ')} on port ${rooms.port}; players make games of ${Object.keys(modes).join(', ')}`)
		const stop = (signal: string) => {
			log(`${signal}: stopping, the running games have ${drain} s`)
			void rooms.close({ drain }).then(() => process.exit(0))
		}
		process.on('SIGINT', () => stop('SIGINT'))
		process.on('SIGTERM', () => stop('SIGTERM'))
		return
	}
	const mapFile = argument('map')
	const modeId = argument('mode') ?? 'arena'
	const mode = mapFile ? meleeOnMap(parseMap(JSON.parse(await readFile(mapFile, 'utf8')))) : modes[modeId]
	if (!mode) throw new Error(`There is no mode "${modeId}": ${Object.keys(modes).join(', ')}`)
	const server = await GameServer.start({
		mode,
		port: Number(argument('port') ?? 8787),
		ai: (argument('ai') ?? '').split(',').filter(Boolean).map(Number),
		adminKey: argument('admin-key'),
		resultsDir: argument('results'),
		ratings,
		sendRate: argument('send-rate') ? Number(argument('send-rate')) : undefined,
		autoStart: !flag('no-auto-start'),
		compress: !flag('no-compress'),
		debug: flag('debug'),
		// a key after it, or anyone
		watch: flag('watch') ? (argument('watch') && !argument('watch')!.startsWith('--') ? { key: argument('watch')! } : true) : false,
		// a number after it, or every five seconds
		stats: flag('stats') ? Number(argument('stats')) || 5 : undefined,
		http,
		log
	})
	// no new games, the running one has its time to end: what a deploy or a scale-down asks
	const stop = (signal: string) => {
		log(`${signal}: stopping, the running game has ${drain} s`)
		void server.close({ drain }).then(() => process.exit(0))
	}
	process.on('SIGINT', () => stop('SIGINT'))
	process.on('SIGTERM', () => stop('SIGTERM'))
}

main().catch((error) => {
	console.error(error instanceof Error ? error.message : error)
	process.exit(1)
})
