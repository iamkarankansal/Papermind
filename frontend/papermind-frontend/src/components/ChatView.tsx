import React, { useState, useRef, useEffect, useCallback } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import Prism from 'prismjs';
import 'prismjs/components/prism-javascript';
import 'prismjs/components/prism-typescript';
import 'prismjs/components/prism-jsx';
import 'prismjs/components/prism-tsx';
import 'prismjs/components/prism-java';
import 'prismjs/components/prism-python';
import 'prismjs/components/prism-json';
import 'prismjs/components/prism-sql';
import 'prismjs/components/prism-bash';
import 'prismjs/components/prism-yaml';
import 'prismjs/components/prism-css';
import 'prismjs/components/prism-markdown';
import {
  Send, Bot, User, Loader2, ChevronDown, ChevronUp, FileText,
  Zap, Sparkles, RotateCcw, Square, Copy, Check, Wifi, WifiOff, ExternalLink,
} from 'lucide-react';
import { chatApi, documentApi } from '../services/api';
import { useDocumentStore } from '../store/documentStore';
import { useConversationStore } from '../store/conversationStore';
import type { ConversationMessage, CitationDto, StreamFrame } from '../types';
import { clsx } from 'clsx';
import toast from 'react-hot-toast';

/* ─── Starter questions (the full set lives in the Quick actions panel) ─── */
const SUGGESTIONS = [
  'Summarize this in five bullet points',
  'What are the key dates and deadlines?',
  'What obligations does this create?',
  'Extract every figure and metric',
];

/* ─── Prism token-to-React renderer (safe, no dangerouslySetInnerHTML) ─── */
function renderPrismTokens(tokens: (string | Prism.Token)[], keyPrefix = ''): React.ReactNode[] {
  return tokens.map((token, idx) => {
    const key = `${keyPrefix}-${idx}`;
    if (typeof token === 'string') {
      return token;
    }
    const className = `token ${token.type} ${Array.isArray(token.alias) ? token.alias.join(' ') : token.alias || ''}`;
    if (typeof token.content === 'string') {
      return (
        <span key={key} className={className}>
          {token.content}
        </span>
      );
    }
    if (Array.isArray(token.content)) {
      return (
        <span key={key} className={className}>
          {renderPrismTokens(token.content as (string | Prism.Token)[], key)}
        </span>
      );
    }
    return (
      <span key={key} className={className}>
        {String(token.content)}
      </span>
    );
  });
}

/* ─── Code block component ────────────────────────────────────────── */
const CodeBlock: React.FC<{ language: string; code: string }> = ({ language, code }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    toast.success('Code copied to clipboard');
  };

  const normalizedLang = (language || 'text').toLowerCase();
  const grammar = Prism.languages[normalizedLang] || Prism.languages.text;
  const tokens = grammar ? Prism.tokenize(code, grammar) : [code];

  return (
    <div className="my-3 rounded-xl border border-[var(--color-code-line)] bg-code overflow-hidden text-xs shadow-[var(--shadow-card)]">
      <div className="flex items-center justify-between px-3.5 py-2 bg-code-bar border-b border-[var(--color-code-line)] text-[#A8A29E] font-mono text-[11px]">
        <div className="flex items-center gap-2">
          <div className="flex gap-1.5">
            <div className="w-2.5 h-2.5 rounded-full bg-danger" />
            <div className="w-2.5 h-2.5 rounded-full bg-warn" />
            <div className="w-2.5 h-2.5 rounded-full bg-ok/70" />
          </div>
          <span className="font-semibold uppercase tracking-wider text-brand ml-1">{language || 'code'}</span>
        </div>
        <button
          onClick={handleCopy}
          className="flex items-center gap-1.5 text-[11px] text-[#A8A29E] hover:text-white px-2 py-1 rounded bg-[var(--color-code-line)] hover:bg-[#4A443C] transition-colors cursor-pointer"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-ok" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? 'Copied!' : 'Copy'}</span>
        </button>
      </div>
      <div className="p-3.5 overflow-x-auto">
        <pre className="font-mono text-xs leading-relaxed text-[#E7E5E4] m-0 p-0 bg-transparent border-0">
          <code className={`language-${normalizedLang}`}>{renderPrismTokens(tokens, 'code')}</code>
        </pre>
      </div>
    </div>
  );
};

