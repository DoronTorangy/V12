/**
 * A file of a game's own data that its rules read as they run and a panel edits (`defineGameFile`): a campaign's waves,
 * a tower defence's paths. Each world's registry holds what it was read as (`registry.file`), so two games on one page
 * or two rooms of a server each play their own, and the editor's panel changes the one its game plays
 * (`registry.setFile`); the file itself is the game's, written by the editor and taken again as code is (`hotRules`)
 */

/**
 * A file of the game's own data, and how it is read
 *
 * @beta
 */
export interface GameFileDef<T> {
	/** Unique in the game: the file's name, as the editor writes it (`waves.json`) */
	readonly id: string
	/** What the file says, as the game was built with it (an imported JSON file) */
	readonly data: unknown
	/** What the rules read of it: checked, with what is not of its shape left out */
	read(data: unknown): T
}

/**
 * A file of the game's own data, for `Rules.files`: `defineGameFile({ id: 'waves.json', data: wavesFile, read: readWaves })`, read by
 * the rules with `world.registry.file(waves)`
 *
 * @public
 */
export function defineGameFile<T>(def: GameFileDef<T>): GameFileDef<T> {
	return def
}
