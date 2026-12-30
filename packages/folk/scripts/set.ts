/**
 * Numbers tried without writing them down: `--set gloomstitch.health=355,shardrunner.move=4.4` changes the units the roster has made, before
 * the rules are made of them. Imported first by a script that takes it
 */
import { units } from '../src/roster'

/** The roster's words for what a unit's stats call otherwise */
const STATS: Record<string, string> = { health: 'health', damage: 'attackDamage', range: 'attackRange', move: 'moveSpeed', armor: 'armor' }

const at = process.argv.indexOf('--set')
for (const each of at < 0 ? [] : process.argv[at + 1].split(',')) {
	const [, id, key, value] = each.match(/^(\w+)\.(\w+)=([\d.]+)$/) ?? []
	const stats = units.find((unit) => unit.id === id)?.stats as Record<string, number> | undefined
	if (!stats || !STATS[key]) throw new Error(`--set ${each}: no such unit, or not one of ${Object.keys(STATS).join(', ')}`)
	stats[STATS[key]] = Number(value)
}
