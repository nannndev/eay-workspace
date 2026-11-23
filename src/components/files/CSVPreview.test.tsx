// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { CSVPreview, isSupportedCsvFile } from './CSVPreview';
import { FileEditorView } from './FileEditorView';
import { OpenEditorFile } from '../../lib/files/fileIcons';

afterEach(cleanup);

function makeSampleCsv(rowCount: number): string {
  const header = 'id,name,score';
  const rows = Array.from({ length: rowCount }, (_, i) => {
    const id = i + 1;
    const score = ((rowCount - i) * 10).toString();
    return `${id},Item ${id},${score}`;
  });
  return [header, ...rows].join('\n');
}

describe('CSVPreview helpers', () => {
  it('detects CSV and TSV files by extension and MIME type', () => {
    expect(isSupportedCsvFile('data/metrics.csv')).toBe(true);
    expect(isSupportedCsvFile('exports/report.TSV')).toBe(true);
    expect(isSupportedCsvFile('download', 'text/csv; charset=utf-8')).toBe(true);
    expect(isSupportedCsvFile('download', 'text/tab-separated-values')).toBe(true);
    expect(isSupportedCsvFile('src/App.tsx')).toBe(false);
    expect(isSupportedCsvFile('config.json')).toBe(false);
  });
});

describe('CSVPreview component', () => {
  it('renders a CSS grid data table with aligned headers and rows', () => {
    render(<CSVPreview path="data/sales.csv" content={makeSampleCsv(3)} />);

    const grid = screen.getByRole('grid', { name: 'sales.csv' });
    const rows = within(grid).getAllByRole('row');
    // 1 header row + 3 data rows
    expect(rows).toHaveLength(4);
    expect(rows[0].className).toContain('grid');
    expect(rows[0].style.gridTemplateColumns).toContain('repeat(3');
    expect(rows[1].style.gridTemplateColumns).toBe(rows[0].style.gridTemplateColumns);

    expect(within(rows[0]).getByText('name')).toBeTruthy();
    expect(within(rows[1]).getByText('Item 1')).toBeTruthy();
  });

  it('sorts rows ascending and descending when clicking a column header', () => {
    const csv = `name,score\nCharlie,30\nAlice,100\nBob,5`;
    render(<CSVPreview path="scores.csv" content={csv} />);

    const grid = screen.getByRole('grid');
    const scoreHeaderBtn = within(grid).getByRole('button', { name: 'score' });

    // Click once -> ascending numeric (5, 30, 100)
    fireEvent.click(scoreHeaderBtn);
    let dataRows = within(grid).getAllByRole('row').slice(1);
    expect(within(dataRows[0]).getByText('Bob')).toBeTruthy();
    expect(within(dataRows[2]).getByText('Alice')).toBeTruthy();

    // Click again -> descending numeric (100, 30, 5)
    fireEvent.click(scoreHeaderBtn);
    dataRows = within(grid).getAllByRole('row').slice(1);
    expect(within(dataRows[0]).getByText('Alice')).toBeTruthy();
    expect(within(dataRows[2]).getByText('Bob')).toBeTruthy();
  });

  it('paginates rows and navigates cleanly between pages', () => {
    render(
      <CSVPreview
        path="large.csv"
        content={makeSampleCsv(60)}
        defaultPageSize={25}
      />
    );

    const grid = screen.getByRole('grid');
    expect(screen.getByTestId('csv-page-indicator').textContent).toBe('Page 1 / 3');
    expect(within(grid).getAllByRole('row')).toHaveLength(26); // header + 25 rows
    expect(within(grid).getByText('Item 1')).toBeTruthy();
    expect(within(grid).queryByText('Item 26')).toBeNull();

    // Navigate to Page 2
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(screen.getByTestId('csv-page-indicator').textContent).toBe('Page 2 / 3');
    expect(within(grid).getByText('Item 26')).toBeTruthy();
    expect(within(grid).queryByText('Item 1')).toBeNull();

    // Jump to Last Page (10 remaining rows)
    fireEvent.click(screen.getByRole('button', { name: 'Last page' }));
    expect(screen.getByTestId('csv-page-indicator').textContent).toBe('Page 3 / 3');
    expect(within(grid).getAllByRole('row')).toHaveLength(11); // header + 10 rows
    expect(within(grid).getByText('Item 60')).toBeTruthy();
  });

  it('integrates directly inside FileEditorView when a CSV workspace tab is active', () => {
    const csvFile: OpenEditorFile = {
      path: 'reports/q4.csv',
      baselineContent: 'region,revenue\nAPAC,1200\nEMEA,950',
      diskContent: 'region,revenue\nAPAC,1200\nEMEA,950',
      draftContent: 'region,revenue\nAPAC,1200\nEMEA,950',
      mimeType: 'text/csv',
      isBinary: false,
      size: 36,
    };

    render(
      <FileEditorView
        activeFile={csvFile}
        viewMode="preview"
        onViewModeChange={vi.fn()}
        changes={[]}
        onSelectFile={vi.fn()}
        onReloadFile={vi.fn()}
        onUpdateDraft={vi.fn()}
        onRevertDraft={vi.fn()}
      />
    );

    expect(screen.getByTestId('csv-preview')).toBeTruthy();
    const grid = screen.getByRole('grid', { name: 'q4.csv' });
    expect(within(grid).getByText('APAC')).toBeTruthy();
    expect(within(grid).getByText('1200')).toBeTruthy();
  });
});
