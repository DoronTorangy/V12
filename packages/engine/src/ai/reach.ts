/**
 * The distances and times the AI kit measures by (design review B13), each named once with why it is what it is
 */

/**
 * The side of a cell of the view's grid, in units of the map: a few units, so that "near" looks at a few cells. The
 * threat map and the knowledge share it
 *
 * @internal
 */
export const CELL = 8

/**
 * How far from its centre a building is still of a base: the view's own and the knowledge's of an enemy
 *
 * @internal
 */
export const BASE_REACH = 24

/**
 * How far from a mine a hall is that mine's: the economy's deposits, the hall built by a mine, the way kept clear
 * between them
 *
 * @internal
 */
export const HALL_REACH = 16

/**
 * How near the middle of a squad a fight is: what is this near is in it (the squads' and the micro's measure)
 *
 * @internal
 */
export const FIGHT_REACH = 14

/**
 * How near one of its units a foe is for it to be in a fight: a squad that may turn back, a unit in the fight, a
 * worker a raid is on
 *
 * @internal
 */
export const ENGAGED = 8

/**
 * How near one of theirs a lanes hero is in a fight (a hero with nothing this near walks on): a lane is wider than a
 * squad's reach
 *
 * @internal
 */
export const LANE_ENGAGED = 9

/**
 * Seconds before an order that was lost is sent again: what keeps a stuck unit from being told every think
 *
 * @internal
 */
export const RESEND = 3
