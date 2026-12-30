/**
 * The rules: one game (`createGame`) that every example plays, each with a map and a start of its own. What the
 * examples share is here (the ground's tiles, the shared units: `src/examples/common/units.ts`); what each category
 * adds (its units, abilities, commands) is its folder's `index.ts`, registered below. The engine alone
 * (`@v12-engine/engine`), so the page, the server and the tests play the same game
 */
import { createGame, hotGame } from '@v12-engine/engine'
import { categories } from './examples/catalog'
import { sharedUnits } from './examples/common/units'
import { exampleField, tiles } from './examples/define'

export const game = createGame({
	// the maps of this game say they are its own by this id
	id: 'examples',
	name: 'Examples',
	// a view that names what the rules do not have (a look for no unit type) stops the page, saying what was meant
	checkView: 'throw',
	tiles,
	// nobody looks through a wood: a path between trees is lit as a path (`mechanics/woodPath.ts`)
	settings: { fog: { sightStops: 'trees' } },
	// nobody wins or loses: an example plays until it is left
	victory: null
})

sharedUnits(game)
// each category's units, abilities and commands
for (const category of Object.values(categories)) category.rules?.(game)

// the game's one map of its own, what a server plays and the editor opens: each example says its own (`ExampleDef.map`)
game.maps({ field: exampleField() })

// saved while it runs (npm run dev): the game and the editor open take the new version, with no new page
if (import.meta.hot) import.meta.hot.accept((module) => hotGame(import.meta.hot, game, module?.game))
