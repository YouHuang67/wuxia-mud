import rawAnpingDemoBundle from '../dist/anping-demo.bundle.json';
import { createContentRegistry } from './registry.js';
import { assertValidContentBundle } from './schemas.js';
import type { ContentBundle, ContentRegistry } from './types.js';

export const anpingDemoBundle: ContentBundle = assertValidContentBundle(rawAnpingDemoBundle);

let cachedAnpingDemoRegistry: ContentRegistry | null = null;

export function loadAnpingDemoRegistry(): ContentRegistry {
  if (!cachedAnpingDemoRegistry) {
    cachedAnpingDemoRegistry = createContentRegistry(anpingDemoBundle);
  }
  return cachedAnpingDemoRegistry;
}
