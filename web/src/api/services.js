import { apiClient } from './client';

function unwrap(promise) {
  return promise.then((res) => res.data);
}

export const authApi = {
  requestOtp: (data) => unwrap(apiClient.post('/api/v1/auth/otp/request', data)),
  verifyOtp: (data) => unwrap(apiClient.post('/api/v1/auth/otp/verify', data)),
  login: (data) => unwrap(apiClient.post('/api/v1/auth/login', data)),
  refresh: (refreshToken) => unwrap(apiClient.post('/api/v1/auth/refresh', { refreshToken })),
  logout: (refreshToken) => unwrap(apiClient.post('/api/v1/auth/logout', { refreshToken })),
  me: () => unwrap(apiClient.get('/api/v1/auth/me')),
};

export const territoryApi = {
  listDistricts: (params) => unwrap(apiClient.get('/api/v1/territories/districts', { params })),
  listLocalBodies: (params) => unwrap(apiClient.get('/api/v1/territories/local-bodies', { params })),
  createLocalBody: (data) => unwrap(apiClient.post('/api/v1/territories/local-bodies', data)),
  listWards: (localBodyId, params) =>
    unwrap(apiClient.get(`/api/v1/territories/local-bodies/${localBodyId}/wards`, { params })),
  listTerritories: (params) => unwrap(apiClient.get('/api/v1/territories', { params })),
  getTerritory: (id) => unwrap(apiClient.get(`/api/v1/territories/${id}`)),
  createTerritory: (data) => unwrap(apiClient.post('/api/v1/territories', data)),
  updateTerritory: (id, data) => unwrap(apiClient.patch(`/api/v1/territories/${id}`, data)),
  setTerritoryStatus: (id, isActive) =>
    unwrap(apiClient.patch(`/api/v1/territories/${id}/status`, { isActive })),
};

export const franchiseApi = {
  list: (params) => unwrap(apiClient.get('/api/v1/franchises', { params })),
  getById: (id) => unwrap(apiClient.get(`/api/v1/franchises/${id}`)),
  create: (data) => unwrap(apiClient.post('/api/v1/franchises', data)),
  update: (id, data) => unwrap(apiClient.patch(`/api/v1/franchises/${id}`, data)),
  setStatus: (id, data) => unwrap(apiClient.patch(`/api/v1/franchises/${id}/status`, data)),
  listStaff: (franchiseId) => unwrap(apiClient.get(`/api/v1/franchises/${franchiseId}/staff`)),
  addStaff: (franchiseId, data) =>
    unwrap(apiClient.post(`/api/v1/franchises/${franchiseId}/staff`, data)),
  updateStaff: (franchiseId, staffId, data) =>
    unwrap(apiClient.patch(`/api/v1/franchises/${franchiseId}/staff/${staffId}`, data)),
};

