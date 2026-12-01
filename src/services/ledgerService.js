import { portalFetch } from './sessionTransport.js';
import { getSessionToken } from './authService';

/**
 * Enterprise Dealer Financial Ledger Service (Dual-Entry Accounting)
 * 
 * Manages Debit (Dr.) and Credit (Cr.) transaction vouchers for dealers:
 * - Kit Dispatches (Dr.)
 * - Payments Received (Cr.)
 * - Commissions Payable (Cr.) & Disbursed (Dr.)
 * - Portal Registration Fees (Dr.)
 */

export const ledgerService = {
  /**
   * Fetch all ledger entries and compute running balance.
   * Scoped to dealerId if provided.
   */
  async getDealerLedger(dealerId = 'all') {
    // 1. Try secure API gateway
    try {
      const token = getSessionToken();
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      const url = `/api/ledger?dealer_id=${encodeURIComponent(dealerId)}`;
      
      const res = await portalFetch(url, { headers, credentials: 'include' });
      if (res.ok) {
        const data = await res.json().catch(() => null);
        if (data?.success && Array.isArray(data.entries)) {
          return {
            success: true,
            entries: data.entries,
            summary: data.summary || { totalDebit: 0, totalCredit: 0, netBalance: 0, totalEntries: 0 }
          };
        }
      }
    } catch (_) {}

    return {
      success: false,
      error: 'Unable to load ledger. Please retry.',
      entries: [],
      summary: { totalDebit: 0, totalCredit: 0, netBalance: 0, totalEntries: 0 }
    };
  },

  /**
   * Create a new transaction voucher entry
   */
  async createVoucher(voucherData) {
    // 1. Try API gateway
    try {
      const token = getSessionToken();
      const headers = {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      };

      const res = await portalFetch('/api/ledger', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify(voucherData)
      });

      if (res.ok) {
        const data = await res.json().catch(() => null);
        if (data?.success && data.entry) {
          return { success: true, entry: data.entry };
        }
      }
      if (res.status === 400 || res.status === 403) {
        const errData = await res.json().catch(() => ({}));
        return { success: false, error: errData.error || 'Failed to create voucher.' };
      }
    } catch (_) {}

    return { success: false, error: 'Unable to create voucher. Please retry.' };
  },

  /**
   * Delete a voucher entry (Admin only)
   */
  async deleteVoucher(id) {
    try {
      const token = getSessionToken();
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      const res = await portalFetch(`/api/ledger?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers,
        credentials: 'include'
      });
      if (res.ok) return { success: true };
    } catch (_) {}

    return { success: false, error: 'Unable to delete voucher. Please retry.' };
  }
};
