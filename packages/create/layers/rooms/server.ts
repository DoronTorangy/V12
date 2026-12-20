/**
 * A server of many games of the game (`npm run server`), in rooms that share its port. The page finds them at
 * `/?find-game` (`npm run dev` beside it): the games to join or watch, a New game of any map, and Play now to be matched
 * with someone. `PORT` is the port, 8787 when not said
 */
import { GameRooms, generatedMode, mapMode, type GameMode, type RoomKind } from '@v12-engine/engine/server'
// @if ratings
import { createRatings } from '@v12-engine/engine/server'
// @end
import { game } from './src/game'

/** The game's rules: a server reads the game's (`src/game.ts`), never its look */
const rules = game.toRules()
/** The game's maps by name, each read */
const maps = Object.fromEntries(await Promise.all(Object.keys(game.toMaps()).map(async (name) => [name, await game.loadMap(name)] as const)))
/** The first: the room to try the game alone in plays it */
const DEFAULT_MAP = Object.keys(maps)[0]

/** A game on one of the game's maps, each world started as the page starts it (`game.onStart`) */
const onMap = (name: string): GameMode => mapMode(game, maps[name])

/**
 * A game on a map the game's generator makes (`rules.generator`): another for each game made, of 128 cells a side for
 * two, turned half about the middle so it is fair; the seed a New game asks for (`settings.seed`) where it says one
 */
const random: Record<string, RoomKind> = rules.generator
	? {
			random: {
				name: 'A random map',
				room: (settings) => ({
					mode: generatedMode(game, rules.generator!, {
						width: 128,
						depth: 128,
						players: 2,
						symmetry: 'half',
						...(Number(settings.seed) > 0 && { seed: Number(settings.seed) })
					})
				})
			}
		}
	: {}

// @if ratings
// a rating for each player, moved by every game that ends with a winner, kept in a file (`ratings.json`)
const ratings = createRatings({ file: 'ratings.json' })
// a file that cannot be read stops the server here, rather than being written over
await ratings.ready
// @end
// the seats the computer plays in the room to try the game alone in: every player of the first map but the first
const computer = maps[DEFAULT_MAP].players.slice(1).map((player) => player.id)
const rooms = await GameRooms.start({
	port: Number(process.env.PORT ?? 8787),
	rooms: {
		// a room for each map, for people: ws://host:8787/<map>. Its game starts once every seat is taken
		...Object.fromEntries(Object.keys(maps).map((name) => [name, { mode: onMap(name) }])),
		// and one to try the game alone in
		practice: { mode: onMap(DEFAULT_MAP), ai: computer }
	},
	// what players make games of (New game), each closed once nobody has been in it for a minute; and are matched for
	// (Play now), once as many wait as it has seats
	kinds: { ...Object.fromEntries(Object.entries(maps).map(([name, map]) => [name, { name: map.name, room: { mode: onMap(name) } }])), ...random },
	// @if ratings
	ratings,
	// @end
	log: (line) => console.log(line)
})
console.log(`The game's server is at ws://localhost:${rooms.port}: open the page at /?find-game to find a game on it`)

// stopped (Ctrl+C, or SIGTERM where it is hosted): no new games, and those running have 30 seconds to end
const stop = () => void rooms.close({ drain: 30 }).then(() => process.exit(0))
process.once('SIGINT', stop)
process.once('SIGTERM', stop)
