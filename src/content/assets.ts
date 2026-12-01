/**
 * Runtime asset paths. All on-screen art is painted (Figma AI), listed in
 * public/assets/art/manifest.json and loaded through src/content/art.ts.
 * The Blender café/forest models are kept as editable sources in design/blender/ (not shipped):
 * the game uses one consistent painted style. See docs/ASSETS.md.
 */

/** Resolve a path under public/ relative to the deployed base URL. */
export const assetUrl = (path: string) => `${import.meta.env.BASE_URL}${path}`;

export const ASSETS = {
  artManifest: 'assets/art/manifest.json',
} as const;
