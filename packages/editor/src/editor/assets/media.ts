import type { SearchOption } from '@v12-engine/client/kit'
import type { EditorClient } from '../EditorClient'
import { soundNameOf } from './index'

/*
 * The game's files that are heard and seen, by the names a field gives them (a sound by its name, `hit` of every take
 * `sounds/hit_2.mp3`; a track by its name in `sounds/music/`; a video by its path in `videos/`): what a cinematic's
 * field of one lists, where it is played from (its address in the page), and whether the game has it. From what the
 * editor knows of the files: the map's own, the game's folder (its manifest), the shared ones, and the Assets panel's
 * listing where it has been read
 */

/**
 * What a field of a file names: a sound, a music track, a video
 *
 * @beta
 */
export type MediaKind = 'sound' | 'music' | 'video'

/**
 * What the names of the files are read from: the editor's
 *
 * @beta
 */
export type MediaHost = Pick<EditorClient, 'assets' | 'assetIndex' | 'pack'>

/** Where a file the listing has is from, as the list says it */
const PLACE = { map: 'Map', game: 'Game', project: 'Project', package: 'Shared' } as const

/**
 * The names of the files of a kind there are, each with where it is from (the map's, the game's, the shared ones), in
 * order of name
 *
 * @internal
 */
export function mediaNames(host: MediaHost, kind: MediaKind): Map<string, string> {
	const out = new Map<string, string>()
	const add = (name: string, from: string) => {
		if (name && !out.has(name)) out.set(name, from)
	}
	for (const path of Object.keys(host.pack)) {
		if (kind === 'music' && /^sounds\/music\/[^/]+\.mp3$/i.test(path)) add(path.slice('sounds/music/'.length, -'.mp3'.length), PLACE.map)
		if (kind === 'sound' && /^sounds\/[^/]+\.mp3$/i.test(path)) add(soundNameOf(path.slice('sounds/'.length)), PLACE.map)
		if (kind === 'video' && path.startsWith('videos/')) add(path.slice('videos/'.length), PLACE.map)
	}
	const own = host.assets.manifest
	if (kind === 'music') for (const track of own.music) add(track, PLACE.game)
	else if (kind === 'video') for (const path of own.videos) add(path, PLACE.game)
	else for (const name of Object.keys(own.sounds)) add(name, PLACE.game)
	// the listing of the project's files (the Assets panel's), where it has been read: the shared tracks are only there
	for (const asset of host.assetIndex.all) {
		if (asset.kind !== kind) continue
		if (kind === 'music') add(asset.path.replace(/^sounds\/music\//, '').replace(/\.[^.]+$/, ''), PLACE[asset.place])
		else if (kind === 'video') add(asset.path.replace(/^videos\//, ''), PLACE[asset.place])
		else add(soundNameOf(asset.path.replace(/^sounds\//, '')), PLACE[asset.place])
	}
	if (kind === 'sound') for (const name of host.assets.soundNames()) add(name, PLACE.package)
	return new Map([...out].sort(([a], [b]) => a.localeCompare(b)))
}

/**
 * What a field of a file lists: the files there are, then the name it has where it is none of them (said so)
 *
 * @internal
 */
export function mediaOptions(host: MediaHost, kind: MediaKind, now?: string): SearchOption[] {
	const names = mediaNames(host, kind)
	const list = [...names].map(([name, from]) => ({ value: name, label: name, detail: from }))
	return now && !names.has(now) ? [{ value: now, label: now, detail: 'Not in the files' }, ...list] : list
}

/**
 * Where a file a field names is played from: a sound's first take (`hit_1.mp3` of several, `hit.mp3` of one), a track,
 * a video. The map's own first, then the game's, then the shared ones, as the game plays them
 *
 * @internal
 */
export function mediaUrl(host: Pick<EditorClient, 'assets'>, kind: MediaKind, name: string): string {
	if (kind === 'music') return host.assets.musicUrl(name)
	if (kind === 'video') return host.assets.videoUrl(name)
	return host.assets.soundUrl(name, host.assets.soundCount(name) > 1 ? 1 : undefined)
}

/**
 * The file types a field of a kind takes from the page's file dialog: what the game reads, as it is (an MP3, an MP4 or a
 * WebM; the editor converts nothing)
 *
 * @internal
 */
export const MEDIA_FILE_TYPES: Record<MediaKind, string> = {
	sound: '.mp3,audio/mpeg',
	music: '.mp3,audio/mpeg',
	video: '.mp4,.webm,video/mp4,video/webm'
}
