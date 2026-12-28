import type React from 'react';

export interface AsciiGridBoxProps {
  header?: string;
  gridRows: string[][];
  legend?: string;
  testId?: string;
}

const FULLWIDTH_SPACE = '\u3000';
const MAX_FULLWIDTH_COLS = 14;

/**
 * Pure fullwidth 14-column CSS Grid map renderer (PT-E1-02 #5 & PT-D1-05):
 * - Strictly 14 x 1em columns capped at 15px (14 * 15px = 210px <= 328px on 360px screens).
 * - Eliminates CJK/Latin non-2:1 monospace skew across Android system fonts.
 */
export function AsciiGridBox({
  header,
  gridRows,
  legend,
  testId = 'ascii-grid-box',
}: AsciiGridBoxProps): React.JSX.Element {
  return (
    <div className="ascii-grid-wrap" data-testid={`${testId}-wrap`}>
      {header ? <div className="ascii-grid-header">{header}</div> : null}
      <div
        className="ascii-grid-box"
        role="region"
        aria-label={header ?? '方位舆图'}
        data-testid={testId}
      >
        {gridRows.map((row, rowIdx) => {
          const normalized = Array.from({ length: MAX_FULLWIDTH_COLS }, (_, colIdx) => {
            return row[colIdx] ?? FULLWIDTH_SPACE;
          });
          return normalized.map((ch, colIdx) => (
            <span
              key={`r${rowIdx}_c${colIdx}`}
              className="ascii-grid-cell"
              aria-hidden={ch === FULLWIDTH_SPACE ? 'true' : undefined}
            >
              {ch}
            </span>
          ));
        })}
      </div>
      {legend ? <div className="ascii-grid-legend">{legend}</div> : null}
    </div>
  );
}
