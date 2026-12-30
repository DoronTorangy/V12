/**
 * The page's worker that builds the navigations of its worlds, so the page goes on while a large map is made. Given to the
 * app in `main.ts` (`navigationWorker`)
 */
import { serveNavigationBuilds } from '@v12-engine/engine'

serveNavigationBuilds()
