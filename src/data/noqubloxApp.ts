// The game's own page can go on the Home Screen as an app of its own, "Noqublox", which opens with no browser bars.
// On an iPhone that is the only way to have the whole screen: Apple lets a website's videos hide the bars, but not a game.
// These tags in the page's head make it so. They are put there by the build (vite.config.ts, for the page's own file)
// and by the app (App.tsx, when someone comes to it from another page). Plain data, no React.

/** [the tag to find, its attribute, the value on the game's page]. Values starting "./" are under the site's base path. */
export const NOQUBLOX_HEAD: readonly { find: string; tag: 'link' | 'meta'; key: [string, string]; attr: 'href' | 'content'; value: string }[] = [
  { find: 'link[rel="manifest"]', tag: 'link', key: ['rel', 'manifest'], attr: 'href', value: './noqublox.webmanifest' },
  { find: 'link[rel="apple-touch-icon"]', tag: 'link', key: ['rel', 'apple-touch-icon'], attr: 'href', value: './noqublox-180.png' },
  // out to the edges of the screen, round the camera too (the game keeps its buttons clear of it)
  { find: 'meta[name="viewport"]', tag: 'meta', key: ['name', 'viewport'], attr: 'content', value: 'width=device-width, initial-scale=1.0, viewport-fit=cover' },
  { find: 'meta[name="apple-mobile-web-app-title"]', tag: 'meta', key: ['name', 'apple-mobile-web-app-title'], attr: 'content', value: 'Noqublox' },
  { find: 'meta[name="apple-mobile-web-app-capable"]', tag: 'meta', key: ['name', 'apple-mobile-web-app-capable'], attr: 'content', value: 'yes' },
  { find: 'meta[name="apple-mobile-web-app-status-bar-style"]', tag: 'meta', key: ['name', 'apple-mobile-web-app-status-bar-style'], attr: 'content', value: 'black-translucent' },
];
