/** How the support's heroes' abilities and states look (`heroes/support.ts`), each in a file of their own. Names of effects begin with the hero's: `<hero>:<what>` */
import type { Effects, Spells } from './style'
import * as ebbe from './supportEbbe'
import * as oma from './supportOma'
import * as ondrel from './supportOndrel'
import * as sylie from './supportSylie'
import * as whist from './supportWhist'

const ALL = [oma, sylie, ondrel, ebbe, whist]
export const effects: Effects = Object.assign({}, ...ALL.map((one) => one.effects))
export const spells: Spells = Object.assign({}, ...ALL.map((one) => one.spells))
