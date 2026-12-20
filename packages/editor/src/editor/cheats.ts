import type { GameClient } from '@v12-engine/client'
import type { EditorClient } from './EditorClient'
import type { EditorShared } from './shared'

/*
 * The cheats of Play here (EQ1): the game's own debug tools (`played.debugTools`, the debug commands of
 * `@v12-engine/engine/debug`), docked in the Cheats panel and on keys (`play.cheat.*`). What they do goes through the
 * simulation as debug commands, as the game's debug panel's do: a game played here may use them (`debug: true`).
 * What the panel picked (how much, which item, what to spawn) is kept for the keys to use too.
 */

/**
 * What the Cheats panel of Play here has picked, for its buttons and for the keys (`play.cheat.*`): how much of every
 * resource and experience to give, what the spawn tool puts down and for whom, the item given, the level heroes are raised to
 *
 * @beta
 */
export interface PlayCheats {
	/** How much of every resource Give resources gives */
	resources: number
	/** How much experience Give experience gives the heroes */
	experience: number
	/** The unit type the spawn tool puts down, none until one is picked */
	unitType?: string
	/** For whom: the player played as when left out */
	owner?: number
	/** How many units at a click */
	count: number
	/** The item given to the selected, the game's first when left out */
	item?: string
	/** The level the selected heroes are raised to */
	level: number
}

/**
 * The fold of the Cheats panel with the test points and Play to (EQ2), by its title: what Play › Play to opens
 * (`shell.revealFold`)
 *
 * @beta
 */
export const TEST_POINTS_FOLD = 'Test points'

/** What the panel starts with */
const PICKED: PlayCheats = { resources: 1000, experience: 500, count: 1, level: 10 }

/**
 * What the Cheats panel has picked (`PlayCheats`): a value the panel and the keys share, kept in this browser per game
 *
 * @beta
 */
export const playCheats = (editor: Pick<EditorClient, 'shared'>): EditorShared<PlayCheats> => editor.shared('play.cheats', PICKED, { keep: true })

/**
 * The speeds the Cheats panel and its keys go through, slower to faster: paused, half, as it is, twice, four times, eight
 *
 * @beta
 */
export const CHEAT_SPEEDS = [0, 0.5, 1, 2, 4, 8] as const

/**
 * The game played here, where its player may use the debug tools: what a cheat is done on. None while the map is
 * edited, and where the game was made without them
 *
 * @beta
 */
export function cheatsOf(editor: Pick<EditorClient, 'played'>): GameClient | undefined {
	const game = editor.played
	return game?.debugTools.allowed && game.state.debug ? game : undefined
}

/**
 * Does a cheat on the game played here (`cheatsOf`), and gives back false where there is none to do it on: an action of
 * Play here's keys is then not the key's
 */
export function cheat(editor: Pick<EditorClient, 'played'>, run: (game: GameClient) => void): boolean {
	const game = cheatsOf(editor)
	if (!game) return false
	run(game)
	return true
}

/** The next speed of `CHEAT_SPEEDS` up (`by` 1) or down (-1) from this one */
export function nextSpeed(speed: number, by: 1 | -1): number {
	if (by > 0) return CHEAT_SPEEDS.find((each) => each > speed) ?? CHEAT_SPEEDS[CHEAT_SPEEDS.length - 1]
	return [...CHEAT_SPEEDS].reverse().find((each) => each < speed) ?? CHEAT_SPEEDS[0]
}

/**
 * Arms the game's spawn tool with what the panel picked: the next click on the game's map puts it down. Says so where
 * nothing is picked
 *
 * @beta
 */
export function armSpawn(editor: Pick<EditorClient, 'played' | 'say' | 'shared'>, unitType = playCheats(editor).get().unitType): boolean {
	return cheat(editor, (game) => {
		const picked = playCheats(editor).get()
		if (!unitType) return editor.say('Pick what to spawn in the Cheats panel first')
		game.debugTools.setSpawnTool({ player: picked.owner ?? game.state.playerId, unitType, count: picked.count })
	})
}

/**
 * Gives the item the panel picked (the game's first, none picked) to what is selected in the game that has room
 *
 * @beta
 */
export function giveCheatItem(editor: Pick<EditorClient, 'played' | 'say' | 'shared'>): boolean {
	return cheat(editor, (game) => {
		const item = playCheats(editor).get().item ?? game.debugTools.itemOptions()[0]?.id
		if (!item) return editor.say('The game has no items')
		if (!game.debugTools.giveItem(item)) editor.say('Select a unit with room for an item first')
	})
}
