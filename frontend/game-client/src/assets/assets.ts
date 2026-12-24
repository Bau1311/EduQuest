export const ASSET_KEYS = {
  // Asset keys will be registered here as sprites and tilemaps are added in Phase 5.
} as const;

export interface AssetManifestEntry {
  key: string;
  path: string;
}

export const ASSET_MANIFEST: readonly AssetManifestEntry[] = [];