/* ─── ReactMarkdown Renderer ──────────────────────────────────────── */
const MarkdownContent: React.FC<{ content: string; isStreaming?: boolean }> = ({ content, isStreaming }) => {
  return (
    <div className="text-sm leading-relaxed overflow-hidden text-ink-soft space-y-2">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          p({ children }) {
            return <p className="mb-2.5 last:mb-0 leading-relaxed text-ink-soft">{children}</p>;
          },
          h1({ children }) {
            return <h1 className="text-xl font-bold text-ink mt-4 mb-2 pb-1 border-b border-line first:mt-0">{children}</h1>;
          },
          h2({ children }) {
            return <h2 className="text-lg font-bold text-ink mt-3.5 mb-1.5 first:mt-0">{children}</h2>;
          },
          h3({ children }) {
            return <h3 className="text-base font-semibold text-ink mt-3 mb-1 first:mt-0">{children}</h3>;
          },
          h4({ children }) {
            return <h4 className="text-xs font-bold text-brand uppercase tracking-wider mt-2.5 mb-1 first:mt-0">{children}</h4>;
          },
          ul({ children }) {
            return <ul className="list-disc ml-5 pl-1 space-y-1.5 my-2 text-ink-soft">{children}</ul>;
          },
          ol({ children }) {
            return <ol className="list-decimal ml-5 pl-1 space-y-1.5 my-2 text-ink-soft">{children}</ol>;
          },
          li({ children }) {
            return <li className="leading-relaxed pl-0.5">{children}</li>;
          },
          blockquote({ children }) {
            return (
              <blockquote className="border-l-2 border-brand bg-brand-soft px-3.5 py-2.5 rounded-r-xl text-ink-soft italic my-2.5 text-[13px] leading-relaxed">
                {children}
              </blockquote>
            );
          },
          hr() {
            return <hr className="border-line my-3.5" />;
          },
          a({ href, children }) {
            return (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-brand hover:text-brand underline underline-offset-2 transition-colors font-medium"
              >
                {children}
              </a>
            );
          },
          strong({ children }) {
            return <strong className="font-semibold text-ink">{children}</strong>;
          },
          em({ children }) {
            return <em className="italic text-ink-soft">{children}</em>;
          },
          del({ children }) {
            return <del className="line-through text-ink-muted">{children}</del>;
          },
          table({ children }) {
            return (
              <div className="my-3 overflow-x-auto rounded-xl border border-line shadow-sm">
                <table className="min-w-full divide-y divide-line text-left text-xs">{children}</table>
              </div>
            );
          },
          thead({ children }) {
            return <thead className="bg-surface-muted">{children}</thead>;
          },
          tbody({ children }) {
            return <tbody className="divide-y divide-line bg-surface">{children}</tbody>;
          },
          th({ children }) {
            return <th className="px-3.5 py-2.5 font-semibold text-ink">{children}</th>;
          },
          td({ children }) {
            return <td className="px-3.5 py-2 text-ink-soft">{children}</td>;
          },
          code({ className, children, ...props }) {
            const match = /language-(\w+)/.exec(className || '');
            const codeString = String(children).replace(/\n$/, '');
            const isMultiLine = codeString.includes('\n');
            if (match || isMultiLine) {
              return <CodeBlock language={match ? match[1] : ''} code={codeString} />;
            }
            return (
              <code className="px-1.5 py-0.5 mx-0.5 bg-brand-soft text-brand-strong rounded-md text-[13px] font-mono border border-brand-ring">
                {children}
              </code>
            );
          },
          pre({ children }) {
            return <>{children}</>;
          },
        }}
      >
        {content}
      </ReactMarkdown>
      {isStreaming && <span className="cursor-blink" />}
    </div>
  );
};

