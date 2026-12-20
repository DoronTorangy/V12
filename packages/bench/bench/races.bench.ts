/**
 * The races' computers measured (campaign plan AR5): melee's computer playing each race against each other, at each
 * difficulty, on the example's two melee maps (`new-map`, two of its seven starts by the seed, and `bay`, two of its
 * four), from four seeds, the sides swapped every other seed so a start that favours one side counts for both. Not a
 * pass or a fail: a table the user reads, so that a race whose computer is helpless at a difficulty is seen. A race's
 * computer plays as the game's AI for that race says (`Rules.ai.races`, its brain, AR3).
 *
 * Printed: for each map and difficulty, each race's wins, losses and draws (`winRates`, by the race a seat played), the
 * draws it led at the cap and what it had standing at the end on average (its units and buildings alive, by cost), the
 * draws it led at the cap (more standing, by what it cost),
 * its rate of the games and of those decided, and how long the games went; then the races over every map and
 * difficulty. A game ends with a winner, or at the cap as a draw.
 *
 * Run with `npm run bench -- bench/races.bench.ts`; `SEEDS=2` for fewer seeds, `CAP=900` for another cap (seconds of
 * the game, 600 when left out: under five minutes in all), `MAP=bay` for one map, `DIFFICULTIES=easy,hard` for some
 */
import { readFileSync } from 'node:fs'
import { it } from 'vitest'
import { type GameMap, parseMap, type World } from '@v12-engine/engine'
import { playGame, type SimulatedGame, winRates } from '@v12-engine/engine/testing'
import { setDebugChecks } from '@v12-engine/engine/debug'
import { melee } from 'example/src/games/melee'

const SEEDS = Number(process.env.SEEDS ?? 4)
const CAP = Number(process.env.CAP ?? 600)
const MAPS = (process.env.MAP ?? 'new-map,bay').split(',')
const DIFFICULTIES = (process.env.DIFFICULTIES ?? 'easy,normal,hard,insane').split(',')
const RACES = (melee.races ?? []).map((race) => race.id)

/** A map of the example's melee, as it is */
const mapOf = (name: string): GameMap =>
	parseMap(JSON.parse(readFileSync(new URL(`../../../apps/example/src/games/melee/maps/${name}.vgmap.json`, import.meta.url), 'utf8')))

/** The two starts a seed plays of a map: a pair of neighbouring ones in turn, for a map of more than two */
function pairOf(map: GameMap, seed: number): [number, number] {
	const starts = map.players.filter((player) => player.start).map((player) => player.id)
	const first = seed % starts.length
	return [starts[first], starts[(first + 1) % starts.length]]
}

/** What a player has standing, by what it cost (every resource of it): its units and buildings alive */
const worth = (world: World, player: number) =>
	[...world.entities.values()]
		.filter((entity) => entity.owner === player && entity.alive)
		.reduce((sum, entity) => sum + Object.values(entity.def.cost ?? {}).reduce((all, each) => all + (each ?? 0), 0), 0)

/** What a seat of a race had standing at the end of a game, by what it cost */
const standingOf = ({ game, races }: Played, race: string) =>
	Object.keys(races)
		.filter((player) => races[player] === race)
		.map((player) => Number(game.measured[`standing${player}`] ?? 0))

/** The race that leads a drawn game: the one with more standing, by what it cost */
function leader({ game, races }: Played): string | undefined {
	if (game.winner !== null) return undefined
	const [a, b] = Object.keys(races)
	const of = (player: string) => Number(game.measured[`standing${player}`] ?? 0)
	return of(a) === of(b) ? undefined : of(a) > of(b) ? races[a] : races[b]
}

interface Played {
	map: string
	difficulty: string
	game: SimulatedGame
	/** The race each seat played, by player */
	races: Record<string, string>
}

