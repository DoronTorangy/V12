/**
 * Scenarios for tests: situations set up in the editor (a map made for a test, or a world saved at the moment that
 * matters), kept in `tests/scenarios/<game>/<name>.scenario.json` or `src/games/<game>/scenarios/`, and loaded by name
 */
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { type Rules, readScenario, scenarioWorld, type World } from '@v12-engine/engine'
import { melee } from '#example/games/melee/index'

const GAMES: Record<string, Rules> = { melee }

/** The world of a scenario by its name, `<game>/<name>`: `loadScenario('melee/bla')`. Throws with what is wrong with it */
export async function loadScenario(name: string): Promise<World> {
	const [game, ...rest] = name.split('/')
	const file = `${rest.join('/')}.scenario.json`
	const places = [join(import.meta.dirname, 'scenarios', game, file), join(import.meta.dirname, '../src/games', game, 'scenarios', file)]
	let text: string | undefined
	for (const place of places) {
		text = await readFile(place, 'utf8').catch(() => undefined)
		if (text) break
	}
	if (!text) throw new Error(`There is no scenario ${name}: it is looked for in ${places.join(' and ')}`)
	const scenario = readScenario(JSON.parse(text))
	const module = GAMES[scenario.game]
	if (!module) throw new Error(`The scenario ${name} is of the game "${scenario.game}", which the tests do not know`)
	return scenarioWorld(scenario, module)
}
