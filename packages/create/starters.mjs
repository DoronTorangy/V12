/**
 * The games a project starts from (`--starter`), in the order the command line offers them. `needs`: the options it
 * cannot be made without (melee and the campaign play with the shared art). `generator`: its random map's preview is
 * made in a worker of the page's (`src/generate.worker.ts`, the `@if generator` lines of the shared `main.ts`)
 */
export const starters = [
	{
		name: 'empty',
		title: 'Hello world',
		summary: 'a flat field and a scout to walk it, nothing more: the smallest game to grow your own from',
		generator: true
	},
	{
		name: 'melee',
		title: 'Melee',
		summary: 'a whole RTS: two races and their heroes, bases and armies, against the computer',
		needs: ['assets']
	},
	{
		name: 'campaign',
		title: 'A campaign',
		summary: 'three missions with a hero carried between them: a base to defend, a siege of waves at night, a warlord to face',
		needs: ['assets']
	},
	{
		name: 'examples',
		title: 'Examples',
		summary: "what the engine can do, a small scene each, browsed from a list as three.js's examples are: to read, copy and change",
		needs: ['assets']
	}
]

/** The starter the command line makes a project from when nothing says which */
export const DEFAULT_STARTER = 'empty'

/** A starter by name, or an error that lists them */
export function starterNamed(name) {
	const found = starters.find((starter) => starter.name === name)
	if (!found) throw new Error(`There is no starter "${name}": the starters are ${starters.map((starter) => starter.name).join(', ')}`)
	return found
}
