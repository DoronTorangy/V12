/**
 * `@v12-engine/client/ground`: what a ground's textures made in code are made of, alone, for a worker of the page's that
 * makes them (`serveGroundTextures`) or a tool with no page. Nothing of the renderer, the HUD or the editor comes with it
 */
export type { GroundJob, GroundWorkerLike } from './groundWorks'
export { serveGroundTextures } from './groundWorks'
export type { GroundPattern, GroundRecipe, PatternDef, PatternMaker, PatternNoise, PatternParamDef, WorleyPoint } from './groundTextures'
export {
	adjustPixels,
	BLEND_DEPTH,
	definePattern,
	fileNormals,
	groundTexture,
	heightBlend,
	heightNormals,
	keptParams,
	opaque,
	patternDefs,
	patternNamed,
	patternNoise,
	PATTERNS,
	RELIEF_SCALE,
	TEXTURE_SIZE,
	withHeight
} from './groundTextures'
export type { CliffNoise, CliffStyleDef, WallPoint } from './cliffStyles'
export { CLIFF_STYLES, cliffNoise, cliffPush, cliffStyleDefs, defineCliffStyle, rockShape } from './cliffStyles'
/**
 * The ground's textures, all of them, as one: what the editor's entry hands a game's tools (`groundTextures`)
 *
 * @beta
 */
export * as groundTextures from './groundTextures'
