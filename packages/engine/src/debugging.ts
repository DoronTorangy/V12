/**
 * The debug tools' part of the engine (`@v12-engine/engine/debug`): the debug commands a game gives its cheats and its
 * debug panel (`debugCommands`, `defineDebugCommand`), the inspector over a world (`inspect`, `listWorld`,
 * `EventLog`) and the checks of the engine's invariants (`setDebugChecks`). What the inspector gives (`Inspection`,
 * `WorldListing`) is the main entry's, as a session's debug face (`SessionDebug`) carries it. A game that ships no
 * debug tools imports none of this
 */
export {
	cheatCommand,
	debugCommands,
	defineDebugCommand,
	experienceCommand,
	exploreCommand,
	giveCommand,
	giveItemCommand,
	groundCommand,
	hourCommand,
	killCommand,
	loseCommand,
	mapObjectCommand,
	paintCommand,
	placeCommand,
	redefineCommand,
	researchCommand,
	revealCommand,
	setLevelCommand,
	setOwnerCommand,
	spawnCommand,
	spawnPrefabCommand,
	speedCommand,
	teleportCommand,
	unplaceCommand,
	winCommand
} from './debugCommands'
export { cellStylesCommand, type FoliageBrushAct, foliageCommand, foliageDebugCommands, windCommand } from './foliageDebug'
export { type DebugChecks, setDebugChecks } from './debug'
export { EventLog, inspect, listWorld, setInspected, summarize } from './inspect'
