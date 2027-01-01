/** The heroes made for the jungle place */
import { ashka } from './ashka'
import { bram } from './bram'
import { ghesh } from './ghesh'
import type { HeroPart } from './part'
import { rend } from './rend'
import { vesh } from './vesh'

export const jungle: readonly HeroPart[] = [bram, ashka, vesh, ghesh, rend]