/* ─── Citation card ─────────────────────────────────────────────── */
const CitationCard: React.FC<{ citation: CitationDto; index: number }> = ({ citation, index }) => {
  const [expanded, setExpanded] = useState(false);
  const [opening, setOpening] = useState(false);

  // Open the original file at the cited page - possible now that uploads are stored
  const openSource = async () => {
    if (!citation.documentId) return;
    setOpening(true);
    try {
      await documentApi.openOriginal(citation.documentId, citation.pageNumber);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Could not open the source file';
      toast.error(msg);
    } finally {
      setOpening(false);
    }
  };
  const score = citation.similarityScore ?? 0;
  const pct = (score * 100).toFixed(0);
  const barColor = score >= 0.8 ? 'bg-ok' : score >= 0.6 ? 'bg-warn' : 'bg-red-500';
  const textColor = score >= 0.8 ? 'text-ok' : score >= 0.6 ? 'text-warn' : 'text-danger';

  const ext = citation.fileName?.split('.').pop()?.toLowerCase();
  const extColors: Record<string, string> = { pdf: 'text-danger', docx: 'text-ink-soft', csv: 'text-ok', md: 'text-brand' };

  return (
    <div className="border border-line rounded-xl overflow-hidden bg-canvas hover:border-line-strong transition-colors">
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center gap-2.5 p-2.5 text-left cursor-pointer"
      >
        <span className="flex-shrink-0 w-5 h-5 bg-brand-soft text-brand rounded-md text-xs flex items-center justify-center font-bold border border-brand-ring">
          {index + 1}
        </span>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <FileText className={clsx('w-3 h-3 flex-shrink-0', extColors[ext ?? ''] ?? 'text-ink-muted')} />
            <p className="text-xs text-ink-soft font-medium truncate">{citation.fileName}</p>
            {citation.pageNumber && <span className="text-xs text-ink-muted flex-shrink-0">p.{citation.pageNumber}</span>}
          </div>
          {/* Similarity bar */}
          <div className="flex items-center gap-2 mt-1">
            <div className="flex-1 h-1 bg-surface-muted rounded-full overflow-hidden">
              <div className={clsx('h-1 rounded-full', barColor)} style={{ width: `${pct}%` }} />
            </div>
            <span className={clsx('text-[10px] font-bold flex-shrink-0', textColor)}>{pct}%</span>
          </div>
        </div>
        {expanded ? <ChevronUp className="w-3.5 h-3.5 text-ink-muted flex-shrink-0" /> : <ChevronDown className="w-3.5 h-3.5 text-ink-muted flex-shrink-0" />}
      </button>
      {expanded && (
        <div className="px-3 pb-3 pt-0 border-t border-line animate-fade-in">
          <p className="text-xs text-ink-muted leading-relaxed mt-2">{citation.snippet}</p>
          {citation.documentId && (
            <button
              onClick={openSource}
              disabled={opening}
              className="mt-2 flex items-center gap-1.5 text-[11px] text-brand hover:text-brand disabled:opacity-50 transition-colors cursor-pointer"
            >
              {opening
                ? <Loader2 className="w-3 h-3 animate-spin" />
                : <ExternalLink className="w-3 h-3" />}
              {citation.pageNumber ? `Open ${citation.fileName} at page ${citation.pageNumber}` : `Open ${citation.fileName}`}
            </button>
          )}
        </div>
      )}
    </div>
  );
};

