/**
 * Where the files of a project are, for the editor's plugin (`editorFiles`): a game's code and maps, the files served
 * as they are, the scenarios of tests. This repository's layout when nothing is said; a project laid out another way
 * says so in the plugin's options
 */
import { join } from 'node:path'

/**
 * What `editorFiles` is told of a project's layout. Paths are from the root of the project
 *
 * @beta
 */
export interface EditorFilesOptions {
	/** Where the games are, each in a folder of its id: `apps/example/src/games` when left out */
	games?: string
	/**
	 * Where a game is, by its id, for a project laid out another way: `(id) => 'src/game'` for a project that is one
	 * game. `games` for the ids it gives nothing for
	 */
	gameFolder?: (game: string) => string | undefined
	/** The folder whose files are served as they are, where a game's own assets go (`<public>/games/<id>`): `public` */
	public?: string
	/** The folder of the project's code, searched for what uses an asset: `src` */
	code?: string
	/** Where scenarios saved from the editor go, each game in a folder of its id: `tests/scenarios` */
	scenarios?: string
	/** Folders searched for where something is defined (Alt+click in the editor), after the game's own: the other games, when left out */
	sources?: string[]
	/**
	 * The modules the plugin reads and writes a map and a game's looks with, as the dev server loads them: the
	 * packages' own (`@v12-engine/engine`, `@v12-engine/client/looks-file`) when left out; `client` is the module the
	 * page's models and textures saved on disk are told to (`hotFiles`, `@v12-engine/client`)
	 */
	modules?: { engine?: string; looks?: string; client?: string }
	/** Whether `<game>.ids.ts` is written beside a game's files as they change (`docs/editor/files.md`): yes when left out */
	ids?: boolean
	/**
	 * The scripts of the project's `package.json` the editor's Run panel may start and stop while developing:
	 * `run: ['dev', 'server', 'app']`. None when left out. Only these, as they are written there: nothing the editor asks
	 * goes into the command (`docs/editor/play.md`, "Run the project's scripts")
	 */
	run?: readonly string[]
	/**
	 * The folders the editor may write new code into (New with code: `docs/editor/data.md`, "Start a definition with code"), under `code`, from the
	 * root of the project: `scaffold: ['src/game']`, or by game for a project of many. None when left out, and then the
	 * editor writes no code. Only a stub from the editor's templates, and never over a file
	 */
	scaffold?: readonly string[] | ((game: string) => readonly string[])
}

/**
 * A project's layout, worked out: every path whole
 *
 * @beta
 */
export interface ProjectLayout {
	/** The project's root folder, as an absolute path */
	root: string
	/** The folder of the games, and of one game */
	games: string
	/** The folder of one game by its id: the project's `gameFolder` option when it gives one, else a folder of that id under `games` */
	gameFolder(game: string): string
	/** The folder whose files are served as they are, where a game's own assets go: `public` under the root by default */
	public: string
	/** The folder of the project's code, searched for what uses an asset: `src` under the root by default */
	code: string
	/** Where scenarios saved from the editor go, each game in a folder of its id: `tests/scenarios` under the root by default */
	scenarios: string
	/** The folders searched for where something is defined (Alt+click in the editor); the games' folder when left out */
	sources: string[]
	/** The folders a game's new code may be written into: none where this says none or is not there */
	scaffold?(game: string): string[]
}

/**
 * The layout of a project at `root`, as its options say, this repository's for what they leave out
 *
 * @internal
 */
export function layoutOf(project: string | ProjectLayout, options: EditorFilesOptions = {}): ProjectLayout {
	if (typeof project !== 'string') return project
	const root = project
	const games = join(root, options.games ?? 'src/games')
	return {
		root,
		games,
		gameFolder: (game) => {
			const own = options.gameFolder?.(game)
			return own === undefined ? join(games, game) : join(root, own)
		},
		public: join(root, options.public ?? 'public'),
		code: join(root, options.code ?? 'src'),
		scenarios: join(root, options.scenarios ?? 'tests/scenarios'),
		sources: (options.sources ?? [options.games ?? 'src/games']).map((folder) => join(root, folder)),
		scaffold: (game) =>
			(typeof options.scaffold === 'function' ? options.scaffold(game) : (options.scaffold ?? [])).map((folder) => join(root, folder))
	}
}
