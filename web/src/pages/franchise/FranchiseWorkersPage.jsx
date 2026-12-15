import { useCallback, useEffect, useState } from 'react';
import { Download, Eye, Plus, Search, ShieldCheck, Trash2 } from 'lucide-react';
import { extractApiError } from '../../api/client';
import { workerApi } from '../../api/services';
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

export default function FranchiseWorkersPage() {
  const [workers, setWorkers] = useState([]);
  const [meta, setMeta] = useState(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState('');

  // Register Worker Modal
  const [regOpen, setRegOpen] = useState(false);
  const [regForm, setRegForm] = useState({
    fullName: '',
    phone: '',
    experienceYears: 1,
    baseAddress: '',
    bio: '',
  });
  const [registering, setRegistering] = useState(false);

  // Worker Details & Document Review Modal
  const [detailWorker, setDetailWorker] = useState(null);
  const [confirmDocReview, setConfirmDocReview] = useState(null);
  const [downloadingDocId, setDownloadingDocId] = useState('');
  const [deletingDocId, setDeletingDocId] = useState('');
  const [confirmDeleteDoc, setConfirmDeleteDoc] = useState(null);

  // Worker Status Modal
  const [statusModal, setStatusModal] = useState(null);
  const [statusForm, setStatusForm] = useState({ verificationStatus: 'APPROVED', isActive: true });

  const loadWorkers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await workerApi.list({
        page,
        limit: 10,
        ...(search.trim() ? { search: search.trim() } : {}),
        ...(statusFilter ? { verificationStatus: statusFilter } : {}),
      });
      setWorkers(res.data || []);
      setMeta(res.meta || null);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter]);

  useEffect(() => {
    loadWorkers();
  }, [loadWorkers]);

  const handleRegisterWorker = async (e) => {
    e.preventDefault();
    setRegistering(true);
    setError(null);
    try {
      await workerApi.register({
        user: {
          fullName: regForm.fullName,
          phone: regForm.phone,
        },
        experienceYears: Number(regForm.experienceYears),
        ...(regForm.baseAddress ? { baseAddress: regForm.baseAddress } : {}),
        ...(regForm.bio ? { bio: regForm.bio } : {}),
      });
      setRegOpen(false);
      setRegForm({ fullName: '', phone: '', experienceYears: 1, baseAddress: '', bio: '' });
      setSuccess('Worker registered in your franchise.');
      loadWorkers();
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setRegistering(false);
    }
  };

  const openDetails = async (id) => {
    try {
      const res = await workerApi.getById(id);
      setDetailWorker(res.data);
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleConfirmDocReview = async () => {
    if (!detailWorker || !confirmDocReview) return;
    try {
      await workerApi.reviewDocument(detailWorker.id, confirmDocReview.doc.id, {
        status: confirmDocReview.status,
      });
      setConfirmDocReview(null);
      const res = await workerApi.getById(detailWorker.id);
      setDetailWorker(res.data);
      setSuccess(`Document marked ${confirmDocReview.status}.`);
    } catch (err) {
      setError(extractApiError(err));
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

  const columns = [
    {
      key: 'worker',
      header: 'Worker',
      render: (r) => (
        <div>
          <p className="font-medium text-slate-900">{r.user?.fullName}</p>
          <p className="text-xs text-slate-500">{r.user?.phone}</p>
        </div>
      ),
    },
    { key: 'experienceYears', header: 'Experience (Yrs)' },
    {
      key: 'services',
      header: 'Services',
      render: (r) => r._count?.workerServices ?? 0,
    },
    {
      key: 'verificationStatus',
      header: 'Verification',
      render: (r) => <StatusBadge status={r.verificationStatus} />,
    },
    {
      key: 'isActive',
      header: 'Active',
      render: (r) => <StatusBadge status={r.user?.isActive ? 'ACTIVE' : 'INACTIVE'} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (r) => (
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" icon={Eye} onClick={() => openDetails(r.id)}>
            Details
          </Button>
          <Button
            variant="secondary"
            size="sm"
            icon={ShieldCheck}
            onClick={() => {
              setStatusModal(r);
              setStatusForm({
                verificationStatus: r.verificationStatus,
                isActive: r.user?.isActive ?? true,
              });
            }}
          >
            Status
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Territory Workers"
        subtitle="Manage and verify local service providers assigned to your franchise."
        actions={
          <Button variant="primary" icon={Plus} onClick={() => setRegOpen(true)}>
            Register Worker
          </Button>
        }
      />

      {error && (
        <AlertBanner
          variant="error"
          message={error.message}
          details={error.details}
          onClose={() => setError(null)}
        />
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
            className="sm:w-56"
          >
            <option value="">All Statuses</option>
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
        emptyDescription="Register a worker in your territory to get started."
      />

      {/* Register Worker Modal */}
      <Modal
        isOpen={regOpen}
        onClose={() => setRegOpen(false)}
        title="Register Worker in Territory"
      >
        <form onSubmit={handleRegisterWorker} className="space-y-4">
          <input
            type="text"
            required
            placeholder="Worker Full Name"
            value={regForm.fullName}
            onChange={(e) => setRegForm({ ...regForm, fullName: e.target.value })}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="tel"
              required
              placeholder="Mobile (10 digits)"
              value={regForm.phone}
              onChange={(e) => setRegForm({ ...regForm, phone: e.target.value })}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="number"
              min={0}
              max={70}
              placeholder="Experience (Years)"
              value={regForm.experienceYears}
              onChange={(e) => setRegForm({ ...regForm, experienceYears: e.target.value })}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <input
            type="text"
            placeholder="Base Address / Ward"
            value={regForm.baseAddress}
            onChange={(e) => setRegForm({ ...regForm, baseAddress: e.target.value })}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <textarea
            rows={2}
            placeholder="Bio / Skills summary"
            value={regForm.bio}
            onChange={(e) => setRegForm({ ...regForm, bio: e.target.value })}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRegOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={registering}
              className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white"
            >
              {registering ? 'Registering...' : 'Register'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Worker Details & Documents Modal */}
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
                <p className="text-xs text-slate-500">Experience</p>
                <p className="font-medium">{detailWorker.experienceYears} years</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Completed Jobs</p>
                <p className="font-medium">{detailWorker.completedJobs}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Status</p>
                <StatusBadge status={detailWorker.verificationStatus} />
              </div>
            </div>

            <div>
              <h4 className="mb-2 font-semibold text-slate-900">Verification Documents</h4>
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
                          onClick={() => setConfirmDocReview({ doc, status: 'APPROVED' })}
                          className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDocReview({ doc, status: 'REJECTED' })}
                          className="rounded-lg bg-red-600 px-2.5 py-1 text-xs font-medium text-white"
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
                <p className="text-xs text-slate-500">No availability configured.</p>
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

      {/* Worker Status Modal */}
      <Modal
        isOpen={Boolean(statusModal)}
        onClose={() => setStatusModal(null)}
        title="Update Worker Status"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleUpdateStatus} className="space-y-4">
          <select
            value={statusForm.verificationStatus}
            onChange={(e) =>
              setStatusForm({ ...statusForm, verificationStatus: e.target.value })
            }
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="PENDING">PENDING</option>
            <option value="UNDER_REVIEW">UNDER_REVIEW</option>
            <option value="APPROVED">APPROVED</option>
            <option value="REJECTED">REJECTED</option>
            <option value="SUSPENDED">SUSPENDED</option>
          </select>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={statusForm.isActive}
              onChange={(e) => setStatusForm({ ...statusForm, isActive: e.target.checked })}
            />
            Worker Account Active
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

      <ConfirmDialog
        isOpen={Boolean(confirmDocReview)}
        onClose={() => setConfirmDocReview(null)}
        onConfirm={handleConfirmDocReview}
        variant={confirmDocReview?.status === 'REJECTED' ? 'danger' : 'primary'}
        title={`${confirmDocReview?.status === 'APPROVED' ? 'Approve' : 'Reject'} Document`}
        message={`Are you sure you want to mark "${confirmDocReview?.doc?.documentType}" as ${confirmDocReview?.status}?`}
      />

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
