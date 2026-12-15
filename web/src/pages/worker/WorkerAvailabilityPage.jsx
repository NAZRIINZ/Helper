import { useCallback, useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { extractApiError } from '../../api/client';
import { workerApi } from '../../api/services';
import {
  AlertBanner,
  Button,
  Card,
  EmptyState,
  LoadingSpinner,
  PageHeader,
} from '../../components/common';

const DAYS = [
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
  'SUNDAY',
];

function buildDefaultWeek(existing = []) {
  const byDay = new Map(existing.map((s) => [s.dayOfWeek, s]));
  return DAYS.map((day) => {
    const slot = byDay.get(day);
    return {
      dayOfWeek: day,
      startTime: slot?.startTime || '08:00',
      endTime: slot?.endTime || '18:00',
      isEnabled: slot ? Boolean(slot.isEnabled) : true,
    };
  });
}

export default function WorkerAvailabilityPage() {
  const [workerId, setWorkerId] = useState(null);
  const [schedules, setSchedules] = useState(() => buildDefaultWeek());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState('');

  const loadAvailability = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const listRes = await workerApi.list({ limit: 1 });
      const first = listRes.data?.[0];
      if (!first) {
        setWorkerId(null);
        return;
      }
      setWorkerId(first.id);
      const availRes = await workerApi.getAvailability(first.id);
      setSchedules(buildDefaultWeek(availRes.data || []));
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAvailability();
  }, [loadAvailability]);

  const updateSlot = (day, field, value) => {
    setSchedules((prev) =>
      prev.map((s) => (s.dayOfWeek === day ? { ...s, [field]: value } : s))
    );
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!workerId) return;
    setSaving(true);
    setError(null);
    setSuccess('');
    try {
      const res = await workerApi.upsertAvailability(workerId, schedules);
      setSchedules(buildDefaultWeek(res.data || []));
      setSuccess('Weekly availability schedule saved.');
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <LoadingSpinner label="Loading availability schedule..." fullHeight />;
  }

  if (!workerId) {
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
        title="Weekly Availability"
        subtitle="Set your working days and hours (24-hour format) for booking assignments."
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

      <Card>
        <form onSubmit={handleSave} className="space-y-3">
          {schedules.map((slot) => (
            <div
              key={slot.dayOfWeek}
              className="flex flex-col gap-3 rounded-xl border border-slate-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <label className="flex min-w-[140px] items-center gap-2.5 text-sm font-semibold text-slate-800">
                <input
                  type="checkbox"
                  checked={slot.isEnabled}
                  onChange={(e) => updateSlot(slot.dayOfWeek, 'isEnabled', e.target.checked)}
                />
                <span>{slot.dayOfWeek}</span>
              </label>

              <div className="flex flex-wrap items-center gap-2 text-sm">
                <input
                  type="time"
                  disabled={!slot.isEnabled}
                  value={slot.startTime}
                  onChange={(e) => updateSlot(slot.dayOfWeek, 'startTime', e.target.value)}
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm focus:border-brand-600 focus:outline-none disabled:bg-slate-100"
                />
                <span className="text-slate-400">to</span>
                <input
                  type="time"
                  disabled={!slot.isEnabled}
                  value={slot.endTime}
                  onChange={(e) => updateSlot(slot.dayOfWeek, 'endTime', e.target.value)}
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm focus:border-brand-600 focus:outline-none disabled:bg-slate-100"
                />
              </div>
            </div>
          ))}

          <div className="flex justify-end pt-3">
            <Button type="submit" icon={Save} loading={saving}>
              {saving ? 'Saving...' : 'Save Schedule'}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
