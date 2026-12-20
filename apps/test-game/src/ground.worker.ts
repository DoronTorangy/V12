/**
 * The page's worker that makes the ground's textures (the client's patterns: grass, gravel, cobbles…), so the page
 * goes on while they are made. Given to the app in `main.ts` (`groundWorker`)
 */
// the client's ground alone: nothing of the renderer or the HUD is loaded into the worker
import { serveGroundTextures } from '@v12-engine/client/ground'

serveGroundTextures()
