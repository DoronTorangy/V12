/*
 * Maps (`map/`): what a map is (`types`), what it looks like (`look`), its file (`file`), the terrain made of it
 * (`terrain`), resized (`resize`), and its heights as pictures (`images`). One module for whoever imports maps
 */
export * from './map/types'
export * from './map/look'
export * from './map/terrain'
export { PROFILE_SMOOTH, profileReach } from './map/pathProfile'
export * from './map/resize'
export * from './map/images'
export * from './map/file'
