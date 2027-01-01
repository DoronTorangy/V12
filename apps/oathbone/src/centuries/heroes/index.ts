/** The heroes that can be played, by the unit type they are (`design/red-centuries/heroes.md`) */
import { ilka } from './ilka'
import { orsen } from './orsen'
import type { HeroPart } from './part'
import { sylie } from './sylie'
import { torrun } from './torrun'

export const HEROES: readonly HeroPart[] = [orsen, ilka, torrun, sylie]
export const HERO_IDS = HEROES.map(({ unit }) => unit.id)
export const isHeroId = (id: string | undefined): id is string => !!id && HERO_IDS.includes(id)
