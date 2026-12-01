import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AppProvider } from '../state/AppContext.jsx';
import App from '../App.jsx';

describe('theme toggle', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.setAttribute('data-theme', 'dark');
  });

  afterEach(() => {
    cleanup();
    document.documentElement.removeAttribute('data-theme');
  });

  it('is available on Upload Reports and persists the selected theme', () => {
    render(
      <AppProvider>
        <App />
      </AppProvider>
    );

    expect(screen.getByRole('heading', { name: 'Upload Reports' })).toBeTruthy();
    const toggle = screen.getByRole('button', { name: 'Switch to light theme' });
    expect(toggle.textContent).toBe('☀️ Light');

    fireEvent.click(toggle);

    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(localStorage.getItem('theme')).toBe('light');
    expect(screen.getByRole('button', { name: 'Switch to dark theme' }).textContent).toBe('🌙 Dark');
  });
});
