// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';

const routeGuard = vi.hoisted(() => ({ allow: true }));

vi.mock('./components/layout/Navbar', () => ({ Navbar: () => null }));
vi.mock('./components/layout/Footer', () => ({ Footer: () => null }));
vi.mock('./sections/Hero', () => ({ Hero: () => null }));
vi.mock('./sections/Trust', () => ({ Trust: () => null }));
vi.mock('./sections/Solutions', () => ({ Solutions: () => null }));
vi.mock('./sections/Modules', () => ({ Modules: () => null }));
vi.mock('./sections/WhoWeServe', () => ({ WhoWeServe: () => null }));
vi.mock('./sections/HowItWorks', () => ({ HowItWorks: () => null }));
vi.mock('./sections/TVET', () => ({ TVET: () => null }));
vi.mock('./sections/DiagnosticPreview', () => ({ DiagnosticPreview: () => null }));
vi.mock('./sections/Impact', () => ({ Impact: () => null }));
vi.mock('./sections/CTA', () => ({ CTA: () => null }));

vi.mock('./components/auth/ProtectedRoute', async () => {
  const React = await import('react');
  return {
    ProtectedRoute: ({ children }: { children?: ReactNode }) =>
      routeGuard.allow
        ? children
        : React.createElement(
            'div',
            { 'data-testid': 'protected-route-blocked' },
            'Login required',
          ),
  };
});

vi.mock('./pages/diagnostics/Corolla2004Diagnostics', async () => {
  const React = await import('react');
  return {
    default: () =>
      React.createElement(
        'div',
        { 'data-testid': 'corolla-diagnostics' },
        'Toyota Corolla diagnostic workbench',
      ),
  };
});

vi.mock('./workshop/WorkshopPage', async () => {
  const React = await import('react');
  return {
    default: () =>
      React.createElement('div', { 'data-testid': 'vitz-workshop' }, 'Toyota Vitz XP130 workshop'),
  };
});

vi.mock('./workshop/corolla/CorollaWorkshopPage', async () => {
  const React = await import('react');
  return {
    default: () =>
      React.createElement('div', { 'data-testid': 'corolla-workshop' }, 'Toyota Corolla workshop'),
  };
});

vi.mock('./workshop/WorkshopSelectorPage', async () => {
  const React = await import('react');
  return {
    default: () =>
      React.createElement('div', { 'data-testid': 'workshop-selector' }, 'Vehicle selector'),
  };
});

import App from './App';

function visit(path: string) {
  window.history.pushState({}, '', path);
  return render(<App />);
}

beforeEach(() => {
  routeGuard.allow = true;
});

afterEach(() => {
  cleanup();
  window.history.pushState({}, '', '/');
});

describe('workshop routes', () => {
  it('keeps /workshop opening the existing Vitz workshop', async () => {
    visit('/workshop');
    expect(await screen.findByTestId('vitz-workshop')).toBeTruthy();
    expect(screen.queryByTestId('corolla-workshop')).toBeNull();
    expect(window.location.pathname).toBe('/workshop');
  });

  it('opens the Corolla workshop at /workshop/corolla-2004', async () => {
    visit('/workshop/corolla-2004');
    expect(await screen.findByTestId('corolla-workshop')).toBeTruthy();
    expect(screen.queryByTestId('vitz-workshop')).toBeNull();
    expect(window.location.pathname).toBe('/workshop/corolla-2004');
  });

  it('redirects /workshop/corolla to /workshop/corolla-2004', async () => {
    visit('/workshop/corolla');
    expect(await screen.findByTestId('corolla-workshop')).toBeTruthy();
    expect(window.location.pathname).toBe('/workshop/corolla-2004');
  });

  it('serves the vehicle selector at /workshops', async () => {
    visit('/workshops');
    expect(await screen.findByTestId('workshop-selector')).toBeTruthy();
    expect(window.location.pathname).toBe('/workshops');
  });

  it('serves the protected Corolla diagnostics workbench at /workshop/corolla-2004/diagnostics', async () => {
    visit('/workshop/corolla-2004/diagnostics?scenario=misfire_cyl1');
    expect(await screen.findByTestId('corolla-diagnostics')).toBeTruthy();
    expect(screen.queryByTestId('vitz-workshop')).toBeNull();
    expect(window.location.pathname).toBe('/workshop/corolla-2004/diagnostics');
  });

  it('blocks the Corolla diagnostics workbench when the route guard denies access', async () => {
    routeGuard.allow = false;
    visit('/workshop/corolla-2004/diagnostics?scenario=misfire_cyl1');
    expect(await screen.findByTestId('protected-route-blocked')).toBeTruthy();
    expect(screen.queryByTestId('corolla-diagnostics')).toBeNull();
  });
});
