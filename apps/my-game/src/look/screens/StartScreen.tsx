import type { MenuProps } from '@v12-engine/client/app'
import { For, Show } from 'solid-js'
import { Button } from '../ui'
import { Room } from './Briefing'

/*
 * The start screen (`book-two.md` §7b, T51): the game's name on a brass plate in the display face, the buttons in a
 * column at the right as framed buttons, and the living scene behind them (`src/menu/menu.ts`, the menu's `behind`).
 * The client's start screen's buttons and where they go, in the look
 */
export function StartScreen(props: MenuProps) {
	return (
		<Room transparent>
			<div class='pointer-events-none absolute inset-0 grid grid-cols-[1fr_auto] items-center gap-8 px-[6vw]' data-start-screen>
				<div class='grid justify-items-start gap-4 self-start pt-[9vh]'>
					<div class='wd-frame-stone px-6 py-3 shadow-[0_18px_50px_#000]'>
						<h1 class='wd-display m-0 bg-[linear-gradient(180deg,#fff2c8_0%,#e8c46a_45%,#a8792a_100%)] bg-clip-text text-[clamp(34px,5vw,68px)] leading-none font-bold tracking-[0.04em] text-transparent [text-shadow:none]'>
							{props.scene.title}
						</h1>
					</div>
					<Show when={props.scene.description}>
						<p class='m-0 max-w-[46ch] text-[17px] leading-snug text-[#ecdcb6] italic [text-shadow:0_2px_6px_#000]'>{props.scene.description}</p>
					</Show>
				</div>
				<nav class='pointer-events-auto grid w-[300px] gap-3' data-start-buttons>
					<For each={props.scene.buttons}>
						{(item) => (
							<Button framed size='lg' class='w-full' onClick={() => (item.run ? item.run(props.goTo) : props.goTo(item.scene, item.args))}>
								{item.label}
							</Button>
						)}
					</For>
				</nav>
			</div>
		</Room>
	)
}
