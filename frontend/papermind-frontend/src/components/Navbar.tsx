import React, { useState, useRef, useEffect } from 'react';
import { Search, Upload, LogOut, ChevronDown, Shield, PanelLeft, FileStack } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useDocumentStore } from '../store/documentStore';
import { useAuthStore } from '../store/authStore';
import { clsx } from 'clsx';

interface NavbarProps {
  onUploadClick: () => void;
}

/** Application top bar: identity, a global semantic search box, upload, account. */
const Navbar: React.FC<NavbarProps> = ({ onUploadClick }) => {
  const { setActiveTab, setSearchSeed, isSidebarOpen, setIsSidebarOpen, documents } = useDocumentStore();
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();

  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [search, setSearch] = useState('');
  const menuRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setIsMenuOpen(false);
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  // ⌘K / Ctrl+K focuses search, like the rest of the world
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const runSearch = () => {
    if (!search.trim()) return;
    setSearchSeed(search.trim());
    setActiveTab('search');
  };

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const initials = (user?.username || 'U').slice(0, 2).toUpperCase();

  return (
    <header className="flex items-center gap-4 h-16 px-4 lg:px-6 bg-surface border-b border-line flex-shrink-0 z-20">
      {/* identity */}
      <div className="flex items-center gap-2.5 flex-shrink-0">
        <button
          onClick={() => setIsSidebarOpen(!isSidebarOpen)}
          className="lg:hidden p-2 -ml-1 hover:bg-surface-muted rounded-lg text-ink-muted transition-colors cursor-pointer"
          aria-label="Toggle sidebar"
        >
          <PanelLeft className="w-4 h-4" />
        </button>

        <div className="w-9 h-9 rounded-xl bg-brand flex items-center justify-center shadow-sm shadow-brand/20">
          <FileStack className="w-[18px] h-[18px] text-ink-invert" />
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[17px] font-bold text-ink tracking-tight">PaperMind</span>
          <span className="text-[10px] font-bold text-brand bg-brand-soft border border-brand-ring px-1.5 py-0.5 rounded-md tracking-wide">
            RAG
          </span>
        </div>
      </div>

      {/* global semantic search -> Search tab */}
      <div className="flex-1 max-w-2xl mx-auto hidden md:block">
        <div className="relative">
          <Search className="w-4 h-4 text-ink-faint absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            ref={searchRef}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && runSearch()}
            placeholder="Search across your documents…"
            className="w-full h-10 pl-10 pr-16 text-sm bg-canvas border border-line rounded-xl text-ink placeholder-ink-faint outline-none focus:border-brand focus:bg-surface transition-colors"
          />
          <kbd className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-medium text-ink-faint bg-surface border border-line rounded-md px-1.5 py-0.5">
            ⌘K
          </kbd>
        </div>
      </div>

      {/* actions */}
      <div className="flex items-center gap-2 flex-shrink-0 ml-auto">
        <button
          onClick={onUploadClick}
          className="flex items-center gap-2 h-10 px-4 bg-brand hover:bg-brand-strong text-ink-invert text-sm font-semibold rounded-xl transition-colors shadow-sm shadow-brand/20 cursor-pointer"
        >
          <Upload className="w-4 h-4" />
          <span className="hidden sm:inline">Upload</span>
        </button>

        <div className="relative" ref={menuRef}>
          <button
            onClick={() => setIsMenuOpen(!isMenuOpen)}
            className="flex items-center gap-2 h-10 pl-1 pr-2 hover:bg-surface-muted rounded-xl transition-colors cursor-pointer"
          >
            <span className="w-8 h-8 rounded-full bg-ink text-ink-invert text-[11px] font-bold flex items-center justify-center">
              {initials}
            </span>
            <span className="hidden sm:block text-sm font-medium text-ink max-w-[120px] truncate">
              {user?.username}
            </span>
            <ChevronDown className={clsx('w-3.5 h-3.5 text-ink-muted transition-transform', isMenuOpen && 'rotate-180')} />
          </button>

          {isMenuOpen && (
            <div className="absolute right-0 top-12 w-60 bg-surface border border-line rounded-xl shadow-[var(--shadow-raised)] overflow-hidden animate-fade-in z-30">
              <div className="px-4 py-3 border-b border-line">
                <p className="text-sm font-semibold text-ink truncate">{user?.username}</p>
                <p className="text-xs text-ink-muted truncate">{user?.email}</p>
                <div className="flex items-center gap-1.5 mt-2">
                  <Shield className="w-3 h-3 text-brand" />
                  <span className="text-[10px] font-bold text-brand tracking-wide">{user?.role}</span>
                  <span className="text-[10px] text-ink-faint ml-auto">{documents.length} documents</span>
                </div>
              </div>
              <button
                onClick={handleLogout}
                className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-ink-soft hover:bg-danger-soft hover:text-danger transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" /> Sign out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};

export default Navbar;
