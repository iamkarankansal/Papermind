import React from 'react';
import {
  FileText, Files, Layers, CheckCircle2, Clock, AlertCircle, Loader2, HardDrive,
  ListChecks, Quote, Sparkles, Lightbulb, ScanSearch, ChevronRight, Calendar,
} from 'lucide-react';
import { useDocumentStore } from '../store/documentStore';
import { useConversationStore } from '../store/conversationStore';
import type { DocumentStatus } from '../types';
import { clsx } from 'clsx';

function formatBytes(bytes?: number | null): string {
  if (bytes == null) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function shortDate(iso?: string | null): string {
  if (!iso) return '—';
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

const STATUS_TONE: Record<DocumentStatus, { label: string; icon: React.ReactNode; className: string }> = {
  INDEXED: { label: 'Indexed', icon: <CheckCircle2 className="w-4 h-4" />, className: 'text-ok' },
  PROCESSING: { label: 'Indexing', icon: <Loader2 className="w-4 h-4 animate-spin" />, className: 'text-brand' },
  UPLOADING: { label: 'Queued', icon: <Clock className="w-4 h-4" />, className: 'text-warn' },
  FAILED: { label: 'Failed', icon: <AlertCircle className="w-4 h-4" />, className: 'text-danger' },
};

const StatCard: React.FC<{ icon: React.ReactNode; value: React.ReactNode; label: string; tone?: string }> = ({
  icon, value, label, tone,
}) => (
  <div className="bg-surface border border-line rounded-xl p-3">
    <div className={clsx('mb-2', tone ?? 'text-ink-muted')}>{icon}</div>
    <p className={clsx('text-[15px] font-bold leading-none truncate', tone ?? 'text-ink')}>{value}</p>
    <p className="text-[11px] text-ink-muted mt-1.5">{label}</p>
  </div>
);

//  Every action here is a real question sent through /chat — nothing is a placeholder.
const QUICK_ACTIONS: { label: string; icon: React.FC<{ className?: string }>; question: string }[] = [
  {
    label: 'Summarize document',
    icon: Sparkles,
    question: 'Give me a concise executive summary of the key points in this document.',
  },
  {
    label: 'Key findings',
    icon: Lightbulb,
    question: 'What are the key findings and conclusions in this document? Cite the pages.',
  },
  {
    label: 'Action items',
    icon: ListChecks,
    question: 'List every action item, task, deadline and owner mentioned in this document.',
  },
  {
    label: 'Important clauses',
    icon: Quote,
    question: 'What are the most important clauses, obligations and constraints in this document?',
  },
  {
    label: 'Extract data points',
    icon: ScanSearch,
    question: 'Extract all key data points, figures, dates and metrics, and say where each comes from.',
  },
];

/** Right rail: facts about what is in scope, plus one-click questions about it. */
const DocumentContextPanel: React.FC = () => {
  const { documents, selectedDocumentId, setActiveTab } = useDocumentStore();
  const { setPendingQuestion } = useConversationStore();

  const doc = documents.find((d) => d.id === selectedDocumentId);
  const status = doc ? STATUS_TONE[doc.status] ?? STATUS_TONE.INDEXED : null;

  const indexed = documents.filter((d) => d.status === 'INDEXED').length;
  const totalChunks = documents.reduce((sum, d) => sum + (d.totalChunks ?? 0), 0);
  const totalBytes = documents.reduce((sum, d) => sum + (d.fileSize ?? 0), 0);

  const ask = (question: string) => {
    setPendingQuestion(question);
    setActiveTab('chat');
  };

  return (
    <div className="space-y-4">
      {/* ── context ── */}
      <section className="bg-canvas border border-line rounded-2xl p-4">
        <div className="flex items-center gap-2 mb-3">
          <h2 className="text-[13px] font-bold text-ink">
            {doc ? 'Document context' : 'Your library'}
          </h2>
          <span className="text-[10px] text-ink-faint ml-auto">
            {doc ? 'in scope for answers' : 'all documents in scope'}
          </span>
        </div>

        {doc ? (
          <div className="grid grid-cols-2 gap-2">
            <StatCard icon={<HardDrive className="w-4 h-4" />} value={formatBytes(doc.fileSize)} label="File size" />
            <StatCard icon={<FileText className="w-4 h-4" />} value={doc.totalPages ?? '—'} label="Pages" />
            <StatCard icon={<Layers className="w-4 h-4" />} value={doc.totalChunks ?? '—'} label="Indexed chunks" />
            <StatCard
              icon={status?.icon}
              value={status?.label}
              label="Status"
              tone={status?.className}
            />
            <div className="col-span-2">
              <StatCard icon={<Calendar className="w-4 h-4" />} value={shortDate(doc.createdAt)} label="Uploaded" />
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <StatCard icon={<Files className="w-4 h-4" />} value={documents.length} label="Documents" />
            <StatCard icon={<CheckCircle2 className="w-4 h-4" />} value={indexed} label="Indexed" tone="text-ok" />
            <StatCard icon={<Layers className="w-4 h-4" />} value={totalChunks.toLocaleString()} label="Chunks" />
            <StatCard icon={<HardDrive className="w-4 h-4" />} value={formatBytes(totalBytes)} label="Stored" />
          </div>
        )}

        {doc?.status === 'FAILED' && doc.errorMessage && (
          <p className="mt-3 text-[11px] text-danger bg-danger-soft border border-danger/20 rounded-xl p-2.5 leading-relaxed">
            {doc.errorMessage}
          </p>
        )}
      </section>

      {/* ── quick actions ── */}
      <section className="bg-canvas border border-line rounded-2xl p-4">
        <h2 className="text-[13px] font-bold text-ink mb-3">Quick actions</h2>
        <div className="space-y-1.5">
          {QUICK_ACTIONS.map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.label}
                onClick={() => ask(action.question)}
                className="w-full group flex items-center gap-2.5 px-3 py-2.5 bg-surface hover:bg-brand-soft border border-line hover:border-brand-ring rounded-xl text-left transition-colors cursor-pointer"
              >
                <Icon className="w-4 h-4 text-ink-muted group-hover:text-brand flex-shrink-0" />
                <span className="flex-1 text-[13px] font-medium text-ink-soft group-hover:text-ink truncate">
                  {action.label}
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-ink-faint group-hover:text-brand flex-shrink-0" />
              </button>
            );
          })}
        </div>
        <p className="text-[11px] text-ink-faint mt-3 leading-relaxed">
          {doc
            ? `Answers will be drawn from ${doc.filename} only.`
            : 'Select a document in the sidebar to narrow answers to it.'}
        </p>
      </section>

      {/* ── how grounding works: explains the badge users will see ── */}
      <section className="bg-brand-soft border border-brand-ring rounded-2xl p-4">
        <div className="flex items-center gap-2 mb-2">
          <Lightbulb className="w-4 h-4 text-brand" />
          <h2 className="text-[13px] font-bold text-brand-strong">Grounded answers</h2>
        </div>
        <p className="text-[11px] text-ink-soft leading-relaxed">
          Every answer is labelled. <span className="font-semibold text-ok">From your documents</span> means
          retrieved passages cleared the similarity threshold and are listed as sources.{' '}
          <span className="font-semibold text-warn">General knowledge</span> means nothing relevant was found,
          so the model answered on its own.
        </p>
      </section>
    </div>
  );
};

export default DocumentContextPanel;
