import { splitProps, type JSX } from 'solid-js'
import { cn } from '@v12-engine/client/kit'

/*
 * A frame (`book-two.md` §7b): any element in one of the look's frames (`warden.css`), its picture stretched to fit it
 * by nine slices, the corners kept. What the look's components stand on
 */

/** The look's frames */
export type FrameKind = 'panel' | 'stone' | 'parchment' | 'button' | 'button-framed' | 'input' | 'tab' | 'progress'

/** The class of a frame */
export const frameClass = (kind: FrameKind) => `wd-frame-${kind}`

/** A box in a frame of the look's */
export function Frame(props: JSX.HTMLAttributes<HTMLDivElement> & { kind: FrameKind }) {
	const [own, rest] = splitProps(props, ['kind', 'class'])
	return <div data-frame={own.kind} {...rest} class={cn(frameClass(own.kind), own.class)} />
}
