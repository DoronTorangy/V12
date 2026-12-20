/**
 * Whether a page's error event is the browser's word that a resize observer's notifications were put off to the next
 * frame ("ResizeObserver loop completed with undelivered notifications"): no error of anyone's, nothing thrown, and the
 * spec calls it benign. The page's error logs (the editor's, a game's mount) leave it out
 *
 * @beta
 */
export const resizeLoop = (event: { message?: string; error?: unknown }): boolean =>
	!event.error && typeof event.message === 'string' && event.message.startsWith('ResizeObserver loop')
