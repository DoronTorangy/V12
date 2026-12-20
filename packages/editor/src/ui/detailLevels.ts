import type { DetailLevel } from '@v12-engine/client'

/** What a level of detail draws, in a few words: `Full`, `40% of it`, `pine.lod1.glb`, `A picture`, `Nothing` */
export function levelDraws(level: DetailLevel | undefined, index: number): string {
	if (!level || index === 0) return 'Full'
	if (level.draw === 'none') return 'Nothing'
	if (level.draw === 'impostor') return 'A picture'
	if (level.draw === 'baked') return 'A copy of the crowd'
	if (level.draw) return level.draw.src
	if (level.model !== undefined) return level.model
	if (level.ratio !== undefined) return `${Math.round(level.ratio * 100)}% of it`
	return 'Full'
}

/** When a level of detail is drawn, in a few words: `from 40 cells`, `under 30 px`, `in north`, `in code` */
export function levelWhen(level: DetailLevel | undefined, index: number): string {
	if (!level || index === 0) return 'up close'
	const when = [
		level.from !== undefined && `from ${level.from} cells`,
		level.under !== undefined && `under ${level.under} px`,
		level.region !== undefined && (level.region.startsWith('!') ? `out of ${level.region.slice(1)}` : `in ${level.region}`),
		level.when && 'in code'
	].filter(Boolean)
	return when.length ? when.join(', or ') : 'never by itself'
}
