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

export interface TextSpanButtonProps {
  span: TextSpan;
  voronoiId?: string;
  interactive?: boolean;
  onTriggerCommand?: (command: GameCommand, span: TextSpan) => void;
}

export function TextSpanButton({
  span,
  voronoiId,
  interactive = true,
  onTriggerCommand,
}: TextSpanButtonProps): React.JSX.Element {
  const isActionable = Boolean(span.command) && interactive;
  const isDisabled = Boolean(span.disabledReason);

  if (!isActionable) {
    let className = 'span-plain';
    if (span.kind === 'emphasis') className = 'span-emphasis';
    else if (span.kind === 'accent') className = 'span-accent';
    else if (span.kind === 'damage') className = 'span-damage';
    else if (span.kind === 'heal') className = 'span-heal';
    else if (span.kind === 'warning') className = 'span-warning';
    else if (span.kind === 'realm_rank') {
      const tier = realmIndexToTierGroup(span.meta?.realmTier);
      className = `realm-tier-${tier}`;
    }

    return <span className={className}>{span.text}</span>;
  }

  if (isDisabled) {
    return (
      <span
        role="button"
        tabIndex={0}
        aria-disabled="true"
        data-voronoi-disabled="true"
        data-voronoi-id={voronoiId}
        className="span-disabled-link"
        title={span.disabledReason}
        onClick={(e) => {
          e.stopPropagation();
        }}
      >
        {span.text}
        {span.disabledReason ? `（${span.disabledReason}）` : ''}
      </span>
    );
  }

  const linkClass =
    span.kind === 'inspect_link'
      ? 'span-inspect-link'
      : span.kind === 'warning'
        ? 'span-entity-link span-warning'
        : span.kind === 'exit_link'
          ? 'span-exit-link'
          : 'span-entity-link';

  const handleActivate = () => {
    if (span.command && onTriggerCommand) {
      onTriggerCommand(span.command, span);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLSpanElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleActivate();
    }
  };

  return (
    <span
      role="button"
      tabIndex={0}
      data-voronoi-target="true"
      data-voronoi-id={voronoiId}
      className={linkClass}
      onClick={(e) => {
        e.stopPropagation();
        handleActivate();
      }}
      onKeyDown={handleKeyDown}
    >
      {span.text}
    </span>
  );
}
