import type Phaser from 'phaser';
import {
  ASSET_KEYS,
  ASSET_MANIFEST,
  type AssetKey,
  type AssetManifestEntry,
} from './assetRegistry';

export interface AssetLoadReport {
  queuedKeys: string[];
  failedKeys: string[];
}

function isSafeRelativeAssetPath(path: string): boolean {
  // Only allow controlled local relative paths under / (no external URLs or protocol schemes).
  return path.startsWith('/') && !path.startsWith('//') && !path.includes('..');
}

export function queueManifestAssets(
  scene: Phaser.Scene,
  manifest: readonly AssetManifestEntry[] = ASSET_MANIFEST,
): AssetLoadReport {
  const report: AssetLoadReport = {
    queuedKeys: [],
    failedKeys: [],
  };

  for (const entry of manifest) {
    if (!isSafeRelativeAssetPath(entry.path)) {
      report.failedKeys.push(entry.key);
      continue;
    }

    if (scene.textures?.exists(entry.key)) {
      continue;
    }

    if (entry.kind === 'spritesheet') {
      scene.load.spritesheet(entry.key, entry.path, {
        frameWidth: entry.frameWidth,
        frameHeight: entry.frameHeight,
      });
    } else {
      scene.load.image(entry.key, entry.path);
    }

    report.queuedKeys.push(entry.key);
  }

  scene.load?.on('loaderror', (file: { key?: string } | undefined) => {
    const key = typeof file?.key === 'string' ? file.key : 'unknown';
    if (!report.failedKeys.includes(key)) {
      report.failedKeys.push(key);
    }
  });

  return report;
}

export function resolveTextureKey(
  scene: Pick<Phaser.Scene, 'textures'>,
  preferredKey: string,
  fallbackKey: AssetKey = ASSET_KEYS.OBJECT_FALLBACK,
): string {
  if (scene.textures?.exists(preferredKey)) {
    return preferredKey;
  }
  if (scene.textures?.exists(fallbackKey)) {
    return fallbackKey;
  }
  return preferredKey;
}
