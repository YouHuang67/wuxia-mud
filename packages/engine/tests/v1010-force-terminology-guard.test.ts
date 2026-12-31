import fs from 'node:fs';
import path from 'node:path';
import type { ContentBundle } from '@wuxia/content-schema';
import { describe, expect, it } from 'vitest';

const REPO_ROOT = path.resolve(process.cwd(), '../..');

function walkSourceFiles(dir: string, exts: Set<string>): string[] {
  const out: string[] = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      out.push(...walkSourceFiles(full, exts));
    } else if (exts.has(path.extname(ent.name))) {
      out.push(full);
    }
  }
  return out;
}

describe('v1.0.10 Force Terminology & World-Wide Concept Clarity Guard', () => {
  it('ensures zero player-facing 心法 and 周天 hits in engine/src and mobile-web/src', () => {
    const dirs = [
      path.join(REPO_ROOT, 'packages/engine/src'),
      path.join(REPO_ROOT, 'apps/mobile-web/src'),
    ];
    const exts = new Set(['.ts', '.tsx']);
    const hits: string[] = [];
    for (const dir of dirs) {
      for (const file of walkSourceFiles(dir, exts)) {
        const text = fs.readFileSync(file, 'utf8');
        if (text.includes('心法')) hits.push(`${path.relative(REPO_ROOT, file)}:心法`);
        if (text.includes('周天')) hits.push(`${path.relative(REPO_ROOT, file)}:周天`);
      }
    }
    expect(hits).toEqual([]);
  });

  it('ensures wuxia-world.bundle.json has 0 心法 / 0 周天 across all 49 skills, 59 NPCs, 59 dialogues, 82 items, 44 nodes, and coherent skill slots', () => {
    const bundlePath = path.join(REPO_ROOT, 'packages/content-schema/dist/wuxia-world.bundle.json');
    const rawText = fs.readFileSync(bundlePath, 'utf8');
    expect(rawText).not.toContain('心法');
    expect(rawText).not.toContain('周天');

    const bundle = JSON.parse(rawText) as ContentBundle;
    expect(bundle.skills).toHaveLength(49);
    expect(bundle.npcs).toHaveLength(59);
    expect(bundle.dialogues).toHaveLength(59);
    expect(bundle.items).toHaveLength(82);
    expect(bundle.nodes).toHaveLength(44);

    const guiyuan = bundle.skills.find((s) => s.id === 'skill_guiyuan_force');
    expect(guiyuan?.desc).toContain('入门内功');
    expect(guiyuan?.desc).not.toContain('心法');

    for (const sk of bundle.skills) {
      if (sk.is_basic) {
        expect(sk.required_basic ?? null).toBeNull();
      } else if (sk.slot_category === 'force') {
        expect(sk.required_basic).toBe('basic_force');
      } else if (sk.slot_category === 'dodge') {
        expect(sk.required_basic).toBe('basic_dodge');
      } else if (sk.slot_category === 'unarmed') {
        expect(sk.required_basic).toBe('basic_unarmed');
      } else if (sk.slot_category === 'weapon') {
        expect(sk.required_basic).toBe(`basic_${sk.weapon_type}`);
      } else if (sk.slot_category === 'knowledge') {
        expect(sk.required_basic ?? null).toBeNull();
      }
    }
  });
});
