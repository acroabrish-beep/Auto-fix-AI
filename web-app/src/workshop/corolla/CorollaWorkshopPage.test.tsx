// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CorollaWorkshopPage } from './CorollaWorkshopPage';

vi.mock('./CorollaWorkshopScene', () => ({
  CorollaWorkshopScene: () => <div>Mocked Corolla 3D scene</div>,
}));

describe('CorollaWorkshopPage', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('separates Phase 2.1, 2.2, and 2.3 lessons and labels Fuel & Ignition as additional content', () => {
    render(<CorollaWorkshopPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Overview' }));

    expect(screen.getByRole('heading', { name: /Phase 2\.1 — 1ZZ-FE Engine Fundamentals/ })).toBeTruthy();
    expect(screen.getByRole('heading', { name: /Phase 2\.2 — Cooling System/ })).toBeTruthy();
    expect(screen.getByRole('heading', { name: /Phase 2\.3 — Lubrication System/ })).toBeTruthy();
    expect(screen.getByRole('heading', { name: /Additional Verified Content — Fuel & Ignition/ })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: /Phase 2\.3 — Fuel & Ignition/ })).toBeNull();
  });

  it('keeps bilingual lesson headings and verified source references visible', () => {
    render(<CorollaWorkshopPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Overview' }));
    expect(screen.getByText(/16-10 water pump1\.pdf/)).toBeTruthy();
    expect(screen.getAllByText(/14-128 timing chain oil seal\.pdf/).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'አማርኛ (AM)' }));
    expect(screen.getByRole('heading', { name: /Phase 2\.2 — ማቀዝቀዣ ሲስተም/ })).toBeTruthy();
    expect(screen.getByRole('heading', { name: /Phase 2\.3 — የዘይት ማዘዋወሪያ ሲስተም/ })).toBeTruthy();
  });

  it('navigates between workshop tabs without changing the config defaults', () => {
    render(<CorollaWorkshopPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Overview' }));
    expect(screen.getByRole('button', { name: 'Overview' }).getAttribute('aria-current')).toBe('page');

    fireEvent.click(screen.getByRole('button', { name: 'Wiring Mode' }));
    expect(screen.getByText(/EWD533U · 52 starting and ignition\.pdf/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Guided Training' }));
    expect(screen.getByText('Identify 1ZZ-FE Engine & Cooling Core')).toBeTruthy();

    expect((screen.getByLabelText('Grade') as HTMLSelectElement).value).toBe('Select Grade');
    expect((screen.getByLabelText('ABS Equipment') as HTMLSelectElement).value).toBe('unknown');
    expect((screen.getByLabelText('Moon Roof') as HTMLSelectElement).value).toBe('unknown');
  });
});
