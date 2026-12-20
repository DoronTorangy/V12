import type { Navigation } from '@v12-engine/engine'

/**
 * A navigation as the navmesh is drawn from (`DebugViewHost.nav`): a world's, or what a tool cut for the map it shows
 *
 * @beta
 */
export type NavSource = Pick<Navigation, 'version' | 'debugGeometry'>
