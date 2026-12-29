// @vitest-environment node
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  SUPPORTED_REACT_DOM_PRUNE_VERSION,
  transformReactDomClientProd,
} from '../vite.config.js';

describe('[W2-E1-01] react-dom-client production tree-shake safety guardrails', () => {
  it('pins react-dom@19.3.1, preserves ClassComponent/Suspense/Offscreen, asserts exact match counts, and safely falls back on other versions', () => {
    const req = createRequire(import.meta.url);
    const reactDomPkgPath = req.resolve('react-dom/package.json');
    const reactDomVersion = (
      JSON.parse(fs.readFileSync(reactDomPkgPath, 'utf8')) as { version: string }
    ).version;
    const rawProd = fs.readFileSync(
      path.join(path.dirname(reactDomPkgPath), 'cjs/react-dom-client.production.js'),
      'utf8',
    );

    expect(reactDomVersion).toBe(SUPPORTED_REACT_DOM_PRUNE_VERSION);

    const pruned = transformReactDomClientProd(rawProd, reactDomVersion);
    expect(pruned).toContain('function updateClassComponent(');
    expect(pruned).toContain('function updateSuspenseComponent(');
    expect(pruned).toContain('function updateSuspenseListComponent(');
    expect(pruned).toContain('function updateOffscreenComponent(');
    expect(pruned).not.toMatch(/function updateClassComponent\([^)]*\)\s*\{\s*return\b/);
    expect(pruned).not.toMatch(/function updateSuspenseComponent\([^)]*\)\s*\{\s*return\b/);
    expect(pruned).not.toMatch(/function updateSuspenseListComponent\([^)]*\)\s*\{\s*return\b/);
    expect(pruned).not.toMatch(/function updateOffscreenComponent\([^)]*\)\s*\{\s*return\b/);

    // Non-matching or mutated source MUST throw explicitly (never emit silent partial rewrites)
    expect(() => transformReactDomClientProd('var broken = 1;', reactDomVersion)).toThrow();
    expect(() =>
      transformReactDomClientProd(
        rawProd.replace('function getResource(', 'function renamedGetResource('),
        reactDomVersion,
      ),
    ).toThrow(/dead-fn-getResource/);

    // Any other react-dom version safely falls back to pure ESM wrapping without pruning internals
    const fallback = transformReactDomClientProd(rawProd, '19.9.9');
    expect(fallback).toContain('shouldStartViewTransition = !0');
    expect(fallback).toContain('export {');
  });
});
