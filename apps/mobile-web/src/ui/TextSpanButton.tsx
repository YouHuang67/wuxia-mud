import type { GameCommand, TextSpan } from '@wuxia/engine';
import type React from 'react';

export function realmIndexToTierGroup(realmIndex?: number): number {
  const idx = realmIndex ?? 0;
  if (idx <= 5) return 1;
  if (idx <= 11) return 2;
  if (idx <= 19) return 3;
  if (idx <= 27) return 4;
  if (idx <= 35) return 5;
  if (idx <= 41) return 6;
  if (idx <= 46) return 7;
  return 8;
}

const SPAN_CLASS_MAP: Partial<Record<TextSpan['kind'], string>> = {
  emphasis: 'span-emphasis',
  accent: 'span-accent',
  damage: 'span-damage',
  heal: 'span-heal',
  warning: 'span-warning',
};

const LINK_CLASS_MAP: Partial<Record<TextSpan['kind'], string>> = {
  inspect_link: 'span-inspect-link',
  warning: 'span-entity-link span-warning',
  exit_link: 'span-exit-link',
};

export function renderTextSpan(
  span: TextSpan,
  key: number,
  voronoiId: string,
  interactive: boolean,
  onTriggerCommand: (command: GameCommand) => void,
): React.JSX.Element {
  if (!span.command || !interactive) {
    const cls =
      span.kind === 'realm_rank'
        ? `realm-tier-${realmIndexToTierGroup(span.meta?.realmTier)}`
        : (SPAN_CLASS_MAP[span.kind] ?? 'span-plain');
    return <span key={key} className={cls}>{span.text}</span>;
  }

  if (span.disabledReason) {
    return (
      <span
        key={key}
        role="button"
        tabIndex={0}
        aria-disabled="true"
        data-voronoi-disabled="true"
        data-voronoi-id={voronoiId}
        className="span-disabled-link"
        title={span.disabledReason}
        onClick={(e) => e.stopPropagation()}
      >
        {span.text}（{span.disabledReason}）
      </span>
    );
  }

  const run = () => span.command && onTriggerCommand(span.command);

  return (
    <span
      key={key}
      role="button"
      tabIndex={0}
      data-voronoi-target="true"
      data-voronoi-id={voronoiId}
      className={LINK_CLASS_MAP[span.kind] ?? 'span-entity-link'}
      onClick={(e) => {
        e.stopPropagation();
        run();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          run();
        }
      }}
    >
      {span.text}
    </span>
  );
}
