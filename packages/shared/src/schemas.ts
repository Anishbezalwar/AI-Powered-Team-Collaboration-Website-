import { z } from 'zod';

const SafeId = z.string().min(1).max(120);

export const SignUpSchema = z.object({
  email: z.string().email(),
  password: z.string().min(12, 'Password must be at least 12 characters').max(128),
  fullName: z.string().min(2).max(100),
  tenantName: z.string().min(2).max(100).optional(),
});

export const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  totpCode: z.string().length(6).optional(),
  recoveryCode: z.string().optional(),
  rememberMe: z.boolean().optional(),
});

export const MfaVerifySchema = z.object({
  totpCode: z.string().length(6),
});

export const DisableMfaSchema = z.object({
  password: z.string().min(1).optional(),
  totpCode: z.string().length(6).optional(),
});

export const ChangePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(12, 'Password must be at least 12 characters').max(128),
  revokeOtherSessions: z.boolean().optional().default(true),
});

export const PasswordResetRequestSchema = z.object({
  email: z.string().email(),
});

export const PasswordResetConfirmSchema = z.object({
  token: z.string().min(10),
  newPassword: z.string().min(12).max(128),
});

export const InviteUserSchema = z.object({
  email: z.string().email(),
  role: z.enum(['Admin', 'Member', 'Guest']),
});

export const UserStatusSchema = z.object({
  isActive: z.boolean(),
});

export const UpdateTenantSettingsSchema = z.object({
  name: z.string().min(2).max(100),
  slug: z.string().min(2).max(80).regex(/^[a-z0-9-]+$/, 'Slug must contain lowercase letters, numbers, and hyphens').optional(),
});

export const CreateProjectSchema = z.object({
  key: z.string().min(2).max(10).toUpperCase(),
  name: z.string().min(2).max(100),
  description: z.string().max(1000).optional().default(''),
});

export const UpdateProjectSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  description: z.string().max(1000).optional(),
  status: z.enum(['active', 'archived']).optional(),
  leadId: SafeId.optional(),
});

export const AddProjectMemberSchema = z.object({
  userId: SafeId,
});

export const CreateIssueSchema = z.object({
  projectId: SafeId,
  title: z.string().min(3).max(255),
  description: z.string().max(10000).optional().default(''),
  type: z.enum(['epic', 'story', 'task', 'bug', 'subtask']).default('task'),
  taskCategory: z.string().max(60).optional(),
  status: z.enum(['backlog', 'todo', 'in_progress', 'review', 'done']).default('backlog'),
  priority: z.enum(['urgent', 'high', 'medium', 'low']).default('medium'),
  assigneeId: SafeId.optional(),
  estimatePoints: z.number().int().min(0).max(100).optional(),
  progress: z.number().int().min(0).max(100).optional(),
  startDate: z.string().optional(),
  dueDate: z.string().optional(),
  sprintId: SafeId.optional(),
  labels: z.array(z.string()).default([]),
});

export const AssignTaskSchema = z.object({
  idempotencyKey: z.string().min(1).max(120),
  projectId: SafeId,
  title: z.string().min(3).max(255),
  description: z.string().max(10000).optional().default(''),
  type: z.enum(['Development', 'Bug Fix', 'Research', 'Testing', 'Documentation', 'Design', 'Maintenance', 'Other']).optional().default('Development'),
  priority: z.enum(['Low', 'Medium', 'High', 'Urgent']).optional().default('Medium'),
  status: z.enum(['backlog', 'todo', 'in_progress', 'review', 'done']).optional().default('todo'),
  assigneeId: SafeId,
  startDate: z.string().optional(),
  dueDate: z.string().optional(),
  estimatePoints: z.number().int().min(0).max(100).optional(),
  labels: z.array(z.string()).default([]),
  draftId: SafeId.optional(),
}).strict();

export const SaveTaskDraftSchema = z.object({
  draftId: SafeId.optional(),
  projectId: SafeId.optional(),
  title: z.string().max(255).optional().default(''),
  description: z.string().max(10000).optional().default(''),
  type: z.string().optional().default('Development'),
  priority: z.string().optional().default('Medium'),
  status: z.string().optional().default('todo'),
  assigneeId: z.string().optional().default(''),
  startDate: z.string().optional().default(''),
  dueDate: z.string().optional().default(''),
  estimatePoints: z.number().int().min(0).max(100).nullable().optional(),
  labels: z.array(z.string()).optional().default([]),
});

export const UpdateIssueSchema = z.object({
  title: z.string().min(3).max(255).optional(),
  description: z.string().max(10000).optional(),
  type: z.enum(['epic', 'story', 'task', 'bug', 'subtask']).optional(),
  taskCategory: z.string().max(60).optional(),
  status: z.enum(['backlog', 'todo', 'in_progress', 'review', 'done']).optional(),
  priority: z.enum(['urgent', 'high', 'medium', 'low']).optional(),
  assigneeId: SafeId.nullable().optional(),
  estimatePoints: z.number().int().min(0).max(100).nullable().optional(),
  progress: z.number().int().min(0).max(100).optional(),
  startDate: z.string().nullable().optional(),
  dueDate: z.string().nullable().optional(),
  sprintId: SafeId.nullable().optional(),
  labels: z.array(z.string()).optional(),
  reason: z.string().max(500).optional(),
  version: z.number().int().optional(),
});

