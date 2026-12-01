import React from 'react';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AppProvider, useAppContext } from '../state/AppContext.jsx';

const STORAGE_KEY = 'meesho-product-costs-v1';

let dispatchFromContext;

function ContextReader() {
  const { state, dispatch } = useAppContext();
  dispatchFromContext = dispatch;
  return (
    <output data-testid="settings">
      {JSON.stringify({
        packagingConfig: state.packagingConfig,
        productCosts: state.productCosts,
      })}
    </output>
  );
}

describe('AppContext persisted settings', () => {
  beforeEach(() => {
    localStorage.clear();
    dispatchFromContext = null;
  });

  afterEach(() => cleanup());

  it('hydrates and persists product costs and packaging settings', async () => {
    const savedCosts = { exactSku: { 'SKU-1': 125 }, normalizedSku: { sku1: 125 }, catalogId: {}, skuEntries: [] };
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      productCosts: savedCosts,
      costFileInfo: { name: 'prices.xlsx', rowCount: 1 },
      packagingConfig: { mode: 'monthly', value: '500' },
    }));

    render(
      <AppProvider>
        <ContextReader />
      </AppProvider>
    );

    expect(JSON.parse(screen.getByTestId('settings').textContent)).toEqual({
      packagingConfig: { mode: 'monthly', value: '500' },
      productCosts: savedCosts,
    });

    act(() => {
      dispatchFromContext({ type: 'SET_PACKAGING_CONFIG', payload: { mode: 'per-parcel', value: '5' } });
      dispatchFromContext({
        type: 'SET_PRODUCT_COSTS',
        payload: { costMap: savedCosts, info: { name: 'prices.xlsx', rowCount: 1 } },
      });
    });

    await waitFor(() => {
      expect(JSON.parse(localStorage.getItem(STORAGE_KEY))).toEqual({
        productCosts: savedCosts,
        costFileInfo: { name: 'prices.xlsx', rowCount: 1 },
        packagingConfig: { mode: 'per-parcel', value: '5' },
      });
    });
  });
});
