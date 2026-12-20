/**
 * Does the melee brain win (AI plan D3)? The melee brain assembled from the kit (`meleeBrain`) against the melee player
 * as it was before D3 (`legacyBrain`: one class doing the army, the building and the heroes in one turn, the kit's
 * modules round it), on two maps: maps of melee's generator for two (192 wide, a map a seed; one whose starts the
 * ground does not connect is skipped), and the example's `new-map` (seven starts: a pair of them by the seed)
 * (128, seven starts, two of them played). Each seed is played twice with the sides swapped, so that a start that
 * favours one side counts for both. A game ends with a winner, or at the time cap as a draw, where the side that
 * destroyed more of the other's (units killed and buildings razed, by cost; then what is left standing) is said to
 * lead: melee against melee is often a stalemate at thirty minutes, so the gate counts a lead as a decision too, and
 * says both apart.
 *
 * Printed: the wins and leads of each, the draws, how long the games took, and what `simulate` measures beside the
 * win (commands a minute, idle army seconds, churn, seconds blocked on money, commands refused), averaged by brain.
 * Run with `npm run bench -- bench/aiMelee.bench.ts`; `SEEDS=10` for fewer seeds, `CAP=600` for a shorter cap (seconds
 * of the game), `MAP=generated` or `MAP=new-map` for one map, `SHARD=2/6` for a share of the seeds (to run several at
 * once), `OUT=file` to append a JSON line a game for the shards to be added up
 */
import { entityDied } from '@v12-engine/engine'
import { appendFileSync, readFileSync } from 'node:fs'
import { it } from 'vitest'
import { createRegistry, createWorldFromMap, dist, type GameMap, generateMap, parseMap, type World } from '@v12-engine/engine'
import { setDebugChecks } from '@v12-engine/engine/debug'
import { type Brain, type BrainDef, type MeleeArmyOptions, meleeBrain } from '@v12-engine/engine/ai'
import { melee } from 'example/src/games/melee'
import { legacyBrain } from './legacyBrain'

const SIZE = 192
const SEEDS = Number(process.env.SEEDS ?? 50)
const CAP = Number(process.env.CAP ?? 1800)
const MAPS = (process.env.MAP ?? 'generated,new-map').split(',')
const [SHARD, SHARDS] = (process.env.SHARD ?? '0/1').split('/').map(Number)
const OUT = process.env.OUT
/** How the melee brain's army goes, over its own (`AiOptions.army`), as JSON: to try a knob (`ARMY='{"raid":false}'`) */
const ARMY = process.env.ARMY ? (JSON.parse(process.env.ARMY) as MeleeArmyOptions) : undefined

type Side = 'melee' | 'legacy'
interface Measures {
	commandsAMinute: number
	idleArmySeconds: number
	churn: number
	blockedOnMoney: number
	refused: number
	/** The cost of theirs it killed and razed, in the game's money */
	destroyed: number
	/** The cost of its own lost */
	lost: number
	/** Waves of its own and parties it sent, as its knowledge counts them */
	attacks: number
	/** Its units and buildings standing at the end, by health */
	standing: number
	/** Its heroes that fell */
	heroesLost: number
}
interface Result {
	map: string
	seed: number
	swapped: boolean
	winner: Side | 'draw'
	leads?: Side
	seconds: number
	took: number
	measures: Record<Side, Measures>
}

/** The map to play: the generator's for the seed, or the example's `new-map` as it is */
function mapOf(kind: string, seed: number): GameMap {
	if (kind === 'generated') return generateMap(melee.generator!, { seed, width: SIZE, depth: SIZE, players: 2 }, createRegistry(melee)).map
	return parseMap(JSON.parse(readFileSync(new URL('../../../apps/example/src/games/melee/maps/new-map.vgmap.json', import.meta.url), 'utf8')))
}

const standing = (world: World, owner: number) =>
	[...world.entities.values()].filter((entity) => entity.owner === owner && entity.alive).reduce((sum, entity) => sum + entity.health, 0)

/** How near its target a path has to end for the two starts to count as connected: a map whose starts are not is no game */
const REACHED = 6

