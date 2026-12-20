/**
 * The dev sandbox's world, made where it runs: in the page (`scenes/dev.ts`, with mods or for the browser specs, which
 * reach into it) or in the sandbox's worker (`scenes/dev.worker.ts`), off the page's thread. Nothing of the client's is
 * here but types: a worker has no page
 */
import { createWorldFromMap, type GameMap, MAP_CREEPS, MAP_NEUTRAL, mapsFrom, type PlayerId, type Rules, type Vec2 } from '@v12-engine/engine'
import devMapFile from '#example/games/melee/maps/dev.vgmap.json'
import { checkSandboxMap } from './sandboxMap'
import { type Ground, sandboxWorld, tryOut } from './sandboxWorld'

/** What the sandbox is asked to be made on: plain data, which crosses to its worker (`GameSource.workerArgs`) */
export interface DevWorldArgs {
	/** A map from the editor or from a file, loaded by the page (a worker has no way to the browser's maps); the sandbox's own when left out */
	map?: GameMap
	/** The id the map is kept under in the browser */
	mapId?: string
	/**
	 * The sandbox's old map, made in code (`sandboxWorld`), not its map file (`dev.vgmap.json`): as a full map, heavy as a
	 * big RTS map, for measuring (`/?stress`), or as it comes (`/?plain`). The browser specs play on it
	 */
	old?: 'full' | 'plain'
}

/**
 * The sandbox's own map (`games/melee/maps/dev.vgmap.json`, made by `scripts/maps/dev.ts`): a district for each part of
 * the engine, each with a camera of its own. Read anew each time: a world changes the map it is made from
 */
export function devMap(): GameMap {
	const map = mapsFrom({ './dev.vgmap.json': devMapFile }).dev!
	// melee's, as the file says for the map command and the editor; played here by melee with the sandbox's commands
	delete map.game
	return map
}

/** What the page knows of the sandbox's world without reaching into it: who sits where (`Ground`, without the world) */
export interface DevAbout {
	neutral: PlayerId
	creeps: PlayerId
	/** The player, and where their town hall stands */
	human: PlayerId
	base: Vec2
	/** The computer's seat, where there is someone to play against */
	enemy?: PlayerId
	enemyBase?: Vec2
	/** The map it is, when it is not the one the sandbox comes with */
	mapId?: string
	/** Something about the map the player should know */
	warning?: string
	/** Whether it is the sandbox's own map file (`devMap`), with its districts' cameras */
	devMap?: boolean
}

/**
 * A map from the editor, or from a file, with the sandbox's things next to the base of its first player.
 * Whoever has a town hall on another team is played by the computer
 */
async function mapGround(map: GameMap, id: string | undefined, game: Rules): Promise<Ground> {
	const { seats, error, warning } = checkSandboxMap(map)
	if (error) throw new Error(error)
	const [you, rival] = seats
	// the sandbox puts creeps of its own down, whatever the map has
	const world = await createWorldFromMap({ map, rules: game, seed: 1, creeps: true })
	const shop = tryOut(world, you.player.id, MAP_CREEPS, you.base)
	return {
		world,
		neutral: MAP_NEUTRAL,
		creeps: MAP_CREEPS,
		human: you.player.id,
		base: you.base,
		enemy: rival?.player.id,
		enemyBase: rival?.base,
		shop,
		mapId: id,
		warning
	}
}

/** The sandbox's world on its own map or on the one asked for, its other side seated for the computer to play */
export async function devWorld(game: Rules, args: DevWorldArgs = {}): Promise<Ground> {
	const ground = args.map
		? await mapGround(args.map, args.mapId, game)
		: args.old
			? await sandboxWorld(game, { full: args.old === 'full' })
			: { ...(await mapGround(devMap(), undefined, game)), devMap: true }
	// the enemy is played by the computer, from its own seat and with its own fog of war
	// remembered by the world, so a save of the sandbox plays on against it
	if (ground.enemy !== undefined)
		ground.world.computers.seat(ground.enemy, { enemyBases: [ground.base], settings: { army: { firstAttack: 300, waveSize: 6 } } })
	return ground
}

/** What the page is told of a sandbox's world: everything of its ground but the world */
export function devAbout(ground: Ground): DevAbout {
	const { neutral, creeps, human, base, enemy, enemyBase, mapId, warning, devMap } = ground
	return { neutral, creeps, human, base, enemy, enemyBase, mapId, warning, devMap }
}
