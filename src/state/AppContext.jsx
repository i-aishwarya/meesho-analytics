import React, { createContext, useContext, useEffect, useMemo, useReducer, useRef } from 'react';
import { calcProfitLoss } from '../logic/financial.js';

const AppContext = createContext(null);
const PERSISTED_SETTINGS_KEY = 'meesho-product-costs-v1';

const initialState = {
  // Raw parsed data
  orderFile: null,          // { name, rowCount }
  paymentFiles: [],         // [{ name, month }]

  // Processed data
  orders: [],               // raw order rows after CSV parse
  orderDuplicates: [],      // displaced duplicate rows
  payments: [],             // merged, summed-per-order payment rows
  paymentTransactions: [],  // deduplicated raw transaction rows
  unmatchedPayments: [],    // payments for non-Sept orders
  adsCost: [],              // from Ads Cost sheet
  recovery: [],             // from Compensation & Recovery sheet
  selectedOrderMonth: null,
  rowDiagnostics: null,

  // Joined & classified
  joinedOrders: [],         // orders enriched with payment data + _finalStatus

  // Costs
  productCosts: { exactSku: {}, normalizedSku: {}, catalogId: {}, skuEntries: [] },
  costFileInfo: null,       // { name, rowCount, skuCol, catalogCol, costCol }
  packagingConfig: { mode: 'per-parcel', value: '' },

  // UI state
  isProcessing: false,
  errors: [],
  warnings: [],
};

function loadInitialState() {
  if (typeof window === 'undefined') return initialState;
  try {
    const saved = window.localStorage.getItem(PERSISTED_SETTINGS_KEY);
    if (!saved) return initialState;
    const parsed = JSON.parse(saved);
    if (!parsed || !parsed.productCosts || typeof parsed.productCosts !== 'object' || Array.isArray(parsed.productCosts)) {
      throw new Error('Saved product costs have an invalid format.');
    }
    const packagingConfig = parsed.packagingConfig ?? initialState.packagingConfig;
    if (
      !packagingConfig
      || !['per-parcel', 'monthly'].includes(packagingConfig.mode)
      || !['string', 'number'].includes(typeof packagingConfig.value)
    ) {
      throw new Error('Saved packaging settings have an invalid format.');
    }
    return {
      ...initialState,
      productCosts: parsed.productCosts,
      costFileInfo: parsed.costFileInfo ?? null,
      packagingConfig,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      ...initialState,
      errors: [`Unable to load saved calculator settings: ${message}`],
    };
  }
}

function appReducer(state, action) {
  switch (action.type) {
    case 'SET_PROCESSING':
      return { ...state, isProcessing: action.payload };

    case 'SET_ORDER_FILE':
      return { ...state, orderFile: action.payload };

    case 'SET_PAYMENT_FILES':
      return { ...state, paymentFiles: action.payload };

    case 'SET_PARSED_ORDERS':
      return {
        ...state,
        orders: action.payload.orders,
        orderDuplicates: action.payload.duplicates,
      };

    case 'SET_REPORT_DATA':
      return {
        ...state,
        orders: action.payload.orders,
        orderDuplicates: action.payload.duplicates,
        payments: action.payload.payments,
        paymentTransactions: action.payload.paymentTransactions,
        unmatchedPayments: action.payload.unmatchedPayments,
        adsCost: action.payload.adsCost,
        recovery: action.payload.recovery,
        selectedOrderMonth: action.payload.selectedOrderMonth,
        rowDiagnostics: action.payload.rowDiagnostics,
        joinedOrders: action.payload.joinedOrders,
        orderFile: action.payload.orderFile,
        paymentFiles: action.payload.paymentFiles,
      };

    case 'SET_PARSED_PAYMENTS':
      return {
        ...state,
        payments: action.payload.payments,
        unmatchedPayments: action.payload.unmatchedPayments,
        adsCost: action.payload.adsCost,
        recovery: action.payload.recovery,
      };

    case 'SET_JOINED_ORDERS':
      return { ...state, joinedOrders: action.payload };

    case 'SET_PRODUCT_COSTS':
      return {
        ...state,
        productCosts: action.payload.costMap,
        costFileInfo: action.payload.info,
      };

    case 'SET_PACKAGING_CONFIG':
      return { ...state, packagingConfig: action.payload };

    case 'SET_ORDER_MONTH':
      return { ...state, selectedOrderMonth: action.payload };

    case 'ADD_ERROR':
      return { ...state, errors: [...state.errors, action.payload] };

    case 'ADD_WARNING':
      return { ...state, warnings: [...state.warnings, action.payload] };

    case 'CLEAR_MESSAGES':
      return { ...state, errors: [], warnings: [] };

    case 'RESET':
      return { ...initialState };

    default:
      return state;
  }
}

export function AppProvider({ children }) {
  const [state, dispatch] = useReducer(appReducer, undefined, loadInitialState);
  const hasMountedPersistence = useRef(false);
  const analysis = useMemo(() => calcProfitLoss({
    joinedOrders: state.joinedOrders,
    costMap: state.productCosts,
    packagingConfig: state.packagingConfig,
    adsCost: state.adsCost,
    recovery: state.recovery,
    paymentTransactions: state.paymentTransactions,
    selectedOrderMonth: state.selectedOrderMonth,
  }), [
    state.joinedOrders,
    state.productCosts,
    state.packagingConfig,
    state.adsCost,
    state.recovery,
    state.paymentTransactions,
    state.selectedOrderMonth,
  ]);
  const sharedState = useMemo(() => ({ ...state, analysis }), [state, analysis]);

  useEffect(() => {
    if (!hasMountedPersistence.current) {
      hasMountedPersistence.current = true;
      return;
    }
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(PERSISTED_SETTINGS_KEY, JSON.stringify({
        productCosts: state.productCosts,
        costFileInfo: state.costFileInfo,
        packagingConfig: state.packagingConfig,
      }));
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      dispatch({ type: 'ADD_ERROR', payload: `Unable to save product costs and packaging settings: ${message}` });
    }
  }, [state.productCosts, state.costFileInfo, state.packagingConfig]);

  return (
    <AppContext.Provider value={{ state: sharedState, dispatch }}>
      {children}
    </AppContext.Provider>
  );
}

export function useAppContext() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useAppContext must be used within AppProvider');
  return ctx;
}