export const BulkUpdateIssuesSchema = z.object({
  issueIds: z.array(SafeId).min(1).max(100),
  status: z.enum(['backlog', 'todo', 'in_progress', 'review', 'done']).optional(),
  priority: z.enum(['urgent', 'high', 'medium', 'low']).optional(),
  sprintId: SafeId.nullable().optional(),
  assigneeId: SafeId.nullable().optional(),
});

export const CreateSprintSchema = z.object({
  projectId: SafeId,
  name: z.string().min(2).max(100),
  goal: z.string().max(500).optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
});

export const UpdateSprintSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  goal: z.string().max(500).nullable().optional(),
  startDate: z.string().nullable().optional(),
  endDate: z.string().nullable().optional(),
});

export const LinkIssueSchema = z.object({
  targetIssueId: SafeId,
  type: z.enum(['blocks', 'is_blocked_by', 'relates_to', 'duplicates']),
});

export const CreateChannelSchema = z.object({
  name: z.string().min(2).max(50).regex(/^[a-z0-9-_]+$/, 'Channel name must be lowercase alphanumeric with hyphens or underscores'),
  topic: z.string().max(250).optional(),
  isPrivate: z.boolean().default(false),
  projectId: SafeId.optional(),
});

export const MessageAttachmentSchema = z.object({
  id: z.string().optional(),
  type: z.enum(['file', 'code', 'voice', 'image']),
  name: z.string().min(1).max(255),
  url: z.string().max(1_100_000).optional(),
  size: z.string().optional(),
  mimeType: z.string().max(120).optional(),
  codeLang: z.string().optional(),
  codeSnippet: z.string().optional(),
  audioDuration: z.number().optional(),
});

export const SendMessageSchema = z.object({
  content: z.string().min(1).max(5000),
  parentId: SafeId.optional(),
  attachments: z.array(MessageAttachmentSchema).optional(),
  clientMessageId: z.string().max(120).optional(),
});

export const EditMessageSchema = z.object({
  content: z.string().min(1).max(5000),
});

export const CreateMeetingSchema = z.object({
  title: z.string().min(2).max(100),
  channelId: SafeId.optional(),
  passcode: z.string().max(20).optional(),
});

export const UpdateMeetingStateSchema = z.object({
  isMuted: z.boolean().optional(),
  isCameraOff: z.boolean().optional(),
  isHandRaised: z.boolean().optional(),
  isScreenSharing: z.boolean().optional(),
});

export const ConvertMessageToIssueSchema = z.object({
  projectId: SafeId,
  title: z.string().min(3).max(255),
  description: z.string().max(10000),
  type: z.enum(['epic', 'story', 'task', 'bug', 'subtask']).default('task'),
  priority: z.enum(['urgent', 'high', 'medium', 'low']).default('medium'),
  assigneeId: SafeId.optional(),
  dueDate: z.string().optional(),
});

export const CreateSpaceSchema = z.object({
  name: z.string().min(2).max(100),
  icon: z.string().min(1).max(10).default('📁'),
  description: z.string().max(500).optional(),
  isPrivate: z.boolean().default(false),
});

export const CreateDocumentSchema = z.object({
  spaceId: SafeId,
  parentId: SafeId.nullable().optional(),
  title: z.string().min(1).max(255),
  icon: z.string().max(10).default('📄'),
  isPrivate: z.boolean().default(false),
  linkedProjectId: SafeId.optional(),
  linkedIssueId: SafeId.optional(),
});

export const UpdateDocumentSchema = z.object({
  title: z.string().min(1).max(255).optional(),
  icon: z.string().max(10).optional(),
  parentId: SafeId.nullable().optional(),
  status: z.enum(['draft', 'in_review', 'approved', 'archived']).optional(),
  blocks: z.array(
    z.object({
      id: z.string(),
      type: z.enum(['paragraph', 'h1', 'h2', 'h3', 'checklist', 'bullet', 'code', 'callout', 'table', 'image']),
      content: z.string(),
      checked: z.boolean().optional(),
      language: z.string().optional(),
    })
  ).optional(),
  isPrivate: z.boolean().optional(),
  linkedProjectId: SafeId.nullable().optional(),
  linkedIssueId: SafeId.nullable().optional(),
});

export const NotificationPreferencesSchema = z.object({
  taskAssigned: z.boolean().optional(),
  issueUpdated: z.boolean().optional(),
  mentions: z.boolean().optional(),
  securityAlerts: z.boolean().optional(),
  digestMode: z.enum(['instant', 'daily', 'off']).optional(),
});
