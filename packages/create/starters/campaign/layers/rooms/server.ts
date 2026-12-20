/**
 * A server of many games of the game (`npm run server`), in rooms that share its port. The page finds them at
 * `/?find-game` (`npm run dev` beside it): the games to join or watch, a New game on any mission's map, and Play now.
 * `PORT` is the port, 8787 when not said
 */
import { GameRooms, mapMode, type GameMode } from '@v12-engine/engine/server'
// @if ratings
import { createRatings } from '@v12-engine/engine/server'
// @end
import { game, PLAYER } from './src/game'
import { mapNamed, maps } from './src/maps'

/** A game on one of the missions' maps: the one seat is Aldric's, the Red Hand the mission's own computer, which its start seats */
const onMap = (name: string): GameMode => mapMode(game, mapNamed(name), { seats: [{ player: PLAYER, name: 'Aldric' }], ai: null })

// @if ratings
// a rating for each player, moved by every game that ends with a winner, kept in a file (`ratings.json`)
const ratings = createRatings({ file: 'ratings.json' })
// a file that cannot be read stops the server here, rather than being written over
await ratings.ready
// @end
const rooms = await GameRooms.start({
	port: Number(process.env.PORT ?? 8787),
	// a room for each map: ws://host:8787/<map>. Its game starts once Aldric's seat is taken
	rooms: Object.fromEntries(Object.keys(maps).map((name) => [name, { mode: onMap(name) }])),
	// what players make games of (New game), each closed once nobody has been in it for a minute; Play now is matched
	// at once, a game being for one
	kinds: Object.fromEntries(Object.entries(maps).map(([name, map]) => [name, { name: map.name, room: { mode: onMap(name) } }])),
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
