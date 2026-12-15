import { useCallback, useEffect, useState } from 'react';
import { Building2, Download, Eye, Search, ShieldCheck, Trash2 } from 'lucide-react';
import { extractApiError } from '../../api/client';
import { franchiseApi, workerApi } from '../../api/services';
import { downloadWorkerDocumentFile } from '../../utils/documentDownload';
import {
  AlertBanner,
  Button,
  Card,
  ConfirmDialog,
  DataTable,
  Input,
  Modal,
  PageHeader,
  Select,
  StatusBadge,
} from '../../components/common';

export default function AdminWorkersPage() {
  const [workers, setWorkers] = useState([]);
  const [franchises, setFranchises] = useState([]);
  const [meta, setMeta] = useState(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState('');

  // Details & Document Review Modal
  const [detailWorker, setDetailWorker] = useState(null);
  const [reviewingDocId, setReviewingDocId] = useState('');
  const [downloadingDocId, setDownloadingDocId] = useState('');
  const [deletingDocId, setDeletingDocId] = useState('');
  const [confirmDeleteDoc, setConfirmDeleteDoc] = useState(null);

  // Status Modal
  const [statusModal, setStatusModal] = useState(null);
  const [statusForm, setStatusForm] = useState({ verificationStatus: 'APPROVED', isActive: true });

  // Franchise Reassignment Modal
  const [assignModal, setAssignModal] = useState(null);
  const [targetFranchiseId, setTargetFranchiseId] = useState('');

  const loadWorkers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [wRes, fRes] = await Promise.all([
        workerApi.list({
          page,
          limit: 10,
          ...(search.trim() ? { search: search.trim() } : {}),
          ...(statusFilter ? { verificationStatus: statusFilter } : {}),
        }),
        franchiseApi.list({ limit: 50 }),
      ]);
      setWorkers(wRes.data || []);
      setMeta(wRes.meta || null);
      setFranchises(fRes.data || []);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter]);

  useEffect(() => {
    loadWorkers();
  }, [loadWorkers]);

  const openDetails = async (workerId) => {
    try {
      const res = await workerApi.getById(workerId);
      setDetailWorker(res.data);
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleReviewDoc = async (docId, status) => {
    if (!detailWorker) return;
    setReviewingDocId(docId);
    try {
      await workerApi.reviewDocument(detailWorker.id, docId, { status });
      const res = await workerApi.getById(detailWorker.id);
      setDetailWorker(res.data);
      setSuccess(`Document marked ${status}.`);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setReviewingDocId('');
    }
  };

  const handleDownloadDoc = async (doc) => {
    if (!detailWorker) return;
    setDownloadingDocId(doc.id);
    setError(null);
    try {
      await downloadWorkerDocumentFile(detailWorker.id, doc);
    } catch (err) {
      setError(err);
    } finally {
      setDownloadingDocId('');
    }
  };

  const handleDeleteDoc = async () => {
    if (!detailWorker || !confirmDeleteDoc) return;
    setDeletingDocId(confirmDeleteDoc.id);
    setError(null);
    try {
      await workerApi.deleteDocument(detailWorker.id, confirmDeleteDoc.id);
      setConfirmDeleteDoc(null);
      const res = await workerApi.getById(detailWorker.id);
      setDetailWorker(res.data);
      setSuccess('Document deleted.');
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setDeletingDocId('');
    }
  };

  const handleUpdateStatus = async (e) => {
    e.preventDefault();
    if (!statusModal) return;
    try {
      await workerApi.setStatus(statusModal.id, statusForm);
      setStatusModal(null);
      setSuccess('Worker status updated.');
      loadWorkers();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleReassignFranchise = async (e) => {
    e.preventDefault();
    if (!assignModal || !targetFranchiseId) return;
    try {
      await workerApi.assignFranchise(assignModal.id, { franchiseId: targetFranchiseId });
      setAssignModal(null);
      setSuccess('Worker reassigned to franchise.');
      loadWorkers();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const columns = [
    {
      key: 'fullName',
      header: 'Worker',
      render: (row) => (
        <div>
          <p className="font-medium text-slate-900">{row.user?.fullName}</p>
          <p className="text-xs text-slate-500">{row.user?.phone}</p>
        </div>
      ),
    },
    {
      key: 'franchise',
      header: 'Franchise / Territory',
      render: (row) => `${row.franchise?.businessName || '—'} (${row.territory?.code || ''})`,
    },
    {
      key: 'experienceYears',
      header: 'Exp (Yrs)',
    },
    {
      key: 'verificationStatus',
      header: 'Verification',
      render: (row) => <StatusBadge status={row.verificationStatus} />,
    },
    {
      key: 'isActive',
      header: 'Active',
      render: (row) => <StatusBadge status={row.user?.isActive ? 'ACTIVE' : 'INACTIVE'} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (row) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <Button variant="secondary" size="sm" icon={Eye} onClick={() => openDetails(row.id)}>
            Details
          </Button>
          <Button
            variant="secondary"
            size="sm"
            icon={ShieldCheck}
            onClick={() => {
              setStatusModal(row);
              setStatusForm({
                verificationStatus: row.verificationStatus,
                isActive: row.user?.isActive ?? true,
              });
            }}
          >
            Status
          </Button>
          <Button
            variant="secondary"
            size="sm"
            icon={Building2}
            onClick={() => {
              setAssignModal(row);
              setTargetFranchiseId(row.franchiseId);
            }}
          >
            Franchise
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Worker Management"
        subtitle="Review worker documents, manage verification & active status, and assign franchises."
      />

      {error && (
        <AlertBanner variant="error" message={error.message} onClose={() => setError(null)} />
      )}
      {success && (
        <AlertBanner variant="success" message={success} onClose={() => setSuccess('')} />
      )}

      <Card bodyClassName="p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <Input
              type="text"
              value={search}
              onChange={(e) => {
                setPage(1);
                setSearch(e.target.value);
              }}
              placeholder="Search worker name or mobile..."
              className="pl-9"
            />
          </div>
          <Select
            value={statusFilter}
            onChange={(e) => {
              setPage(1);
              setStatusFilter(e.target.value);
            }}
            className="sm:w-64"
          >
          <option value="">All Verification Statuses</option>
          <option value="PENDING">Pending</option>
          <option value="UNDER_REVIEW">Under Review</option>
          <option value="APPROVED">Approved</option>
          <option value="REJECTED">Rejected</option>
          <option value="SUSPENDED">Suspended</option>
          </Select>
        </div>
      </Card>

      <DataTable
        columns={columns}
        rows={workers}
        loading={loading}
        meta={meta}
        onPageChange={setPage}
        emptyTitle="No workers found"
        emptyDescription="Registered service providers will appear here."
      />

      {/* Details & Document Review Modal */}
      <Modal
        isOpen={Boolean(detailWorker)}
        onClose={() => setDetailWorker(null)}
        title={detailWorker?.user?.fullName || 'Worker Details'}
        maxWidth="max-w-2xl"
      >
        {detailWorker && (
          <div className="space-y-5 text-sm">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4">
              <div>
                <p className="text-xs text-slate-500">Phone</p>
                <p className="font-medium">{detailWorker.user?.phone}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Franchise</p>
                <p className="font-medium">{detailWorker.franchise?.businessName}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Completed Jobs</p>
                <p className="font-medium">{detailWorker.completedJobs}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Rating</p>
                <p className="font-medium">{detailWorker.ratingAvg} ({detailWorker.totalRatings})</p>
              </div>
            </div>

            <div>
              <h4 className="mb-2 font-semibold text-slate-900">Documents</h4>
              {(detailWorker.documents || []).length === 0 ? (
                <p className="text-xs text-slate-500">No documents uploaded.</p>
              ) : (
                <div className="space-y-2">
                  {detailWorker.documents.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3"
                    >
                      <div>
                        <p className="font-medium text-slate-900">{doc.documentType}</p>
                        <p className="text-xs text-slate-500">
                          {doc.documentNumber || 'No number'} · {doc.verificationNote || 'Uploaded'}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge status={doc.status} />
                        <button
                          type="button"
                          disabled={downloadingDocId === doc.id}
                          onClick={() => handleDownloadDoc(doc)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                        >
                          <Download className="h-3.5 w-3.5" />
                          {downloadingDocId === doc.id ? 'Downloading...' : 'Download'}
                        </button>
                        <button
                          type="button"
                          disabled={reviewingDocId === doc.id}
                          onClick={() => handleReviewDoc(doc.id, 'APPROVED')}
                          className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={reviewingDocId === doc.id}
                          onClick={() => handleReviewDoc(doc.id, 'REJECTED')}
                          className="rounded-lg bg-red-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-60"
                        >
                          Reject
                        </button>
                        <button
                          type="button"
                          disabled={deletingDocId === doc.id}
                          onClick={() => setConfirmDeleteDoc(doc)}
                          aria-label={`Delete ${doc.documentType}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-60"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h4 className="mb-2 font-semibold text-slate-900">Assigned Services</h4>
              {(detailWorker.workerServices || []).length === 0 ? (
                <p className="text-xs text-slate-500">No services assigned.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {detailWorker.workerServices.map((ws) => (
                    <span
                      key={ws.id}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1 text-xs"
                    >
                      {ws.service?.name} (₹{ws.customPrice ?? ws.service?.basePrice})
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h4 className="mb-2 font-semibold text-slate-900">Weekly Availability</h4>
              {(detailWorker.availability || []).length === 0 ? (
                <p className="text-xs text-slate-500">No availability schedule configured.</p>
              ) : (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {detailWorker.availability.map((a) => (
                    <div
                      key={a.id}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
                    >
                      <strong>{a.dayOfWeek}</strong>: {a.isEnabled ? `${a.startTime}–${a.endTime}` : 'Off'}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Status Modal */}
      <Modal
        isOpen={Boolean(statusModal)}
        onClose={() => setStatusModal(null)}
        title="Update Worker Status"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleUpdateStatus} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700">Verification Status</label>
            <select
              value={statusForm.verificationStatus}
              onChange={(e) =>
                setStatusForm({ ...statusForm, verificationStatus: e.target.value })
              }
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="PENDING">PENDING</option>
              <option value="UNDER_REVIEW">UNDER_REVIEW</option>
              <option value="APPROVED">APPROVED</option>
              <option value="REJECTED">REJECTED</option>
              <option value="SUSPENDED">SUSPENDED</option>
            </select>
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={statusForm.isActive}
              onChange={(e) => setStatusForm({ ...statusForm, isActive: e.target.checked })}
            />
            User Account Active
          </label>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setStatusModal(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white"
            >
              Save
            </button>
          </div>
        </form>
      </Modal>

      {/* Reassign Franchise Modal */}
      <Modal
        isOpen={Boolean(assignModal)}
        onClose={() => setAssignModal(null)}
        title="Reassign Worker Franchise"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleReassignFranchise} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700">Target Franchise</label>
            <select
              required
              value={targetFranchiseId}
              onChange={(e) => setTargetFranchiseId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Select Franchise</option>
              {franchises.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.franchiseCode} — {f.businessName}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAssignModal(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white"
            >
              Reassign
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(confirmDeleteDoc)}
        onClose={() => setConfirmDeleteDoc(null)}
        onConfirm={handleDeleteDoc}
        loading={Boolean(deletingDocId)}
        variant="danger"
        title="Delete Worker Document"
        message={`Are you sure you want to permanently delete "${confirmDeleteDoc?.documentType}"?`}
      />
    </div>
  );
}
