/** What every mission's test does: a world of the mission's map, started as the campaign starts it, stepped, its cinematics answered */
import { checkMap, checkRules, createRegistry, createWorldFromMap, type World } from '@v12-engine/engine'
import { carriedIn, type WardenData } from '../src/game/carry'
import { MISSIONS } from '../src/game/missions'
import { mapNamed } from '../src/maps'
import { PLAYER, rules } from '../src/rules'

export const registry = createRegistry(rules)

/** A mission's world, as the campaign starts it: the Ledger carried in, the mission's rules, on a difficulty */
export async function mission(map: string, options: { difficulty?: string; data?: Partial<WardenData>; seed?: number } = {}): Promise<World> {
	const world = await createWorldFromMap({ map: mapNamed(map), rules, seed: options.seed ?? 1 })
	carriedIn(world, options.data ?? {})
	MISSIONS[map](world, true, options.difficulty, options.data ?? {})
	return world
}

/** A place in the mission's play area (its map's bounds' corner at `(0, 0)`), where it is on the framed map */
export { inPlay as at } from '../src/game/bounds'

/** Steps `seconds` of the game */
export function play(world: World, seconds: number, until?: () => boolean): void {
	for (let i = 0; i < seconds * world.tickRate; i++) {
		world.step()
		if (until?.()) return
	}
}

/** The player's screen says a cinematic is over, as the client does when it ends: a moment after it began, so it has */
export function ended(world: World, cinematic: string): void {
	play(world, 0.1)
	world.issue({ type: 'cinematic', player: PLAYER, cinematic, outcome: 'ended' } as never)
}

/** The player's screen says what they picked in a cinematic's choice */
export function chose(world: World, cinematic: string, question: string, choice: string): void {
	world.issue({ type: 'cinematicChoice', player: PLAYER, cinematic, question, choice } as never)
}

/** What is standing of a type, of a player (any when left out) */
export const standing = (world: World, type: string, owner?: number) =>
	[...world.entities.values()].filter((each) => each.alive && each.def.id === type && (owner === undefined || each.owner === owner))

/** The problems of a map and of the rules: none of either should be an error */
export function problemsOf(map: string): string[] {
	return [
		...checkMap(mapNamed(map), registry)
			.filter((problem) => problem.error)
			.map((problem) => problem.message),
		...checkRules(rules)
			.filter((problem) => problem.level === 'error')
			.map((problem) => problem.message)
	]
}

/** An objective's status */
export const status = (world: World, id: string) => (world.objectives.has(PLAYER, id) ? world.objectives.get(PLAYER, id).status : 'none')