export const workerApi = {
  listServicesCatalog: (params) =>
    unwrap(apiClient.get('/api/v1/workers/services/catalog', { params })),
  list: (params) => unwrap(apiClient.get('/api/v1/workers', { params })),
  getById: (id) => unwrap(apiClient.get(`/api/v1/workers/${id}`)),
  register: (data) => unwrap(apiClient.post('/api/v1/workers', data)),
  update: (id, data) => unwrap(apiClient.patch(`/api/v1/workers/${id}`, data)),
  assignFranchise: (id, data) =>
    unwrap(apiClient.patch(`/api/v1/workers/${id}/assign-franchise`, data)),
  setStatus: (id, data) => unwrap(apiClient.patch(`/api/v1/workers/${id}/status`, data)),
  listDocuments: (workerId) => unwrap(apiClient.get(`/api/v1/workers/${workerId}/documents`)),
  getDocument: (workerId, docId) =>
    unwrap(apiClient.get(`/api/v1/workers/${workerId}/documents/${docId}`)),
  getDocumentFile: (workerId, docId) =>
    apiClient.get(`/api/v1/workers/${workerId}/documents/${docId}/file`, {
      responseType: 'blob',
    }),
  uploadDocument: (workerId, formData) =>
    unwrap(
      apiClient.post(`/api/v1/workers/${workerId}/documents`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
    ),
  reviewDocument: (workerId, docId, data) =>
    unwrap(apiClient.patch(`/api/v1/workers/${workerId}/documents/${docId}/review`, data)),
  deleteDocument: (workerId, docId) =>
    unwrap(apiClient.delete(`/api/v1/workers/${workerId}/documents/${docId}`)),
  assignService: (workerId, data) =>
    unwrap(apiClient.post(`/api/v1/workers/${workerId}/services`, data)),
  updateService: (workerId, workerServiceId, data) =>
    unwrap(apiClient.patch(`/api/v1/workers/${workerId}/services/${workerServiceId}`, data)),
  removeService: (workerId, workerServiceId) =>
    unwrap(apiClient.delete(`/api/v1/workers/${workerId}/services/${workerServiceId}`)),
  getAvailability: (workerId) =>
    unwrap(apiClient.get(`/api/v1/workers/${workerId}/availability`)),
  upsertAvailability: (workerId, schedules) =>
    unwrap(apiClient.put(`/api/v1/workers/${workerId}/availability`, { schedules })),
};

export const serviceApi = {
  listCategories: (params) => unwrap(apiClient.get('/api/v1/services/categories', { params })),
  getCategory: (id) => unwrap(apiClient.get(`/api/v1/services/categories/${id}`)),
  createCategory: (data) => unwrap(apiClient.post('/api/v1/services/categories', data)),
  updateCategory: (id, data) => unwrap(apiClient.patch(`/api/v1/services/categories/${id}`, data)),
  setCategoryStatus: (id, isActive) =>
    unwrap(apiClient.patch(`/api/v1/services/categories/${id}/status`, { isActive })),
  list: (params) => unwrap(apiClient.get('/api/v1/services', { params })),
  getById: (id) => unwrap(apiClient.get(`/api/v1/services/${id}`)),
  create: (data) => unwrap(apiClient.post('/api/v1/services', data)),
  update: (id, data) => unwrap(apiClient.patch(`/api/v1/services/${id}`, data)),
  updatePricing: (id, data) => unwrap(apiClient.patch(`/api/v1/services/${id}/pricing`, data)),
  setStatus: (id, isActive) =>
    unwrap(apiClient.patch(`/api/v1/services/${id}/status`, { isActive })),
};

export const bookingApi = {
  create: (data) => unwrap(apiClient.post('/api/v1/bookings', data)),
  list: (params) => unwrap(apiClient.get('/api/v1/bookings', { params })),
  getById: (id) => unwrap(apiClient.get(`/api/v1/bookings/${id}`)),
  update: (id, data) => unwrap(apiClient.patch(`/api/v1/bookings/${id}`, data)),
  cancel: (id, reason) => unwrap(apiClient.post(`/api/v1/bookings/${id}/cancel`, { reason })),
  getEligibleWorkers: (id) =>
    unwrap(apiClient.get(`/api/v1/bookings/${id}/eligible-workers`)),
  assignWorker: (id, data) => unwrap(apiClient.post(`/api/v1/bookings/${id}/assign`, data)),
  respondAssignment: (id, data) =>
    unwrap(apiClient.post(`/api/v1/bookings/${id}/assignment/respond`, data)),
  updateProgress: (id, data) => unwrap(apiClient.patch(`/api/v1/bookings/${id}/progress`, data)),
  getHistory: (id) => unwrap(apiClient.get(`/api/v1/bookings/${id}/history`)),
};

export const financeApi = {
  listPayments: (params) => unwrap(apiClient.get('/api/v1/finance/payments', { params })),
  getPayment: (id) => unwrap(apiClient.get(`/api/v1/finance/payments/${id}`)),
  createPayment: (data) => unwrap(apiClient.post('/api/v1/finance/payments', data)),
  initiateDemoPayment: (data) =>
    unwrap(apiClient.post('/api/v1/finance/payments/demo/initiate', data)),
  confirmDemoPayment: (data) =>
    unwrap(apiClient.post('/api/v1/finance/payments/demo/confirm', data)),
  updatePaymentStatus: (id, data) =>
    unwrap(apiClient.patch(`/api/v1/finance/payments/${id}/status`, data)),
  listCommissionConfigs: () => unwrap(apiClient.get('/api/v1/finance/commissions/config')),
  createCommissionConfig: (data) =>
    unwrap(apiClient.post('/api/v1/finance/commissions/config', data)),
  updateCommissionConfig: (id, data) =>
    unwrap(apiClient.patch(`/api/v1/finance/commissions/config/${id}`, data)),
  listCommissionTransactions: (params) =>
    unwrap(apiClient.get('/api/v1/finance/commissions/transactions', { params })),
  calculateCommission: (data) =>
    unwrap(apiClient.post('/api/v1/finance/commissions/calculate', data)),
  listSettlements: (params) => unwrap(apiClient.get('/api/v1/finance/settlements', { params })),
  getSettlement: (id) => unwrap(apiClient.get(`/api/v1/finance/settlements/${id}`)),
  createSettlement: (data) => unwrap(apiClient.post('/api/v1/finance/settlements', data)),
  updateSettlementStatus: (id, data) =>
    unwrap(apiClient.patch(`/api/v1/finance/settlements/${id}/status`, data)),
  listPayouts: (params) => unwrap(apiClient.get('/api/v1/finance/payouts', { params })),
  getPayout: (id) => unwrap(apiClient.get(`/api/v1/finance/payouts/${id}`)),
  createPayout: (data) => unwrap(apiClient.post('/api/v1/finance/payouts', data)),
  updatePayoutStatus: (id, data) =>
    unwrap(apiClient.patch(`/api/v1/finance/payouts/${id}/status`, data)),
};

export const dashboardApi = {
  getSuperAdmin: (params) => unwrap(apiClient.get('/api/v1/dashboard/super-admin', { params })),
  getFranchise: (params) => unwrap(apiClient.get('/api/v1/dashboard/franchise', { params })),
  getWorker: (params) => unwrap(apiClient.get('/api/v1/dashboard/worker', { params })),
  getCustomer: (params) => unwrap(apiClient.get('/api/v1/dashboard/customer', { params })),
};
