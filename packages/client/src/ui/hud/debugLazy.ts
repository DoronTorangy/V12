import { type Component, lazy } from 'solid-js'
import type * as Debug from '#client/ui/debug/index.tsx'

/**
 * A component of the debug tools (`@v12-engine/client/debug`), fetched the first time it is drawn: the HUD's chunk
 * carries none of them (design review U14)
 */
export function debugLazy<K extends 'DebugPanel' | 'StatsWindow'>(name: K): (typeof Debug)[K] {
	return lazy(() => import('#client/ui/debug/index.tsx').then((module) => ({ default: module[name] as Component<any> }))) as (typeof Debug)[K]
}
