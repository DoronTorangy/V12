/**
 * A server of the game (`npm run server`): each game on the first map, the first player's seat for whoever joins and
 * the rest played by the computer. The page joins it at `/?server` (`npm run dev` beside it). `PORT` is the port,
 * 8787 when not said
 */
import { startServer } from '@v12-engine/engine/server'
// @if ratings
import { createRatings } from '@v12-engine/engine/server'
// @end
import { game } from './src/game'

const map = await game.loadMap()
// @if ratings
// a rating for each player, moved by every game that ends with a winner, kept in a file (`ratings.json`)
const ratings = createRatings({ file: 'ratings.json' })
// a file that cannot be read stops the server here, rather than being written over
await ratings.ready
// @end
const server = await startServer({
	// the game: its rules and its start, never its look (`src/game.ts`), on its first map
	game,
	map,
	// the seats the computer plays: leave it out for a game of people alone, which starts once every seat is taken
	ai: map.players.slice(1).map((player) => player.id),
	// @if ratings
	ratings,
	// @end
	port: Number(process.env.PORT ?? 8787)
})
console.log(`The game's server is at ws://localhost:${server.port}: open the page at /?server to play on it`)

// stopped (Ctrl+C), it closes its connections first
process.once('SIGINT', () => void server.close().then(() => process.exit(0)))
