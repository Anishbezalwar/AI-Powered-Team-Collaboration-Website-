import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  CheckSquare,
  Code,
  Copy,
  Download,
  FileText,
  FolderPlus,
  Heading1,
  Heading2,
  History,
  Image as ImageIcon,
  Link2,
  List,
  Lock,
  Plus,
  RotateCcw,
  Save,
  Star,
  Table as TableIcon,
  Trash2,
} from 'lucide-react';
import { can, Permissions } from '@workspace/shared';
import { api } from '../api.js';
import {
  Badge,
  Button,
  Card,
  ConfirmationDialog,
  Drawer,
  EmptyState,
  Input,
  Modal,
  SearchInput,
  Select,
  useToast,
} from './ui/index.js';
import { navigate } from '../router.js';

interface CreateDocumentModalProps {
  open: boolean;
  onClose: () => void;
  projects: any[];
  onCreated: (doc: any) => void;
}

export const CreateDocumentModal: React.FC<CreateDocumentModalProps> = ({
  open,
  onClose,
  projects,
  onCreated,
}) => {
  const { pushToast } = useToast();
  const [spaces, setSpaces] = useState<any[]>([]);
  const [spaceId, setSpaceId] = useState('');
  const [title, setTitle] = useState('');
  const [icon, setIcon] = useState('📄');
  const [linkedProjectId, setLinkedProjectId] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle('');
    setIsPrivate(false);
    api.documents.listSpaces().then((sp) => {
      setSpaces(sp || []);
      if (sp?.[0]) setSpaceId(sp[0].id);
    });
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!spaceId || title.trim().length < 2) return;
    setLoading(true);
    try {
      const created = await api.documents.create({
        spaceId,
        title: title.trim(),
        icon,
        isPrivate,
        linkedProjectId: linkedProjectId || undefined,
      });
      pushToast({ tone: 'success', title: 'Document created', message: created.title });
      onCreated(created);
      onClose();
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Create failed', message: err?.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="New Knowledge Document"
      subtitle="Collaborative block-based spec, runbook, or ADR linked to engineering work"
      size="md"
      mobileSheet
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="create-doc-form" variant="primary" size="sm" loading={loading}>
            Create page
          </Button>
        </div>
      }
    >
      <form id="create-doc-form" onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Select
            label="Space"
            required
            value={spaceId}
            onChange={(e) => setSpaceId(e.target.value)}
            options={spaces.map((s) => ({ value: s.id, label: `${s.icon || '📚'} ${s.name}` }))}
          />
          <Select
            label="Icon"
            value={icon}
            onChange={(e) => setIcon(e.target.value)}
            options={[
              { value: '📄', label: '📄 Document' },
              { value: '🏗️', label: '🏗️ Architecture' },
              { value: '🛡️', label: '🛡️ Security Runbook' },
              { value: '📋', label: '📋 Meeting Notes' },
              { value: '🚀', label: '🚀 Release Plan' },
            ]}
          />
        </div>

        <Input
          label="Page title"
          required
          placeholder="e.g. Zero-Trust RLS Enforcement Runbook"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          autoFocus
        />

        <Select
          label="Link to project (optional)"
          value={linkedProjectId}
          onChange={(e) => setLinkedProjectId(e.target.value)}
          options={[
            { value: '', label: 'None' },
            ...projects.map((p) => ({ value: p.id, label: `${p.key} — ${p.name}` })),
          ]}
        />

        <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
          <input type="checkbox" checked={isPrivate} onChange={(e) => setIsPrivate(e.target.checked)} className="rounded" />
          <span>Private page (visible only to you and workspace Admins)</span>
        </label>
      </form>
    </Modal>
  );
};

interface KnowledgeViewProps {
  currentRole: string;
  projects: any[];
  initialDocId?: string;
  onSelectDocId?: (docId?: string) => void;
}

type BlockType = 'h1' | 'h2' | 'paragraph' | 'checklist' | 'bullet' | 'callout' | 'code' | 'table' | 'image';

