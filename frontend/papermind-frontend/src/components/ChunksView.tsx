import React, { useState, useEffect, useCallback } from 'react';
import {
  Layers, Loader2, FileText, RefreshCw, ChevronDown, ChevronUp,
  Search, Hash, Database, Copy, Check, Tag,
} from 'lucide-react';
import { documentApi } from '../services/api';
import { useDocumentStore } from '../store/documentStore';
import type { CitationDto } from '../types';
import { clsx } from 'clsx';
import toast from 'react-hot-toast';

const ChunkCard: React.FC<{ chunk: CitationDto; index: number }> = ({ chunk, index }) => {
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const score = chunk.similarityScore != null ? chunk.similarityScore : null;
  const pct = score != null ? (score * 100).toFixed(1) : null;

  const handleCopy = async () => {
    await navigator.clipboard.writeText(chunk.snippet);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className={clsx(
      'border rounded-xl bg-surface-muted overflow-hidden group transition-all duration-200',
      expanded ? 'border-brand-ring' : 'border-line hover:border-line-strong'
    )}>
      {/* Chunk header */}
      <div
        className="flex items-center gap-3 p-3.5 cursor-pointer select-none"
        onClick={() => setExpanded(!expanded)}
      >
        {/* Index badge */}
        <div className="flex-shrink-0 w-8 h-8 bg-brand-soft border border-brand-ring rounded-lg flex items-center justify-center">
          <span className="text-xs font-bold text-brand">#{chunk.chunkIndex ?? index}</span>
        </div>

        {/* File + meta */}
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-ink truncate">{chunk.fileName}</p>
          <div className="flex items-center gap-2 mt-0.5">
            {chunk.pageNumber != null && (
              <span className="text-xs text-ink-muted flex items-center gap-0.5">
                <FileText className="w-2.5 h-2.5" /> p.{chunk.pageNumber}
              </span>
            )}
            <span className="text-xs text-ink-faint line-clamp-1 max-w-[180px]">
              {chunk.snippet.slice(0, 60)}…
            </span>
          </div>
        </div>

        {/* Right controls */}
        <div className="flex items-center gap-2 flex-shrink-0">
          {pct != null && (
            <span className="text-xs bg-brand-soft text-brand border border-brand-ring px-2 py-0.5 rounded-full font-medium">
              {pct}%
            </span>
          )}
          <button
            onClick={(e) => { e.stopPropagation(); handleCopy(); }}
            className="p-1 opacity-0 group-hover:opacity-100 text-ink-muted hover:text-ink transition-all rounded"
            title="Copy chunk"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-ok" /> : <Copy className="w-3.5 h-3.5" />}
          </button>
          {expanded
            ? <ChevronUp className="w-4 h-4 text-ink-muted" />
            : <ChevronDown className="w-4 h-4 text-ink-muted" />}
        </div>
      </div>

      {/* Expanded content */}
      {expanded && (
        <div className="border-t border-line animate-fade-in">
          {/* Full text */}
          <div className="mx-4 mt-3 mb-0">
            <div className="relative bg-canvas border border-line rounded-xl p-4">
              <p className="text-sm text-ink-soft leading-relaxed whitespace-pre-wrap font-mono text-xs">{chunk.snippet}</p>
              <button
                onClick={handleCopy}
                className="absolute top-2 right-2 p-1.5 bg-surface-muted hover:bg-surface-sunken border border-line rounded-lg text-ink-muted hover:text-ink transition-colors"
              >
                {copied ? <Check className="w-3 h-3 text-ok" /> : <Copy className="w-3 h-3" />}
              </button>
            </div>
          </div>

          {/* Metadata grid */}
          {chunk.metadata && Object.keys(chunk.metadata).length > 0 && (
            <div className="px-4 pt-3 pb-4">
              <p className="text-xs text-ink-muted mb-2 flex items-center gap-1 font-medium">
                <Hash className="w-3 h-3" /> Metadata
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {Object.entries(chunk.metadata)
                  .filter(([k]) => !['snippet'].includes(k))
                  .map(([k, v]) => (
                    <div key={k} className="bg-canvas border border-line rounded-lg p-2">
                      <p className="text-[10px] text-ink-muted capitalize font-medium">{k.replace(/_/g, ' ')}</p>
                      <p className="text-xs text-ink-soft mt-0.5 truncate font-mono">{String(v)}</p>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

const ChunksView: React.FC = () => {
  const { selectedDocumentId, documents } = useDocumentStore();
  const [chunks, setChunks] = useState<CitationDto[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [textFilter, setTextFilter] = useState('');
  const [total, setTotal] = useState(0);

  const PAGE_SIZE = 50;
  const selectedDoc = documents.find((d) => d.id === selectedDocumentId);

  // Real listing: reads vector_store by documentId metadata, ordered by chunkIndex.
  // (This used to fake a listing by running a similarity search with a made-up query.)
  const loadChunks = useCallback(async (page = 0) => {
    if (!selectedDocumentId) {
      setChunks([]);
      setHasLoaded(false);
      setTotal(0);
      return;
    }

    setIsLoading(true);
    try {
      const res = await documentApi.getChunks(selectedDocumentId, page, PAGE_SIZE);
      const mapped: CitationDto[] = res.data.chunks.map((c, i) => ({
        documentId: res.data.documentId,
        fileName: res.data.fileName,
        chunkIndex: c.chunkIndex ?? page * PAGE_SIZE + i,
        pageNumber: c.pageNumber,
        snippet: c.content,
        similarityScore: null as unknown as number,
        metadata: {},
      }));

      setChunks((prev) => (page === 0 ? mapped : [...prev, ...mapped]));
      setTotal(res.data.totalChunks);
      setHasLoaded(true);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        (err instanceof Error ? err.message : 'Failed to load chunks');
      toast.error(msg);
    } finally {
      setIsLoading(false);
    }
  }, [selectedDocumentId]);

  useEffect(() => {
    loadChunks(0);
  }, [selectedDocumentId, loadChunks]);

  const filtered = textFilter
    ? chunks.filter((c) =>
        c.snippet.toLowerCase().includes(textFilter.toLowerCase()) ||
        c.fileName.toLowerCase().includes(textFilter.toLowerCase())
      )
    : chunks;

  const uniqueFiles = [...new Set(chunks.map((c) => c.fileName))];

  return (
    <div className="flex flex-col h-full overflow-hidden bg-surface">
      {/* Header */}
      <div className="px-6 py-4 border-b border-line flex-shrink-0 bg-surface">
        {/* Title row */}
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 bg-brand-soft rounded-lg flex items-center justify-center">
              <Layers className="w-3.5 h-3.5 text-brand" />
            </div>
            <h2 className="text-sm font-semibold text-ink">Vector Chunks</h2>
            {hasLoaded && (
              <div className="flex items-center gap-1.5">
                <span className="text-xs bg-surface-muted border border-line text-ink-soft px-2 py-0.5 rounded-full">
                  {textFilter ? `${filtered.length} of ` : ''}{chunks.length} / {total} chunks
                </span>
                {uniqueFiles.length > 1 && (
                  <span className="text-xs text-ink-muted">{uniqueFiles.length} files</span>
                )}
              </div>
            )}
          </div>
          <button
            onClick={() => loadChunks(0)}
            disabled={isLoading || !selectedDocumentId}
            className="flex items-center gap-1.5 text-xs border border-line hover:border-line-strong text-ink-muted hover:text-ink px-3 py-1.5 rounded-lg transition-colors disabled:opacity-40"
          >
            <RefreshCw className={clsx('w-3.5 h-3.5', isLoading && 'animate-spin')} />
            Refresh
          </button>
        </div>

        {/* Which document these chunks belong to */}
        <div className="flex items-center gap-2 mb-3 text-xs text-ink-muted">
          <Database className="w-3.5 h-3.5 text-ink-muted flex-shrink-0" />
          {selectedDoc ? (
            <span>
              Indexed chunks of <span className="text-ink-soft font-medium">{selectedDoc.filename}</span>,
              in document order
            </span>
          ) : (
            <span>Select a document in the sidebar to browse its chunks</span>
          )}
        </div>

        {/* Text filter */}
        {hasLoaded && chunks.length > 0 && (
          <div className="flex items-center gap-2 bg-surface-muted border border-line rounded-xl px-3 py-2 focus-within:border-brand-ring transition-colors">
            <Search className="w-3.5 h-3.5 text-ink-muted flex-shrink-0" />
            <input
              type="text"
              value={textFilter}
              onChange={(e) => setTextFilter(e.target.value)}
              placeholder="Filter chunks by text content…"
              className="flex-1 bg-transparent text-sm text-ink placeholder-ink-faint outline-none"
            />
            {textFilter && (
              <button onClick={() => setTextFilter('')} className="text-ink-muted hover:text-ink text-xs">✕</button>
            )}
          </div>
        )}
      </div>

      {/* Chunk list */}
      <div className="flex-1 overflow-y-auto p-5 lg:p-6 bg-canvas">
        {!hasLoaded && !isLoading && (
          <div className="flex flex-col items-center justify-center h-full text-center">
            <div className="w-20 h-20 bg-surface-muted rounded-2xl flex items-center justify-center mb-5 border border-line">
              <Layers className="w-9 h-9 text-ink-faint" />
            </div>
            <h3 className="text-lg font-semibold text-ink-soft mb-2">Explore Vector Chunks</h3>
            <p className="text-sm text-ink-muted max-w-sm leading-relaxed mb-6">
              {selectedDoc
                ? `Loading the chunks of ${selectedDoc.filename} from pgvector…`
                : 'Pick a document in the sidebar to see exactly how it was chunked and indexed.'}
            </p>
            {selectedDocumentId && (
              <button
                onClick={() => loadChunks(0)}
                className="flex items-center gap-2 px-5 py-2.5 bg-brand hover:bg-brand-strong text-ink-invert text-sm font-medium rounded-xl transition-all shadow-sm shadow-brand/20"
              >
                <Layers className="w-4 h-4" /> Load chunks
              </button>
            )}
          </div>
        )}

        {isLoading && (
          <div className="flex flex-col items-center justify-center h-full gap-3">
            <div className="relative">
              <Loader2 className="w-10 h-10 text-brand animate-spin" />
              <div className="absolute inset-0 blur-xl bg-brand-soft rounded-full" />
            </div>
            <div className="text-center">
              <p className="text-ink-soft font-medium">Fetching chunks from vector store…</p>
              <p className="text-xs text-ink-muted mt-1">Querying pgvector database</p>
            </div>
          </div>
        )}

        {hasLoaded && !isLoading && filtered.length === 0 && (
          <div className="text-center py-16">
            <Tag className="w-10 h-10 text-ink-faint mx-auto mb-3" />
            <p className="text-ink-muted font-medium">{textFilter ? 'No chunks match that filter' : 'No chunks found'}</p>
            <p className="text-sm text-ink-muted mt-1">
              {textFilter ? 'Try different filter text' : 'Upload and index documents to see chunks here'}
            </p>
          </div>
        )}

        {hasLoaded && !isLoading && filtered.length > 0 && (
          <div className="space-y-2.5">
            {filtered.map((chunk, i) => (
              <ChunkCard key={`${chunk.documentId}-${chunk.chunkIndex}-${i}`} chunk={chunk} index={i} />
            ))}

            {!textFilter && chunks.length < total && (
              <button
                onClick={() => loadChunks(Math.floor(chunks.length / PAGE_SIZE))}
                className="w-full py-2.5 text-xs text-ink-muted hover:text-ink border border-line hover:border-line-strong rounded-xl transition-colors"
              >
                Load {Math.min(PAGE_SIZE, total - chunks.length)} more ({chunks.length} of {total})
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default ChunksView;
