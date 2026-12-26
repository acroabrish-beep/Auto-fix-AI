// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { WORKSHOP_VEHICLES, WorkshopSelectorPage } from './WorkshopSelectorPage';

afterEach(cleanup);

describe('WorkshopSelectorPage', () => {
  it('shows both the preserved Vitz XP130 and the Corolla 2003-2008 as separate workshops', () => {
    render(
      <MemoryRouter>
        <WorkshopSelectorPage />
      </MemoryRouter>,
    );

    expect(WORKSHOP_VEHICLES).toHaveLength(2);
    expect(screen.getByRole('region', { name: 'Vehicle selector' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Toyota Vitz XP130' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Toyota Corolla 2003–2008' })).toBeTruthy();
  });

  it('opens each vehicle at its own workshop route', () => {
    render(
      <MemoryRouter>
        <WorkshopSelectorPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('link', { name: 'Open Toyota Vitz XP130 workshop' }).getAttribute('href')).toBe(
      '/workshop',
    );
    expect(
      screen.getByRole('link', { name: 'Open Toyota Corolla 2003–2008 workshop' }).getAttribute('href'),
    ).toBe('/workshop/corolla-2004');
  });
});
