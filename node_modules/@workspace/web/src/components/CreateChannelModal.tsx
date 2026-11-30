import React, { useState } from 'react';
import { Hash, Lock } from 'lucide-react';
import { api } from '../api.js';
import { Button, Input, Modal, Textarea, useToast } from './ui/index.js';

interface CreateChannelModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (channel: any) => void;
}

export const CreateChannelModal: React.FC<CreateChannelModalProps> = ({ open, onClose, onCreated }) => {
  const { pushToast } = useToast();
  const [name, setName] = useState('');
  const [topic, setTopic] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const slug = name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-_]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '');

    if (slug.length < 2) {
      setError('Channel name must contain at least 2 alphanumeric characters.');
      return;
    }

    setLoading(true);
    try {
      const created = await api.channels.create({
        name: slug,
        topic: topic.trim(),
        isPrivate,
      });
      pushToast({ tone: 'success', title: `#${created.name} created` });
      setName('');
      setTopic('');
      setIsPrivate(false);
      onCreated(created);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Unable to create channel.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create Channel"
      subtitle="Focused realtime messaging room with threads, pins, and task conversion"
      size="md"
      mobileSheet
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" size="sm" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button type="submit" form="create-channel-form" variant="primary" size="sm" loading={loading}>
            Create channel
          </Button>
        </div>
      }
    >
      <form id="create-channel-form" onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div role="alert" className="rounded-lg border border-[#D95870]/40 bg-[#D95870]/10 px-3 py-2 text-xs text-[#F4A2B1]">
            {error}
          </div>
        )}

        <Input
          label="Channel name"
          required
          leftIcon={isPrivate ? <Lock className="w-3.5 h-3.5" /> : <Hash className="w-3.5 h-3.5" />}
          placeholder="e.g. release-readiness"
          value={name}
          onChange={(e) => setName(e.target.value)}
          hint="Lowercase letters, numbers, and dashes."
          autoFocus
        />

        <Textarea
          label="Topic / Purpose"
          rows={2}
          placeholder="What decisions or updates belong here?"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
        />

        <label className="flex items-start gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 cursor-pointer">
          <input
            type="checkbox"
            checked={isPrivate}
            onChange={(e) => setIsPrivate(e.target.checked)}
            className="mt-0.5 rounded"
          />
          <div>
            <div className="text-xs font-semibold text-[var(--text-primary)]">Private channel</div>
            <div className="text-[11px] text-[var(--text-muted)]">
              Only invited members and workspace admins can view or post messages.
            </div>
          </div>
        </label>
      </form>
    </Modal>
  );
};
