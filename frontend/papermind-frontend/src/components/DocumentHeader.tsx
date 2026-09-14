import React, { useEffect, useRef, useState } from 'react';
import {
  FileText, ExternalLink, MoreVertical, RotateCw, Trash2, Loader2,
  Layers, MessageSquare, Search as SearchIcon, Files,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useDocumentStore } from '../store/documentStore';
import { documentApi } from '../services/api';
import { clsx } from 'clsx';

function formatBytes(bytes?: number | null): string {
  if (bytes == null) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function relativeDate(iso?: string | null): string {
  if (!iso) return '—';
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 30) return `${days} days ago`;
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

const TABS: { id: 'chat' | 'search' | 'chunks'; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'chat', label: 'Chat', icon: MessageSquare },
  { id: 'search', label: 'Search', icon: SearchIcon },
  { id: 'chunks', label: 'Chunks', icon: Layers },
];

/**
 * Header of the working area: which document is in scope, what state it is in,
 * and the view tabs. With nothing selected it describes the whole corpus.
 */
const DocumentHeader: React.FC = () => {
  const {
    documents, selectedDocumentId, activeTab, setActiveTab, deleteDocument, reindexDocument,
  } = useDocumentStore();

  const [menuOpen, setMenuOpen] = useState(false);
  const [opening, setOpening] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const doc = documents.find((d) => d.id === selectedDocumentId);

  useEffect(() => {
    const onClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  const openOriginal = async () => {
    if (!doc) return;
    setOpening(true);
    try {
      await documentApi.openOriginal(doc.id);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Could not open the original file';
      toast.error(msg);
    } finally {
      setOpening(false);
    }
  };

  const indexed = documents.filter((d) => d.status === 'INDEXED').length;
  const totalChunks = documents.reduce((sum, d) => sum + (d.totalChunks ?? 0), 0);

  return (
    <div className="relative z-20 bg-surface border border-line rounded-2xl shadow-[var(--shadow-card)]">
      {/* title row */}
      <div className="flex items-start gap-3 p-4">
        <div className={clsx('p-2.5 rounded-xl flex-shrink-0', doc ? 'bg-danger-soft' : 'bg-brand-soft')}>
          {doc ? <FileText className="w-5 h-5 text-danger" /> : <Files className="w-5 h-5 text-brand" />}
        </div>

        <div className="flex-1 min-w-0">
          <h1 className="text-[15px] font-bold text-ink truncate leading-tight">
            {doc ? doc.filename : 'All documents'}
          </h1>
          <p className="text-xs text-ink-muted mt-1">
            {doc ? (
              <>
                {formatBytes(doc.fileSize)}
                <span className="mx-1.5 text-ink-faint">•</span>
                <span className={clsx(doc.status === 'FAILED' ? 'text-danger font-medium' : '')}>
                  {doc.status === 'INDEXED' ? 'Indexed' : doc.status.charAt(0) + doc.status.slice(1).toLowerCase()}
                </span>
                <span className="mx-1.5 text-ink-faint">•</span>
                Uploaded {relativeDate(doc.createdAt)}
              </>
            ) : (
              <>
                {documents.length} {documents.length === 1 ? 'document' : 'documents'}
                <span className="mx-1.5 text-ink-faint">•</span>
                {indexed} indexed
                <span className="mx-1.5 text-ink-faint">•</span>
                {totalChunks.toLocaleString()} {totalChunks === 1 ? 'chunk' : 'chunks'} in the index
              </>
            )}
          </p>
        </div>

        {doc && (
          <div className="flex items-center gap-2 flex-shrink-0">
            <button
              onClick={openOriginal}
              disabled={opening}
              className="flex items-center gap-2 h-9 px-3 text-[13px] font-medium text-ink-soft hover:text-ink bg-surface hover:bg-surface-muted border border-line rounded-xl transition-colors disabled:opacity-50 cursor-pointer"
            >
              {opening ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ExternalLink className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">View document</span>
            </button>

            <div className="relative" ref={menuRef}>
              <button
                onClick={() => setMenuOpen(!menuOpen)}
                aria-label="Document actions"
                className="h-9 w-9 flex items-center justify-center text-ink-muted hover:text-ink bg-surface hover:bg-surface-muted border border-line rounded-xl transition-colors cursor-pointer"
              >
                <MoreVertical className="w-4 h-4" />
              </button>

              {menuOpen && (
                <div className="absolute right-0 top-11 w-52 bg-surface border border-line rounded-xl shadow-[var(--shadow-raised)] overflow-hidden animate-fade-in z-30">
                  <button
                    onClick={() => { setMenuOpen(false); reindexDocument(doc.id); }}
                    className="w-full flex items-center gap-2 px-3.5 py-2.5 text-[13px] text-ink-soft hover:bg-surface-muted transition-colors cursor-pointer"
                  >
                    <RotateCw className="w-3.5 h-3.5 text-ink-muted" /> Re-index document
                  </button>
                  <button
                    onClick={() => { setMenuOpen(false); deleteDocument(doc.id); }}
                    className="w-full flex items-center gap-2 px-3.5 py-2.5 text-[13px] text-danger hover:bg-danger-soft transition-colors cursor-pointer border-t border-line"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete document
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* tabs */}
      <div className="flex items-center gap-1 px-3 border-t border-line rounded-b-2xl overflow-hidden">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={clsx(
                'relative flex items-center gap-2 px-4 py-3 text-[13px] font-semibold transition-colors cursor-pointer',
                active ? 'text-brand' : 'text-ink-muted hover:text-ink-soft'
              )}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
              {active && <span className="absolute left-3 right-3 -bottom-px h-0.5 bg-brand rounded-full" />}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default DocumentHeader;
