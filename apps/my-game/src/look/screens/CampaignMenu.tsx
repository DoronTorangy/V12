import type { CampaignMenuProps } from '@v12-engine/client/app'
import { createSignal, For, onMount, Show } from 'solid-js'
import { CHAPTER_SHOT, cueShot } from '../../menu/menu'
import { Button, Radio, Scroll } from '../ui'
import { Room } from './Briefing'

/*
 * The campaign's menu (`book-two.md` §7b, T51), in the shape of the classic campaign screen: the living scene fills the
 * screen (`src/menu/menu.ts`); at the left a panel of leather and stone with the campaign's name, its books as tabs
 * (hovering one cuts the scene to its shot), the book's missions as framed rows (picture, name, a seal and the best
 * time for one won; one not open yet dimmed), the difficulty as three radios, and Play, Load and Back as big framed
 * buttons; the mission the pointer is on says what it is on a scroll of parchment. The client's controller underneath
 * (`CampaignMenuProps.campaign`): what is open, what was won, the saves, all its
 */

/** The difficulties' names as the menu says them */
const DIFFICULTY: Record<string, string> = { kinsman: 'Kinsman', warden: 'Warden', ledger: 'Ledger' }
/** Seconds as a best time: 12:05 */
const time = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`

export function CampaignMenu(props: CampaignMenuProps) {
	const { campaign } = props
	const at = () => campaign.next()
	const chapterOf = (mission: string) => campaign.chapters.find((chapter) => chapter.missions.includes(mission))
	const [book, setBook] = createSignal(chapterOf(at().id)?.id ?? campaign.chapters[0]?.id)
	const [picked, setPicked] = createSignal(at().id)
	const [hovered, setHovered] = createSignal<string>()
	const [loading, setLoading] = createSignal(false)
	const missionOf = (id: string) => campaign.missions.find((mission) => mission.id === id)
	const shown = () => missionOf(hovered() ?? picked()) ?? at()
	const chapter = () => campaign.chapters.find((each) => each.id === book())
	const pictureOf = (path?: string) => (path ? (props.picture?.(path) ?? path) : undefined)
	onMount(() => void campaign.saves.refresh())

	return (
		<Room transparent>
			<div class='pointer-events-none absolute inset-0 grid grid-cols-[minmax(380px,460px)_1fr] gap-[3vw] p-[3vh_3vw]' data-campaign-menu>
				<section class='wd-frame-panel pointer-events-auto grid min-h-0 grid-rows-[auto_auto_1fr_auto_auto] gap-3 px-1 py-1 shadow-[0_20px_60px_#000]'>
					<header class='grid gap-0.5'>
						<h1 class='wd-display m-0 text-[30px] leading-none font-bold text-[#ffc46a]'>{props.title ?? campaign.name}</h1>
						<Show when={props.subtitle}>
							<div class='text-[14px] tracking-[0.2em] text-[#b2a387] uppercase'>{props.subtitle}</div>
						</Show>
					</header>
					<nav class='flex gap-1' role='tablist'>
						<For each={campaign.chapters}>
							{(each) => (
								<button
									type='button'
									role='tab'
									aria-selected={book() === each.id}
									class='wd-frame-tab wd-display flex-1 cursor-[inherit] bg-transparent px-2 pt-1.5 pb-1 text-[14px] text-[#ecdcb6]'
									onClick={() => setBook(each.id)}
									onPointerEnter={() => CHAPTER_SHOT[each.id] && cueShot(CHAPTER_SHOT[each.id])}
								>
									{each.name}
								</button>
							)}
						</For>
					</nav>
					<ol class='scroll-thin m-0 grid min-h-0 list-none content-start gap-1.5 overflow-y-auto p-0 pe-1' data-missions>
						<For each={chapter()?.missions ?? []}>
							{(id) => {
								const mission = () => missionOf(id)!
								const won = () => campaign.won(id)
								const open = () => campaign.reached(id)
								return (
									<li>
										<button
											type='button'
											class={`wd-frame-stone grid w-full cursor-[inherit] grid-cols-[64px_1fr_auto] items-center gap-3 bg-transparent px-1.5 py-1 text-start ${picked() === id ? 'brightness-125' : ''} ${open() ? '' : 'opacity-45 grayscale'}`}
											disabled={!open()}
											aria-current={picked() === id ? 'true' : undefined}
											data-mission={id}
											onClick={() => setPicked(id)}
											onDblClick={() => open() && campaign.play(id)}
											onPointerEnter={() => setHovered(id)}
											onPointerLeave={() => setHovered(undefined)}
										>
											<img class='h-9 w-16 object-cover shadow-[0_0_0_2px_#7a5a22]' src={pictureOf(mission().picture)} alt='' />
											<span class='wd-display truncate text-[16px] text-[#ecdcb6]'>{mission().name}</span>
											<span class='flex items-center gap-1.5 text-[12px] text-[#b2a387]'>
												<Show when={won()}>
													{(done) => (
														<>
															<img class='size-5' src='/images/ui/seal.svg' alt='won' />
															<span class='wd-numbers'>{time(done().best)}</span>
														</>
													)}
												</Show>
											</span>
										</button>
									</li>
								)
							}}
						</For>
					</ol>
					<Show when={campaign.difficulties.length > 1}>
						<Radio
							label='Difficulty'
							class='justify-between px-1'
							options={campaign.difficulties.map((id) => ({ id, label: DIFFICULTY[id] ?? id }))}
							value={campaign.difficulty()}
							onValue={(id) => campaign.setDifficulty(id)}
						/>
					</Show>
					<div class='grid grid-cols-[1fr_auto_auto] gap-2'>
						<Button framed size='lg' disabled={!campaign.reached(picked())} onClick={() => campaign.play(picked())}>
							Play
						</Button>
						<Button framed size='lg' onClick={() => setLoading(!loading())}>
							Load
						</Button>
						<Button framed size='lg' onClick={() => campaign.leave()}>
							Back
						</Button>
					</div>
				</section>
				<div class='pointer-events-none grid content-end justify-items-end'>
					<Show
						when={loading()}
						fallback={
							<Scroll class='w-[min(520px,42vw)]'>
								<div class='grid gap-1 px-2' data-mission-words>
									<div class='wd-display text-[22px] leading-tight font-bold'>{shown().name}</div>
									<Show when={shown().description}>
										<p class='m-0 text-[15px] leading-snug italic'>{shown().description}</p>
									</Show>
								</div>
							</Scroll>
						}
					>
						<Scroll class='pointer-events-auto w-[min(520px,42vw)]'>
							<div class='grid max-h-[40vh] gap-1.5 overflow-y-auto px-2' data-saves>
								<div class='wd-display text-[20px]'>Saved games</div>
								<Show when={campaign.saves.list().length} fallback={<p class='m-0 italic'>Nothing saved yet.</p>}>
									<For each={campaign.saves.list()}>
										{(saved) => (
											<Button size='sm' disabled={!!campaign.saves.problem(saved)} onClick={() => void campaign.saves.load(saved.id)}>
												{saved.name}
											</Button>
										)}
									</For>
								</Show>
							</div>
						</Scroll>
					</Show>
				</div>
			</div>
		</Room>
	)
}
