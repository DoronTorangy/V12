/** What the mode's ground is painted with: the war's own country, of the campaign's tiles */
import { tiles as all } from '../game/tiles'

const USED = ['stubble', 'plough', 'poorGrass', 'wetFlags', 'mudWay', 'fenMud', 'wetPlanks']
export const tiles = all.filter(({ id }) => USED.includes(id))
