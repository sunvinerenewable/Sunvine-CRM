import ListPagination, { useListPage } from '../Shared/ListPagination.jsx';
import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { useToast } from '../Shared/Toast';
import CustomerFileDetailModal from '../Shared/CustomerFileDetailModal';
import DocumentPreviewModal from '../Shared/DocumentPreviewModal';
import EditCustomerFileModal from '../Shared/EditCustomerFileModal';
import CancelCustomerFileModal from '../Shared/CancelCustomerFileModal';
import { GROUPED_SOLAR_BANKS } from '../../data/solarBanksData';
import SolarBankSelectorModal from '../Shared/SolarBankSelectorModal';
import { storageService } from '../../services/storageService';
import { useLoading } from '../../context/LoadingContext';
import {
  getDocumentListForFile,
  getDocumentCompletion,
  getDocumentSchemaKey,
  DOCUMENT_SCHEMAS
} from '../../data/defaultRequiredDocuments';
import CameraCaptureModal from '../Shared/CameraCaptureModal';
import { CustomerCardSkeleton, DocumentVaultSkeleton } from '../Shared/Skeleton';
import { formatFileSize } from '../../utils/mediaOptimizer';
import { normalizeDocList, appendDocsToFileList, removeDocFromFileList, getCancellationRetentionStatus } from '../../utils/documentUtils';
import { useRealtimeCustomerFiles } from '../../hooks/useRealtimeCustomerFiles';

