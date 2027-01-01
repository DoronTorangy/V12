/** The heroes that can be played, by the place in a side they are made for (`design/red-centuries/heroes.md`) */
import { bottom } from './bottom'
import { jungle } from './jungle'
import { middle } from './middle'
import type { HeroPart } from './part'
import { support } from './support'
import { top } from './top'

/** In the order of a side's seats */
export const PLACES = { top, jungle, middle, bottom, support }
export type Place = keyof typeof PLACES
export const HEROES: readonly HeroPart[] = Object.values(PLACES).flat()
export const HERO_IDS = HEROES.map(({ unit }) => unit.id)
export const isHeroId = (id: string | undefined): id is string => !!id && HERO_IDS.includes(id)
