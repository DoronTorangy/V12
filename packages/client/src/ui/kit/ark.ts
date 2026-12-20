import { type Component, createComponent, mergeProps } from 'solid-js'
import { cn } from './cn'

/*
 * Ark UI under the kit: the kit's parts that open, float, slide and pick are Ark's (`@ark-ui/solid`), which brings how
 * they behave, the keyboard and what a screen reader is told, and no look. The look is the theme's, given here as
 * classes and nothing else: `class`, and Ark's own attributes (`data-state`, `data-highlighted`, `data-disabled`) for
 * what changes. What the kit promises is its own (design review U8): each field's props are the kit's, with Ark's
 * rest in one `ark` escape, and each set of parts names the parts it has. Ark's itself, which a game can use straight
 * as well, is `@ark-ui/solid`'s to promise.
 */

/**
 * A part of Ark's with the kit's look: the same component, taking everything it takes, with the look's classes before
 * whatever `class` it is given
 *
 * @beta
 */
export function styled<P extends { class?: string }>(Part: Component<P>, look: string | (() => string)): Component<P> {
	return (props) =>
		createComponent(
			Part,
			mergeProps(props, {
				get class() {
					return cn(typeof look === 'string' ? look : look(), props.class)
				}
			}) as P
		)
}
