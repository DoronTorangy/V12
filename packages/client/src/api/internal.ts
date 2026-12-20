/**
 * `@v12-engine/client/internal`: the few parts of the client's own scene the map editor (`@v12-engine/editor`) draws its
 * previews and picks with, which a game has no use for: each is the client's machinery, not a way to use it.
 *
 * **Not for games.** No promise is made of anything here: it may change or go in any release, without a word in the
 * changelog. Everything else the editor uses is on the client's public entries (C3); what it needs next is made public
 * there when a game could want it too, and added here, with why, only when no game could. The editor never reaches
 * into the client's `src` (OA3)
 */
/** Clips of one skeleton put on another's bones: the editor's file of clips and a game's animation file are this one sum */
export { boundTurn, guessBones, retargetRig, type RigChannel, type RigNode } from '#client/client/retargetRig'
/** What is under the pointer in the editor's scene: a body's hit by the client's own shapes of units */
export { bodyHit } from '#client/client/game/bodies'
/** Words over the editor's scene (what a brush did, the Floats panel's preview): a game's are `kit.floats` */
export { FloatingText } from '#client/client/game/floatingText'
/** Where a plate is drawn, in the Unit HUD panel's preview: a game's plates are placed by the client */
export type { ProjectTo } from '#client/client/game/unitHud'
/** How the client fits an attack's clip to its swing (`Animator`): the editor's Attack tab draws it */
export { fitAboutHit } from '#client/client/Animator'
