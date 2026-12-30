/**
 * Whole games between computer players, to balance the five races and to weigh one brain against another (`npm run games -w folk`): so many
 * seeds of every pairing, shared out among processes. Prints how often the first of each pairing wins, and how long the games go on
 *
 *   npm run games -w folk -- [--seeds 6] [--first brinehold,mothveil] [--second …] [--brain folk] [--against core.melee]
 *     [--level hard] [--other hard] [--processes 4] [--minutes 30] [--same] [--log] [--story]
 *
 * Who plays: `folk` (each race's own brain), `person` (`person.ts`, at the level `person`), or any brain's id, as `core.melee` at `engine-hard`.
 * `--same` plays each race against itself alone; `--log` prints every game, `--story` what both have and decide, minute by minute
 */
import { parseArgs } from 'node:util'
import { heroOf, type World } from '@v12-engine/engine'
import type { Brain } from '@v12-engine/engine/ai'
import { type ComputerMeasures, playGame } from '@v12-engine/engine/testing'
import { brainIdOf } from '../src/ai/index'
import { field } from '../src/field'
import { RACES, type Race } from '../src/roster'
import { skirmish } from '../src/trial'
import { people, PERSON, personOf } from './person'
import { shareOut } from './processes'

interface Match {
	races: [Race, Race]
	seed: number
	/** Whether the first plays from the second start: every pairing from both */
	swapped: boolean
}
interface Result {
	match: Match
	/** 0 or 1 for whose of the pair it is, nothing for neither in the time there is */
	won?: 0 | 1
	minutes: number
	failed?: string
	counts: Record<string, unknown>[]
	took: number
}

const { values: told } = parseArgs({
	options: {
		seeds: { type: 'string', default: '6' },
		from: { type: 'string', default: '1' },
		first: { type: 'string' },
		second: { type: 'string' },
		brain: { type: 'string', default: 'folk' },
		against: { type: 'string', default: 'folk' },
		level: { type: 'string', default: 'hard' },
		other: { type: 'string', default: 'hard' },
		processes: { type: 'string', default: '4' },
		minutes: { type: 'string', default: '30' },
		same: { type: 'boolean', default: false },
		log: { type: 'boolean', default: false },
		story: { type: 'boolean', default: false }
	},
	args: process.argv.slice(2).filter((arg) => arg !== '--')
})

const brainFor = (told: string, race: Race) => (told === 'folk' ? brainIdOf(race) : told === 'person' ? personOf(race) : told)
const rules = skirmish.toRules()
rules.brains = [...(rules.brains ?? []), ...people]
rules.ai = { ...rules.ai, difficulties: { ...rules.ai?.difficulties, person: PERSON } }

