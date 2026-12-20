/**
 * The small words of the AI kit (design review B13): a point as plain data, as a pair for a report, as a decision
 * writes it, and the counts and articles of a decision's line. One copy, for every module and area
 */
import type { Vec2 } from '#engine/math'

/**
 * A point as plain data, for a save or a task's data: `{ x, z }` and nothing else
 *
 * @beta
 */
export const point = (at: Vec2): Vec2 => ({ x: at.x, z: at.z })

/**
 * A point as a report has it: `[x, z]`, rounded
 *
 * @beta
 */
export const pair = (at: Vec2): [number, number] => [Math.round(at.x), Math.round(at.z)]

/**
 * A point as a decision writes it: `(40, 60)`
 *
 * @beta
 */
export const where = (at: Vec2) => `(${Math.round(at.x)}, ${Math.round(at.z)})`

/**
 * Units counted as a decision writes them: `1 unit`, `3 units`
 *
 * @beta
 */
export const plural = (n: number) => (n === 1 ? '1 unit' : `${n} units`)

/**
 * A thing as a decision writes it, with its article: `a farm`, `an altar`
 *
 * @beta
 */
export const an = (thing: string) => `${/^[aeiou]/i.test(thing) ? 'an' : 'a'} ${thing}`
