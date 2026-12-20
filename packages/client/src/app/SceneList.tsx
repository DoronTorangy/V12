import { For, onMount, Show } from 'solid-js'
import { Button, ScrollArea, Text } from '#client/ui/kit/index'
import { menuEntry, menuTitle } from '#client/ui/kit/classes'
import { isLazyScene, sceneLoaded } from './lazy'
import type { Scenes } from './scenes'
import type { GoTo } from './types'

/** The list of scenes an app with no start screen opens on: a line for each, going there */
export default function SceneList(props: { scenes: Scenes; title: string; goTo: GoTo; opened: () => void }) {
	onMount(props.opened)
	// a scene fetched as it opens (`LazyScene`) starts coming as the pointer is over its line, or the keys are on it
	const fetchAhead = (id: string) => {
		const scene = props.scenes.find(id)
		if (scene && isLazyScene(scene)) sceneLoaded(scene).catch(() => undefined)
	}
	// more scenes than fit on a screen: the list scrolls, and stays in the middle while it is short
	return (
		<ScrollArea class='h-full bg-panel-deep'>
			<main class='grid min-h-full place-content-center justify-items-center gap-8 py-10'>
				<h1 class={menuTitle}>{props.title}</h1>
				<div class='grid w-96 gap-3'>
					<For each={props.scenes.entries()}>
						{(entry) => (
							<Button
								variant='bare'
								class={menuEntry}
								onPointerEnter={() => fetchAhead(entry.scene.id)}
								onFocus={() => fetchAhead(entry.scene.id)}
								onClick={() => props.goTo(entry.scene, entry.args)}
							>
								<span class='font-display text-[20px] leading-[normal]'>{entry.label}</span>
								<Show when={entry.description}>{(description) => <Text kind='note'>{description()}</Text>}</Show>
							</Button>
						)}
					</For>
				</div>
			</main>
		</ScrollArea>
	)
}
