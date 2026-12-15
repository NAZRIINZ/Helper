import { useCallback, useEffect, useState } from 'react';
import { Download, Trash2, Upload } from 'lucide-react';
import { extractApiError } from '../../api/client';
import { workerApi } from '../../api/services';
import { downloadWorkerDocumentFile } from '../../utils/documentDownload';
import {
  AlertBanner,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  FormField,
  Input,
  LoadingSpinner,
  Modal,
  PageHeader,
  StatusBadge,
  Textarea,
} from '../../components/common';

export default function WorkerProfilePage() {
  const [worker, setWorker] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState('');

  const [form, setForm] = useState({
    bio: '',
    experienceYears: 0,
    baseAddress: '',
    serviceRadiusKm: 10,
    whatsappNumber: '',
    isAvailableNow: false,
    bankAccountName: '',
    bankAccountNumber: '',
    bankIfsc: '',
    upiId: '',
  });

  // Upload Document Modal
  const [docModal, setDocModal] = useState(false);
  const [docType, setDocType] = useState('AADHAAR');
  const [docNumber, setDocNumber] = useState('');
  const [docFile, setDocFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [downloadingDocId, setDownloadingDocId] = useState('');
  const [deletingDocId, setDeletingDocId] = useState('');
  const [confirmDeleteDoc, setConfirmDeleteDoc] = useState(null);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const listRes = await workerApi.list({ limit: 1 });
      const first = listRes.data?.[0];
      if (!first) {
        setWorker(null);
        return;
      }
      const detailRes = await workerApi.getById(first.id);
      const w = detailRes.data;
      setWorker(w);
      setForm({
        bio: w.bio || '',
        experienceYears: w.experienceYears ?? 0,
        baseAddress: w.baseAddress || '',
        serviceRadiusKm: w.serviceRadiusKm ?? 10,
        whatsappNumber: w.whatsappNumber || '',
        isAvailableNow: Boolean(w.isAvailableNow),
        bankAccountName: w.bankAccountName || '',
        bankAccountNumber: w.bankAccountNumber || '',
        bankIfsc: w.bankIfsc || '',
        upiId: w.upiId || '',
      });
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!worker) return;
    setSaving(true);
    setError(null);
    setSuccess('');
    try {
      await workerApi.update(worker.id, {
        ...form,
        experienceYears: Number(form.experienceYears),
        serviceRadiusKm: Number(form.serviceRadiusKm),
        ...(form.whatsappNumber ? { whatsappNumber: form.whatsappNumber } : { whatsappNumber: undefined }),
      });
      setSuccess('Profile updated successfully.');
      loadProfile();
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleUploadDoc = async (e) => {
    e.preventDefault();
    if (!worker || !docFile) return;
    setUploading(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('documentType', docType);
      if (docNumber.trim()) fd.append('documentNumber', docNumber.trim());
      fd.append('file', docFile);
      await workerApi.uploadDocument(worker.id, fd);
      setDocModal(false);
      setDocNumber('');
      setDocFile(null);
      setSuccess('Document uploaded for verification.');
      loadProfile();
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setUploading(false);
    }
  };

  const handleDownloadDoc = async (doc) => {
    if (!worker) return;
    setDownloadingDocId(doc.id);
    setError(null);
    try {
      await downloadWorkerDocumentFile(worker.id, doc);
    } catch (err) {
      setError(err);
    } finally {
      setDownloadingDocId('');
    }
  };

  const handleDeleteDoc = async () => {
    if (!worker || !confirmDeleteDoc) return;
    setDeletingDocId(confirmDeleteDoc.id);
    setError(null);
    try {
      await workerApi.deleteDocument(worker.id, confirmDeleteDoc.id);
      setConfirmDeleteDoc(null);
      setSuccess('Document deleted.');
      loadProfile();
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setDeletingDocId('');
    }
  };

  if (loading) {
    return <LoadingSpinner label="Loading worker profile..." fullHeight />;
  }

  if (!worker) {
    return (
      <EmptyState
        title="No Worker Profile Found"
        description="Contact your local Franchise Hub to complete your worker onboarding."
      />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Worker Profile & Documents"
        subtitle="Manage your contact details, availability status, payout details, and verification documents."
        actions={<StatusBadge status={worker.verificationStatus} />}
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

      {/* Assigned Franchise Info */}
      <div className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:grid-cols-3">
        <div>
          <p className="text-xs text-slate-500">Name & Phone</p>
          <p className="font-semibold text-slate-900">{worker.user?.fullName}</p>
          <p className="text-xs text-slate-500">{worker.user?.phone}</p>
        </div>
        <div>
          <p className="text-xs text-slate-500">Assigned Franchise</p>
          <p className="font-semibold text-slate-900">{worker.franchise?.businessName}</p>
          <p className="text-xs text-slate-500">{worker.franchise?.franchiseCode}</p>
        </div>
        <div>
          <p className="text-xs text-slate-500">Assigned Territory</p>
          <p className="font-semibold text-slate-900">{worker.territory?.name}</p>
          <p className="text-xs text-slate-500">{worker.territory?.code}</p>
        </div>
      </div>

      {/* Editable Profile Form */}
      <Card title="Profile & Payout Details">
        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Experience (Years)" htmlFor="wp-exp">
              <Input
                id="wp-exp"
                type="number"
                min={0}
                max={70}
                value={form.experienceYears}
                onChange={(e) => setForm({ ...form, experienceYears: e.target.value })}
              />
            </FormField>
            <FormField label="Service Radius (km)" htmlFor="wp-radius">
              <Input
                id="wp-radius"
                type="number"
                min={1}
                max={100}
                value={form.serviceRadiusKm}
                onChange={(e) => setForm({ ...form, serviceRadiusKm: e.target.value })}
              />
            </FormField>
            <FormField label="WhatsApp Number" htmlFor="wp-whatsapp">
              <Input
                id="wp-whatsapp"
                type="tel"
                placeholder="9876543210"
                value={form.whatsappNumber}
                onChange={(e) => setForm({ ...form, whatsappNumber: e.target.value })}
              />
            </FormField>
            <FormField label="Base Address" htmlFor="wp-address">
              <Input
                id="wp-address"
                type="text"
                value={form.baseAddress}
                onChange={(e) => setForm({ ...form, baseAddress: e.target.value })}
              />
            </FormField>
          </div>

          <FormField label="Bio / Skills" htmlFor="wp-bio">
            <Textarea
              id="wp-bio"
              rows={2}
              value={form.bio}
              onChange={(e) => setForm({ ...form, bio: e.target.value })}
            />
          </FormField>

          <div className="grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2">
            <FormField label="Bank Account Name" htmlFor="wp-bank-name">
              <Input
                id="wp-bank-name"
                type="text"
                value={form.bankAccountName}
                onChange={(e) => setForm({ ...form, bankAccountName: e.target.value })}
              />
            </FormField>
            <FormField label="UPI ID" htmlFor="wp-upi">
              <Input
                id="wp-upi"
                type="text"
                value={form.upiId}
                onChange={(e) => setForm({ ...form, upiId: e.target.value })}
              />
            </FormField>
            <FormField label="Bank Account Number" htmlFor="wp-bank-num">
              <Input
                id="wp-bank-num"
                type="text"
                value={form.bankAccountNumber}
                onChange={(e) => setForm({ ...form, bankAccountNumber: e.target.value })}
              />
            </FormField>
            <FormField label="IFSC Code" htmlFor="wp-ifsc">
              <Input
                id="wp-ifsc"
                type="text"
                value={form.bankIfsc}
                onChange={(e) => setForm({ ...form, bankIfsc: e.target.value })}
              />
            </FormField>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
              <input
                type="checkbox"
                checked={form.isAvailableNow}
                onChange={(e) => setForm({ ...form, isAvailableNow: e.target.checked })}
              />
              Available for Immediate Jobs Now
            </label>
            <Button type="submit" loading={saving}>
              {saving ? 'Saving...' : 'Save Profile'}
            </Button>
          </div>
        </form>
      </Card>

      {/* Documents Section */}
      <Card
        title="Verification Documents"
        actions={
          <Button variant="primary" size="sm" icon={Upload} onClick={() => setDocModal(true)}>
            Upload Document
          </Button>
        }
      >

        {(worker.documents || []).length === 0 ? (
          <p className="text-xs text-slate-500">No documents uploaded yet.</p>
        ) : (
          <div className="space-y-2">
            {worker.documents.map((doc) => (
              <div
                key={doc.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-sm"
              >
                <div>
                  <p className="font-medium text-slate-900">{doc.documentType}</p>
                  <p className="text-xs text-slate-500">
                    {doc.documentNumber || 'No number'} · {doc.verificationNote || 'Pending review'}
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
      </Card>

      {/* Upload Document Modal */}
      <Modal isOpen={docModal} onClose={() => setDocModal(false)} title="Upload Document">
        <form onSubmit={handleUploadDoc} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700">Document Type</label>
            <select
              value={docType}
              onChange={(e) => setDocType(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="AADHAAR">Aadhaar</option>
              <option value="VOTER_ID">Voter ID</option>
              <option value="DRIVING_LICENSE">Driving License</option>
              <option value="PAN_CARD">PAN Card</option>
              <option value="POLICE_CLEARANCE">Police Clearance</option>
              <option value="SKILL_CERTIFICATE">Skill Certificate</option>
              <option value="OTHER">Other</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Document Number (Optional)
            </label>
            <input
              type="text"
              value={docNumber}
              onChange={(e) => setDocNumber(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">
              File (PDF, JPEG, PNG, WebP · max 5MB)
            </label>
            <input
              type="file"
              required
              accept=".pdf,image/jpeg,image/png,image/webp"
              onChange={(e) => setDocFile(e.target.files?.[0] || null)}
              className="mt-1 w-full text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDocModal(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={uploading}
              className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white"
            >
              {uploading ? 'Uploading...' : 'Upload'}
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
        title="Delete Document"
        message={`Are you sure you want to delete "${confirmDeleteDoc?.documentType}"?`}
      />
    </div>
  );
}
