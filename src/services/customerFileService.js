import { portalFetch } from './sessionTransport.js';
import { fetchAllPages } from './fetchAllPages.js';
import { getCancellationRetentionStatus } from '../utils/documentUtils.js';

export const customerFileService = {
  async getAllCustomerFiles() {
    return fetchAllPages('/api/customer-files', 'data');
  },

  /**
   * Save / Upsert customer file via secure /api/customer-files endpoint
   */
  async saveCustomerFile(file) {
    if (!file || !file.id) return { success: false, error: 'File ID required' };

    try {
      const res = await portalFetch('/api/customer-files', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ action: 'save', file })
      });

      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success) {
        return json;
      }
      return { success: false, error: json.error || `HTTP ${res.status}: Failed to save customer file.` };
    } catch (apiErr) {
      console.error('[customerFileService] API save error:', apiErr);
      return { success: false, error: apiErr.message || 'Failed to save customer file.' };
    }
  },

  /**
   * Update customer file status, fields, or timeline via secure /api/customer-files endpoint
   */
  async updateCustomerFile(fileId, updates) {
    if (!fileId) return { success: false, error: 'File ID required' };

    try {
      const res = await portalFetch('/api/customer-files', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ action: 'update', fileId, updates })
      });

      if (res.ok) {
        const json = await res.json();
        if (json.success) return json;
      }
      const errJson = await res.json().catch(() => ({}));
      return { success: false, error: errJson.error || `HTTP ${res.status}: Failed to update customer file.` };
    } catch (apiErr) {
      console.error('[customerFileService] API update error:', apiErr);
      return { success: false, error: apiErr.message || 'Failed to update customer file.' };
    }
  },

  /**
   * Cancel customer file with reason via secure /api/customer-files endpoint
   */
  async cancelCustomerFile(fileId, reason = 'Cancelled by user', cancelledBy = 'Admin Desk') {
    if (!fileId) return { success: false, error: 'File ID required' };

    try {
      const res = await portalFetch('/api/customer-files', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ action: 'cancel', fileId, reason, cancelledBy })
      });

      if (res.ok) {
        const json = await res.json();
        if (json.success) return json;
      }
      const errJson = await res.json().catch(() => ({}));
      return { success: false, error: errJson.error || `HTTP ${res.status}: Failed to cancel customer file.` };
    } catch (apiErr) {
      console.error('[customerFileService] API cancel error:', apiErr);
      return { success: false, error: apiErr.message || 'Failed to cancel customer file.' };
    }
  },

  /**
   * Restore a cancelled customer file back to active Sourced pipeline (Within 14 days)
   */
  async restoreCustomerFile(fileId, fileData = null) {
    if (!fileId) return { success: false, error: 'File ID required' };

    // Client-side 14-day validation
    if (fileData?.cancelledAt) {
      const retention = getCancellationRetentionStatus(fileData.cancelledAt);
      if (retention.isExpired) {
        return { success: false, error: 'Restoration locked: The 14-day recovery window for this file has expired.' };
      }
    }

    try {
      const res = await portalFetch('/api/customer-files', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ action: 'restore', fileId })
      });

      if (res.ok) {
        const json = await res.json();
        if (json.success) return json;
      }
      const errJson = await res.json().catch(() => ({}));
      return { success: false, error: errJson.error || `HTTP ${res.status}: Failed to restore customer file.` };
    } catch (apiErr) {
      console.error('[customerFileService] API restore error:', apiErr);
      return { success: false, error: apiErr.message || 'Failed to restore customer file.' };
    }
  },

  /**
   * Delete customer file and purge documents via secure /api/customer-files endpoint
   */
  async deleteCustomerFile(fileId, fileData = null) {
    if (!fileId) return { success: false, error: 'File ID required' };

    try {
      const res = await portalFetch('/api/customer-files', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ action: 'delete', fileId })
      });

      if (res.ok) {
        const json = await res.json();
        if (json.success) return { success: true, fileId };
      }
      const errJson = await res.json().catch(() => ({}));
      return { success: false, error: errJson.error || `HTTP ${res.status}: Failed to delete customer file.` };
    } catch (apiErr) {
      console.error('[customerFileService] API delete error:', apiErr);
      return { success: false, error: apiErr.message || 'Failed to delete customer file.' };
    }
  },

  /**
   * Soft delete customer file (moves to Trash, eligible for 14-day permanent purge)
   */
  async softDeleteCustomerFile(fileId, deletedBy = 'User') {
    if (!fileId) return { success: false, error: 'File ID required' };

    try {
      const res = await portalFetch('/api/customer-files', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ action: 'soft_delete', fileId, deletedBy })
      });

      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success) return json;
      return { success: false, error: json.error || `HTTP ${res.status}: Failed to soft-delete customer file.` };
    } catch (apiErr) {
      console.error('[customerFileService] API soft delete error:', apiErr);
      return { success: false, error: apiErr.message || 'Failed to soft-delete customer file.' };
    }
  },

  /**
   * Restore a soft-deleted customer file from Trash (Admin only, within 14 days)
   */
  async restoreCustomerFileFromTrash(fileId) {
    if (!fileId) return { success: false, error: 'File ID required' };

    try {
      const res = await portalFetch('/api/customer-files', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ action: 'restore_trash', fileId })
      });

      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success) return json;
      return { success: false, error: json.error || `HTTP ${res.status}: Failed to restore file from trash.` };
    } catch (apiErr) {
      console.error('[customerFileService] API restore trash error:', apiErr);
      return { success: false, error: apiErr.message || 'Failed to restore file from trash.' };
    }
  },

  /**
   * Fetch all soft-deleted files currently in Trash (Admin only)
   */
  async getTrashCustomerFiles() {
    return fetchAllPages('/api/customer-files?trash=true', 'data');
  },

  /**
   * Explicitly mark file as verified (or unverified) by Verification Desk / Admin
   */
  async setFileVerificationStatus(fileId, isVerified = true, actorName = 'Verification Desk') {
    return this.updateCustomerFile(fileId, {
      isVerified,
      verifiedBy: isVerified ? actorName : null,
      verifiedAt: isVerified ? new Date().toISOString() : null
    });
  }
};
