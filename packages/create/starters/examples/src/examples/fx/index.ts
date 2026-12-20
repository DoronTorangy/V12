/**
 * The effects' examples on the rules' side (`ExampleCategory`): their list entries, maps and starts, and the units,
 * abilities and commands they add to the game. Each example is a file of its own here, its look beside it
 * (`<name>.look.ts`, gathered in `./looks.ts`)
 */
import type { Game } from '@v12-engine/engine'
import type { ExampleCategory } from '../define'
import { blood, bloodRules } from './blood'
import { feel, feelRules } from './feel'
import { fight } from './fight'
import { floats } from './floats'
import { gallery } from './gallery'
import { links, linksRules } from './links'
import { map } from './map'
import { marks, marksRules } from './marks'
import { shots, shotsRules } from './shots'
import { spells, spellsRules } from './spells'

export const category: ExampleCategory = {
	rules: (game: Game<any>) => {
		game.command(fight)
		shotsRules(game)
		spellsRules(game)
		feelRules(game)
		bloodRules(game)
		marksRules(game)
		linksRules(game)
	},
	examples: [gallery, shots, spells, links, feel, floats, blood, marks, map]
}
