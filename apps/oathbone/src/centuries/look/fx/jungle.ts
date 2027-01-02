/** How the jungle's heroes' abilities and states look (`heroes/jungle.ts`), a file each. Names of effects begin with the hero's: `<hero>:<what>` */
import * as ashka from './jungleAshka'
import * as bram from './jungleBram'
import * as ghesh from './jungleGhesh'
import * as rend from './jungleRend'
import * as vesh from './jungleVesh'
import type { Effects, Spells } from './style'

const HEROES = [bram, ashka, vesh, ghesh, rend]
export const effects: Effects = Object.assign({}, ...HEROES.map(({ effects }) => effects))
export const spells: Spells = Object.assign({}, ...HEROES.map(({ spells }) => spells))
