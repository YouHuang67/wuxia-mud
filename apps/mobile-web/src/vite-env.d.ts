/// <reference types="vite/client" />
declare const __APP_VERSION__: string;

declare module 'virtual:wuxia-world-url' {
  import type { ContentBundle, ContentRegistry } from '@wuxia/content-schema';
  export const WORLD_BUNDLE_URL: string;
  export function createContentRegistry(bundle: ContentBundle): ContentRegistry;
}
