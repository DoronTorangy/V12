/** How the top's heroes' abilities and states look (`heroes/top.ts`), a file each. Names of effects begin with the hero's: `<hero>:<what>` */
import type { Effects, Spells } from './style'
import * as aldrec from './topAldrec'
import * as corm from './topCorm'
import * as liss from './topLiss'
import * as maren from './topMaren'
import * as orsen from './topOrsen'

const HEROES = [orsen, aldrec, maren, corm, liss]
export const effects: Effects = Object.assign({}, ...HEROES.map(({ effects }) => effects))
export const spells: Spells = Object.assign({}, ...HEROES.map(({ spells }) => spells))
