import axios from 'axios';

import { useAuthStore } from '../store/authStore';

// Backend origin, e.g. https://papermind-api.onrender.com (no trailing slash, no /api/v1).
// Empty in local dev and behind Nginx, where /api is proxied to the backend.
export const API_BASE_URL = `${(import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '')}/api/v1`;

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Attach JWT token to every request from the Zustand auth store
api.interceptors.request.use(
  (config) => {
    const token = useAuthStore.getState().token;
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Catch 401 Unauthorized responses, log out, and redirect to /login
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      useAuthStore.getState().logout();
      if (window.location.pathname !== '/login' && window.location.pathname !== '/register') {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

// Document APIs
export const documentApi = {
  upload: async (file, onProgress) => {
    const formData = new FormData();
    formData.append('file', file);
    const { data } = await api.post('/documents/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (e) => {
        if (e.total && onProgress) {
          onProgress(Math.round((e.loaded / e.total) * 100));
        }
      },
    });
    return data;
  },

  uploadMultiple: async (files, onProgress) => {
    const formData = new FormData();
    files.forEach((f) => formData.append('files', f));
    const { data } = await api.post('/documents/upload-multiple', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (e) => {
        if (e.total && onProgress) {
          onProgress(Math.round((e.loaded / e.total) * 100));
        }
      },
    });
    return data;
  },

  // Logged-in user's own documents
  getMine: async () => {
    const { data } = await api.get('/documents/user');
    return data;
  },

  // Admin-only all documents
  getAll: async () => {
    const { data } = await api.get('/documents');
    return data;
  },

  getById: async (id) => {
    const { data } = await api.get(`/documents/${id}`);
    return data;
  },

  // Real chunk listing out of the vector store (paginated)
  getChunks: async (id, page = 0, size = 50) => {
    const { data } = await api.get(`/documents/${id}/chunks`, {
      params: { page, size },
    });
    return data;
  },

  // Re-run parse/chunk/embed from the stored original (after a chunking change)
  reindex: async (id) => {
    const { data } = await api.post(`/documents/${id}/reindex`);
    return data;
  },

  // The original file needs the JWT, so it cannot be a plain <a href>: fetch it as a blob
  // and hand back an object URL the browser can open (optionally at a page anchor).
  openOriginal: async (id, pageNumber) => {
    const response = await api.get(`/documents/${id}/download`, { responseType: 'blob' });
    const url = URL.createObjectURL(response.data );
    window.open(pageNumber ? `${url}#page=${pageNumber}` : url, '_blank', 'noopener');
    // give the new tab time to load before revoking
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  },

  delete: async (id) => {
    const { data } = await api.delete(`/documents/${id}`);
    return data;
  },
};

// Chat APIs
export const chatApi = {
  query: async (request) => {
    const { data } = await api.post('/chat/query', request);
    return data;
  },

  searchSimilarity: async (request) => {
    const { data } = await api.post('/chat/search/similarity', request);
    return data;
  },

  // Helper for raw fetch streaming with auth header
  stream: async (request, signal) => {
    const token = useAuthStore.getState().token;
    const headers = {
      'Content-Type': 'application/json',
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const response = await fetch(`${API_BASE_URL}/chat/stream`, {
      method: 'POST',
      headers,
      body: JSON.stringify(request),
      signal,
    });

    if (response.status === 401) {
      useAuthStore.getState().logout();
      if (window.location.pathname !== '/login' && window.location.pathname !== '/register') {
        window.location.href = '/login';
      }
    }

    return response;
  },
};

export default api;
