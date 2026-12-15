import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Search } from 'lucide-react';
import { extractApiError } from '../../api/client';
import { serviceApi } from '../../api/services';
import {
  AlertBanner,
  Button,
  Card,
  EmptyState,
  Input,
  LoadingSpinner,
  PageHeader,
  Pagination,
  Select,
} from '../../components/common';

export default function CustomerServicesPage() {
  const navigate = useNavigate();
  const [categories, setCategories] = useState([]);
  const [services, setServices] = useState([]);
  const [meta, setMeta] = useState(null);
  const [page, setPage] = useState(1);
  const [categoryId, setCategoryId] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cRes, sRes] = await Promise.all([
        serviceApi.listCategories({ isActive: 'true', limit: 50 }),
        serviceApi.list({
          isActive: 'true',
          page,
          limit: 12,
          ...(categoryId ? { categoryId } : {}),
          ...(search.trim() ? { search: search.trim() } : {}),
        }),
      ]);
      setCategories(cRes.data || []);
      setServices(sRes.data || []);
      setMeta(sRes.meta || null);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, [page, categoryId, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Service Catalogue"
        subtitle="Browse verified local services available in your Panchayat and book directly."
      />

      {error && (
        <AlertBanner variant="error" message={error.message} onClose={() => setError(null)} />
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
              placeholder="Search services..."
              className="pl-9"
            />
          </div>
          <Select
            value={categoryId}
            onChange={(e) => {
              setPage(1);
              setCategoryId(e.target.value);
            }}
            className="sm:w-64"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </div>
      </Card>

      {loading ? (
        <LoadingSpinner label="Loading services..." />
      ) : services.length === 0 ? (
        <EmptyState
          title="No services found"
          description="Try clearing your search or selecting another category."
        />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {services.map((svc) => (
              <Card key={svc.id} bodyClassName="flex h-full flex-col justify-between p-5">
                <div>
                  <span className="inline-block rounded-lg bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-700">
                    {svc.category?.name}
                  </span>
                  <h3 className="mt-3 text-base font-semibold text-slate-900">{svc.name}</h3>
                  {svc.description && (
                    <p className="mt-1 text-xs text-slate-600">{svc.description}</p>
                  )}
                </div>

                <div className="mt-5 flex items-center justify-between gap-2 border-t border-slate-100 pt-4">
                  <div>
                    <p className="text-lg font-bold text-slate-900">₹{svc.basePrice}</p>
                    <p className="text-xs text-slate-500">
                      {svc.unitLabel} · ~{svc.estimatedMins} mins
                    </p>
                  </div>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() =>
                      navigate(
                        `/customer/bookings/new?serviceId=${svc.id}&categoryId=${svc.categoryId}`
                      )
                    }
                  >
                    Book Now
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </Card>
            ))}
          </div>
          <Pagination meta={meta} onPageChange={setPage} />
        </>
      )}
    </div>
  );
}
