import type { ContentBundle, ContentRegistry } from '@wuxia/content-schema';
import { createContentRegistry, WORLD_BUNDLE_URL } from 'virtual:wuxia-world-url';

/**
 * Loads the externalized `wuxia-world.<hash12>.json` bundle without pulling Zod into the client bundle.
 * Aligns explicitly with `<link rel="preload" as="fetch" crossorigin="anonymous">` (`cors` + `same-origin`,
 * matching WHATWG Fetch / Chromium preload cache rules with 0 duplicate fetch & 0 preload warning).
 */
export async function loadWorldRegistry(
  fetchImpl: typeof fetch = fetch,
  url: string = WORLD_BUNDLE_URL,
): Promise<ContentRegistry> {
  const res = await fetchImpl(url, { mode: 'cors', credentials: 'same-origin' });
  if (!res.ok) {
    throw new Error(`载入世界数据失败（HTTP ${res.status}）`);
  }
  const bundle = (await res.json()) as ContentBundle;
  return createContentRegistry(bundle);
}
