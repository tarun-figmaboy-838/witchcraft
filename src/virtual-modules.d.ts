/** Content hashes of the files in public/assets (see assetHashes() in vite.config.ts). */
declare module 'virtual:asset-hashes' {
  const hashes: Readonly<Record<string, string>>;
  export default hashes;
}