/* ─── Message bubble ────────────────────────────────────────────── */
const MessageBubble: React.FC<{ message: ConversationMessage }> = ({ message }) => {
  const isUser = message.messageType === 'USER';
  const [showCitations, setShowCitations] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showTime, setShowTime] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(message.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    toast.success('Copied to clipboard');
  };

  const timeStr = message.createdAt
    ? new Date(message.createdAt).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
    : '';

  return (
    <div
      className={clsx('flex gap-3 group', isUser ? 'flex-row-reverse' : 'flex-row')}
      onMouseEnter={() => setShowTime(true)}
      onMouseLeave={() => setShowTime(false)}
    >
      {/* Avatar */}
      <div className={clsx(
        'flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center shadow-sm mt-0.5',
        isUser
          ? 'bg-brand shadow-brand/25'
          : 'bg-gradient-to-br from-brand to-brand-strong shadow-brand/25'
      )}>
        {isUser ? <User className="w-3.5 h-3.5 text-ink" /> : <Bot className="w-3.5 h-3.5 text-ink" />}
      </div>

      {/* Content */}
      <div className={clsx('max-w-[78%] min-w-0', isUser ? 'items-end' : 'items-start')}>
        <div className={clsx(
          'rounded-2xl px-4 py-3 text-sm',
          isUser
            ? 'bg-brand text-ink-invert rounded-tr-sm shadow-sm shadow-brand/15'
            : 'bg-surface border border-line rounded-tl-sm shadow-[var(--shadow-card)]'
        )}>
          {isUser ? (
            <p className="text-ink leading-relaxed whitespace-pre-wrap">{message.content}</p>
          ) : (
            <MarkdownContent content={message.content} isStreaming={message.isStreaming} />
          )}
        </div>

        {/* Footer: citations + actions */}
        <div className={clsx('flex items-center gap-2 mt-1.5', isUser ? 'justify-end' : 'justify-start')}>
          {/* Timestamp */}
          {timeStr && (
            <span className={clsx('text-xs text-ink-faint transition-opacity', showTime ? 'opacity-100' : 'opacity-0')}>
              {timeStr}
            </span>
          )}

          {/* Where the answer came from - the honest version of "sources" */}
          {!isUser && !message.isStreaming && message.grounded !== undefined && (
            <span
              className={clsx(
                'flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full border',
                message.grounded && !message.weakMatch
                  ? 'bg-ok-soft text-ok border-ok/25'
                  : 'bg-warn-soft text-warn border-warn/25'
              )}
              title={
                message.grounded
                  ? `Passages from your documents were given to the model${
                      message.topSimilarity != null
                        ? ` — best match ${(message.topSimilarity * 100).toFixed(0)}%`
                        : ''
                    }`
                  : 'Nothing was retrieved from your documents, so this is the model\'s general knowledge'
              }
            >
              {message.grounded ? (
                message.weakMatch ? (
                  <><FileText className="w-2.5 h-2.5" /> Weak match</>
                ) : (
                  <><FileText className="w-2.5 h-2.5" /> From your documents</>
                )
              ) : (
                <><Sparkles className="w-2.5 h-2.5" /> General knowledge</>
              )}
            </span>
          )}

          {!isUser && message.responseTimeMs !== undefined && message.responseTimeMs > 0 && (
            <span className="flex items-center gap-1 text-xs text-ink-faint">
              <Zap className="w-2.5 h-2.5" />{message.responseTimeMs}ms
            </span>
          )}

          {/* Copy button (assistant only) */}
          {!isUser && !message.isStreaming && message.content && (
            <button
              onClick={handleCopy}
              className="opacity-0 group-hover:opacity-100 flex items-center gap-1 text-xs text-ink-muted hover:text-ink-soft transition-all cursor-pointer"
              title="Copy message"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-ok" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>

        {/* Citations */}
        {!isUser && (message.citations?.length ?? 0) > 0 && !message.isStreaming && (
          <div className="mt-2">
            <button
              onClick={() => setShowCitations(!showCitations)}
              className="flex items-center gap-1.5 text-xs text-brand hover:text-brand transition-colors cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              {message.citations!.length} source{message.citations!.length > 1 ? 's' : ''}
              {showCitations ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
            {showCitations && (
              <div className="mt-2 space-y-1.5 animate-fade-in">
                {message.citations!.map((c, i) => (
                  <CitationCard key={i} citation={c} index={i} />
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

/* ─── Typing indicator ───────────────────────────────────────────── */
const TypingIndicator = () => (
  <div className="flex gap-3 animate-fade-in">
    <div className="w-8 h-8 flex-shrink-0 rounded-full bg-gradient-to-br from-brand to-brand-strong flex items-center justify-center">
      <Bot className="w-3.5 h-3.5 text-ink" />
    </div>
    <div className="bg-surface-muted border border-line rounded-2xl rounded-tl-sm px-4 py-3">
      <div className="flex items-center gap-1 h-4">
        <div className="typing-dot" />
        <div className="typing-dot" />
        <div className="typing-dot" />
      </div>
    </div>
  </div>
);

/* ─── Main ChatView ──────────────────────────────────────────────── */
const ChatView: React.FC = () => {
  const { selectedDocumentId, documents } = useDocumentStore();
  const {
    activeConversationId,
    messages: allMessages,
    streamingMode,
    setStreamingMode,
    appendMessage,
    updateLastMessageContent,
    updateMessageMetadata,
    refreshConversations,
    newChat,
    pendingQuestion,
    setPendingQuestion,
  } = useConversationStore();

  const messages = allMessages[activeConversationId] || [];

  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [showTemplates, setShowTemplates] = useState(true);

  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const shouldAutoScrollRef = useRef(true);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const selectedDoc = documents.find((d) => d.id === selectedDocumentId);

  const handleScroll = useCallback(() => {
    const el = chatContainerRef.current;
    if (!el) return;
    const distanceToBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    // Keep auto-scroll active if user is near bottom (<120px)
    shouldAutoScrollRef.current = distanceToBottom < 120;
  }, []);

  useEffect(() => {
    if (shouldAutoScrollRef.current) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, isLoading, isStreaming]);

  /* ── Stream handler ──
     The backend now streams JSON frames: one "meta" frame with the citations and the
     grounding flag, then "token" frames, then "done". Citations no longer come from a
     second similarity search, so a streamed question costs exactly one retrieval and the
     sources shown are the chunks the model actually received. */
  const sendStreaming = useCallback(async (question: string, convId: string) => {
    const assistantMsgId = crypto.randomUUID();
    const startTime = Date.now();

    // Append empty streaming assistant bubble
    await appendMessage(convId, {
      id: assistantMsgId,
      messageType: 'ASSISTANT',
      content: '',
      createdAt: new Date().toISOString(),
      isStreaming: true,
    });

    setIsStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const response = await chatApi.stream(
        {
          question,
          documentId: selectedDocumentId ?? undefined,
          topK: 5,
          conversationId: convId,
        },
        controller.signal
      );

      if (!response.ok) {
        let errorDetail = `HTTP ${response.status}`;
        try {
          const errData = await response.json();
          if (errData?.message) errorDetail = errData.message;
        } catch {
          // ignore JSON parsing errors
        }
        throw new Error(errorDetail);
      }
      if (!response.body) throw new Error('No response body');

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let accumulated = '';
      let citations: CitationDto[] | undefined;
      let grounded: boolean | undefined;
      let weakMatch: boolean | undefined;
      let topSimilarity: number | null | undefined;
      let serverTimeMs: number | undefined;
      let streamEnded = false;
      let lastRenderTime = 0;
      const THROTTLE_MS = 35; // avoid a React render per token

      const flushUpdate = (streaming: boolean) => {
        updateLastMessageContent(convId, assistantMsgId, accumulated, streaming);
        if (shouldAutoScrollRef.current) {
          bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
        }
      };

      const handleFrame = (raw: string) => {
        const text = raw.trim();
        if (!text) return;

        // tolerate the previous plain-text protocol
        if (text === '[DONE]') {
          streamEnded = true;
          return;
        }

        let frame: StreamFrame;
        try {
          frame = JSON.parse(text) as StreamFrame;
        } catch {
          accumulated += raw;
          return;
        }

        switch (frame.type) {
          case 'meta':
            citations = frame.citations ?? [];
            grounded = frame.groundedInDocuments;
            weakMatch = frame.weakMatch;
            topSimilarity = frame.topSimilarity;
            break;
          case 'token':
            accumulated += frame.text ?? '';
            break;
          case 'done':
            serverTimeMs = frame.responseTimeMs;
            streamEnded = true;
            break;
        }
      };

      const drainBlock = (block: string) => {
        const dataLines = block
          .split(/\r?\n/)
          .filter((line) => line.startsWith('data:'))
          .map((line) => line.slice(5));
        if (dataLines.length > 0) handleFrame(dataLines.join('\n'));
      };

      while (!streamEnded) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });

        // SSE events are separated by a blank line
        const blocks = buffer.split(/\r?\n\r?\n/);
        buffer = blocks.pop() || '';
        for (const block of blocks) {
          if (block) drainBlock(block);
          if (streamEnded) break;
        }

        const now = Date.now();
        if (now - lastRenderTime >= THROTTLE_MS || streamEnded) {
          lastRenderTime = now;
          flushUpdate(true);
        }
      }

      if (buffer.trim()) drainBlock(buffer);

      try {
        await reader.cancel();
      } catch {
        // Ignore reader cancellation error
      }

      // Stream completed — IMMEDIATELY remove streaming state
      setIsStreaming(false);
      abortRef.current = null;
      updateLastMessageContent(convId, assistantMsgId, accumulated, false);
      if (shouldAutoScrollRef.current) {
        bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
      }

      await updateMessageMetadata(convId, assistantMsgId, {
        citations: citations && citations.length > 0 ? citations : undefined,
        grounded,
        weakMatch,
        topSimilarity,
        responseTimeMs: serverTimeMs ?? Date.now() - startTime,
        isStreaming: false,
      });

    } catch (err: unknown) {
      if ((err as Error).name === 'AbortError') {
        updateLastMessageContent(convId, assistantMsgId, 'Response generation stopped.', false);
      } else {
        const msg = err instanceof Error ? err.message : 'Stream failed';
        toast.error(msg);
        updateLastMessageContent(convId, assistantMsgId, `❌ ${msg}`, false);
      }
    } finally {
      setIsStreaming(false);
      abortRef.current = null;
    }
  }, [selectedDocumentId, appendMessage, updateLastMessageContent, updateMessageMetadata]);

  /* ── Normal query handler ── */
  const sendNormal = useCallback(async (question: string, convId: string) => {
    setIsLoading(true);
    try {
      const res = await chatApi.query({
        question,
        documentId: selectedDocumentId ?? undefined,
        topK: 5,
        conversationId: convId,
      });

      await appendMessage(convId, {
        id: crypto.randomUUID(),
        messageType: 'ASSISTANT',
        content: res.data.answer,
        citations: res.data.citations,
        responseTimeMs: res.data.responseTimeMs,
        grounded: res.data.groundedInDocuments,
        weakMatch: res.data.weakMatch,
        topSimilarity: res.data.topSimilarity,
        createdAt: new Date().toISOString(),
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Something went wrong';
      toast.error(msg);
      await appendMessage(convId, {
        id: crypto.randomUUID(),
        messageType: 'ASSISTANT',
        content: `❌ ${msg}`,
        createdAt: new Date().toISOString(),
      });
    } finally {
      setIsLoading(false);
    }
  }, [selectedDocumentId, appendMessage]);

  /* ── Send dispatcher ── */
  const sendMessage = useCallback(async (question: string) => {
    if (!question.trim() || isLoading || isStreaming) return;
    setShowTemplates(false);

    const convId = activeConversationId || crypto.randomUUID();
    const userMsg: ConversationMessage = {
      id: crypto.randomUUID(),
      messageType: 'USER',
      content: question.trim(),
      createdAt: new Date().toISOString(),
    };

    setInput('');
    if (inputRef.current) { inputRef.current.style.height = 'auto'; }

    await appendMessage(convId, userMsg);

    if (streamingMode) {
      await sendStreaming(question.trim(), convId);
    } else {
      await sendNormal(question.trim(), convId);
    }

    // the backend created/updated the conversation row (title, updatedAt) during the call
    await refreshConversations();
    inputRef.current?.focus();
  }, [isLoading, isStreaming, activeConversationId, streamingMode, appendMessage, sendStreaming, sendNormal, refreshConversations]);

  // A Quick action sets a question on the store; consume it exactly once.
  useEffect(() => {
    if (!pendingQuestion) return;
    const question = pendingQuestion;
    setPendingQuestion(null);
    sendMessage(question);
  }, [pendingQuestion, setPendingQuestion, sendMessage]);

  const stopStream = () => {
    abortRef.current?.abort();
  };

  const handleNewChat = () => {
    newChat();
    setShowTemplates(true);
    abortRef.current?.abort();
  };

  const isBusy = isLoading || isStreaming;
  const charCount = input.length;

  return (
    <div className="flex flex-col h-full bg-surface">
      {/* ── Chat toolbar (the document itself is titled in the header card above) ── */}
      <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-line flex-shrink-0 bg-surface">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[11px] font-semibold text-ink-muted tracking-wide uppercase">
            {selectedDoc ? 'Asking one document' : 'Asking all documents'}
          </span>
          {selectedDoc && (
            <span className="text-[10px] font-semibold bg-brand-soft text-brand px-2 py-0.5 rounded-md border border-brand-ring truncate max-w-[220px]">
              {selectedDoc.filename}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          <button
            onClick={() => setStreamingMode(!streamingMode)}
            className={clsx(
              'flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1.5 rounded-lg border transition-colors cursor-pointer',
              streamingMode
                ? 'bg-ok-soft border-ok/25 text-ok'
                : 'bg-surface-muted border-line text-ink-muted hover:text-ink-soft'
            )}
            title={streamingMode ? 'Streaming on — tokens arrive as they are generated' : 'Streaming off — the full answer arrives at once'}
          >
            {streamingMode ? <><Wifi className="w-3 h-3" /> Streaming</> : <><WifiOff className="w-3 h-3" /> Normal</>}
          </button>

          {messages.length > 0 && (
            <button
              onClick={handleNewChat}
              className="flex items-center gap-1.5 text-[11px] font-semibold text-ink-muted hover:text-ink bg-surface hover:bg-surface-muted border border-line px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" /> New chat
            </button>
          )}
        </div>
      </div>

      {/* ── Messages area ── */}
      <div ref={chatContainerRef} onScroll={handleScroll} className="flex-1 overflow-y-auto px-5 lg:px-6 py-6 space-y-5 bg-canvas">
        {/* Welcome screen */}
        {messages.length === 0 && showTemplates && (
          <div className="animate-fade-in max-w-xl mx-auto pt-6">
            <div className="text-center">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-brand flex items-center justify-center shadow-sm shadow-brand/20 mb-4">
                <Bot className="w-6 h-6 text-ink-invert" />
              </div>
              <h2 className="text-lg font-bold text-ink">Ask your documents</h2>
              <p className="text-[13px] text-ink-muted leading-relaxed max-w-sm mx-auto mt-1.5">
                {selectedDoc
                  ? `Questions will be answered from ${selectedDoc.filename}, with the passages used shown as sources.`
                  : 'Questions are answered from every document you have indexed, with the passages used shown as sources.'}
              </p>
            </div>

            <div className="flex flex-wrap justify-center gap-2 mt-6">
              {SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion}
                  onClick={() => sendMessage(suggestion)}
                  className="px-3 py-2 text-[12px] font-medium text-ink-soft bg-surface hover:bg-brand-soft border border-line hover:border-brand-ring rounded-xl transition-colors cursor-pointer"
                >
                  {suggestion}
                </button>
              ))}
            </div>

            <p className="text-[11px] text-ink-faint text-center mt-5">
              More one-click questions in <span className="font-semibold text-ink-muted">Quick actions</span>
            </p>
          </div>
        )}

        {/* Message list */}
        {messages.map((msg) => (
          <MessageBubble key={msg.id} message={msg} />
        ))}

        {/* Typing indicator (non-streaming mode) */}
        {isLoading && !isStreaming && <TypingIndicator />}

        <div ref={bottomRef} />
      </div>

      {/* ── Input area ── */}
      <div className="px-5 lg:px-6 py-4 border-t border-line flex-shrink-0 bg-surface">
        {/* Streaming status */}
        {isStreaming && (
          <div className="flex items-center gap-2 mb-2">
            <div className="flex gap-0.5">
              <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-bounce" style={{ animationDelay: '0ms' }} />
              <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-bounce" style={{ animationDelay: '100ms' }} />
              <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-bounce" style={{ animationDelay: '200ms' }} />
            </div>
            <span className="text-xs text-ok font-medium">AI is responding…</span>
          </div>
        )}

        <div className={clsx(
          'flex gap-3 items-end bg-canvas border rounded-2xl px-4 py-3 transition-colors',
          isBusy ? 'border-line' : 'border-line focus-within:border-brand focus-within:bg-surface'
        )}>
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(input); }
            }}
            placeholder={
              isBusy ? 'Waiting for response…' :
              selectedDoc ? `Ask about "${selectedDoc.filename}"…` :
              'Ask a question about your documents…'
            }
            rows={1}
            disabled={isBusy}
            className="flex-1 bg-transparent text-sm text-ink placeholder-ink-faint resize-none outline-none leading-relaxed disabled:opacity-60"
            style={{ minHeight: '24px', maxHeight: '144px' }}
            onInput={(e) => {
              const t = e.currentTarget;
              t.style.height = 'auto';
              t.style.height = `${Math.min(t.scrollHeight, 144)}px`;
            }}
          />

          {/* Stop / Send button */}
          {isStreaming ? (
            <button
              onClick={stopStream}
              className="flex-shrink-0 p-2 bg-danger-soft hover:bg-danger-soft border border-danger/30 text-danger rounded-xl transition-colors cursor-pointer"
              title="Stop generation"
            >
              <Square className="w-4 h-4" />
            </button>
          ) : (
            <button
              onClick={() => sendMessage(input)}
              disabled={!input.trim() || isBusy}
              className="flex-shrink-0 p-2 bg-brand hover:bg-brand-strong disabled:opacity-40 disabled:cursor-not-allowed text-ink-invert rounded-xl transition-all shadow-sm shadow-brand/20 cursor-pointer"
            >
              {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            </button>
          )}
        </div>

        {/* Footer hint */}
        <div className="flex items-center justify-between mt-2 px-1">
          <p className="text-[11px] text-ink-faint">
            Enter to send · Shift+Enter for new line
          </p>
          <div className="flex items-center gap-2">
            {charCount > 0 && (
              <span className={clsx('text-[11px]', charCount > 1000 ? 'text-warn' : 'text-ink-faint')}>
                {charCount}
              </span>
            )}
            {messages.length > 0 && (
              <span className="text-[11px] text-ink-faint">{messages.length} msgs</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ChatView;
