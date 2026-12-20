
/*
 * Systems of particles put away rather than thrown away (effects plan A2): making one of Babylon's systems allocates
 * its buffers and, the first time, compiles its shaders; a battle starts and ends hundreds a minute. One pool a scene,
 * for every effect and every look of the client's (`Sparks`), by what a system cannot change once made: on the CPU or
 * the graphics card, how many it holds, whether it plays a flipbook.
 */

/**
 * The most put away of each kind: past it, what is let go of is thrown away
 *
 * @internal
 */
export const POOLED = 64

/**
 * How many a system holds, rounded up so that a system serves defs of about its size: a power of two, 16 at least
 *
 * @internal
 */
export const pooledCapacity = (capacity: number): number => Math.max(16, 2 ** Math.ceil(Math.log2(Math.max(1, capacity))))
