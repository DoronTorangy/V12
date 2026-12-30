/** A picture of everything the player can press or suffer: the folk's own (`folk/view`), and what only this game has */
import type { IconSet } from '@v12-engine/client'
import { iconOf, icons as theirs } from 'folk/view'
import { witheredBuff } from '../game/lib/index'

export const icons: IconSet = { ...theirs, buffs: { ...theirs.buffs, [witheredBuff.id]: iconOf('buffs', 'withered') } }
