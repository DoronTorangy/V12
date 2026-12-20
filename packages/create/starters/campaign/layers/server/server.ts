/**
 * A server of the game (`npm run server`): each game on the first mission's map, Aldric's seat for whoever joins. The
 * page joins it at `/?server` (`npm run dev` beside it). `PORT` is the port, 8787 when not said
 */
import { startServer } from '@v12-engine/engine/server'
// @if ratings
import { createRatings } from '@v12-engine/engine/server'
// @end
import { game, PLAYER } from './src/game'

// @if ratings
// a rating for each player, moved by every game that ends with a winner, kept in a file (`ratings.json`)
const ratings = createRatings({ file: 'ratings.json' })
// a file that cannot be read stops the server here, rather than being written over
await ratings.ready
// @end
const server = await startServer({
	// the game: its rules and its start (the mission of its map), never its look (`src/game.ts`), on its first map
	game,
	// the one seat is Aldric's: the Red Hand is the mission's own computer, which `start` seats
	seats: [{ player: PLAYER, name: 'Aldric' }],
	computer: null,
	// @if ratings
	ratings,
	// @end
	port: Number(process.env.PORT ?? 8787)
})
console.log(`The game's server is at ws://localhost:${server.port}: open the page at /?server to play on it`)

// stopped (Ctrl+C), it closes its connections first
process.once('SIGINT', () => void server.close().then(() => process.exit(0)))
