/**
 * A flat map of the game's (`book-one.md` §4, "Seed map"): of the size `MAP_SIZE` asks (`128x96`; 128 square when left
 * out), painted salt meadow, with one player who is you. What a new map starts as before its own script is run on it:
 * `MAP_SIZE=128x96 npm run map -w my-game -- run scripts/maps/empty.ts src/maps/<name>.vgmap.json`
 */
import { fresh, type MapScript } from './lib'

const empty: MapScript = (editor) => {
	const [width, depth] = (process.env.MAP_SIZE ?? '128x128').split('x').map(Number)
	fresh(editor, {
		name: 'New map',
		description: '',
		width,
		depth: depth || width,
		tile: 'meadow',
		players: [
			{ id: 1, name: 'The Aldaren', team: 1, color: [0.36, 0.45, 0.58], controller: 'person', start: { x: width / 2, z: (depth || width) / 2 } }
		]
	})
}
export default empty
