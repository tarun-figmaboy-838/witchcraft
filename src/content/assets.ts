/**
 * Runtime asset paths. All on-screen art is painted (Figma AI), listed in
 * public/assets/art/manifest.json and loaded through src/content/art.ts.
 * The Blender café/forest models are kept as editable sources in design/blender/ (not shipped):
 * the game uses one consistent painted style. See docs/ASSETS.md.
 */

/** Resolve a path under public/ relative to the deployed base URL. */
export const assetUrl = (path: string) => `${import.meta.env.BASE_URL}${path}`;

/**
 * A CSS `url(...)` for a public asset, as an ABSOLUTE address. Needed for CSS custom properties:
 * a relative url() in a variable is resolved against the stylesheet that uses it
 * (/assets/index-….css in the production build), which would give /assets/assets/… (404).
 */
export const cssAssetUrl = (path: string) => `url("${new URL(assetUrl(path), document.baseURI).href}")`;

export const ASSETS = {
  artManifest: 'assets/art/manifest.json',
} as const;
