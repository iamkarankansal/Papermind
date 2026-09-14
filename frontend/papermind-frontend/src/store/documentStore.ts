import { create } from 'zustand';
import type { DocumentMetadataDto } from '../types';
import { documentApi } from '../services/api';
import toast from 'react-hot-toast';

interface DocumentState {
  documents: DocumentMetadataDto[];
  selectedDocumentId: string | null;
  isLoadingDocuments: boolean;
  activeTab: 'chat' | 'search' | 'chunks';
  isSidebarOpen: boolean;
  // a query handed over from the top bar to the Search view
  searchSeed: string | null;

  setSelectedDocumentId: (id: string | null) => void;
  setActiveTab: (tab: 'chat' | 'search' | 'chunks') => void;
  setIsSidebarOpen: (v: boolean) => void;
  setSearchSeed: (q: string | null) => void;
  fetchDocuments: () => Promise<void>;
  deleteDocument: (id: string) => Promise<void>;
  reindexDocument: (id: string) => Promise<void>;
  startStatusPolling: () => void;
  reset: () => void;
}

// Indexing now happens on a background thread, so the document list is polled until
// nothing is in flight. Kept outside the store: a timer is not UI state.
let pollTimer: ReturnType<typeof setInterval> | null = null;
const POLL_MS = 2000;
const POLL_TIMEOUT_MS = 5 * 60 * 1000;

const isInFlight = (status: DocumentMetadataDto['status']) =>
  status === 'UPLOADING' || status === 'PROCESSING';

const stopPolling = () => {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
};

const initialState = {
  documents: [] as DocumentMetadataDto[],
  selectedDocumentId: null as string | null,
  isLoadingDocuments: false,
  activeTab: 'chat' as const,
  isSidebarOpen: true,
  searchSeed: null as string | null,
};

export const useDocumentStore = create<DocumentState>((set) => ({
  ...initialState,

  setSelectedDocumentId: (id: string | null) => set({ selectedDocumentId: id }),
  setActiveTab: (tab: 'chat' | 'search' | 'chunks') => set({ activeTab: tab }),
  setIsSidebarOpen: (v: boolean) => set({ isSidebarOpen: v }),
  setSearchSeed: (q: string | null) => set({ searchSeed: q }),

  fetchDocuments: async () => {
    set({ isLoadingDocuments: true });
    try {
      const resp = await documentApi.getMine();
      if (resp.success) {
        set({ documents: resp.data });
        if (resp.data.some((d) => isInFlight(d.status))) {
          useDocumentStore.getState().startStatusPolling();
        }
      }
    } catch (err) {
      console.error('Failed to fetch user documents', err);
    } finally {
      set({ isLoadingDocuments: false });
    }
  },

  // Refreshes the list every 2s while any document is UPLOADING/PROCESSING, then stops.
  startStatusPolling: () => {
    if (pollTimer) return;
    const startedAt = Date.now();

    pollTimer = setInterval(async () => {
      try {
        const resp = await documentApi.getMine();
        if (resp.success) set({ documents: resp.data });

        const stillWorking = resp.success && resp.data.some((d) => isInFlight(d.status));

        if (!stillWorking) {
          stopPolling();
        } else if (Date.now() - startedAt > POLL_TIMEOUT_MS) {
          stopPolling();
          toast.error('Indexing is taking unusually long - check the server logs');
        }
        // per-document failures show on the document card itself
      } catch (err) {
        console.error('Status polling failed', err);
        stopPolling();
      }
    }, POLL_MS);
  },

  reindexDocument: async (id: string) => {
    try {
      await documentApi.reindex(id);
      toast.success('Re-indexing started');
      await useDocumentStore.getState().fetchDocuments();
      useDocumentStore.getState().startStatusPolling();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to start re-indexing';
      toast.error(msg);
    }
  },

  deleteDocument: async (id: string) => {
    try {
      await documentApi.delete(id);
      set((state) => ({
        documents: state.documents.filter((d) => d.id !== id),
        selectedDocumentId: state.selectedDocumentId === id ? null : state.selectedDocumentId,
      }));
      toast.success('Document deleted successfully');
    } catch {
      toast.error('Failed to delete document');
    }
  },

  reset: () => {
    stopPolling();
    set({
      ...initialState,
    });
  },
}));