async function play(match: Match): Promise<Result> {
	const [mine, theirs] = match.swapped ? [2, 1] : [1, 2]
	const map = field()
	const race: Record<number, Race> = { [mine]: match.races[0], [theirs]: match.races[1] }
	for (const player of map.players) if (race[player.id]) player.race = race[player.id]
	const ended = await playGame(
		{
			rules,
			map,
			brains: { [mine]: brainFor(told.brain, match.races[0]), [theirs]: brainFor(told.against, match.races[1]) },
			difficulties: { [mine]: told.level, [theirs]: told.other },
			seconds: Number(told.minutes) * 60,
			until: (world) => {
				if (told.story) tell(world, match, [mine, theirs])
				return world.winner !== null
			},
			measure: (world) =>
				Object.fromEntries(
					[mine, theirs].flatMap((player, i) => {
						const own = [...world.index.ownedBy(player)].filter((one) => one.alive)
						const heroes = own.filter((one) => one.def.hero)
						return [
							[`supply${i}`, world.player(player).supplyUsed],
							[`gold${i}`, Math.round(world.player(player).resources.gold)],
							[`workers${i}`, own.filter((one) => one.def.harvester).length],
							[`halls${i}`, own.filter((one) => one.def.tags?.includes('hall')).length],
							[`heroes${i}`, heroes.map((hero) => `${hero.def.id}`).join('+')]
						]
					})
				)
		},
		match.seed
	)
	const winner = ended.winner
	return {
		match,
		...(winner !== null && { won: winner === mine ? (0 as const) : (1 as const) }),
		minutes: ended.seconds / 60,
		...(ended.failed && { failed: ended.failed }),
		counts: [ended.measured, ...[mine, theirs].map((player) => (told.log ? short(ended.computers[player]) : {}))],
		took: ended.took
	}
}
/** What each has at every full minute, and what its computer decided since the last */
function tell(world: World, match: Match, players: number[]): void {
	if (!world.tick || world.tick % (60 * world.tickRate)) return
	players.forEach((player, i) => {
		const own = [...world.index.ownedBy(player)].filter((one) => one.alive)
		const { resources, supplyUsed, supplyCap } = world.player(player)
		const count = (list: typeof own) => {
			const counts = new Map<string, number>()
			for (const { def } of list) counts.set(def.id, (counts.get(def.id) ?? 0) + 1)
			return [...counts].map(([id, many]) => (many > 1 ? `${many} ${id}` : id)).join(', ')
		}
		console.log(
			`\n${world.tick / world.tickRate / 60} min, ${match.races[i]} (${told.brain === told.against ? '' : i ? told.against : told.brain}): supply ${supplyUsed}/${supplyCap}, gold ${Math.round(resources.gold)}, lumber ${Math.round(resources.lumber)}`
		)
		const whole = own.filter((one) => one.isUnit && !one.def.harvester)
		const hurt =
			whole.reduce((sum, one) => sum + one.health, 0) /
			Math.max(
				1,
				whole.reduce((sum, one) => sum + one.maxHealth, 0)
			)
		console.log(`  ${count(own.filter((one) => one.isUnit))}\n  ${count(own.filter((one) => one.isBuilding))}`)
		console.log(
			`  its soldiers ${Math.round(hurt * 100)}% whole; heroes at level ${
				own
					.filter((one) => heroOf(one))
					.map((one) => heroOf(one)!.level)
					.join(', ') || 'none'
			}`
		)
		const brain = world.computers.get(player)?.computer as unknown as Brain
		console.log(
			`  at work: ${brain
				.report()
				.economy.bases?.map(({ workers }) =>
					Object.entries(workers)
						.map(([kind, [working, wants, serves]]) => `${working}/${wants} (${serves}) ${kind}`)
						.join(' ')
				)
				.join('; ')}; purse ${JSON.stringify(brain.purse.inspect().held)}`
		)
		for (const { tick, line } of brain.decisions.list())
			if (tick > world.tick - 60 * world.tickRate) console.log(`    ${Math.round(tick / world.tickRate)} s  ${line}`)
	})
}
const short = (one: ComputerMeasures | undefined) =>
	!one
		? {}
		: {
				idle: Math.round(one.idleArmySeconds),
				churn: one.churn,
				broke: Math.round(one.blockedOnMoney),
				refused: one.refused,
				commands: Math.round(one.commandsAMinute)
			}

const all = Object.keys(RACES) as Race[]
function matches(): Match[] {
	const list = (given: string | undefined) => (given ? (given.split(',') as Race[]) : all)
	const matches: Match[] = []
	const symmetric = told.brain === told.against && told.level === told.other
	for (const a of list(told.first))
		for (const b of told.same ? [a] : list(told.second)) {
			if (!told.same && (a === b || (symmetric && !told.second && all.indexOf(a) > all.indexOf(b)))) continue
			for (let i = 0; i < Number(told.seeds); i++) matches.push({ races: [a, b], seed: Number(told.from) + (i >> 1) * 13, swapped: i % 2 === 1 })
		}
	return matches
}

const results = await shareOut<Match, Result>(import.meta.url, {
	jobs: matches,
	work: play,
	processes: Number(told.processes),
	told(result) {
		if (!told.log && !result.failed) return
		console.log(
			result.match.races.join(' v '),
			result.match.seed,
			result.match.swapped ? 'swapped' : '',
			result.won === undefined ? 'nobody' : result.match.races[result.won],
			`${result.minutes.toFixed(1)} min`,
			result.failed ?? '',
			JSON.stringify(result.counts),
			`${(result.took / 1000).toFixed(0)} s`
		)
	}
})
const table: Record<string, Record<string, string>> = {}
for (const a of all)
	for (const b of all) {
		const played = results.filter(({ match }) => match.races[0] === a && match.races[1] === b)
		if (!played.length) continue
		const [wins, losses] = [played.filter((one) => one.won === 0).length, played.filter((one) => one.won === 1).length]
		const minutes = played.map((one) => one.minutes).sort((x, y) => x - y)
		;(table[a] ??= {})[b] =
			`${wins}-${losses}${played.length > wins + losses ? ` (${played.length - wins - losses} open)` : ''}, ${minutes[minutes.length >> 1].toFixed(0)} min`
	}
console.table(table)
const [wins, decided] = [results.filter((one) => one.won === 0).length, results.filter((one) => one.won !== undefined).length]
const minutes = results.map((one) => one.minutes).sort((x, y) => x - y)
console.log(
	`the first won ${wins} of ${decided} decided (${((100 * wins) / Math.max(decided, 1)).toFixed(0)}%), ${results.length - decided} open; minutes ${minutes[0]?.toFixed(1)} to ${minutes.at(-1)?.toFixed(1)}, half under ${minutes[minutes.length >> 1]?.toFixed(1)}`
)
