import type { GameCommand, TextSpan } from '@wuxia/engine';
import type React from 'react';

export function realmIndexToTierGroup(realmIndex?: number): number {
  const idx = realmIndex ?? 0;
  return [5, 11, 19, 27, 35, 41, 46].findIndex((n) => idx <= n) + 1 || 8;
}

const LINK_CLASS_MAP: Partial<Record<TextSpan['kind'], string>> = {
  inspect_link: 'span-inspect-link',
  warning: 'span-entity-link span-warning',
  exit_link: 's-ex',
};

export function onActivateKey(run: () => void): React.KeyboardEventHandler {
  return (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      run();
    }
  };
}

export function renderTextSpan(
  span: TextSpan,
  key: number,
  voronoiId: string,
  interactive: boolean,
  onTriggerCommand: (command: GameCommand) => void,
): React.JSX.Element {
  if (!span.command || !interactive) {
    const k = span.kind;
    const cls =
      k === 'realm_rank'
        ? `realm-tier-${realmIndexToTierGroup(span.meta?.realmTier)}`
        : k === 'stamp'
          ? `span-stamp is-${(span.meta?.severity ?? 'info')[0]}`
          : /^(?:emphasis|accent|damage|heal|warning|parry)$/.test(k)
            ? `span-${k}`
            : 'span-plain';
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
        className="s-ds"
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
      onKeyDown={onActivateKey(run)}
    >
      {span.text}
    </span>
  );
}