async function game(kind: string, seed: number, swapped: boolean): Promise<Result | 'unconnected'> {
	const began = performance.now()
	const map = mapOf(kind, seed)
	const world = await createWorldFromMap({ map, rules: { ...melee, brains: [meleeBrain, legacyBrain] }, seed, onError: 'end' })
	// two starts play; on a map with more, a pair of them by the seed (the same pair plays the same game whatever the
	// seed, for nothing in a game of normal computers is left to chance), and the rest keep their towns and do nothing
	const all = map.players.filter((player) => player.start)
	const pairs = kind === 'generated' ? [all.slice(0, 2)] : all.flatMap((a, i) => all.slice(i + 1).map((b) => [a, b]))
	const starts = pairs[kind === 'generated' ? 0 : seed - 1]
	if (!starts) {
		world.dispose()
		return 'unconnected'
	}
	// a generated map whose starts the ground does not connect is skipped: nobody could reach anybody
	const path = world.nav.findPath(starts[0].start!, starts[1].start!)
	if (!path || dist(path[path.length - 1], starts[1].start!) > REACHED) {
		world.dispose()
		return 'unconnected'
	}
	const brains: BrainDef[] = swapped ? [legacyBrain, meleeBrain] : [meleeBrain, legacyBrain]
	const sides = new Map<number, Side>()
	starts.forEach((player, i) => {
		const enemyBases = starts.filter((other) => other.id !== player.id).map((other) => other.start!)
		world.computers.seat(player.id, {
			enemyBases,
			difficulty: 'normal',
			...(ARMY && brains[i] === meleeBrain && { settings: { army: ARMY } }),
			brain: brains[i]
		})
		sides.set(player.id, brains[i] === meleeBrain ? 'melee' : 'legacy')
	})
	// what each side killed and razed of the other's, by cost in the game's money: what decides a draw at the cap
	const destroyed = new Map<number, number>()
	const heroesLost = new Map<number, number>()
	const money = world.registry.currency ?? 'gold'
	world.events.on(entityDied, ({ entity, killer }) => {
		if (entity.def.hero && sides.has(entity.owner)) heroesLost.set(entity.owner, (heroesLost.get(entity.owner) ?? 0) + 1)
		if (!killer || killer.owner === entity.owner || !sides.has(killer.owner) || !sides.has(entity.owner)) return
		destroyed.set(killer.owner, (destroyed.get(killer.owner) ?? 0) + (entity.def.cost?.[money] ?? 0))
	})
	const ticks = CAP * world.tickRate
	let tick = 0
	while (tick < ticks && world.winner === null && !world.failure) {
		world.step()
		tick++
	}
	if (world.failure) throw world.failure
	const seconds = tick / world.tickRate
	const measures = {} as Record<Side, Measures>
	for (const player of starts) {
		const brain = world.computers.get(player.id)!.computer as Brain
		const { stats } = brain
		const other = starts.find((each) => each.id !== player.id)!
		measures[sides.get(player.id)!] = {
			commandsAMinute: (stats.commands / Math.max(1, seconds)) * 60,
			idleArmySeconds: stats.idleArmySeconds,
			churn: stats.churn,
			blockedOnMoney: stats.blockedOnMoney,
			refused: stats.refused,
			destroyed: destroyed.get(player.id) ?? 0,
			lost: destroyed.get(other.id) ?? 0,
			attacks: brain.knowledge.own.attacks().length,
			standing: standing(world, player.id),
			heroesLost: heroesLost.get(player.id) ?? 0
		}
	}
	const base = { map: kind, seed, swapped, seconds, took: performance.now() - began, measures }
	if (world.winner !== null) {
		const winner = sides.get(starts.find((player) => player.team === world.winner)!.id)!
		world.dispose()
		return { ...base, winner }
	}
	// a draw: who destroyed more of the other's, by cost; the same, who has more left standing
	world.dispose()
	const score = (side: Side) => measures[side].destroyed * 1000 + measures[side].standing
	const leads = score('melee') === score('legacy') ? undefined : score('melee') > score('legacy') ? 'melee' : 'legacy'
	return { ...base, winner: 'draw', ...(leads && { leads }) }
}

it('the melee brain against the melee player before it, paired seeds on two maps', async () => {
	setDebugChecks(false)
	const results: Result[] = []
	for (const kind of MAPS) {
		for (let seed = 1; seed <= SEEDS; seed++) {
			if ((seed - 1) % SHARDS !== SHARD) continue
			for (const swapped of [false, true]) {
				const result = await game(kind, seed, swapped)
				if (result === 'unconnected') {
					process.stdout.write(`${kind} seed ${seed}: skipped, the starts do not connect or there is no pair for the seed\n`)
					break
				}
				results.push(result)
				const m = result.measures
				const line = `${kind} seed ${seed}${swapped ? ' swapped' : ''}: ${result.winner}${result.leads ? `, ${result.leads} leads` : ''} in ${Math.round(result.seconds)} s (${(result.took / 1000).toFixed(0)} s here); destroyed melee ${m.melee.destroyed} legacy ${m.legacy.destroyed}, attacks ${m.melee.attacks}/${m.legacy.attacks}`
				process.stdout.write(line + '\n')
				if (OUT) appendFileSync(OUT, JSON.stringify(result) + '\n')
			}
		}
	}
	process.stdout.write(summary(results))
}, 36_000_000)

/** The tally of some games, as the bench prints it: by map and in all, with the measures by brain */
export function summary(results: Result[]): string {
	const lines: string[] = []
	const tally = (games: Result[], label: string) => {
		const wins = { melee: 0, legacy: 0 }
		const leads = { melee: 0, legacy: 0 }
		let draws = 0
		for (const game of games) {
			if (game.winner === 'draw') {
				draws++
				if (game.leads) leads[game.leads]++
			} else wins[game.winner]++
		}
		const mean = games.reduce((sum, game) => sum + game.seconds, 0) / Math.max(1, games.length)
		const decided = wins.melee + leads.melee
		lines.push(
			`${label}: melee wins ${wins.melee}, legacy wins ${wins.legacy}, draws ${draws} (melee leads ${leads.melee}, legacy leads ${leads.legacy}) of ${games.length} games; melee decides ${decided} of ${games.length} (${((100 * decided) / Math.max(1, games.length)).toFixed(0)}%); a game ${Math.round(mean)} s of the game on average`
		)
	}
	for (const kind of new Set(results.map((game) => game.map)))
		tally(
			results.filter((game) => game.map === kind),
			`AI melee vs legacy on ${kind}`
		)
	tally(results, 'AI melee vs legacy in all')
	for (const side of ['melee', 'legacy'] as const) {
		const of = (key: keyof Measures) => results.reduce((sum, game) => sum + game.measures[side][key], 0) / Math.max(1, results.length)
		lines.push(
			`  ${side}: destroyed ${of('destroyed').toFixed(0)} of theirs, lost ${of('lost').toFixed(0)}, ${of('heroesLost').toFixed(2)} heroes lost, ${of('attacks').toFixed(1)} attacks, ${of('commandsAMinute').toFixed(1)} commands a minute, ${of('idleArmySeconds').toFixed(0)} idle army seconds, churn ${of('churn').toFixed(1)}, ${of('blockedOnMoney').toFixed(0)} s blocked on money, ${of('refused').toFixed(1)} refused, a game`
		)
	}
	return lines.join('\n') + '\n'
}
