import { useCallback, useEffect, useState } from 'react';
import { IndianRupee, Plus, Power, Search } from 'lucide-react';
import { extractApiError } from '../../api/client';
import { serviceApi } from '../../api/services';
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

export default function AdminServicesPage() {
  const [tab, setTab] = useState('services'); // 'services' | 'categories'
  const [categories, setCategories] = useState([]);
  const [services, setServices] = useState([]);
  const [meta, setMeta] = useState(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState('');

  // Create Service Modal
  const [svcModal, setSvcModal] = useState(false);
  const [svcForm, setSvcForm] = useState({
    categoryId: '',
    slug: '',
    name: '',
    basePrice: 500,
    unitLabel: 'per visit',
    estimatedMins: 60,
  });

  // Create Category Modal
  const [catModal, setCatModal] = useState(false);
  const [catForm, setCatForm] = useState({
    slug: '',
    name: '',
    sortOrder: 20,
  });

  // Pricing Modal
  const [priceModal, setPriceModal] = useState(null);
  const [priceForm, setPriceForm] = useState({ basePrice: 0, unitLabel: 'per visit' });

  // Toggle Status Confirm
  const [confirmToggle, setConfirmToggle] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cRes, sRes] = await Promise.all([
        serviceApi.listCategories({ limit: 50 }),
        serviceApi.list({
          page,
          limit: 10,
          ...(categoryFilter ? { categoryId: categoryFilter } : {}),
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
  }, [page, categoryFilter, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateCategory = async (e) => {
    e.preventDefault();
    try {
      await serviceApi.createCategory({
        ...catForm,
        sortOrder: Number(catForm.sortOrder),
      });
      setCatModal(false);
      setCatForm({ slug: '', name: '', sortOrder: 20 });
      setSuccess('Category created.');
      loadData();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleCreateService = async (e) => {
    e.preventDefault();
    try {
      await serviceApi.create({
        ...svcForm,
        basePrice: Number(svcForm.basePrice),
        estimatedMins: Number(svcForm.estimatedMins),
      });
      setSvcModal(false);
      setSvcForm({
        categoryId: '',
        slug: '',
        name: '',
        basePrice: 500,
        unitLabel: 'per visit',
        estimatedMins: 60,
      });
      setSuccess('Service created.');
      loadData();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleUpdatePricing = async (e) => {
    e.preventDefault();
    if (!priceModal) return;
    try {
      await serviceApi.updatePricing(priceModal.id, {
        basePrice: Number(priceForm.basePrice),
        unitLabel: priceForm.unitLabel,
      });
      setPriceModal(null);
      setSuccess('Service pricing updated.');
      loadData();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const handleConfirmToggle = async () => {
    if (!confirmToggle) return;
    try {
      if (confirmToggle.kind === 'service') {
        await serviceApi.setStatus(confirmToggle.item.id, !confirmToggle.item.isActive);
      } else {
        await serviceApi.setCategoryStatus(confirmToggle.item.id, !confirmToggle.item.isActive);
      }
      setConfirmToggle(null);
      setSuccess('Status updated.');
      loadData();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  const serviceColumns = [
    {
      key: 'name',
      header: 'Service',
      render: (row) => (
        <div>
          <p className="font-medium text-slate-900">{row.name}</p>
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      render: (row) => row.category?.name || '—',
    },
    {
      key: 'basePrice',
      header: 'Base Price',
      render: (row) => `₹${row.basePrice} / ${row.unitLabel}`,
    },
    {
      key: 'isActive',
      header: 'Status',
      render: (row) => <StatusBadge status={row.isActive ? 'ACTIVE' : 'INACTIVE'} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (row) => (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            icon={IndianRupee}
            onClick={() => {
              setPriceModal(row);
              setPriceForm({ basePrice: row.basePrice, unitLabel: row.unitLabel });
            }}
          >
            Price
          </Button>
          <Button
            variant="secondary"
            size="sm"
            icon={Power}
            onClick={() => setConfirmToggle({ kind: 'service', item: row })}
          >
            {row.isActive ? 'Deactivate' : 'Activate'}
          </Button>
        </div>
      ),
    },
  ];

  const categoryColumns = [
    { key: 'sortOrder', header: 'Order' },
    {
      key: 'name',
      header: 'Category',
      render: (row) => (
        <div>
          <p className="font-medium text-slate-900">{row.name}</p>
        </div>
      ),
    },
    { key: 'slug', header: 'Slug' },
    {
      key: 'services',
      header: 'Services',
      render: (row) => row._count?.services ?? 0,
    },
    {
      key: 'isActive',
      header: 'Status',
      render: (row) => <StatusBadge status={row.isActive ? 'ACTIVE' : 'INACTIVE'} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (row) => (
        <Button
          variant="secondary"
          size="sm"
          icon={Power}
          onClick={() => setConfirmToggle({ kind: 'category', item: row })}
        >
          {row.isActive ? 'Deactivate' : 'Activate'}
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Service & Category Management"
        subtitle="Manage Kerala service categories, base pricing, and service availability."
        actions={
          <>
            <Button variant="secondary" icon={Plus} onClick={() => setCatModal(true)}>
              Add Category
            </Button>
            <Button variant="primary" icon={Plus} onClick={() => setSvcModal(true)}>
              Add Service
            </Button>
          </>
        }
      />

      {error && (
        <AlertBanner variant="error" message={error.message} onClose={() => setError(null)} />
      )}
      {success && (
        <AlertBanner variant="success" message={success} onClose={() => setSuccess('')} />
      )}

      <div className="flex items-center gap-2 overflow-x-auto border-b border-slate-200">
        {['services', 'categories'].map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-semibold capitalize transition-colors duration-150 ${
              tab === t
                ? 'border-brand-600 text-brand-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === 'services' ? (
        <>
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
                  placeholder="Search service name..."
                  className="pl-9"
                />
              </div>
              <Select
                value={categoryFilter}
                onChange={(e) => {
                  setPage(1);
                  setCategoryFilter(e.target.value);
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

          <DataTable
            columns={serviceColumns}
            rows={services}
            loading={loading}
            meta={meta}
            onPageChange={setPage}
          />
        </>
      ) : (
        <DataTable columns={categoryColumns} rows={categories} loading={loading} />
      )}

      {/* Add Category Modal */}
      <Modal isOpen={catModal} onClose={() => setCatModal(false)} title="Create Service Category">
        <form onSubmit={handleCreateCategory} className="space-y-4">
          <input
            type="text"
            required
            placeholder="Slug (e.g. solar-care)"
            value={catForm.slug}
            onChange={(e) => setCatForm({ ...catForm, slug: e.target.value })}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="text"
            required
            placeholder="Category Name"
            value={catForm.name}
            onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="number"
            min={0}
            value={catForm.sortOrder}
            onChange={(e) => setCatForm({ ...catForm, sortOrder: e.target.value })}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCatModal(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white"
            >
              Create
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Service Modal */}
      <Modal isOpen={svcModal} onClose={() => setSvcModal(false)} title="Create Service">
        <form onSubmit={handleCreateService} className="space-y-4">
          <select
            required
            value={svcForm.categoryId}
            onChange={(e) => setSvcForm({ ...svcForm, categoryId: e.target.value })}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">Select Category</option>
            {categories.filter((c) => c.isActive).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <input
            type="text"
            required
            placeholder="Slug (e.g. coconut-climbing-10-trees)"
            value={svcForm.slug}
            onChange={(e) => setSvcForm({ ...svcForm, slug: e.target.value })}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="text"
            required
            placeholder="Service Name"
            value={svcForm.name}
            onChange={(e) => setSvcForm({ ...svcForm, name: e.target.value })}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              type="number"
              min={0}
              required
              placeholder="Base Price (₹)"
              value={svcForm.basePrice}
              onChange={(e) => setSvcForm({ ...svcForm, basePrice: e.target.value })}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              required
              placeholder="Unit (per visit)"
              value={svcForm.unitLabel}
              onChange={(e) => setSvcForm({ ...svcForm, unitLabel: e.target.value })}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setSvcModal(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white"
            >
              Create
            </button>
          </div>
        </form>
      </Modal>

      {/* Update Pricing Modal */}
      <Modal
        isOpen={Boolean(priceModal)}
        onClose={() => setPriceModal(null)}
        title={`Update Pricing — ${priceModal?.name || ''}`}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleUpdatePricing} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700">Base Price (₹)</label>
            <input
              type="number"
              min={0}
              step="0.01"
              required
              value={priceForm.basePrice}
              onChange={(e) => setPriceForm({ ...priceForm, basePrice: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Unit Label</label>
            <input
              type="text"
              required
              value={priceForm.unitLabel}
              onChange={(e) => setPriceForm({ ...priceForm, unitLabel: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPriceModal(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white"
            >
              Update Price
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(confirmToggle)}
        onClose={() => setConfirmToggle(null)}
        onConfirm={handleConfirmToggle}
        variant={confirmToggle?.item?.isActive ? 'danger' : 'primary'}
        title={confirmToggle?.item?.isActive ? 'Deactivate' : 'Activate'}
        message={`Confirm status change for "${confirmToggle?.item?.name}"?`}
      />
    </div>
  );
}
