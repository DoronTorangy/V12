/**
 * The one way a page fetches what shows a game (its element, loading screen and HUD: `mountGame.tsx`), the first
 * time one is shown (U2): `launch`, and an app's game scenes. A list of scenes, a menu or a page that has not shown a
 * game yet carries none of it (OF2)
 */
export const loadGame = () => import('./mountGame.tsx')
