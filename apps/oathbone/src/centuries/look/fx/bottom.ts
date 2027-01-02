/** How the bottom's heroes' abilities and states look (`heroes/bottom.ts`), a file each. Names of effects begin with the hero's: `<hero>:<what>` */
import * as cobb from './bottomCobb'
import * as grin from './bottomGrin'
import * as harrow from './bottomHarrow'
import * as ilka from './bottomIlka'
import * as josk from './bottomJosk'
import type { Effects, Spells } from './style'

const HEROES = [harrow, ilka, cobb, josk, grin]
export const effects: Effects = Object.assign({}, ...HEROES.map(({ effects }) => effects))
export const spells: Spells = Object.assign({}, ...HEROES.map(({ spells }) => spells))