export default function StaffFiles() {
  const {
    currentStaff,
    customerFiles,
    dealers,
    updateFileStatus,
    updateCustomerFile,
    editCustomerFile,
    cancelCustomerFile,
    softDeleteCustomerFile,
    restoreCustomerFile,
    addCustomerFile,
    isHardwareDbSyncing,
    refreshCustomerFiles,
    masterDocRegistry,
    categoryDocRules,
    getFileDocuments,
    getFileDocsCompletion,
    highlightedFileId
  } = useApp();
  const { addToast } = useToast();
  const { showLoader, hideLoader } = useLoading();

  // Supabase Realtime synchronization for Staff Files view
  useRealtimeCustomerFiles({
    role: 'staff',
    dealerId: null,
    onRefresh: refreshCustomerFiles
  });

  const [statusFilter, setStatusFilter] = useState('all');
  const [financeFilter, setFinanceFilter] = useState('all'); // 'all', 'CASH', 'LOAN'
  const [sourceFilter, setSourceFilter] = useState('all'); // 'all', 'DIRECT_STAFF', 'DEALER'
  const [searchTerm, setSearchTerm] = useState('');
  const [isManualSyncing, setIsManualSyncing] = useState(false);
  const [selectedFileForDocs, setSelectedFileForDocs] = useState(null);
  const [cameraTargetDoc, setCameraTargetDoc] = useState(null);
  const [cameraUploadProgress, setCameraUploadProgress] = useState(0);
  const [cameraIsUploading, setCameraIsUploading] = useState(false);
  const [selectedFileForTimeline, setSelectedFileForTimeline] = useState(null);
  const [previewDoc, setPreviewDoc] = useState(null);
  const [showAddFileModal, setShowAddFileModal] = useState(false);
  const [fileToEdit, setFileToEdit] = useState(null);
  const [fileToCancel, setFileToCancel] = useState(null);

  // Close modals on Escape key
  React.useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (cameraTargetDoc) {
          setCameraTargetDoc(null);
        } else if (previewDoc) {
          setPreviewDoc(null);
        } else if (selectedFileForDocs) {
          setSelectedFileForDocs(null);
        } else if (selectedFileForTimeline) {
          setSelectedFileForTimeline(null);
        } else if (fileToEdit) {
          setFileToEdit(null);
        } else if (fileToCancel) {
          setFileToCancel(null);
        } else if (showAddFileModal) {
          setShowAddFileModal(false);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    cameraTargetDoc,
    previewDoc,
    selectedFileForDocs,
    selectedFileForTimeline,
    fileToEdit,
    fileToCancel,
    showAddFileModal
  ]);


  // Auto-scroll to highlighted file from Push Notification
  React.useEffect(() => {
    if (highlightedFileId) {
      setTimeout(() => {
        const el = document.getElementById(`file-card-${highlightedFileId}`);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 300);
    }
  }, [highlightedFileId]);

  // New File Form State
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');
  const [newCustEmail, setNewCustEmail] = useState('');
  const [newCustCoApplicantName, setNewCustCoApplicantName] = useState('');
  const [newCustCoApplicantPhone, setNewCustCoApplicantPhone] = useState('');
  const [newCustAddress, setNewCustAddress] = useState('');
  const [newCustDiscom, setNewCustDiscom] = useState('UGVCL');
  const [newCustConsumerNo, setNewCustConsumerNo] = useState('');
  const [newCustSolarKw, setNewCustSolarKw] = useState('4.4');
  const [newCustCategory, setNewCustCategory] = useState('residential');
  const [newCustSourceType, setNewCustSourceType] = useState('DIRECT_STAFF');
  const [newCustDealerId, setNewCustDealerId] = useState('');
  const [newCustFinanceType, setNewCustFinanceType] = useState('CASH');
  const [newCustLoanBank, setNewCustLoanBank] = useState('State Bank of India (PM Surya Ghar Scheme)');
  const [newCustLoanRef, setNewCustLoanRef] = useState('');
  const [showBankModal, setShowBankModal] = useState(false);

  const isVerificationStaff = Boolean(
    String(currentStaff?.department || '').toLowerCase() === 'verification' ||
    String(currentStaff?.role || '').toLowerCase().includes('verification')
  );

  // If verification staff, oversee all office files; if salesperson, strictly their assigned files
  const myFiles = isVerificationStaff
    ? (customerFiles || [])
    : (customerFiles || []).filter(
      (f) => f.staffId === currentStaff?.id || f.staffName === currentStaff?.name
    );

  const activeFiles = myFiles.filter(f => f.status !== 'Cancelled');
  const cancelledFiles = myFiles.filter(f => f.status === 'Cancelled');

  const filteredFiles = myFiles.filter((f) => {
    const term = searchTerm.toLowerCase().trim();
    const matchSearch =
      !term ||
      (f.customerName || '').toLowerCase().includes(term) ||
      (f.consumerNo || '').toLowerCase().includes(term) ||
      (f.phone || '').includes(term) ||
      (f.id || '').toLowerCase().includes(term);

    const matchStatus =
      statusFilter === 'all'
        ? f.status !== 'Cancelled'
        : statusFilter === 'Cancelled'
        ? f.status === 'Cancelled'
        : f.status === statusFilter;

    const isDealer = f.sourceType === 'DEALER' || f.source === 'DEALER';
    const matchSource =
      sourceFilter === 'all' ||
      (sourceFilter === 'DEALER' && isDealer) ||
      (sourceFilter === 'DIRECT_STAFF' && !isDealer);

    const isLoan = f.financeType === 'LOAN' || f.paymentMode === 'LOAN';
    const matchFinance =
      financeFilter === 'all' ||
      (financeFilter === 'LOAN' && isLoan) ||
      (financeFilter === 'CASH' && !isLoan);

    return matchSearch && matchStatus && matchSource && matchFinance;
  });

  const handleCreateCustomerFile = async (e) => {
    e.preventDefault();
    if (!newCustName.trim() || !newCustPhone.trim()) {
      addToast('Please enter customer name and phone', 'error');
      return;
    }

    showLoader('Registering new customer file...');
    try {
      const matchedDealer = newCustSourceType === 'DEALER' ? (dealers || []).find(d => d.id === newCustDealerId) : null;
      const year = new Date().getFullYear();
      const randPart = Math.random().toString(36).substring(2, 7).toUpperCase();
      const newFileId = `FIL-${year}-${randPart}`;
      const isLoanCase = newCustFinanceType === 'LOAN' || newCustFinanceType === 'BANK_LOAN' || newCustFinanceType === 'FINANCE_LOAN';
      const newFile = {
        id: newFileId,
        customerName: newCustName.trim(),
        phone: newCustPhone.trim(),
        email: newCustEmail.trim() || null,
        coApplicantName: isLoanCase ? (newCustCoApplicantName.trim() || null) : null,
        coApplicantPhone: isLoanCase ? (newCustCoApplicantPhone.trim() || null) : null,
        address: newCustAddress.trim() || 'Gujarat, India',
        discom: newCustDiscom,
        consumerNo: newCustConsumerNo.trim() || `${newCustDiscom}-${Math.floor(100000 + Math.random() * 900000)}`,
        sanctionedLoadKw: parseFloat(newCustSolarKw) || 5.0,
        solarSystemKw: parseFloat(newCustSolarKw) || 3.3,
        category: newCustCategory || 'residential',
        roofType: 'RCC Terrace',
        staffId: currentStaff?.id || 'STF-801',
        staffName: currentStaff?.name || 'Sales Officer',
        sourceType: newCustSourceType,
        source: newCustSourceType === 'DEALER' ? 'DEALER' : 'DIRECT_STAFF',
        dealerId: matchedDealer ? matchedDealer.id : null,
        dealerName: matchedDealer ? (matchedDealer.firmName || matchedDealer.name) : null,
        financeType: newCustFinanceType,
        paymentMode: newCustFinanceType,
        loanBank: isLoanCase ? newCustLoanBank : null,
        loanRefNo: isLoanCase ? newCustLoanRef.trim() : null,
        createdDate: new Date().toISOString().split('T')[0],
        status: 'Sourced',
        currentStage: 'LEAD_SOURCED',
        applicationNo: 'Draft Pending',
        documents: {}
      };

      let savedFile = newFile;
      if (addCustomerFile) {
        const res = await addCustomerFile(newFile);
        if (res) savedFile = res;
      }
      setShowAddFileModal(false);
      setNewCustName('');
      setNewCustPhone('');
      setNewCustEmail('');
      setNewCustCoApplicantName('');
      setNewCustCoApplicantPhone('');
      setNewCustAddress('');
      setNewCustConsumerNo('');
      setNewCustLoanRef('');

      // Auto-open Document Vault modal for the newly created customer file
      setSelectedFileForDocs(savedFile);

      addToast(`New file ${savedFile.id} created for ${savedFile.customerName}! You can upload documents now or skip.`, 'success');
    } catch (err) {
      console.error('[StaffFiles] handleCreateFile error:', err);
      addToast(err.message || 'Failed to create customer file', 'error');
    } finally {
      hideLoader();
    }
  };

  const handleDownloadGovtPack = (customerFile) => {
    if (!customerFile) return;
    const docs = customerFile.documents || {};
    const attached = Object.entries(docs).filter(([_, d]) => d?.uploaded && d?.url);

    if (attached.length === 0) {
      addToast('No PDF documents have been uploaded for this customer yet.', 'error');
      return;
    }

    attached.forEach(([key, doc]) => {
      const link = document.createElement('a');
      link.href = doc.url;
      link.target = '_blank';
      link.download = `${customerFile.id}_${key}_${doc.filename || 'document.pdf'}`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    });

    addToast(`Downloading ${attached.length} government-ready PDF(s)...`, 'success');
  };

  const handleUploadDoc = async (fileId, docKey, filesInput = 'document.pdf') => {
    const file = myFiles.find(f => f.id === fileId);
    if (!file || !filesInput) return;

    const fileList = filesInput instanceof FileList || Array.isArray(filesInput)
      ? Array.from(filesInput)
      : [filesInput];
    if (fileList.length === 0) return;

    const allowedExts = ['pdf', 'jpg', 'jpeg', 'png', 'webp'];
    const allowedMimes = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

    showLoader(`Uploading ${fileList.length > 1 ? `${fileList.length} files` : 'document'} securely...`);
    try {
      const uploadedDocsList = [];

      for (const item of fileList) {
        if (typeof item === 'object' && item.name) {
          const fileExt = item.name?.split('.').pop()?.toLowerCase() || '';
          const isAllowed = allowedExts.includes(fileExt) || allowedMimes.includes(item.type?.toLowerCase());

          if (!isAllowed) {
            addToast(`File "${item.name}" invalid format. Only PDF & Images allowed.`, 'error');
            continue;
          }
          if (item.size > 2 * 1024 * 1024) {
            const sizeMB = (item.size / 1024 / 1024).toFixed(2);
            addToast(`File "${item.name}" (${sizeMB} MB) exceeds maximum 2 MB limit allowed.`, 'error');
            continue;
          }

          try {
            const existingSlot = file.documents?.[docKey];
            const existingCount = Array.isArray(existingSlot?.files) ? existingSlot.files.length : (existingSlot?.uploaded ? 1 : 0);
            const currentFileIndex = (fileList.length > 1 || existingCount > 0)
              ? existingCount + uploadedDocsList.length + 1
              : null;

            const uploadRes = await storageService.uploadCustomerDocument(item, fileId, docKey, {
              fileIndex: currentFileIndex
            });
            if (uploadRes?.success) {
              uploadedDocsList.push({
                filename: uploadRes.filename || item.name,
                url: uploadRes.publicUrl || uploadRes.url,
                sizeBytes: uploadRes.fileSize || item.size,
                size: formatFileSize(uploadRes.fileSize || item.size),
                uploaded: true,
                date: new Date().toISOString().split('T')[0]
              });
            }
          } catch (err) {
            console.warn('[StaffFiles] Cloudflare R2 upload error for', item.name, err);
            addToast(err.message || `Failed to upload ${item.name}`, 'error');
          }
        } else if (typeof item === 'string') {
          uploadedDocsList.push({
            filename: item,
            url: null,
            sizeBytes: null,
            size: 'Attached',
            uploaded: true,
            date: new Date().toISOString().split('T')[0]
          });
        }
      }

      if (uploadedDocsList.length > 0) {
        const existingSlot = file.documents?.[docKey];
        const updatedSlot = appendDocsToFileList(existingSlot, uploadedDocsList);

        const updatedDocs = {
          ...file.documents,
          [docKey]: updatedSlot
        };

        await updateCustomerFile(fileId, { documents: updatedDocs });

        if (selectedFileForDocs && selectedFileForDocs.id === fileId) {
          setSelectedFileForDocs(prev => ({ ...prev, documents: updatedDocs }));
        }

        addToast(
          uploadedDocsList.length > 1
            ? `${uploadedDocsList.length} documents attached`
            : `Document attached: ${uploadedDocsList[0].filename}`,
          'success'
        );
      }
    } catch (err) {
      addToast(err.message || 'Document save failed', 'error');
    } finally {
      hideLoader();
    }
  };

  const handleDeleteDoc = async (fileId, docKey, targetDocIdOrUrl = null) => {
    const file = customerFiles.find(f => f.id === fileId);
    if (!file) return;
    const slotData = file.documents?.[docKey];
    if (!slotData) return;

    showLoader('Removing document...');
    try {
      const fileList = normalizeDocList(slotData);
      const targetDoc = targetDocIdOrUrl
        ? fileList.find(f => f.id === targetDocIdOrUrl || f.url === targetDocIdOrUrl || f.filename === targetDocIdOrUrl)
        : null;

      if (targetDoc && (targetDoc.url || targetDoc.path)) {
        await storageService.deleteDocument(targetDoc.url || targetDoc.path);
      } else if (!targetDocIdOrUrl) {
        for (const f of fileList) {
          if (f.url || f.path) {
            await storageService.deleteDocument(f.url || f.path);
          }
        }
        await storageService.deleteCustomerDocument(docKey, fileId, 'sunvine-documents', slotData);
      }

      let updatedDocs = { ...(file.documents || {}) };
      if (targetDocIdOrUrl) {
        const updatedSlot = removeDocFromFileList(slotData, targetDocIdOrUrl);
        if (!updatedSlot.uploaded || updatedSlot.files.length === 0) {
          delete updatedDocs[docKey];
        } else {
          updatedDocs[docKey] = updatedSlot;
        }
      } else {
        delete updatedDocs[docKey];
      }

      await updateCustomerFile(fileId, { documents: updatedDocs });

      if (selectedFileForDocs && selectedFileForDocs.id === fileId) {
        setSelectedFileForDocs(prev => ({ ...prev, documents: updatedDocs }));
      }

      addToast('Document removed successfully', 'info');
    } catch (e) {
      console.error('[StaffFiles] handleDeleteDoc failed:', e);
      addToast(e.message || 'Failed to remove document', 'error');
    } finally {
      hideLoader();
    }
  };

  const handleCameraCapture = async (statsOrList) => {
    if (!selectedFileForDocs || !cameraTargetDoc || !statsOrList) return;
    const fileId = selectedFileForDocs.id;
    const docKey = cameraTargetDoc.key;
    const items = Array.isArray(statsOrList) ? statsOrList : [statsOrList];

    // Animate upload progress bar
    setCameraIsUploading(true);
    setCameraUploadProgress(10);
    const prog = setInterval(() => setCameraUploadProgress(p => Math.min(p + 8, 75)), 250);

    try {
      const uploadedDocsList = [];

      for (let i = 0; i < items.length; i++) {
        const stats = items[i];
        let fileUrl = null;
        let filename = stats.file?.name || stats.name || `${docKey}_media_${Date.now().toString(36)}_${i + 1}.${stats.isPdf ? 'pdf' : 'jpg'}`;
        let fileSize = stats.compressedSize || stats.file?.size || 0;

        if (stats.file) {
          try {
            const existingSlot = selectedFileForDocs?.documents?.[docKey];
            const existingCount = Array.isArray(existingSlot?.files) ? existingSlot.files.length : (existingSlot?.uploaded ? 1 : 0);
            const currentFileIndex = (items.length > 1 || existingCount > 0)
              ? existingCount + uploadedDocsList.length + 1
              : null;

            const uploadRes = await storageService.uploadCustomerDocument(stats.file, fileId, docKey, {
              fileIndex: currentFileIndex
            });
            if (uploadRes?.success) {
              fileUrl = uploadRes.publicUrl || uploadRes.url;
              filename = uploadRes.filename || stats.file.name;
              fileSize = uploadRes.fileSize || stats.file.size;
            }
          } catch (err) {
            console.warn('[StaffFiles] Media upload warning for', filename, err);
          }
        }

        uploadedDocsList.push({
          uploaded: true,
          filename,
          url: fileUrl,
          sizeBytes: fileSize,
          size: stats.compressedFormatted || formatFileSize(fileSize),
          originalSize: stats.originalFormatted,
          reduction: stats.reduction,
          dataUrl: fileUrl ? undefined : stats.dataUrl,
          date: new Date().toISOString().split('T')[0]
        });
      }

      clearInterval(prog);
      setCameraUploadProgress(100);
      await new Promise(r => setTimeout(r, 400)); // let bar reach 100

      if (uploadedDocsList.length > 0) {
        const existingSlot = selectedFileForDocs.documents?.[docKey];
        const updatedSlot = appendDocsToFileList(existingSlot, uploadedDocsList);
        const updatedDocs = { ...(selectedFileForDocs.documents || {}), [docKey]: updatedSlot };

        await updateCustomerFile(fileId, { documents: updatedDocs });
        setSelectedFileForDocs(prev => ({ ...prev, documents: updatedDocs }));
        setCameraTargetDoc(null);
        addToast(
          uploadedDocsList.length > 1
            ? `${uploadedDocsList.length} files attached to vault`
            : `File attached: ${uploadedDocsList[0].filename}`,
          'success'
        );
      }
    } catch (err) {
      clearInterval(prog);
      console.error('[StaffFiles] Media upload error:', err);
      addToast(err.message || 'Media upload failed', 'error');
    } finally {
      setCameraIsUploading(false);
      setCameraUploadProgress(0);
    }
  };

  const listPage = useListPage(filteredFiles, JSON.stringify([searchTerm,statusFilter,sourceFilter,financeFilter]));

  return (
    <div className="space-y-6 max-w-7xl mx-auto font-sans">
      <ListPagination pagination={listPage} />
      {/* Header with Quick "+ New Customer File" Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-surface-container-high pb-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-on-surface flex items-center gap-2">
            <span className="material-symbols-outlined text-primary text-[24px]">folder_shared</span>
            <span>My Customer Files &amp; Subsidies</span>
          </h1>
          <p className="text-xs text-secondary mt-1">
            Live Office Pipeline tracking: Follow each file from sourcing to document verification, DISCOM filing, and DBT subsidy clearance.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-container text-xs text-secondary">
            <span className="font-semibold text-primary">{filteredFiles.length}</span> of {myFiles.length} Files
          </div>
          <button
            onClick={() => setShowAddFileModal(true)}
            className="h-9 px-3.5 bg-primary-container hover:bg-primary text-on-primary-container hover:text-white font-semibold rounded-lg transition-all duration-150 flex items-center gap-1.5 shadow-sm text-xs cursor-pointer"
            type="button"
          >
            <span className="material-symbols-outlined text-[17px]">note_add</span>
            <span>+ New Customer File</span>
          </button>
        </div>
      </div>

      {/* Filters Bar: Status, Source Type, and Finance Type */}
      <div className="space-y-3 bg-surface p-3 sm:p-4 rounded-xl border border-surface-container-high shadow-xs">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          {/* Stage Filter Buttons */}
          <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
            {[
              { key: 'all', label: `All Stages (${activeFiles.length})` },
              { key: 'Sourced', label: '1. Sourced' },
              { key: 'Verification', label: '2. Verification' },
              { key: 'DISCOM Registered', label: '3. DISCOM Reg.' },
              { key: 'Subsidized', label: '4. Subsidized' },
              { key: 'Cancelled', label: `Cancelled (${cancelledFiles.length})`, isCancelledTab: true }
            ].map((t) => (
              <button
                key={t.key}
                onClick={() => setStatusFilter(t.key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${statusFilter === t.key
                  ? t.isCancelledTab
                    ? 'bg-rose-600 text-white shadow-xs'
                    : 'bg-primary text-on-primary shadow-xs'
                  : t.isCancelledTab
                    ? 'bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200'
                    : 'bg-surface-container-low text-secondary hover:text-on-surface'
                  }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Search Input & Live Sync */}
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-64">
              <span className="material-symbols-outlined absolute left-2.5 top-2 text-[16px] text-secondary">search</span>
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search customer, phone, consumer no..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-surface-container-high bg-surface-container-lowest focus:border-primary outline-none"
              />
            </div>

            <button
              type="button"
              onClick={async () => {
                if (isManualSyncing) return;
                setIsManualSyncing(true);
                try {
                  if (refreshCustomerFiles) {
                    await refreshCustomerFiles({ force: true });
                  }
                  addToast('Files updated successfully.', 'success');
                } catch (err) {
                  addToast('Refresh complete.', 'info');
                } finally {
                  setIsManualSyncing(false);
                }
              }}
              disabled={isManualSyncing}
              title="Refresh Files"
              className="px-2.5 py-1.5 bg-surface-container-low hover:bg-surface-container border border-surface-container-high text-on-surface rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer shadow-2xs shrink-0"
            >
              <span className={`material-symbols-outlined text-[16px] text-emerald-600 ${isManualSyncing ? 'animate-spin' : ''}`}>
                sync
              </span>
              <span className="hidden sm:inline text-[11px]">Refresh</span>
            </button>
          </div>
        </div>

        {/* Secondary Sub-filters: Source (Direct vs Dealer) & Finance (Cash vs Loan) */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-surface-container-high/60 text-xs">
          <span className="text-secondary font-semibold text-[11px] uppercase tracking-wider mr-1">Filter by:</span>

          {/* Source Filter Chips */}
          <div className="inline-flex rounded-lg border border-surface-container-high p-0.5 bg-surface-container-low">
            <button
              onClick={() => setSourceFilter('all')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${sourceFilter === 'all' ? 'bg-white shadow-2xs text-on-surface' : 'text-secondary hover:text-on-surface'
                }`}
            >
              All Sources
            </button>
            <button
              onClick={() => setSourceFilter('DIRECT_STAFF')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${sourceFilter === 'DIRECT_STAFF' ? 'bg-blue-600 text-white shadow-2xs' : 'text-blue-700 hover:text-blue-900'
                }`}
            >
              Direct Staff
            </button>
            <button
              onClick={() => setSourceFilter('DEALER')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${sourceFilter === 'DEALER' ? 'bg-purple-600 text-white shadow-2xs' : 'text-purple-700 hover:text-purple-900'
                }`}
            >
              Dealer Files
            </button>
          </div>

          {/* Finance Filter Chips */}
          <div className="inline-flex rounded-lg border border-surface-container-high p-0.5 bg-surface-container-low">
            <button
              onClick={() => setFinanceFilter('all')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${financeFilter === 'all' ? 'bg-white shadow-2xs text-on-surface' : 'text-secondary hover:text-on-surface'
                }`}
            >
              All Modes
            </button>
            <button
              onClick={() => setFinanceFilter('CASH')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${financeFilter === 'CASH' ? 'bg-emerald-600 text-white shadow-2xs' : 'text-emerald-700 hover:text-emerald-900'
                }`}
            >
              Cash Case
            </button>
            <button
              onClick={() => setFinanceFilter('LOAN')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${financeFilter === 'LOAN' ? 'bg-amber-600 text-white shadow-2xs' : 'text-amber-800 hover:text-amber-950'
                }`}
            >
              Solar Loan
            </button>
          </div>
        </div>
      </div>

      {/* Files Grid */}
      {customerFiles.length === 0 && isHardwareDbSyncing ? (
        <CustomerCardSkeleton count={6} />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {listPage.items.map((file) => {
            const docsCount = Object.values(file.documents || {}).filter((d) => d.uploaded).length;
            const statusColors = {
              'Sourced': 'bg-amber-100 text-amber-800 border-amber-200',
              'Verification': 'bg-blue-100 text-blue-800 border-blue-200',
              'DISCOM Registered': 'bg-purple-100 text-purple-800 border-purple-200',
              'Subsidized': 'bg-emerald-100 text-emerald-800 border-emerald-200',
              'Cancelled': 'bg-rose-100 text-rose-800 border-rose-200'
            };

            const isCancelled = file.status === 'Cancelled';
            const isHighlighted = file.id === highlightedFileId;
            const canEditOrCancel = file.status === 'Sourced' || isVerificationStaff;

            return (
              <div
                id={`file-card-${file.id}`}
                key={file.id}
                className={`rounded-xl p-5 border transition-all flex flex-col justify-between animate-in fade-in duration-200 ${isHighlighted
                  ? 'bg-emerald-950/20 border-emerald-500 shadow-xl shadow-emerald-500/20 ring-2 ring-emerald-500'
                  : isCancelled
                  ? 'bg-slate-50/70 border-rose-200 shadow-xs'
                  : 'bg-surface border-surface-container-high shadow-xs hover:shadow-md'
                  }`}
              >
                <div>
                  {isHighlighted && (
                    <div className="mb-3 px-3 py-1.5 bg-emerald-500/15 border border-emerald-500/40 rounded-lg text-xs font-bold text-emerald-400 flex items-center gap-1.5 animate-pulse">
                      <span className="material-symbols-outlined text-sm text-emerald-400">notifications_active</span>
                      <span>New Application Alert &bull; Opened from Push Notification</span>
                    </div>
                  )}
                  {/* Header */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap mb-1">
                        <span className="text-[11px] font-mono font-bold text-secondary">{file.id}</span>
                        <span className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase tracking-wider ${file.sourceType === 'DEALER' || file.source === 'DEALER'
                          ? 'bg-purple-100 text-purple-800 border border-purple-200'
                          : 'bg-blue-100 text-blue-800 border border-blue-200'
                          }`}>
                          {file.sourceType === 'DEALER' || file.source === 'DEALER' ? `Dealer (${file.dealerName || file.dealerId || 'Partner'})` : 'Direct Staff'}
                        </span>
                        <span className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase tracking-wider ${file.financeType === 'LOAN' || file.paymentMode === 'LOAN'
                          ? 'bg-amber-100 text-amber-800 border border-amber-200'
                          : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                          }`}>
                          {file.financeType === 'LOAN' || file.paymentMode === 'LOAN' ? `Loan (${file.loanBank ? file.loanBank.split(' ')[0] : 'Bank'})` : 'Cash Case'}
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-on-surface hover:text-primary transition-colors truncate">
                        {file.customerName}
                      </h3>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {!isCancelled && canEditOrCancel && (
                        <>
                          <button
                            type="button"
                            onClick={() => setFileToEdit(file)}
                            className="p-1 rounded-lg text-secondary hover:text-primary hover:bg-surface-container transition-colors cursor-pointer"
                            title="Edit Customer File"
                          >
                            <span className="material-symbols-outlined text-[18px]">edit_square</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setFileToCancel(file)}
                            className="p-1 rounded-lg text-secondary hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                            title="Cancel Customer File"
                          >
                            <span className="material-symbols-outlined text-[18px]">delete_outline</span>
                          </button>
                        </>
                      )}
                      <span className={`text-[11px] px-2.5 py-0.5 rounded-full border font-semibold shrink-0 ${statusColors[file.status] || 'bg-slate-100 text-slate-700 border-slate-200'}`}>
                        {file.status}
                      </span>
                    </div>
                  </div>

                  {/* Cancellation Banner */}
                  {isCancelled && (() => {
                    const retention = getCancellationRetentionStatus(file.cancelledAt);
                    return (
                      <div className="mt-2.5 p-2.5 bg-rose-50/90 border border-rose-200 rounded-lg text-xs text-rose-800 flex items-start gap-2">
                        <span className="material-symbols-outlined text-[16px] text-rose-600 shrink-0 mt-0.5">
                          {retention.isExpired ? 'lock_clock' : 'cancel'}
                        </span>
                        <div className="flex-1 min-w-0">
                          <div className="font-bold text-rose-900 flex items-center justify-between">
                            <span>File Cancelled</span>
                            {file.cancelledAt && (
                              <span className="text-[10px] text-rose-500 font-normal">
                                {new Date(file.cancelledAt).toLocaleDateString()}
                              </span>
                            )}
                          </div>

                          {/* 14-Day Retention Warning Badge */}
                          <div className={`mt-1.5 p-1.5 rounded-md flex items-center gap-1.5 text-[11px] font-semibold ${
                            retention.isExpired 
                              ? 'bg-rose-200/80 text-rose-950 border border-rose-300' 
                              : 'bg-amber-100 text-amber-900 border border-amber-300'
                          }`}>
                            <span className="material-symbols-outlined text-[14px]">
                              {retention.isExpired ? 'lock' : 'alarm'}
                            </span>
                            <span>
                              {retention.isExpired
                                ? 'Recovery period ended (Documents deleted)'
                                : `Restorable for ${retention.formattedRemaining} (Until ${retention.expiryDateFormatted})`}
                            </span>
                          </div>

                          <div className="text-[11px] text-rose-700 mt-1.5 break-words">
                            <span className="font-semibold">Reason:</span> {file.cancellationReason || file.cancellation_reason || (file.timeline?.slice().reverse().find(t => t.stage === 'CANCELLED' || t.title?.includes('Cancelled'))?.notes) || 'No reason specified'}
                          </div>
                          {(file.cancelledBy || file.timeline?.slice().reverse().find(t => t.stage === 'CANCELLED')?.actor) && (
                            <div className="text-[10px] text-rose-600 mt-0.5">
                              Cancelled by: <span className="font-medium">
                                {typeof (file.cancelledBy || file.timeline?.slice().reverse().find(t => t.stage === 'CANCELLED')?.actor) === 'object'
                                  ? (file.cancelledBy?.name || file.cancelledBy?.id || 'Authorized User')
                                  : (file.cancelledBy || file.timeline?.slice().reverse().find(t => t.stage === 'CANCELLED')?.actor)}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })()}

                  {/* Office Pipeline Stage Tracker */}
                  <div className="mt-3 p-2.5 rounded-xl bg-surface-container-low border border-surface-container-high/70 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-secondary flex items-center gap-1">
                        <span className="material-symbols-outlined text-[13px] text-primary">account_tree</span>
                        <span>Office Stage Tracking:</span>
                      </span>
                      <span className="font-bold text-primary font-mono text-[10px] uppercase truncate max-w-[140px]" title={file.currentStage || file.status}>
                        {file.currentStage ? file.currentStage.replace(/_/g, ' ') : file.status}
                      </span>
                    </div>
                    {/* Progress Step Bar */}
                    <div className="grid grid-cols-4 gap-1 text-[9px] font-bold text-center">
                      {[
                        { step: 1, label: 'Sourced', key: 'Sourced' },
                        { step: 2, label: 'Verify', key: 'Verification' },
                        { step: 3, label: 'DISCOM', key: 'DISCOM Registered' },
                        { step: 4, label: 'Subsidy', key: 'Subsidized' }
                      ].map((st) => {
                        const stageOrder = ['Sourced', 'Verification', 'DISCOM Registered', 'Subsidized'];
                        const currentIdx = stageOrder.indexOf(file.status);
                        const stepIdx = stageOrder.indexOf(st.key);
                        const isCompleted = stepIdx < currentIdx;
                        const isCurrent = stepIdx === currentIdx;

                        return (
                          <div
                            key={st.key}
                            className={`py-1 px-1 rounded flex items-center justify-center gap-0.5 border ${isCompleted
                              ? 'bg-emerald-100 border-emerald-300 text-emerald-800'
                              : isCurrent
                                ? 'bg-primary text-white border-primary shadow-2xs font-extrabold'
                                : 'bg-white/80 border-surface-container-high text-secondary/70'
                              }`}
                          >
                            {isCompleted ? (
                              <span className="material-symbols-outlined text-[11px] leading-none">check</span>
                            ) : (
                              <span>{st.step}.</span>
                            )}
                            <span className="truncate">{st.label}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Key Specs */}
                  <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                    <div className="bg-surface-container-low p-2 rounded-lg">
                      <span className="text-[10px] text-secondary block">Connection / DISCOM</span>
                      <span className="font-bold text-on-surface">{file.discom}</span>
                      <span className="text-[11px] text-secondary block truncate">{file.consumerNo || 'No Consumer No'}</span>
                    </div>
                    <div className="bg-surface-container-low p-2 rounded-lg">
                      <span className="text-[10px] text-secondary block">System Capacity</span>
                      <span className="font-bold text-emerald-600">{file.solarSystemKw} kW Solar</span>
                      <span className="text-[11px] text-secondary block">{file.sanctionedLoadKw} kW Load</span>
                    </div>
                  </div>

                  {/* Contact & Location */}
                  <div className="mt-3 space-y-1.5 text-xs text-secondary">
                    <div className="flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[15px] text-primary">call</span>
                      <a href={`tel:${file.phone}`} className="hover:underline text-on-surface font-semibold">
                        {file.phone}
                      </a>
                    </div>
                    <div className="flex items-center gap-1.5 truncate">
                      <span className="material-symbols-outlined text-[15px] text-secondary">location_on</span>
                      <span className="truncate">{file.address}</span>
                    </div>
                    {file.notes && (
                      <div className="p-2 rounded bg-amber-50/70 border border-amber-200/50 text-amber-900 text-[11px] mt-2">
                        <strong>Note:</strong> {file.notes}
                      </div>
                    )}
                  </div>

                  {/* Document Status - Dynamic by Category */}
                  {(() => {
                    const docCompletion = getFileDocsCompletion ? getFileDocsCompletion(file) : getDocumentCompletion(file, masterDocRegistry, categoryDocRules);
                    const docList = getFileDocuments ? getFileDocuments(file) : getDocumentListForFile(file, masterDocRegistry, categoryDocRules);
                    const schemaKey = getDocumentSchemaKey(file);
                    const schemaInfo = DOCUMENT_SCHEMAS[schemaKey];

                    return (
                      <div className="mt-4 pt-3 border-t border-surface-container-high">
                        <div className="flex items-center justify-between text-xs mb-1.5">
                          <span className="text-secondary font-medium flex items-center gap-1">
                            <span className="material-symbols-outlined text-[14px] text-primary">folder_open</span>
                            <span>{schemaInfo?.shortLabel || 'Docs'}</span>
                          </span>
                          <span className="text-emerald-700 font-bold text-[11px]">{docCompletion.uploaded} / {docCompletion.total} Attached</span>
                        </div>
                        <div className={`grid gap-1 text-center ${docList.length <= 4 ? 'grid-cols-4' : (docList.length <= 6 ? 'grid-cols-3 sm:grid-cols-6' : 'grid-cols-4 sm:grid-cols-8')}`}>
                          {docList.map((doc) => {
                            const isUp = Boolean(file.documents?.[doc.key]?.uploaded || (doc.alias && file.documents?.[doc.alias]?.uploaded));
                            return (
                              <div
                                key={doc.key}
                                title={`${doc.label}: ${isUp ? 'Uploaded' : 'Pending'}`}
                                className={`py-1 px-1 rounded text-[9px] font-semibold border truncate ${isUp
                                  ? 'bg-emerald-100 border-emerald-300 text-emerald-800'
                                  : 'bg-surface-container-low border-surface-container-high text-secondary/60'
                                  }`}
                              >
                                <span className="truncate w-full">{doc.label.split(' ')[0]}</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}
                </div>

                {/* Action Buttons */}
                <div className="mt-4 pt-3 border-t border-surface-container-high flex items-center justify-between gap-2 flex-wrap">
                  {isCancelled ? (() => {
                    const retention = getCancellationRetentionStatus(file.cancelledAt);
                    return (
                      <>
                        <button
                          type="button"
                          onClick={() => setSelectedFileForTimeline(file)}
                          className="py-1.5 px-2 bg-surface-container-low hover:bg-surface-container text-on-surface text-xs font-bold rounded-lg flex items-center justify-center gap-1 transition-colors cursor-pointer"
                          title="View History Timeline"
                        >
                          <span className="material-symbols-outlined text-[15px]">timeline</span>
                          <span>Timeline</span>
                        </button>

                        {retention.isExpired ? (
                          <button
                            type="button"
                            disabled
                            className="flex-1 py-1.5 px-3 bg-surface-container-low border border-surface-container text-secondary text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 cursor-not-allowed opacity-60"
                            title="14-day recovery window has expired. This file cannot be restored."
                          >
                            <span className="material-symbols-outlined text-[16px]">lock</span>
                            <span>Recovery Locked</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await restoreCustomerFile(file.id);
                                addToast(`Customer file ${file.id} restored to active pipeline`, 'success');
                              } catch (err) {
                                addToast(err?.message || 'Failed to restore file', 'error');
                              }
                            }}
                            className="flex-1 py-1.5 px-3 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                            title={`Restore to active pipeline (${retention.formattedRemaining} remaining)`}
                          >
                            <span className="material-symbols-outlined text-[16px]">history</span>
                            <span>Restore File</span>
                          </button>
                        )}
                      </>
                    );
                  })() : (
                    <>
                      <button
                        type="button"
                        onClick={() => setSelectedFileForTimeline(file)}
                        className="py-1.5 px-2 bg-primary-container/15 hover:bg-primary-container/25 text-primary text-xs font-bold rounded-lg flex items-center justify-center gap-1 transition-colors cursor-pointer"
                        title="View Timeline & Advance Stage"
                      >
                        <span className="material-symbols-outlined text-[15px]">timeline</span>
                        <span>Timeline</span>
                      </button>

                      <button
                        onClick={() => setSelectedFileForDocs(file)}
                        className="py-1.5 px-2 bg-surface-container-low hover:bg-surface-container text-on-surface text-xs font-semibold rounded-lg flex items-center justify-center gap-1 transition-colors cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[15px] text-primary">upload_file</span>
                        <span>Docs (Optional)</span>
                      </button>

                      <select
                        value={file.status}
                        onChange={async (e) => {
                          const status = e.target.value;
                          try {
                            await updateFileStatus(file.id, status);
                            addToast('Customer file status updated', 'success');
                          } catch (err) {
                            addToast(err.message || 'Status update failed', 'error');
                          }
                        }}
                        className="px-2 py-1.5 rounded-lg border border-surface-container-high bg-surface-container-lowest text-xs font-bold text-on-surface focus:outline-none focus:border-primary cursor-pointer"
                      >
                        <option value="Sourced">Sourced</option>
                        <option value="Verification">Verification</option>
                        <option value="DISCOM Registered">DISCOM Reg.</option>
                        <option value="Subsidized">Subsidized</option>
                      </select>
                    </>
                  )}

                  <a
                    href={`https://wa.me/${file.phone.replace(/\D/g, '')}?text=Hello%20${encodeURIComponent(file.customerName)},%20I%20am%20${encodeURIComponent(currentStaff?.name || 'Sunvine Solar Officer')}%20from%20Sunvine%20Renewable%20regarding%20your%20${file.solarSystemKw}kW%20rooftop%20solar%20file.`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-1.5 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 rounded-lg transition-colors"
                    title="WhatsApp"
                  >
                    <span className="material-symbols-outlined text-[17px]">chat</span>
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {filteredFiles.length === 0 && !(customerFiles.length === 0 && isHardwareDbSyncing) && (
        <div className="bg-surface rounded-xl p-12 text-center border border-surface-container-high text-secondary">
          <span className="material-symbols-outlined text-4xl text-secondary/40 mb-2">folder_off</span>
          <p className="text-sm">No customer files match your search criteria.</p>
        </div>
      )}

      {/* MODAL: CREATE NEW CUSTOMER FILE */}
      {showAddFileModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface border border-surface-container-high rounded-2xl w-full max-w-xl p-6 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto text-on-surface">
            <div className="flex items-center justify-between border-b border-surface-container-high pb-3">
              <h2 className="text-lg font-bold text-on-surface flex items-center gap-2">
                <span className="material-symbols-outlined text-primary">note_add</span>
                <span>Create New Customer File</span>
              </h2>
              <button
                type="button"
                onClick={() => setShowAddFileModal(false)}
                className="text-secondary hover:text-on-surface cursor-pointer"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={handleCreateCustomerFile} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-secondary mb-1">Customer Name *</label>
                  <input
                    type="text"
                    required
                    value={newCustName}
                    onChange={(e) => setNewCustName(e.target.value)}
                    placeholder="e.g. Bharatbhai M. Patel"
                    className="w-full bg-surface-container-lowest border border-surface-container-high rounded-lg px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-primary"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-secondary mb-1">Mobile *</label>
                  <input
                    type="tel"
                    required
                    value={newCustPhone}
                    onChange={(e) => setNewCustPhone(e.target.value)}
                    placeholder="+91 98250 99881"
                    className="w-full bg-surface-container-lowest border border-surface-container-high rounded-lg px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-primary"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-secondary mb-1">Site Address</label>
                <input
                  type="text"
                  value={newCustAddress}
                  onChange={(e) => setNewCustAddress(e.target.value)}
                  placeholder="Plot 10, Suryam Residency, Ring Road, Ahmedabad"
                  className="w-full bg-surface-container-lowest border border-surface-container-high rounded-lg px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-primary"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-secondary mb-1">DISCOM</label>
                  <select
                    value={newCustDiscom}
                    onChange={(e) => setNewCustDiscom(e.target.value)}
                    className="w-full bg-surface-container-lowest border border-surface-container-high rounded-lg px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-primary"
                  >
                    <option value="UGVCL">UGVCL (Uttar Gujarat)</option>
                    <option value="PGVCL">PGVCL (Paschim Gujarat)</option>
                    <option value="DGVCL">DGVCL (Dakshin Gujarat)</option>
                    <option value="MGVCL">MGVCL (Madhya Gujarat)</option>
                    <option value="Torrent Power">Torrent Power</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-secondary mb-1">Consumer No (Optional)</label>
                  <input
                    type="text"
                    value={newCustConsumerNo}
                    onChange={(e) => setNewCustConsumerNo(e.target.value)}
                    placeholder="e.g. 03901/12345/6"
                    className="w-full bg-surface-container-lowest border border-surface-container-high rounded-lg px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-primary"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-secondary mb-1">Project Category *</label>
                  <select
                    value={newCustCategory}
                    onChange={(e) => setNewCustCategory(e.target.value)}
                    className="w-full bg-surface-container-lowest border border-surface-container-high rounded-lg px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-primary font-medium cursor-pointer"
                  >
                    <option value="residential">Residential Rooftop</option>
                    <option value="commercial">Commercial & Industrial (C&I)</option>
                    <option value="common_meter">Housing Society / Common Meter</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-secondary mb-1">Proposed Solar (kW) *</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.5"
                    value={newCustSolarKw}
                    onChange={(e) => setNewCustSolarKw(e.target.value)}
                    className="w-full bg-surface-container-lowest border border-surface-container-high rounded-lg px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-primary"
                  />
                </div>
              </div>

              {/* Customer Email & Payment / Case Type */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-xs font-semibold text-secondary mb-1">Customer Email ID (Optional)</label>
                  <input
                    type="email"
                    value={newCustEmail}
                    onChange={(e) => setNewCustEmail(e.target.value)}
                    placeholder="customer@example.com"
                    className="w-full bg-surface-container-lowest border border-surface-container-high rounded-lg px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-primary"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-secondary mb-1">Payment / Case Type</label>
                  <select
                    value={newCustFinanceType}
                    onChange={(e) => setNewCustFinanceType(e.target.value)}
                    className="w-full bg-surface-container-lowest border border-surface-container-high rounded-lg px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-primary font-medium cursor-pointer"
                  >
                    <option value="CASH">100% Cash / Self Paid</option>
                    <option value="BANK_LOAN">Bank Loan (Nationalized / Commercial Bank)</option>
                    <option value="FINANCE_LOAN">Finance Loan (NBFC / FinTech Partner)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-xs font-semibold text-secondary mb-1">Source Type</label>
                  <select
                    value={newCustSourceType}
                    onChange={(e) => setNewCustSourceType(e.target.value)}
                    className="w-full bg-surface-container-lowest border border-surface-container-high rounded-lg px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-primary"
                  >
                    <option value="DIRECT_STAFF">Direct Sales Lead</option>
                    <option value="DEALER">Dealer Network Partner</option>
                  </select>
                </div>
              </div>

              {newCustSourceType === 'DEALER' && (
                <div>
                  <label className="block text-xs font-semibold text-purple-700 mb-1">Associated Dealer</label>
                  <select
                    value={newCustDealerId}
                    onChange={(e) => setNewCustDealerId(e.target.value)}
                    className="w-full bg-purple-50/40 border border-purple-200 rounded-lg px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-purple-500"
                  >
                    <option value="">-- Select Dealer Partner --</option>
                    {(dealers || []).map((d) => (
                      <option key={d.id} value={d.id}>{d.firmName || d.name} ({d.id})</option>
                    ))}
                  </select>
                </div>
              )}

              {(newCustFinanceType === 'LOAN' || newCustFinanceType === 'BANK_LOAN' || newCustFinanceType === 'FINANCE_LOAN') && (
                <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-amber-900 flex items-center gap-1">
                      <span className="material-symbols-outlined text-[15px] text-amber-700">account_balance</span>
                      <span>{newCustFinanceType === 'FINANCE_LOAN' ? 'NBFC Loan Details' : 'Bank Loan Details'}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowBankModal(true)}
                      className="text-[11px] text-primary font-bold hover:underline flex items-center gap-0.5 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[13px]">manage_search</span>
                      <span>Browse 40+ Official Banks</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-amber-900 mb-1">Financing Bank / NBFC</label>
                      <div className="flex gap-1.5">
                        <select
                          value={newCustLoanBank}
                          onChange={(e) => setNewCustLoanBank(e.target.value)}
                          className="flex-1 bg-white border border-amber-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-amber-500 cursor-pointer"
                        >
                          {GROUPED_SOLAR_BANKS.map((group) => (
                            <optgroup key={group.category} label={group.label}>
                              {group.banks.map((b) => (
                                <option key={b.id} value={b.name}>
                                  {b.name} ({b.interestRate.split(' ')[0]})
                                </option>
                              ))}
                            </optgroup>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => setShowBankModal(true)}
                          className="px-2 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-xs font-bold flex items-center justify-center shrink-0 cursor-pointer"
                          title="Browse All 40+ Banks"
                        >
                          <span className="material-symbols-outlined text-[15px]">search</span>
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-amber-900 mb-1">Loan Ref / App # (Optional)</label>
                      <input
                        type="text"
                        value={newCustLoanRef}
                        onChange={(e) => setNewCustLoanRef(e.target.value)}
                        placeholder="e.g. SBI-2026-9812"
                        className="w-full bg-white border border-amber-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-amber-500"
                      />
                    </div>
                  </div>

                  {/* Co-Applicant Fields */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 border-t border-amber-200/60">
                    <div>
                      <label className="block text-[11px] font-semibold text-amber-900 mb-1">Co-Applicant Name (Optional)</label>
                      <input
                        type="text"
                        value={newCustCoApplicantName}
                        onChange={(e) => setNewCustCoApplicantName(e.target.value)}
                        placeholder="e.g. Sunitaben B. Patel"
                        className="w-full bg-white border border-amber-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-amber-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-amber-900 mb-1">Co-Applicant Mobile (Optional)</label>
                      <input
                        type="tel"
                        value={newCustCoApplicantPhone}
                        onChange={(e) => setNewCustCoApplicantPhone(e.target.value)}
                        placeholder="+91 98765 43210"
                        className="w-full bg-white border border-amber-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-amber-500"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-surface-container-high">
                <button
                  type="button"
                  onClick={() => setShowAddFileModal(false)}
                  className="px-4 py-2 bg-surface-container-low text-secondary hover:text-on-surface text-xs font-semibold rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-primary hover:bg-primary-container text-on-primary text-xs font-bold rounded-lg shadow-sm cursor-pointer"
                >
                  Create Customer File
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DYNAMIC DOCUMENT VAULT MODAL (Residential, Bank Loan, Finance Loan) */}
      {selectedFileForDocs && (() => {
        const docList = getFileDocuments ? getFileDocuments(selectedFileForDocs) : getDocumentListForFile(selectedFileForDocs, masterDocRegistry, categoryDocRules);
        const schemaKey = getDocumentSchemaKey(selectedFileForDocs);
        const schema = DOCUMENT_SCHEMAS[schemaKey];
        const docCompletion = getFileDocsCompletion ? getFileDocsCompletion(selectedFileForDocs) : getDocumentCompletion(selectedFileForDocs, masterDocRegistry, categoryDocRules);

        return (
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
            <div className="bg-surface border border-surface-container-high rounded-2xl w-full max-w-3xl p-4 sm:p-6 shadow-2xl space-y-4 sm:space-y-5 my-6 sm:my-8 max-h-[90vh] overflow-y-auto">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between border-b border-surface-container-high pb-3 sm:pb-4 gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-mono font-bold text-primary">{selectedFileForDocs.id}</span>
                    <span className="text-[10px] sm:text-[11px] px-2 py-0.5 rounded-full font-bold bg-primary-container/20 text-primary border border-primary/30">
                      {schema?.label || 'Document Vault'}
                    </span>
                    <span className="text-[10px] sm:text-[11px] px-2 py-0.5 rounded-full font-semibold bg-surface-container text-on-surface">
                      {docCompletion.uploaded} of {docCompletion.total} Attached
                    </span>
                  </div>

                  <h3 className="text-lg sm:text-xl font-bold text-on-surface mt-1 truncate">
                    {selectedFileForDocs.customerName} — Document Vault
                  </h3>

                  {/* Customer Metadata Bar */}
                  <div className="flex items-center gap-x-3 gap-y-1 text-xs text-secondary mt-1 flex-wrap">
                    <span>Mobile: <strong className="text-on-surface font-semibold">{selectedFileForDocs.phone}</strong></span>
                    {selectedFileForDocs.email && (
                      <span>Email: <strong className="text-on-surface font-semibold">{selectedFileForDocs.email}</strong></span>
                    )}
                    {selectedFileForDocs.consumerNo && (
                      <span>Consumer No: <strong className="text-on-surface">{selectedFileForDocs.consumerNo}</strong></span>
                    )}
                    <span>System: <strong className="text-primary font-bold">{selectedFileForDocs.solarSystemKw} kW</strong></span>
                    {selectedFileForDocs.coApplicantName && (
                      <span>Co-Applicant: <strong className="text-on-surface">{selectedFileForDocs.coApplicantName}</strong></span>
                    )}
                  </div>
                </div>

                <button
                  onClick={() => setSelectedFileForDocs(null)}
                  className="self-end sm:self-start text-secondary hover:text-on-surface cursor-pointer p-1 rounded-lg hover:bg-surface-container"
                >
                  <span className="material-symbols-outlined">close</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-3.5">
                {docList.map((doc) => {
                  const dData = selectedFileForDocs.documents?.[doc.key] || (doc.alias ? selectedFileForDocs.documents?.[doc.alias] : null);
                  const attachedFiles = normalizeDocList(dData);
                  const isUp = attachedFiles.length > 0;

                  return (
                    <div
                      key={doc.key}
                      className={`p-3.5 rounded-xl border flex flex-col justify-between transition-all ${isUp ? 'bg-surface-container-low/90 border-primary/40' : 'bg-surface-container-low border-surface-container-high'
                        }`}
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="material-symbols-outlined text-[20px] text-primary shrink-0">
                              {doc.icon || 'description'}
                            </span>
                            <div className="min-w-0">
                              <span className="text-xs font-bold text-on-surface truncate block">{doc.label}</span>
                              <p className="text-[10px] text-secondary leading-tight">{doc.category} &bull; {doc.description}</p>
                            </div>
                          </div>
                          <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider shrink-0 ${isUp
                            ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/20'
                            : doc.mandatory
                              ? 'bg-amber-500/15 text-amber-400 border border-amber-500/20'
                              : 'bg-surface-container text-secondary border border-surface-container-high'
                            }`}>
                            {isUp ? (attachedFiles.length > 1 ? `${attachedFiles.length} Attached` : 'Attached') : (doc.mandatory ? 'Pending' : 'Optional')}
                          </span>
                        </div>

                        {/* LIST OF ATTACHED DOCUMENTS WITH INDIVIDUAL PREVIEW & REMOVE */}
                        {isUp && (
                          <div className="space-y-1.5 pt-1">
                            {attachedFiles.map((fileItem, fIdx) => (
                              <div
                                key={fileItem.id || fileItem.url || fIdx}
                                className="p-2 rounded-lg bg-surface-container-lowest border border-surface-container flex items-center justify-between gap-2 text-xs hover:border-primary/30 transition-colors"
                              >
                                <div className="flex items-center gap-2 min-w-0 flex-1">
                                  <span className="material-symbols-outlined text-primary text-[16px] shrink-0">
                                    {fileItem.filename?.toLowerCase().endsWith('.pdf') ? 'picture_as_pdf' : 'image'}
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    <div className="break-all text-[11px] font-mono text-on-surface font-semibold leading-tight truncate" title={fileItem.filename}>
                                      {fileItem.filename}
                                    </div>
                                    <div className="text-[10px] text-secondary font-mono flex items-center gap-2 mt-0.5">
                                      <span>{fileItem.size || 'Optimized'}</span>
                                      <span>&bull;</span>
                                      <span>{fileItem.date || 'Today'}</span>
                                    </div>
                                  </div>
                                </div>

                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => setPreviewDoc({
                                      title: `${doc.label} (${fileItem.filename})`,
                                      filename: fileItem.filename || 'document.pdf',
                                      url: fileItem.url || fileItem.dataUrl
                                    })}
                                    className="p-1 rounded-md text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                                    title="View Preview"
                                  >
                                    <span className="material-symbols-outlined text-[16px]">visibility</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteDoc(selectedFileForDocs.id, doc.key, fileItem.id || fileItem.url || fileItem.filename)}
                                    className="p-1 rounded-md text-error hover:bg-error/10 transition-colors cursor-pointer"
                                    title="Remove this document"
                                  >
                                    <span className="material-symbols-outlined text-[16px]">delete</span>
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Action buttons (Add file / Camera) */}
                      <div className="mt-3 pt-2 border-t border-surface-container flex items-center gap-2 text-[11px]">
                        {isUp ? (
                          <div className="flex items-center gap-2 w-full">
                            <button
                              type="button"
                              onClick={() => setCameraTargetDoc(doc)}
                              className="flex-1 py-1.5 px-2.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 font-semibold text-center cursor-pointer transition-colors flex items-center justify-center gap-1.5 border border-emerald-500/30 shadow-2xs"
                              title="Upload another photo or PDF"
                            >
                              <span className="material-symbols-outlined text-[16px]">add_circle</span>
                              <span>Add More Media / PDF</span>
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2 w-full">
                            <button
                              type="button"
                              onClick={() => setCameraTargetDoc(doc)}
                              className="flex-1 py-2 px-3 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface font-semibold text-center cursor-pointer transition-colors flex items-center justify-center gap-2 border border-surface-container-highest shadow-2xs hover:border-primary/40"
                              title="Upload photos or PDF document"
                            >
                              <span className="material-symbols-outlined text-[16px] text-primary">upload_file</span>
                              <span>Upload Document / Media {doc.mandatory ? '' : '(Optional)'}</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-between pt-4 border-t border-surface-container-high gap-3 flex-wrap">
                <button
                  type="button"
                  onClick={() => handleDownloadGovtPack(selectedFileForDocs)}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer shadow-sm"
                >
                  <span className="material-symbols-outlined text-[16px]">download</span>
                  <span>Download Government PDF Pack</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedFileForDocs(null)}
                  className="px-4 py-2 bg-primary text-on-primary text-xs font-bold rounded-lg transition-colors cursor-pointer shadow-xs flex items-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-[16px]">check_circle</span>
                  <span>Done / Skip (Upload Later)</span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* RICH DOCUMENT PREVIEW & INSPECTION MODAL */}
      {previewDoc && (
        <DocumentPreviewModal
          doc={previewDoc}
          onClose={() => setPreviewDoc(null)}
        />
      )}

      {/* TIMELINE & ATTRIBUTION MODAL */}
      {selectedFileForTimeline && (
        <CustomerFileDetailModal
          file={selectedFileForTimeline}
          onClose={() => setSelectedFileForTimeline(null)}
        />
      )}

      {/* MODAL: BROWSE ALL 40+ OFFICIAL SOLAR LOAN BANKS & FINTECHS */}
      <SolarBankSelectorModal
        isOpen={showBankModal}
        onClose={() => setShowBankModal(false)}
        selectedBankName={newCustLoanBank}
        onSelectBank={(selectedName) => setNewCustLoanBank(selectedName)}
      />

      {/* CAMERA CAPTURE MODAL */}
      {cameraTargetDoc && (
        <CameraCaptureModal
          isOpen={Boolean(cameraTargetDoc)}
          onClose={() => setCameraTargetDoc(null)}
          onCapture={handleCameraCapture}
          documentLabel={cameraTargetDoc.label}
          isUploading={cameraIsUploading}
          uploadProgress={cameraUploadProgress}
          maxPhotos={5}
        />
      )}

      {/* EDIT CUSTOMER FILE MODAL */}
      {fileToEdit && (
        <EditCustomerFileModal
          file={fileToEdit}
          isOpen={Boolean(fileToEdit)}
          onClose={() => setFileToEdit(null)}
          onSave={async (fileId, updatedFields) => {
            await editCustomerFile(fileId, updatedFields);
          }}
        />
      )}

      {/* CANCEL CUSTOMER FILE MODAL */}
      {fileToCancel && (
        <CancelCustomerFileModal
          file={fileToCancel}
          isOpen={Boolean(fileToCancel)}
          isAdmin={false}
          onClose={() => setFileToCancel(null)}
          onCancelFile={async (fileId, reason) => {
            await cancelCustomerFile(fileId, reason);
          }}
          onSoftDelete={async (fileId) => {
            await softDeleteCustomerFile(fileId);
          }}
        />
      )}
    </div>
  );
}