/** One game of two races at a difficulty: the map's two seats given to the computer, each a race */
async function play(name: string, difficulty: string, seed: number, races: [string, string]): Promise<Played> {
	const map = mapOf(name)
	const [one, two] = pairOf(map, seed)
	// the two seats the computer's, of their races, on teams of their own; the rest of the map's starts left empty
	for (const player of map.players) {
		if (player.id === one || player.id === two) {
			player.controller = 'computer'
			player.race = player.id === one ? races[0] : races[1]
		} else delete player.start
	}
	const game = await playGame({
			rules: melee,
			map,
			computers: [one, two],
			difficulties: { [one]: difficulty, [two]: difficulty },
			seconds: CAP,
			// what each seat has standing at the end, by what it cost: who leads a game the cap stopped
			measure: (world) => Object.fromEntries([one, two].map((player) => [`standing${player}`, worth(world, player)]))
		}, seed)
	return { map: name, difficulty, game, races: { [one]: races[0], [two]: races[1] } }
}

/** The games with each seat counted by the race it played, for `winRates` */
const byRace = (games: readonly Played[]): SimulatedGame[] =>
	games.map(({ game, races }) => ({
		...game,
		computers: Object.fromEntries(Object.entries(game.computers).map(([player, measures]) => [player, { ...measures, brain: races[player] }]))
	}))

/** A line of the table (vitest keeps a test's console to itself) */
const say = (line: string) => process.stdout.write(`${line}\n`)

const pct = (share: number) => `${Math.round(share * 100)}%`.padStart(5)

function table(title: string, games: readonly Played[]): void {
	const rates = winRates(byRace(games))
	const minutes = games.reduce((sum, { game }) => sum + game.seconds, 0) / games.length / 60
	say(`\n${title}: ${games.length} games, ${minutes.toFixed(1)} minutes of the game each on average`)
	say(
		`  ${'race'.padEnd(10)} ${'games'.padStart(5)} ${'won'.padStart(4)} ${'lost'.padStart(4)} ${'draw'.padStart(4)} ${'leads'.padStart(5)} ${'rate'.padStart(5)} ${'decided'.padStart(7)} ${'standing'.padStart(8)}`
	)
	for (const race of RACES) {
		const result = rates[race]
		if (!result) continue
		// of the draws, those it led at the cap; and what it had standing at the end, on average
		const leads = games.filter((played) => leader(played) === race).length
		const standing = games.flatMap((played) => standingOf(played, race))
		const average = standing.length ? Math.round(standing.reduce((sum, each) => sum + each, 0) / standing.length) : 0
		say(
			`  ${race.padEnd(10)} ${String(result.games).padStart(5)} ${String(result.wins).padStart(4)} ${String(result.losses).padStart(4)} ${String(result.draws).padStart(4)} ${String(leads).padStart(5)} ${pct(result.rate)} ${pct(result.decided).padStart(7)} ${String(average).padStart(8)}`
		)
	}
}

it(
	'the races’ computers against each other, at each difficulty, on the example’s melee maps',
	async () => {
		setDebugChecks(false)
		const began = performance.now()
		const all: Played[] = []
		// each race against each other race, both ways round by the seed
		const pairs: [string, string][] = []
		for (const [i, a] of RACES.entries()) for (const b of RACES.slice(i + 1)) pairs.push([a, b])
		for (const name of MAPS)
			for (const difficulty of DIFFICULTIES) {
				const here: Played[] = []
				for (const pair of pairs)
					for (let seed = 1; seed <= SEEDS; seed++) {
						const races: [string, string] = seed % 2 ? pair : [pair[1], pair[0]]
						const played = await play(name, difficulty, seed, races)
						if (played.game.failed) say(`  ${name} ${difficulty} seed ${seed}: the game failed: ${played.game.failed}`)
						here.push(played)
					}
				table(`${name}, ${difficulty}`, here)
				all.push(...here)
			}
		table('Every map and difficulty', all)
		say(`\n${all.length} games in ${((performance.now() - began) / 1000).toFixed(0)} s`)
	},
	30 * 60_000
)
