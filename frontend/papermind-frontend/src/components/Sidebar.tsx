import React, { useState } from 'react';
import {
  FileText, Trash2, ChevronDown, ChevronUp, CheckCircle, Clock, AlertCircle,
  Loader2, RefreshCw, FileType, FileSpreadsheet, File, MessageSquare, Search,
  Layers, ExternalLink, RotateCw, FolderOpen, Plus,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useDocumentStore } from '../store/documentStore';
import { documentApi } from '../services/api';
import type { DocumentMetadataDto, DocumentStatus } from '../types';
import ChatsPanel from './ChatsPanel';
import { clsx } from 'clsx';

interface SidebarProps {
  onUploadClick: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function fileIcon(contentType: string) {
  if (contentType.includes('pdf')) return <FileText className="w-4 h-4 text-danger" />;
  if (contentType.includes('word') || contentType.includes('document')) return <FileType className="w-4 h-4 text-brand" />;
  if (contentType.includes('csv') || contentType.includes('sheet')) return <FileSpreadsheet className="w-4 h-4 text-ok" />;
  return <File className="w-4 h-4 text-ink-muted" />;
}

const STATUS: Record<DocumentStatus, { label: string; icon: React.ReactNode; className: string }> = {
  INDEXED: {
    label: 'Indexed',
    icon: <CheckCircle className="w-3 h-3" />,
    className: 'text-ok bg-ok-soft border-ok/20',
  },
  PROCESSING: {
    label: 'Indexing',
    icon: <Loader2 className="w-3 h-3 animate-spin" />,
    className: 'text-brand bg-brand-soft border-brand-ring',
  },
  UPLOADING: {
    label: 'Queued',
    icon: <Clock className="w-3 h-3" />,
    className: 'text-warn bg-warn-soft border-warn/25',
  },
  FAILED: {
    label: 'Failed',
    icon: <AlertCircle className="w-3 h-3" />,
    className: 'text-danger bg-danger-soft border-danger/25',
  },
};

const StatusChip: React.FC<{ status: DocumentStatus }> = ({ status }) => {
  const cfg = STATUS[status] ?? STATUS.INDEXED;
  return (
    <span className={clsx('inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded-md border', cfg.className)}>
      {cfg.icon} {cfg.label}
    </span>
  );
};

const DocumentCard: React.FC<{ doc: DocumentMetadataDto }> = ({ doc }) => {
  const { selectedDocumentId, setSelectedDocumentId, deleteDocument, reindexDocument } = useDocumentStore();
  const [expanded, setExpanded] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const isSelected = selectedDocumentId === doc.id;

  const handleDelete = () => {
    if (confirmDelete) {
      deleteDocument(doc.id);
    } else {
      setConfirmDelete(true);
      setTimeout(() => setConfirmDelete(false), 2500);
    }
  };

  const handleOpenOriginal = async () => {
    try {
      await documentApi.openOriginal(doc.id);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Could not open the original file';
      toast.error(msg);
    }
  };

  return (
    <div
      className={clsx(
        'rounded-xl border bg-surface transition-all overflow-hidden',
        isSelected ? 'border-brand shadow-sm shadow-brand/10' : 'border-line hover:border-line-strong'
      )}
    >
      <div
        className="flex items-start gap-2.5 p-2.5 cursor-pointer select-none"
        onClick={() => setSelectedDocumentId(isSelected ? null : doc.id)}
      >
        <div className={clsx('p-1.5 rounded-lg flex-shrink-0 mt-0.5', isSelected ? 'bg-brand-soft' : 'bg-surface-muted')}>
          {fileIcon(doc.contentType)}
        </div>

        <div className="flex-1 min-w-0">
          <p className="text-[13px] font-semibold text-ink truncate leading-tight" title={doc.filename}>
            {doc.filename}
          </p>
          <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
            <StatusChip status={doc.status} />
            <span className="text-[10px] text-ink-faint">{formatBytes(doc.fileSize)}</span>
          </div>
        </div>

        <button
          onClick={(e) => { e.stopPropagation(); setExpanded(!expanded); }}
          aria-label={expanded ? 'Collapse' : 'Expand'}
          className="p-1 hover:bg-surface-muted text-ink-faint hover:text-ink-soft rounded-md transition-colors cursor-pointer flex-shrink-0"
        >
          {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {expanded && (
        <div className="px-2.5 pb-2.5 border-t border-line animate-fade-in">
          <div className="grid grid-cols-2 gap-1.5 mt-2.5">
            <div className="bg-canvas border border-line rounded-lg px-2 py-1.5">
              <p className="text-[15px] font-bold text-ink leading-none">{doc.totalChunks ?? '—'}</p>
              <p className="text-[10px] text-ink-muted mt-1">chunks</p>
            </div>
            <div className="bg-canvas border border-line rounded-lg px-2 py-1.5">
              <p className="text-[15px] font-bold text-ink leading-none">{doc.totalPages ?? '—'}</p>
              <p className="text-[10px] text-ink-muted mt-1">pages</p>
            </div>
          </div>

          {doc.status === 'FAILED' && doc.errorMessage && (
            <p className="mt-2 text-[11px] text-danger bg-danger-soft border border-danger/20 rounded-lg p-2 leading-relaxed">
              {doc.errorMessage}
            </p>
          )}

          <div className="flex items-center gap-1 mt-2">
            <button
              onClick={handleOpenOriginal}
              title="Open the original file"
              className="flex-1 flex items-center justify-center gap-1.5 py-1.5 text-[11px] font-medium text-ink-soft hover:text-brand bg-canvas hover:bg-brand-soft border border-line rounded-lg transition-colors cursor-pointer"
            >
              <ExternalLink className="w-3 h-3" /> Open
            </button>
            <button
              onClick={() => reindexDocument(doc.id)}
              title="Re-index this document"
              className="flex-1 flex items-center justify-center gap-1.5 py-1.5 text-[11px] font-medium text-ink-soft hover:text-brand bg-canvas hover:bg-brand-soft border border-line rounded-lg transition-colors cursor-pointer"
            >
              <RotateCw className="w-3 h-3" /> Re-index
            </button>
            <button
              onClick={handleDelete}
              title="Delete document"
              className={clsx(
                'flex items-center justify-center gap-1.5 py-1.5 px-2 text-[11px] font-medium border rounded-lg transition-colors cursor-pointer',
                confirmDelete
                  ? 'text-danger bg-danger-soft border-danger/30'
                  : 'text-ink-muted hover:text-danger bg-canvas hover:bg-danger-soft border-line'
              )}
            >
              {confirmDelete ? 'Sure?' : <Trash2 className="w-3 h-3" />}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

const NAV: { id: 'chat' | 'search' | 'chunks'; label: string; icon: React.FC<{ className?: string }>; hint: string }[] = [
  { id: 'chat', label: 'Chat', icon: MessageSquare, hint: 'Ask across your documents' },
  { id: 'search', label: 'Search', icon: Search, hint: 'Semantic passage search' },
  { id: 'chunks', label: 'Chunks', icon: Layers, hint: 'Inspect the index' },
];

const Sidebar: React.FC<SidebarProps> = ({ onUploadClick }) => {
  const {
    documents, isLoadingDocuments, fetchDocuments, activeTab, setActiveTab,
    isSidebarOpen, selectedDocumentId, setSelectedDocumentId,
  } = useDocumentStore();

  const [panel, setPanel] = useState<'documents' | 'chats'>('documents');

  const indexed = documents.filter((d) => d.status === 'INDEXED').length;

  return (
    <aside
      className={clsx(
        'flex flex-col bg-surface border-r border-line flex-shrink-0 transition-all duration-200 overflow-hidden',
        isSidebarOpen ? 'w-[264px]' : 'w-0 lg:w-[264px]'
      )}
    >
      {/* primary navigation */}
      <nav className="p-3 space-y-1">
        {NAV.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              title={item.hint}
              className={clsx(
                'w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer',
                active
                  ? 'bg-brand-soft text-brand border border-brand-ring'
                  : 'text-ink-soft hover:bg-surface-muted border border-transparent'
              )}
            >
              <Icon className={clsx('w-4 h-4', active ? 'text-brand' : 'text-ink-muted')} />
              {item.label}
            </button>
          );
        })}
      </nav>

      {/* documents / chats */}
      <div className="px-3 pb-2">
        <div className="flex items-center gap-1 p-1 bg-surface-muted rounded-xl">
          {(['documents', 'chats'] as const).map((p) => (
            <button
              key={p}
              onClick={() => setPanel(p)}
              className={clsx(
                'flex-1 flex items-center justify-center gap-1.5 py-1.5 text-[11px] font-semibold rounded-lg transition-colors cursor-pointer capitalize',
                panel === p ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted hover:text-ink-soft'
              )}
            >
              {p === 'documents' ? <FolderOpen className="w-3 h-3" /> : <MessageSquare className="w-3 h-3" />}
              {p}
            </button>
          ))}
        </div>
      </div>

      {panel === 'documents' ? (
        <>
          <div className="flex items-center justify-between px-4 pb-2">
            <p className="text-[11px] font-semibold text-ink-muted tracking-wide uppercase">
              {documents.length} {documents.length === 1 ? 'document' : 'documents'}
              {documents.length > 0 && <span className="text-ink-faint font-normal"> · {indexed} indexed</span>}
            </p>
            <button
              onClick={() => fetchDocuments()}
              disabled={isLoadingDocuments}
              aria-label="Refresh documents"
              className="p-1 text-ink-faint hover:text-ink-soft rounded-md hover:bg-surface-muted transition-colors disabled:opacity-40 cursor-pointer"
            >
              <RefreshCw className={clsx('w-3.5 h-3.5', isLoadingDocuments && 'animate-spin')} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-3 pb-3 space-y-2">
            {selectedDocumentId && (
              <button
                onClick={() => setSelectedDocumentId(null)}
                className="w-full text-[11px] font-medium text-brand hover:text-brand-strong py-1 cursor-pointer"
              >
                Clear selection — ask across all documents
              </button>
            )}

            {documents.length === 0 && !isLoadingDocuments && (
              <div className="text-center py-10 px-3">
                <div className="w-12 h-12 mx-auto rounded-2xl bg-surface-muted border border-line flex items-center justify-center mb-3">
                  <FolderOpen className="w-5 h-5 text-ink-faint" />
                </div>
                <p className="text-[13px] font-semibold text-ink">No documents yet</p>
                <p className="text-[11px] text-ink-muted mt-1 leading-relaxed">
                  Upload a PDF, DOCX, TXT, MD or CSV to start asking questions about it.
                </p>
                <button
                  onClick={onUploadClick}
                  className="mt-3 inline-flex items-center gap-1.5 px-3 py-2 bg-brand hover:bg-brand-strong text-ink-invert text-[11px] font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> Upload a document
                </button>
              </div>
            )}

            {documents.map((doc) => (
              <DocumentCard key={doc.id} doc={doc} />
            ))}
          </div>
        </>
      ) : (
        <div className="flex-1 overflow-hidden flex flex-col">
          <ChatsPanel />
        </div>
      )}
    </aside>
  );
};

export default Sidebar;
