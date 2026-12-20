/**
 * What a lobby offers to choose for each seat (`seatSettingsOf`): a race where the game has races, and for a game that
 * says how its computers play (`Rules.ai`) a difficulty and a personality, the engine's and the game's own. On the
 * server's side: it reads the computer player's profiles (`@v12-engine/engine/ai`), which the engine's core does not load
 */
import type { Rules, ServerHooks } from '#engine/game'
import { RANDOM_RACE } from '#engine/races'
import { difficultiesOf, personalitiesOf } from '#engine/ai/profiles'

/** A name as a lobby shows it: `insane` as `Insane` */
const titled = (id: string) => id.charAt(0).toUpperCase() + id.slice(1)

/**
 * What a lobby offers a computer's seat of a game that says how its computers play (`Rules.ai`, AI plan D1): a
 * difficulty and a personality, the engine's and the game's own. Nothing for a game that says nothing, or `lobby: false`
 */
function computerSettingsOf(game: Rules): NonNullable<ServerHooks['seatSettings']> {
	if (!game.ai || game.ai.lobby === false) return {}
	const registry = { module: game }
	const difficulties = Object.keys(difficultiesOf(registry))
	const personalities = Object.keys(personalitiesOf(registry))
	return {
		difficulty: {
			label: 'Difficulty',
			options: difficulties,
			labels: Object.fromEntries(difficulties.map((id) => [id, titled(id)])),
			default: game.ai.defaults?.difficulty ?? 'normal'
		},
		personality: {
			label: 'Personality',
			options: personalities,
			labels: Object.fromEntries(personalities.map((id) => [id, titled(id)])),
			default: game.ai.defaults?.personality ?? 'balanced'
		}
	}
}

/**
 * What a game offers to choose for each seat in a lobby (`ServerHooks.seatSettings`), with a race among them where the
 * game has races and does not offer its own choice of one: each race, by its name, and `random` where there are two
 * or more; only those of
 * `races` where given (the races a map offers, `GameMap.races`). The first is chosen until someone does
 *
 * @beta
 */
export function seatSettingsOf(game: Rules, races?: readonly string[]): NonNullable<ServerHooks['seatSettings']> {
	const own = { ...computerSettingsOf(game), ...game.server?.seatSettings }
	const all = game.races ?? []
	if (!all.length || own.race) return own
	const offered = races?.length ? all.filter((race) => races.includes(race.id)) : all
	// random where there is more than one to draw from
	const options = [...offered.map((race) => race.id), ...(offered.length > 1 ? [RANDOM_RACE] : [])]
	return {
		race: {
			label: 'Race',
			options: options.length ? options : [all[0].id],
			// every race's name, those a map fixes for a seat among them
			labels: { ...Object.fromEntries(all.map((race) => [race.id, race.name])), [RANDOM_RACE]: 'Random' },
			default: options[0] ?? all[0].id
		},
		...own
	}
}
