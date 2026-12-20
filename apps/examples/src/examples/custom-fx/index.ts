/**
 * The examples of effects of your own, on the rules' side (`ExampleCategory`): their list entries, maps and starts,
 * and what they add to the game. Most effects of one's own are the screen's alone, so most examples here put a unit or
 * two down and leave the rest to their look (`<name>.look.ts` beside each, gathered in `./looks.ts`)
 */
import type { Game } from '@v12-engine/engine'
import type { ExampleCategory } from '../define'
import { glaive, glaiveRules } from './glaive'
import { lights } from './lights'
import { meteor } from './meteor'
import { parts } from './parts'
import { portal, portalRules } from './portal'
import { renderer } from './renderer'
import { ribbons } from './ribbons'
import { shield, shieldRules } from './shield'

export const category: ExampleCategory = {
	rules: (game: Game<any>) => {
		shieldRules(game)
		portalRules(game)
		glaiveRules(game)
	},
	examples: [parts, ribbons, meteor, shield, portal, glaive, renderer, lights]
}
