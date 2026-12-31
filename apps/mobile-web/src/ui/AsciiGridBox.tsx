import type React from 'react';
import { dv, dvt } from './CyclingTextControl.js';

const FULLWIDTH_SPACE = '\u3000';

export function renderAsciiGrid(
  gridRows: string[][],
  header?: string,
  legend?: string,
  testId = 'ascii-grid-box',
): React.JSX.Element {
  return dvt(
    'ag-w',
    `${testId}-wrap`,
    header ? dv('ag-h', header) : null,
    <div className="ascii-grid-box" role="region" aria-label={header ?? '方位舆图'} data-testid={testId}>
      {gridRows.map((row, r) =>
        Array.from({ length: 14 }, (_, c) => {
          const ch = row[c] ?? FULLWIDTH_SPACE;
          return (
            <span
              key={`r${r}_c${c}`}
              className="ascii-grid-cell"
              aria-hidden={ch === FULLWIDTH_SPACE ? 'true' : undefined}
            >
              {ch}
            </span>
          );
        }),
      )}
    </div>,
    legend ? dv('ag-l', legend) : null,
  );
}
