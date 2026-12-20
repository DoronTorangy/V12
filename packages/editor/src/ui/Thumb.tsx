import { createSignal, onCleanup, onMount, Show } from 'solid-js'
import type { ModelDef } from '@v12-engine/client'
import type { PanelClient } from '#editor/editor/panels'
import { cn } from '@v12-engine/client/kit'
import { Icon } from './icons'

/**
 * The picture of something to put down: its icon, or its model drawn once it is in view (the list shows at once, the
 * pictures come as they are made), or a glyph until then (initials said nothing: C, GR, TD). `size` is how wide it is, for the glyph's size
 *
 * @beta
 */
export function Thumb(props: {
	client: PanelClient
	name: string
	icon?: string
	model?: ModelDef
	/** An icon of the editor's for what has no picture yet, by name: what it is (a sound). A model by default */
	glyph?: string
	size: number
	class?: string
}) {
	const [picture, setPicture] = createSignal<string | undefined>(props.icon)
	let element!: HTMLDivElement
	onMount(() => {
		if (picture() || !props.model) return
		const model = props.model
		// asked for while in view: out of view (scrolled past) or gone before it came, not drawn for nobody
		let asked = false
		let done = false
		const seen = new IntersectionObserver((entries) => {
			const shown = entries.some((entry) => entry.isIntersecting)
			if (shown && !asked) {
				asked = true
				void props.client.pictures.picture(model).then((url) => {
					if (!url || !asked) return
					done = true
					seen.disconnect()
					setPicture(url)
				})
			} else if (!shown && asked && !done) {
				asked = false
				props.client.pictures.forget(model)
			}
		})
		seen.observe(element)
		// its file saved on disk: drawn again from it, the old picture shown until the new one is there
		const stop = props.client.pictures.onChanged((src) => {
			if (src !== model.src || !done) return
			void props.client.pictures.picture(model).then((url) => url && setPicture(url))
		})
		onCleanup(() => {
			stop()
			seen.disconnect()
			if (asked && !done) props.client.pictures.forget(model)
		})
	})
	return (
		<div ref={element} class={cn('overflow-hidden rounded-panel bg-panel-deep', props.class)} aria-hidden='true'>
			<Show
				when={picture()}
				fallback={
					<span
						class='grid size-full place-content-center text-muted-foreground'
					>
						<Icon name={props.glyph ?? 'model'} size={Math.max(props.size / 3, 14)} />
					</span>
				}
			>
				{(url) => <img src={url()} alt='' class='size-full object-contain' loading='lazy' decoding='async' draggable={false} />}
			</Show>
		</div>
	)
}
