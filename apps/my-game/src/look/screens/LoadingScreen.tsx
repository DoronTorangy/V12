import type { LoadingProps } from '@v12-engine/client'
import { Show } from 'solid-js'
import campaignFile from '../../campaign.json'
import { Progress, Scroll } from '../ui'

/*
 * The loading screen (`book-two.md` D19, §7b, T50), in the shape the classic campaigns had: the mission's picture in a
 * wide frame of stone and brass, and over its lower part a scroll of parchment with the chapter's line, the mission's
 * title, a paragraph of its briefing in the Ledger's voice, and a brass bar of how far the files are. One component for
 * every mission (`campaign.ts`), and for Free play and the editor's Play here with the map's own words. The picture is a
 * placeholder drawn larger (`scripts/pictures.mjs`, `public/images/loading/`) until painted art comes (`assets.md` §10)
 */

/** What a loading screen says: the line over the title, the title, its words, and its picture */
export interface LoadingWords {
	chapter?: string
	title: string
	words?: string
	picture?: string
}

/** The numbers of a book's missions, said as the chapter line says them */
const ORDINAL = ['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten']
/** The books, by their chapter's id in the file */
const BOOKS: Record<string, string> = { b1: 'Book I — The Landing', b2: 'Book II — The Small Wars' }

/** A file of the game's under `public/`, where the page is served from */
const fileOf = (path: string) => `${import.meta.env?.BASE_URL ?? '/'}${path}`

/** What a mission's loading screen says, from the campaign's file: its chapter, its name, its briefing, its picture */
export function missionWords(id: string): LoadingWords {
	const mission = campaignFile.missions.find((each) => each.id === id)
	const chapter = campaignFile.chapters.find((each) => each.missions.includes(id))
	const at = chapter ? chapter.missions.indexOf(id) : -1
	const briefing = mission?.briefing && 'text' in mission.briefing ? mission.briefing.text : mission?.description
	return {
		...(chapter && { chapter: `${BOOKS[chapter.id] ?? chapter.name} · Chapter ${ORDINAL[at] ?? at + 1}` }),
		title: mission?.name ?? id,
		...(briefing && { words: briefing }),
		picture: `images/loading/${id}.svg`
	}
}

/** The loading screen: the picture in its frame, the scroll over it */
export function LoadingScreen(props: LoadingProps & { said: LoadingWords }) {
	const share = () => {
		const { done, total } = props.progress()
		return total > 0 ? done / total : 0
	}
	return (
		<div
			class='wd absolute inset-0 grid place-items-center bg-[radial-gradient(ellipse_at_50%_40%,#1a1612_0%,#050506_75%)]'
			data-look='warden'
			data-loading-screen
		>
			<div class='wd-frame-button-framed relative aspect-[16/9] w-[min(1240px,94vw,calc(94vh*16/9))] shadow-[0_20px_60px_#000]'>
				<Show when={props.said.picture} fallback={<div class='absolute inset-0 bg-[#1a1d22]' />}>
					<img class='absolute inset-0 size-full object-cover' src={fileOf(props.said.picture!)} alt='' />
				</Show>
				<div class='absolute inset-x-[7%] bottom-[5%]'>
					<Scroll>
						<div class='grid gap-1.5 px-3 py-1'>
							<Show when={props.said.chapter}>
								<div class='wd-display text-[13px] tracking-[0.28em] text-[#6a4618] uppercase'>{props.said.chapter}</div>
							</Show>
							<div class='wd-display text-[34px] leading-tight text-[#2e2213]'>{props.said.title}</div>
							<Show when={props.said.words}>
								<p class='m-0 max-w-[70ch] text-[16px] leading-snug text-[#3a2a18] italic'>{props.said.words}</p>
							</Show>
							<Progress class='mt-2' value={share()} label='Loading' />
						</div>
					</Scroll>
				</div>
			</div>
		</div>
	)
}

/** A mission's loading screen, as its definition takes it (`MissionDef.loading`) */
export const missionLoading = (id: string) => ({ component: (props: LoadingProps) => <LoadingScreen {...props} said={missionWords(id)} /> })

/**
 * Free play's and the editor's Play here's loading screen: the mission of the map's words and picture where the map is
 * a mission's, the map's own name and words where it is not (one made in the editor)
 */
export function mapLoading(map: { name?: string; description?: string; loading?: string } | undefined, missionId?: string) {
	const said: LoadingWords = missionId
		? { ...missionWords(missionId), chapter: 'Free play' }
		: {
				chapter: 'Free play',
				title: map?.name ?? 'The Lowmarch',
				...((map?.loading ?? map?.description) && { words: map?.loading ?? map?.description })
			}
	return { component: (props: LoadingProps) => <LoadingScreen {...props} said={said} /> }
}