const BLOCK_PALETTE: Array<{ type: BlockType; label: string; icon: React.ReactNode }> = [
  { type: 'h1', label: 'Heading 1', icon: <Heading1 className="w-3.5 h-3.5" /> },
  { type: 'h2', label: 'Heading 2', icon: <Heading2 className="w-3.5 h-3.5" /> },
  { type: 'paragraph', label: 'Paragraph', icon: <FileText className="w-3.5 h-3.5" /> },
  { type: 'bullet', label: 'Bullet List', icon: <List className="w-3.5 h-3.5" /> },
  { type: 'checklist', label: 'Checklist', icon: <CheckSquare className="w-3.5 h-3.5" /> },
  { type: 'callout', label: 'Callout Box', icon: <BookOpen className="w-3.5 h-3.5" /> },
  { type: 'code', label: 'Code Block', icon: <Code className="w-3.5 h-3.5" /> },
  { type: 'table', label: 'Table (2x2)', icon: <TableIcon className="w-3.5 h-3.5" /> },
  { type: 'image', label: 'Image Embed', icon: <ImageIcon className="w-3.5 h-3.5" /> },
];

export const KnowledgeView: React.FC<KnowledgeViewProps> = ({
  currentRole,
  projects,
  initialDocId,
  onSelectDocId,
}) => {
  const { pushToast } = useToast();
  const [spaces, setSpaces] = useState<any[]>([]);
  const [docs, setDocs] = useState<any[]>([]);
  const [activeDoc, setActiveDoc] = useState<any | null>(null);

  const [docSearch, setDocSearch] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [editBlocks, setEditBlocks] = useState<any[]>([]);
  const [slashBlockIndex, setSlashBlockIndex] = useState<number | null>(null);

  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);

  const [versionsOpen, setVersionsOpen] = useState(false);
  const [versions, setVersions] = useState<any[]>([]);
  const [spaceModalOpen, setSpaceModalOpen] = useState(false);
  const [newSpaceName, setNewSpaceName] = useState('');
  const [createDocModalOpen, setCreateDocModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);

  const autosaveTimer = useRef<number | null>(null);

  const canCreate = can(currentRole, Permissions.DOC_CREATE);
  const canUpdate = can(currentRole, Permissions.DOC_UPDATE);
  const canDelete = can(currentRole, Permissions.DOC_DELETE);
  const canPublish = can(currentRole, Permissions.DOC_PUBLISH);
  const canRestore = can(currentRole, Permissions.DOC_RESTORE);

  const loadWorkspaceDocs = useCallback(async () => {
    try {
      const [sp, all] = await Promise.all([api.documents.listSpaces(), api.documents.list()]);
      setSpaces(sp || []);
      setDocs(all || []);
      const targetId = initialDocId && (all || []).some((d: any) => d.id === initialDocId) ? initialDocId : all?.[0]?.id;
      if (targetId) {
        const detail = await api.documents.get(targetId);
        setActiveDoc(detail);
        setEditTitle(detail.title || '');
        setEditBlocks(detail.blocks || []);
        setDirty(false);
      } else {
        setActiveDoc(null);
      }
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Could not load Knowledge Base', message: err?.message });
    }
  }, [initialDocId, pushToast]);

  useEffect(() => {
    loadWorkspaceDocs();
  }, [loadWorkspaceDocs]);

  const openDocument = async (docId: string) => {
    try {
      const detail = await api.documents.get(docId);
      setActiveDoc(detail);
      setEditTitle(detail.title || '');
      setEditBlocks(detail.blocks || []);
      setDirty(false);
      setSlashBlockIndex(null);
      onSelectDocId?.(docId);
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Could not open document', message: err?.message });
    }
  };

  const persistSave = useCallback(
    async (silent = false) => {
      if (!activeDoc || !canUpdate) return;
      setSaving(true);
      try {
        await api.documents.update(activeDoc.id, {
          title: editTitle.trim() || activeDoc.title,
          blocks: editBlocks,
        });
        const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        setSavedAt(nowTime);
        setDirty(false);
        setDocs((prev) =>
          prev.map((d) => (d.id === activeDoc.id ? { ...d, title: editTitle.trim() || d.title } : d))
        );
        if (!silent) pushToast({ tone: 'success', title: 'Document saved', message: `Saved at ${nowTime}` });
      } catch (err: any) {
        if (!silent) pushToast({ tone: 'error', title: 'Save failed', message: err?.message });
      } finally {
        setSaving(false);
      }
    },
    [activeDoc, canUpdate, editTitle, editBlocks, pushToast]
  );

  // Debounced autosave
  useEffect(() => {
    if (!dirty || !activeDoc || !canUpdate) return;
    if (autosaveTimer.current) window.clearTimeout(autosaveTimer.current);
    autosaveTimer.current = window.setTimeout(() => {
      persistSave(true);
    }, 1500);
    return () => {
      if (autosaveTimer.current) window.clearTimeout(autosaveTimer.current);
    };
  }, [dirty, activeDoc?.id, canUpdate, persistSave]);

  const addBlock = (type: BlockType, afterIndex?: number) => {
    const newBlock: any = {
      id: `b-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type,
      content: type === 'table' ? 'Column A | Column B\nValue 1 | Value 2' : '',
      checked: type === 'checklist' ? false : undefined,
      language: type === 'code' ? 'typescript' : undefined,
    };
    setEditBlocks((prev) => {
      if (typeof afterIndex === 'number') {
        const copy = [...prev];
        copy.splice(afterIndex + 1, 0, newBlock);
        return copy;
      }
      return [...prev, newBlock];
    });
    setSlashBlockIndex(null);
    setDirty(true);
  };

  const updateBlock = (idx: number, patch: Record<string, any>) => {
    setEditBlocks((prev) => prev.map((b, i) => (i === idx ? { ...b, ...patch } : b)));
    setDirty(true);
  };

  const removeBlock = (idx: number) => {
    setEditBlocks((prev) => prev.filter((_, i) => i !== idx));
    setDirty(true);
  };

  const handleToggleFavorite = async () => {
    if (!activeDoc) return;
    try {
      const res = await api.documents.toggleFavorite(activeDoc.id);
      setActiveDoc((prev: any) => (prev ? { ...prev, isFavorite: res.isFavorite } : null));
      setDocs((prev) => prev.map((d) => (d.id === activeDoc.id ? { ...d, isFavorite: res.isFavorite } : d)));
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Could not star page', message: err?.message });
    }
  };

  const handleTogglePublish = async () => {
    if (!activeDoc || !canPublish) return;
    const nextStatus = activeDoc.status === 'published' ? 'draft' : 'published';
    try {
      await api.documents.update(activeDoc.id, { status: nextStatus });
      setActiveDoc((prev: any) => ({ ...prev, status: nextStatus }));
      pushToast({ tone: 'success', title: nextStatus === 'published' ? 'Page published' : 'Reverted to draft' });
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Status update failed', message: err?.message });
    }
  };

  const handleOpenVersions = async () => {
    if (!activeDoc) return;
    setVersionsOpen(true);
    try {
      const v = await api.documents.listVersions(activeDoc.id);
      setVersions(v || []);
    } catch {}
  };

  const handleRestoreVersion = async (versionNumber: number) => {
    if (!activeDoc) return;
    try {
      const restored = await api.documents.restoreVersion(activeDoc.id, versionNumber);
      setActiveDoc((prev: any) => ({ ...prev, ...restored, blocks: restored.blocks }));
      setEditTitle(restored.title);
      setEditBlocks(restored.blocks || []);
      setDirty(false);
      setVersionsOpen(false);
      pushToast({ tone: 'success', title: `Restored v${versionNumber}` });
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Restore failed', message: err?.message });
    }
  };

  const handleDeleteDoc = async () => {
    if (!deleteTarget) return;
    try {
      await api.documents.delete(deleteTarget.id);
      setDeleteTarget(null);
      pushToast({ tone: 'info', title: 'Document deleted' });
      onSelectDocId?.(undefined);
      await loadWorkspaceDocs();
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Delete failed', message: err?.message });
    }
  };

  const handleExport = (format: 'md' | 'json') => {
    if (!activeDoc) return;
    let body = '';
    if (format === 'json') {
      body = JSON.stringify({ title: editTitle, status: activeDoc.status, blocks: editBlocks }, null, 2);
    } else {
      body = `# ${editTitle}\n\n` + editBlocks.map((b) => {
        if (b.type === 'h1') return `# ${b.content}`;
        if (b.type === 'h2') return `## ${b.content}`;
        if (b.type === 'bullet') return `- ${b.content}`;
        if (b.type === 'checklist') return `- [${b.checked ? 'x' : ' '}] ${b.content}`;
        if (b.type === 'code') return `\`\`\`${b.language || ''}\n${b.content}\n\`\`\``;
        if (b.type === 'callout') return `> ${b.content}`;
        if (b.type === 'image') return `![Embedded image](${b.content})`;
        return b.content;
      }).join('\n\n');
    }
    const blob = new Blob([body], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(editTitle || 'document').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast({ tone: 'success', title: `Exported .${format}` });
  };

  const handleCreateSpace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newSpaceName.trim().length < 2) return;
    try {
      await api.documents.createSpace({ name: newSpaceName.trim(), icon: '📚' });
      setNewSpaceName('');
      setSpaceModalOpen(false);
      await loadWorkspaceDocs();
      pushToast({ tone: 'success', title: 'Space created' });
    } catch (err: any) {
      pushToast({ tone: 'error', title: 'Failed to create space', message: err?.message });
    }
  };

  const favoriteDocs = useMemo(() => docs.filter((d) => d.isFavorite), [docs]);
  const filteredDocs = useMemo(() => {
    const q = docSearch.trim().toLowerCase();
    return docs.filter((d) => !q || (d.title || '').toLowerCase().includes(q));
  }, [docs, docSearch]);

  return (
    <div className="flex h-[calc(100vh-3.5rem)] overflow-hidden bg-[var(--app-bg)]">
      {/* Left Spaces & Tree Sidebar */}
      <aside className="w-72 shrink-0 border-r border-[var(--border)] bg-[var(--surface-1)] hidden lg:flex flex-col">
        <div className="p-3 border-b border-[var(--border)] space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">Knowledge Tree</h2>
            <div className="flex items-center gap-1">
              {canCreate && (
                <>
                  <Button variant="ghost" size="xs" onClick={() => setSpaceModalOpen(true)} aria-label="New space">
                    <FolderPlus className="w-3.5 h-3.5" />
                  </Button>
                  <Button variant="ghost" size="xs" onClick={() => setCreateDocModalOpen(true)} aria-label="New document">
                    <Plus className="w-3.5 h-3.5" />
                  </Button>
                </>
              )}
            </div>
          </div>
          <SearchInput
            value={docSearch}
            onChange={(e) => setDocSearch(e.target.value)}
            onClear={() => setDocSearch('')}
            placeholder="Filter pages…"
          />
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-4">
          {favoriteDocs.length > 0 && (
            <div className="space-y-0.5">
              <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[#D88A17]">Favorites</div>
              {favoriteDocs.map((d) => (
                <button
                  key={`fav-${d.id}`}
                  type="button"
                  onClick={() => openDocument(d.id)}
                  className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center gap-2 ${
                    activeDoc?.id === d.id
                      ? 'bg-[#4F7CFF]/15 text-[var(--text-primary)] font-semibold'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]'
                  }`}
                >
                  <span>{d.icon || '📄'}</span>
                  <span className="truncate flex-1">{d.title}</span>
                </button>
              ))}
            </div>
          )}

          {spaces.map((sp) => {
            const spaceDocs = filteredDocs.filter((d) => d.space_id === sp.id);
            return (
              <div key={sp.id} className="space-y-0.5">
                <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
                  <span>{sp.icon || '📚'}</span>
                  <span className="truncate">{sp.name}</span>
                </div>
                {spaceDocs.length === 0 ? (
                  <div className="px-3 py-1 text-[11px] text-[var(--text-disabled)]">Empty space</div>
                ) : (
                  spaceDocs.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => openDocument(d.id)}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between gap-1.5 ${
                        activeDoc?.id === d.id
                          ? 'bg-[#4F7CFF]/15 text-[var(--text-primary)] font-semibold'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span>{d.icon || '📄'}</span>
                        <span className="truncate">{d.title}</span>
                      </span>
                      {d.is_private === 1 && <Lock className="w-3 h-3 text-[var(--text-muted)] shrink-0" />}
                    </button>
                  ))
                )}
              </div>
            );
          })}
        </div>
      </aside>

      {/* Document Editor Canvas */}
      <main className="flex-1 overflow-y-auto p-4 sm:p-6">
        {!activeDoc ? (
          <div className="max-w-lg mx-auto py-16">
            <EmptyState
              icon={<BookOpen className="w-6 h-6" />}
              title="No document selected"
              description="Create a runbook, architecture RFC, or meeting notes page to organize workspace knowledge."
              action={
                canCreate ? (
                  <Button variant="primary" size="sm" onClick={() => setCreateDocModalOpen(true)}>
                    Create first page
                  </Button>
                ) : undefined
              }
            />
          </div>
        ) : (
          <div className="max-w-4xl mx-auto space-y-5">
            {/* Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border)]">
              <div className="flex items-center gap-2">
                <select
                  aria-label="Select document"
                  value={activeDoc.id}
                  onChange={(e) => openDocument(e.target.value)}
                  className="lg:hidden anix-input w-44 text-xs"
                >
                  {docs.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.icon} {d.title}
                    </option>
                  ))}
                </select>
                <Badge tone={activeDoc.status === 'published' ? 'success' : 'neutral'}>{activeDoc.status}</Badge>
                <span className="text-[11px] text-[var(--text-muted)]">
                  {saving ? 'Saving…' : savedAt ? `Saved ${savedAt}` : `v${activeDoc.versionNumber || 1}`}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={handleToggleFavorite}
                  leftIcon={<Star className={`w-3.5 h-3.5 ${activeDoc.isFavorite ? 'fill-[#D88A17] text-[#D88A17]' : ''}`} />}
                >
                  {activeDoc.isFavorite ? 'Starred' : 'Star'}
                </Button>
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() => {
                    navigator.clipboard?.writeText(`${window.location.origin}/app/docs/${activeDoc.id}`).catch(() => {});
                    pushToast({ tone: 'info', title: 'Page link copied' });
                  }}
                  leftIcon={<Copy className="w-3.5 h-3.5" />}
                >
                  Share
                </Button>
                <Button variant="ghost" size="xs" onClick={() => handleExport('md')} leftIcon={<Download className="w-3.5 h-3.5" />}>
                  .MD
                </Button>
                <Button variant="ghost" size="xs" onClick={handleOpenVersions} leftIcon={<History className="w-3.5 h-3.5" />}>
                  History
                </Button>
                {canPublish && (
                  <Button variant="secondary" size="xs" onClick={handleTogglePublish}>
                    {activeDoc.status === 'published' ? 'Unpublish' : 'Publish'}
                  </Button>
                )}
                {canUpdate && (
                  <Button variant="primary" size="xs" loading={saving} onClick={() => persistSave(false)} leftIcon={<Save className="w-3.5 h-3.5" />}>
                    Save
                  </Button>
                )}
                {canDelete && (
                  <Button variant="danger" size="xs" onClick={() => setDeleteTarget(activeDoc)} aria-label="Delete page">
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                )}
              </div>
            </div>

            {/* Page Title */}
            <input
              type="text"
              value={editTitle}
              disabled={!canUpdate}
              onChange={(e) => {
                setEditTitle(e.target.value);
                setDirty(true);
              }}
              className="w-full bg-transparent text-2xl sm:text-3xl font-bold text-[var(--text-primary)] focus:outline-none border-b border-transparent focus:border-[var(--border-strong)] pb-1"
              placeholder="Document Title…"
            />

            {/* Blocks */}
            <div className="space-y-3">
              {editBlocks.map((b, idx) => (
                <div
                  key={b.id || idx}
                  className="group relative rounded-xl border border-transparent hover:border-[var(--border)] p-2 transition-colors"
                >
                  {b.type === 'h1' && (
                    <input
                      type="text"
                      disabled={!canUpdate}
                      value={b.content || ''}
                      onChange={(e) => updateBlock(idx, { content: e.target.value })}
                      placeholder="Heading 1…"
                      className="w-full bg-transparent text-xl font-bold text-[var(--text-primary)] focus:outline-none"
                    />
                  )}
                  {b.type === 'h2' && (
                    <input
                      type="text"
                      disabled={!canUpdate}
                      value={b.content || ''}
                      onChange={(e) => updateBlock(idx, { content: e.target.value })}
                      placeholder="Heading 2…"
                      className="w-full bg-transparent text-base font-bold text-[var(--text-primary)] focus:outline-none"
                    />
                  )}
                  {b.type === 'paragraph' && (
                    <textarea
                      rows={Math.max(2, (b.content || '').split('\n').length)}
                      disabled={!canUpdate}
                      value={b.content || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        updateBlock(idx, { content: val });
                        setSlashBlockIndex(val.endsWith('/') ? idx : null);
                      }}
                      placeholder="Write text or type / for blocks…"
                      className="w-full bg-transparent text-sm text-[var(--text-secondary)] focus:outline-none resize-none leading-relaxed"
                    />
                  )}
                  {b.type === 'bullet' && (
                    <div className="flex items-start gap-2.5">
                      <span className="text-[#4F7CFF] mt-0.5">•</span>
                      <input
                        type="text"
                        disabled={!canUpdate}
                        value={b.content || ''}
                        onChange={(e) => updateBlock(idx, { content: e.target.value })}
                        placeholder="List item…"
                        className="flex-1 bg-transparent text-sm text-[var(--text-secondary)] focus:outline-none"
                      />
                    </div>
                  )}
                  {b.type === 'checklist' && (
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        disabled={!canUpdate}
                        onClick={() => updateBlock(idx, { checked: !b.checked })}
                        aria-label="Toggle checklist item"
                        className={`w-4 h-4 rounded border flex items-center justify-center ${
                          b.checked ? 'bg-[#17A879] border-[#17A879] text-white' : 'border-[var(--border-strong)]'
                        }`}
                      >
                        {b.checked && <Check className="w-3 h-3" />}
                      </button>
                      <input
                        type="text"
                        disabled={!canUpdate}
                        value={b.content || ''}
                        onChange={(e) => updateBlock(idx, { content: e.target.value })}
                        placeholder="Action item…"
                        className={`flex-1 bg-transparent text-sm focus:outline-none ${
                          b.checked ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text-secondary)]'
                        }`}
                      />
                    </div>
                  )}
                  {b.type === 'callout' && (
                    <div className="rounded-xl border border-[#4F7CFF]/35 bg-[#4F7CFF]/10 p-3 flex items-start gap-2.5">
                      <BookOpen className="w-4 h-4 text-[#7EA3FF] shrink-0 mt-0.5" />
                      <textarea
                        rows={2}
                        disabled={!canUpdate}
                        value={b.content || ''}
                        onChange={(e) => updateBlock(idx, { content: e.target.value })}
                        placeholder="Important note or callout…"
                        className="flex-1 bg-transparent text-xs text-[var(--text-primary)] focus:outline-none resize-none"
                      />
                    </div>
                  )}
                  {b.type === 'code' && (
                    <div className="rounded-xl border border-[var(--border-strong)] bg-[#090E18] p-3 space-y-2">
                      <div className="text-[10px] font-mono text-[var(--text-muted)] uppercase">{b.language || 'code'}</div>
                      <textarea
                        rows={4}
                        disabled={!canUpdate}
                        value={b.content || ''}
                        onChange={(e) => updateBlock(idx, { content: e.target.value })}
                        placeholder="// Code snippet…"
                        className="w-full bg-transparent font-mono text-xs text-[#E2E8F0] focus:outline-none resize-y"
                      />
                    </div>
                  )}
                  {b.type === 'table' && (
                    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 space-y-1.5">
                      <div className="text-[10px] text-[var(--text-muted)] font-semibold uppercase">Pipe-delimited Table</div>
                      <textarea
                        rows={3}
                        disabled={!canUpdate}
                        value={b.content || ''}
                        onChange={(e) => updateBlock(idx, { content: e.target.value })}
                        className="w-full bg-transparent font-mono text-xs text-[var(--text-primary)] focus:outline-none"
                      />
                    </div>
                  )}
                  {b.type === 'image' && (
                    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 space-y-2">
                      <Input
                        label="Image URL"
                        disabled={!canUpdate}
                        value={b.content || ''}
                        onChange={(e) => updateBlock(idx, { content: e.target.value })}
                        placeholder="https://…"
                      />
                      {b.content && (
                        <img
                          src={b.content}
                          alt="Document embed"
                          className="max-h-64 rounded-lg border border-[var(--border)] object-contain"
                        />
                      )}
                    </div>
                  )}

                  {canUpdate && (
                    <button
                      type="button"
                      onClick={() => removeBlock(idx)}
                      aria-label="Delete block"
                      className="opacity-0 group-hover:opacity-100 absolute top-2 right-2 p-1 rounded text-[var(--text-muted)] hover:text-[#D95870]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {slashBlockIndex === idx && canUpdate && (
                    <div className="mt-2 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-2)] shadow-xl p-1.5 grid grid-cols-2 sm:grid-cols-3 gap-1">
                      {BLOCK_PALETTE.map((item) => (
                        <button
                          key={item.type}
                          type="button"
                          onClick={() => addBlock(item.type, idx)}
                          className="flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
                        >
                          {item.icon}
                          <span>{item.label}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {canUpdate && (
              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[var(--border)]">
                <span className="text-[11px] text-[var(--text-muted)] mr-1">Insert block:</span>
                {BLOCK_PALETTE.map((item) => (
                  <Button
                    key={item.type}
                    variant="secondary"
                    size="xs"
                    onClick={() => addBlock(item.type)}
                    leftIcon={item.icon}
                  >
                    {item.label}
                  </Button>
                ))}
              </div>
            )}

            {/* Backlinks & Related Issues */}
            {(activeDoc.backlinks?.length > 0 || activeDoc.relatedIssues?.length > 0) && (
              <Card padding="md" className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="text-xs font-bold text-[var(--text-secondary)] flex items-center gap-1.5">
                    <Link2 className="w-3.5 h-3.5 text-[#4F7CFF]" />
                    Document Backlinks ({activeDoc.backlinks?.length || 0})
                  </div>
                  {(activeDoc.backlinks || []).map((b: any) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => openDocument(b.id)}
                      className="block w-full text-left text-xs text-[#7EA3FF] hover:underline"
                    >
                      {b.icon || '📄'} {b.title}
                    </button>
                  ))}
                </div>
                <div className="space-y-2">
                  <div className="text-xs font-bold text-[var(--text-secondary)] flex items-center gap-1.5">
                    <CheckSquare className="w-3.5 h-3.5 text-[#22C6D8]" />
                    Related Project Issues ({activeDoc.relatedIssues?.length || 0})
                  </div>
                  {(activeDoc.relatedIssues || []).map((i: any) => (
                    <button
                      key={i.id}
                      type="button"
                      onClick={() => navigate(`/app/projects/${i.project_id}/issues/${i.issue_key}`)}
                      className="block w-full text-left text-xs text-[var(--text-secondary)] hover:text-[#7EA3FF] truncate"
                    >
                      <span className="font-mono text-[#7EA3FF] mr-1.5">{i.issue_key}</span>
                      {i.title}
                    </button>
                  ))}
                </div>
              </Card>
            )}
          </div>
        )}
      </main>

      {/* Version History Drawer */}
      <Drawer open={versionsOpen} onClose={() => setVersionsOpen(false)} title="Page Version History" widthClass="max-w-md">
        <div className="p-4 space-y-2.5">
          {versions.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No snapshots found.</p>
          ) : (
            versions.map((v) => (
              <div key={v.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 flex items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-bold text-[var(--text-primary)]">Version {v.version_number}</div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    {v.author_name?.split(' (')[0]} • {new Date(v.created_at).toLocaleString()}
                  </div>
                </div>
                {canRestore && (
                  <Button
                    variant="secondary"
                    size="xs"
                    onClick={() => handleRestoreVersion(v.version_number)}
                    leftIcon={<RotateCcw className="w-3 h-3" />}
                  >
                    Restore
                  </Button>
                )}
              </div>
            ))
          )}
        </div>
      </Drawer>

      {/* Create Space Modal */}
      <Modal
        open={spaceModalOpen}
        onClose={() => setSpaceModalOpen(false)}
        title="Create Documentation Space"
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setSpaceModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="create-space-form" variant="primary" size="sm">
              Create space
            </Button>
          </div>
        }
      >
        <form id="create-space-form" onSubmit={handleCreateSpace}>
          <Input
            label="Space name"
            required
            placeholder="e.g. Incident Response"
            value={newSpaceName}
            onChange={(e) => setNewSpaceName(e.target.value)}
            autoFocus
          />
        </form>
      </Modal>

      <CreateDocumentModal
        open={createDocModalOpen}
        onClose={() => setCreateDocModalOpen(false)}
        projects={projects}
        onCreated={async (doc) => {
          await loadWorkspaceDocs();
          openDocument(doc.id);
        }}
      />

      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteDoc}
        title="Delete knowledge document?"
        targetName={deleteTarget?.title}
        description="This permanently removes the page and all its saved revision snapshots."
        confirmLabel="Delete page"
      />
    </div>
  );
};
