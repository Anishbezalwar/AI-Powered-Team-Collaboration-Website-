import React, { useEffect, useState } from 'react';
import { api } from '../api.js';
import {
  Button,
  Combobox,
  DatePicker,
  Input,
  Modal,
  Select,
  Textarea,
  useToast,
} from './ui/index.js';

interface CreateIssueModalProps {
  open: boolean;
  onClose: () => void;
  projects: any[];
  defaultProjectId?: string;
  onCreated: (issue: any) => void;
}

export const CreateIssueModal: React.FC<CreateIssueModalProps> = ({
  open,
  onClose,
  projects,
  defaultProjectId,
  onCreated,
}) => {
  const { pushToast } = useToast();
  const [projectId, setProjectId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [type, setType] = useState<'story' | 'task' | 'bug' | 'epic' | 'subtask'>('task');
  const [status, setStatus] = useState<'backlog' | 'todo' | 'in_progress' | 'review'>('todo');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high' | 'urgent'>('medium');
  const [assigneeId, setAssigneeId] = useState('');
  const [estimatePoints, setEstimatePoints] = useState('3');
  const [dueDate, setDueDate] = useState('');
  const [members, setMembers] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setProjectId(defaultProjectId || projects[0]?.id || '');
    setTitle('');
    setDescription('');
    setType('task');
    setStatus('todo');
    setPriority('medium');
    setAssigneeId('');
    setEstimatePoints('3');
    setDueDate('');
    setError(null);
  }, [open, defaultProjectId, projects]);

  useEffect(() => {
    if (!open || !projectId) {
      setMembers([]);
      return;
    }
    api.issues
      .listAssignableMembers(projectId)
      .then((m) => setMembers(m || []))
      .catch(() => setMembers([]));
  }, [open, projectId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!projectId) {
      setError('Select a project first.');
      return;
    }
    if (title.trim().length < 3) {
      setError('Title must be at least 3 characters.');
      return;
    }

    setLoading(true);
    try {
      const created = await api.issues.create({
        projectId,
        title: title.trim(),
        description: description.trim(),
        type,
        status,
        priority,
        assigneeId: assigneeId || undefined,
        estimatePoints: estimatePoints ? Number(estimatePoints) : undefined,
        dueDate: dueDate || undefined,
        labels: [],
      });
      pushToast({ tone: 'success', title: `Issue ${created.issue_key} created`, message: created.title });
      onCreated(created);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Unable to create issue.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create Issue"
      subtitle="Log a backlog story, engineering task, bug, or epic"
      size="lg"
      mobileSheet
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" size="sm" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button type="submit" form="create-issue-form" variant="primary" size="sm" loading={loading}>
            Create issue
          </Button>
        </div>
      }
    >
      <form id="create-issue-form" onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div role="alert" className="rounded-lg border border-[#D95870]/40 bg-[#D95870]/10 px-3 py-2 text-xs text-[#F4A2B1]">
            {error}
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <Select
            label="Project"
            required
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            options={projects.map((p) => ({ value: p.id, label: `${p.key} — ${p.name}` }))}
          />
          <Select
            label="Issue type"
            value={type}
            onChange={(e) => setType(e.target.value as any)}
            options={[
              { value: 'task', label: 'Task' },
              { value: 'story', label: 'Story' },
              { value: 'bug', label: 'Bug' },
              { value: 'epic', label: 'Epic' },
              { value: 'subtask', label: 'Subtask' },
            ]}
          />
        </div>

        <Input
          label="Summary"
          required
          placeholder="Concise issue summary…"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          autoFocus
        />

        <Textarea
          label="Description"
          rows={3}
          placeholder="Acceptance criteria, reproduction steps, or technical notes…"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <Select
            label="Initial stage"
            value={status}
            onChange={(e) => setStatus(e.target.value as any)}
            options={[
              { value: 'backlog', label: 'Backlog' },
              { value: 'todo', label: 'To Do' },
              { value: 'in_progress', label: 'In Progress' },
              { value: 'review', label: 'In Review' },
            ]}
          />
          <Select
            label="Priority"
            value={priority}
            onChange={(e) => setPriority(e.target.value as any)}
            options={[
              { value: 'low', label: 'Low' },
              { value: 'medium', label: 'Medium' },
              { value: 'high', label: 'High' },
              { value: 'urgent', label: 'Urgent' },
            ]}
          />
          <Input
            label="Story points"
            type="number"
            min={0}
            max={100}
            value={estimatePoints}
            onChange={(e) => setEstimatePoints(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <Combobox
            label="Assignee (optional)"
            placeholder="Leave unassigned or pick member…"
            value={assigneeId}
            onChange={setAssigneeId}
            options={members.map((m) => ({
              value: m.id,
              label: m.full_name?.split(' (')[0] || m.email,
              subtitle: m.email,
              badge: m.role,
            }))}
          />
          <DatePicker label="Due date (optional)" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </div>
      </form>
    </Modal>
  );
};
