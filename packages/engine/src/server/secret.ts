import { createHash, timingSafeEqual } from 'node:crypto'

/** A secret as bytes of one length, whatever its own: what is compared takes as long whatever it is */
const digest = (text: string) => createHash('sha256').update(text).digest()

/**
 * Whether what was brought is the secret (an admin's key, a key to watch, to the numbers), compared in a time that
 * says nothing of how much of it is right (RV37)
 */
export const sameSecret = (brought: string, secret: string): boolean => timingSafeEqual(digest(brought), digest(secret))
