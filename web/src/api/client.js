import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

let isRefreshing = false;
let refreshSubscribers = [];

function notifySubscribers(newToken) {
  refreshSubscribers.forEach((cb) => cb(newToken));
  refreshSubscribers = [];
}

function clearAuthStorage() {
  localStorage.removeItem('helper_access_token');
  localStorage.removeItem('helper_refresh_token');
  window.dispatchEvent(new Event('helper:auth-expired'));
}

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('helper_access_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const status = error.response?.status;

    if (
      status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !originalRequest.url?.includes('/api/v1/auth/refresh') &&
      !originalRequest.url?.includes('/api/v1/auth/login') &&
      !originalRequest.url?.includes('/api/v1/auth/otp/verify')
    ) {
      const refreshToken = localStorage.getItem('helper_refresh_token');
      if (!refreshToken) {
        clearAuthStorage();
        return Promise.reject(error);
      }

      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          refreshSubscribers.push((token) => {
            if (!token) {
              reject(error);
              return;
            }
            originalRequest.headers.Authorization = `Bearer ${token}`;
            resolve(apiClient(originalRequest));
          });
        });
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const res = await axios.post(`${API_BASE_URL}/api/v1/auth/refresh`, {
          refreshToken,
        });
        const { accessToken, refreshToken: newRefreshToken } = res.data.data;
        localStorage.setItem('helper_access_token', accessToken);
        localStorage.setItem('helper_refresh_token', newRefreshToken);
        isRefreshing = false;
        notifySubscribers(accessToken);
        originalRequest.headers.Authorization = `Bearer ${accessToken}`;
        return apiClient(originalRequest);
      } catch (refreshError) {
        isRefreshing = false;
        notifySubscribers(null);
        clearAuthStorage();
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);

export function extractApiError(err, fallback = 'Something went wrong. Please try again.') {
  const status = err?.response?.status;
  const data = err?.response?.data;

  if (!err?.response) {
    return {
      status: 0,
      code: 'NETWORK_ERROR',
      message: 'Unable to reach the server. Check your connection.',
      details: [],
    };
  }

  const defaultByStatus = {
    400: 'Invalid input. Please check the form fields.',
    401: 'Your session has expired. Please sign in again.',
    403: 'You do not have permission to perform this action.',
    404: 'Requested resource was not found.',
    409: 'This record conflicts with an existing entry.',
    500: 'Server error occurred. Please try again shortly.',
  };

  return {
    status,
    code: data?.code || 'API_ERROR',
    message: data?.message || defaultByStatus[status] || fallback,
    details: Array.isArray(data?.details) ? data.details : [],
  };
}
