/**
 * `@v12-engine/client/internal-common`: of what `@v12-engine/client/internal` gives the map editor, what draws with no
 * renderer (the clips put on another rig, a body's hit, the words over a view): each from the module it is made in, so
 * that an editor's file that imports these alone loads no module of Babylon's (`scripts/lint/lite.mjs`). **Not for
 * games**, as the internal entry.
 */
/** Clips of one skeleton put on another's bones: the editor's file of clips and a game's animation file are this one sum */
export { boundTurn, guessBones, retargetRig, type RigChannel, type RigNode } from '#client/client/retargetRig'
/** What is under the pointer in the editor's scene: a body's hit by the client's own shapes of units */
export { bodyHit } from '#client/client/game/bodies'
/** Words over the editor's scene (what a brush did, the Floats panel's preview): a game's are `kit.floats` */
export { FloatingText } from '#client/client/game/floatingText'
