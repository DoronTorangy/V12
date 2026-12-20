/**
 * The game, whole, as every part of the project takes it (`createGame`): melee's rules (`src/melee`), its look
 * (`src/melee/view`, fetched as the page first plays it), its maps (`src/maps.ts`) and what it does as a game starts.
 * The page, the server, the editor and the tests all take this
 */
import { maps } from './maps'
import { meleeGame } from './melee/game'

export const game = meleeGame.maps(maps)

/**
 * What the game does once a world is made from a map, before anyone plays. Every player with a start is given a hall
 * and five workers by the rules themselves; in the page, the computer plays everyone but you, each against the other
 * teams' starts. A server seats its computers itself (`server.ts`), so there is no one to seat here
 */
game.onStart((world, { map, player }) => {
	if (!map || player === undefined) return
	const players = map.players.filter((other) => other.start)
	for (const other of players) {
		if (other.id === player) continue
		const enemyBases = players.filter((rival) => rival.team !== other.team).map((rival) => rival.start!)
		// remembered, so that a game loaded from a save of this one plays on against them
		world.computers.seat(other.id, { enemyBases, settings: { army: { firstAttack: 360, waveSize: 6 } } })
	}
})

// @if desktop
// its look with what the desktop app adds to it: a Windowed setting, Quit on the pause menu
game.view(() => Promise.all([import('./melee/view'), import('./desktop')]).then(([{ meleeView }, { desktopView }]) => desktopView(meleeView)))
// @end
// (saved while it runs, melee's rules and its look take their new versions with no new page: `src/melee/index.ts`
// and `src/melee/view/index.ts` say so. A change here loads the page again)
