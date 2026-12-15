import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { extractApiError } from '../../api/client';
import { bookingApi, serviceApi, territoryApi } from '../../api/services';
import {
  AlertBanner,
  Button,
  Card,
  FormField,
  Input,
  LoadingSpinner,
  PageHeader,
  Select,
  Textarea,
} from '../../components/common';

export default function CreateBookingPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [categories, setCategories] = useState([]);
  const [services, setServices] = useState([]);
  const [districts, setDistricts] = useState([]);
  const [localBodies, setLocalBodies] = useState([]);
  const [wards, setWards] = useState([]);

  const [categoryId, setCategoryId] = useState(searchParams.get('categoryId') || '');
  const [serviceId, setServiceId] = useState(searchParams.get('serviceId') || '');
  const [districtId, setDistrictId] = useState('');
  const [localBodyId, setLocalBodyId] = useState('');
  const [wardId, setWardId] = useState('');
  const [scheduledStart, setScheduledStart] = useState('');
  const [serviceAddress, setServiceAddress] = useState('');
  const [landmark, setLandmark] = useState('');
  const [requirementsNote, setRequirementsNote] = useState('');
  const [isImmediate, setIsImmediate] = useState(false);

  const [loadingInit, setLoadingInit] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      serviceApi.listCategories({ isActive: 'true', limit: 50 }),
      territoryApi.listDistricts({ isActive: 'true', limit: 20 }),
      serviceApi.list({ isActive: 'true', limit: 100 }),
    ])
      .then(([cRes, dRes, sRes]) => {
        if (!active) return;
        setCategories(cRes.data || []);
        setDistricts(dRes.data || []);
        setServices(sRes.data || []);
      })
      .catch((err) => {
        if (active) setError(extractApiError(err));
      })
      .finally(() => {
        if (active) setLoadingInit(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleDistrictChange = async (nextDistrictId) => {
    setDistrictId(nextDistrictId);
    setLocalBodyId('');
    setWardId('');
    setLocalBodies([]);
    setWards([]);
    if (!nextDistrictId) return;
    try {
      const res = await territoryApi.listLocalBodies({
        districtId: nextDistrictId,
        isActive: 'true',
        limit: 50,
      });
      setLocalBodies(res.data || []);
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleLocalBodyChange = async (nextLocalBodyId) => {
    setLocalBodyId(nextLocalBodyId);
    setWardId('');
    setWards([]);
    if (!nextLocalBodyId) return;
    try {
      const res = await territoryApi.listWards(nextLocalBodyId);
      setWards(res.data || []);
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const filteredServices = categoryId
    ? services.filter((s) => s.categoryId === categoryId)
    : services;

  const selectedService = services.find((s) => s.id === serviceId);
  const selectedWard = wards.find((w) => w.id === wardId);
  const resolvedTerritoryId = selectedWard?.territoryId || selectedWard?.territory?.id || '';

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;

    if (!resolvedTerritoryId) {
      setError({
        message:
          'Selected ward does not have an active service territory yet. Please choose an active Panchayat/Ward.',
        details: [],
      });
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await bookingApi.create({
        serviceId,
        territoryId: resolvedTerritoryId,
        wardId,
        isImmediate,
        scheduledStart: new Date(scheduledStart).toISOString(),
        serviceAddress: serviceAddress.trim(),
        ...(landmark.trim() ? { landmark: landmark.trim() } : {}),
        ...(requirementsNote.trim() ? { requirementsNote: requirementsNote.trim() } : {}),
      });
      navigate(`/customer/bookings/${res.data.id}`, {
        state: { created: true },
      });
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingInit) {
    return <LoadingSpinner label="Preparing booking form..." fullHeight />;
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title="Create Service Booking"
        subtitle="Choose your service, Panchayat/Ward location, and preferred date & time."
      />

      {error && (
        <AlertBanner
          variant="error"
          message={error.message}
          details={error.details}
          onClose={() => setError(null)}
        />
      )}

      <Card>
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Step 1: Service */}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Service Category" htmlFor="cb-category">
              <Select
                id="cb-category"
                value={categoryId}
                onChange={(e) => {
                  setCategoryId(e.target.value);
                  setServiceId('');
                }}
              >
                <option value="">All Categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="Service" htmlFor="cb-service" required>
              <Select
                id="cb-service"
                required
                value={serviceId}
                onChange={(e) => setServiceId(e.target.value)}
              >
                <option value="">Select Service</option>
                {filteredServices.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} — ₹{s.basePrice}
                  </option>
                ))}
              </Select>
            </FormField>
          </div>

          {/* Step 2: Location */}
          <div className="grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-3">
            <FormField label="District" htmlFor="cb-district" required>
              <Select
                id="cb-district"
                required
                value={districtId}
                onChange={(e) => handleDistrictChange(e.target.value)}
              >
                <option value="">Select District</option>
                {districts.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="Local Body" htmlFor="cb-localbody" required>
              <Select
                id="cb-localbody"
                required
                disabled={!districtId}
                value={localBodyId}
                onChange={(e) => handleLocalBodyChange(e.target.value)}
              >
                <option value="">Select Panchayat / Municipality</option>
                {localBodies.map((lb) => (
                  <option key={lb.id} value={lb.id}>
                    {lb.name}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="Ward" htmlFor="cb-ward" required>
              <Select
                id="cb-ward"
                required
                disabled={!localBodyId}
                value={wardId}
                onChange={(e) => setWardId(e.target.value)}
              >
                <option value="">Select Ward</option>
                {wards.map((w) => (
                  <option key={w.id} value={w.id}>
                    Ward {w.wardNumber} {w.territory ? `(${w.territory.code})` : '(No Territory)'}
                  </option>
                ))}
              </Select>
            </FormField>
          </div>

          {selectedWard && !resolvedTerritoryId && (
            <AlertBanner
              variant="info"
              message="This ward does not have an active franchise territory assigned yet."
            />
          )}

          {/* Step 3: Schedule & Address */}
          <div className="grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2">
            <FormField label="Preferred Date & Time" htmlFor="cb-schedule" required>
              <Input
                id="cb-schedule"
                type="datetime-local"
                required
                value={scheduledStart}
                onChange={(e) => setScheduledStart(e.target.value)}
              />
            </FormField>
            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={isImmediate}
                  onChange={(e) => setIsImmediate(e.target.checked)}
                />
                Urgent / Immediate Service Request
              </label>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Service Address" htmlFor="cb-address" required>
              <Input
                id="cb-address"
                type="text"
                required
                minLength={5}
                placeholder="House name/number, street"
                value={serviceAddress}
                onChange={(e) => setServiceAddress(e.target.value)}
              />
            </FormField>
            <FormField label="Landmark" htmlFor="cb-landmark">
              <Input
                id="cb-landmark"
                type="text"
                placeholder="Near temple / junction"
                value={landmark}
                onChange={(e) => setLandmark(e.target.value)}
              />
            </FormField>
          </div>

          <FormField label="Service Requirements / Notes" htmlFor="cb-notes">
            <Textarea
              id="cb-notes"
              rows={2}
              placeholder="Describe the work needed..."
              value={requirementsNote}
              onChange={(e) => setRequirementsNote(e.target.value)}
            />
          </FormField>

          {/* Review Summary */}
          {selectedService && (
            <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-4 text-sm text-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold">{selectedService.name}</span>
                <span className="text-base font-bold text-brand-700">
                  ₹{selectedService.basePrice} ({selectedService.unitLabel})
                </span>
              </div>
              {selectedWard?.territory && (
                <p className="mt-1 text-xs text-slate-600">
                  Territory: {selectedWard.territory.name} ({selectedWard.territory.code})
                </p>
              )}
            </div>
          )}

          <div className="flex flex-wrap justify-end gap-3 pt-2">
            <Button variant="secondary" onClick={() => navigate('/customer/services')}>
              Back
            </Button>
            <Button
              type="submit"
              variant="primary"
              icon={CheckCircle2}
              loading={submitting}
              disabled={!resolvedTerritoryId}
            >
              {submitting ? 'Submitting...' : 'Confirm Booking'}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
