"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.NotificationPreferencesSchema = exports.UpdateDocumentSchema = exports.CreateDocumentSchema = exports.CreateSpaceSchema = exports.ConvertMessageToIssueSchema = exports.UpdateMeetingStateSchema = exports.CreateMeetingSchema = exports.EditMessageSchema = exports.SendMessageSchema = exports.MessageAttachmentSchema = exports.CreateChannelSchema = exports.LinkIssueSchema = exports.UpdateSprintSchema = exports.CreateSprintSchema = exports.BulkUpdateIssuesSchema = exports.UpdateIssueSchema = exports.SaveTaskDraftSchema = exports.AssignTaskSchema = exports.CreateIssueSchema = exports.AddProjectMemberSchema = exports.UpdateProjectSchema = exports.CreateProjectSchema = exports.UpdateTenantSettingsSchema = exports.UserStatusSchema = exports.InviteUserSchema = exports.PasswordResetConfirmSchema = exports.PasswordResetRequestSchema = exports.ChangePasswordSchema = exports.DisableMfaSchema = exports.MfaVerifySchema = exports.LoginSchema = exports.SignUpSchema = void 0;
const zod_1 = require("zod");
const SafeId = zod_1.z.string().min(1).max(120);
exports.SignUpSchema = zod_1.z.object({
    email: zod_1.z.string().email(),
    password: zod_1.z.string().min(12, 'Password must be at least 12 characters').max(128),
    fullName: zod_1.z.string().min(2).max(100),
    tenantName: zod_1.z.string().min(2).max(100).optional(),
});
exports.LoginSchema = zod_1.z.object({
    email: zod_1.z.string().email(),
    password: zod_1.z.string().min(1),
    totpCode: zod_1.z.string().length(6).optional(),
    recoveryCode: zod_1.z.string().optional(),
    rememberMe: zod_1.z.boolean().optional(),
});
exports.MfaVerifySchema = zod_1.z.object({
    totpCode: zod_1.z.string().length(6),
});
exports.DisableMfaSchema = zod_1.z.object({
    password: zod_1.z.string().min(1).optional(),
    totpCode: zod_1.z.string().length(6).optional(),
});
exports.ChangePasswordSchema = zod_1.z.object({
    currentPassword: zod_1.z.string().min(1),
    newPassword: zod_1.z.string().min(12, 'Password must be at least 12 characters').max(128),
    revokeOtherSessions: zod_1.z.boolean().optional().default(true),
});
exports.PasswordResetRequestSchema = zod_1.z.object({
    email: zod_1.z.string().email(),
});
exports.PasswordResetConfirmSchema = zod_1.z.object({
    token: zod_1.z.string().min(10),
    newPassword: zod_1.z.string().min(12).max(128),
});
exports.InviteUserSchema = zod_1.z.object({
    email: zod_1.z.string().email(),
    role: zod_1.z.enum(['Admin', 'Member', 'Guest']),
});
exports.UserStatusSchema = zod_1.z.object({
    isActive: zod_1.z.boolean(),
});
exports.UpdateTenantSettingsSchema = zod_1.z.object({
    name: zod_1.z.string().min(2).max(100),
    slug: zod_1.z.string().min(2).max(80).regex(/^[a-z0-9-]+$/, 'Slug must contain lowercase letters, numbers, and hyphens').optional(),
});
exports.CreateProjectSchema = zod_1.z.object({
    key: zod_1.z.string().min(2).max(10).toUpperCase(),
    name: zod_1.z.string().min(2).max(100),
    description: zod_1.z.string().max(1000).optional().default(''),
});
exports.UpdateProjectSchema = zod_1.z.object({
    name: zod_1.z.string().min(2).max(100).optional(),
    description: zod_1.z.string().max(1000).optional(),
    status: zod_1.z.enum(['active', 'archived']).optional(),
    leadId: SafeId.optional(),
});
exports.AddProjectMemberSchema = zod_1.z.object({
    userId: SafeId,
});
exports.CreateIssueSchema = zod_1.z.object({
    projectId: SafeId,
    title: zod_1.z.string().min(3).max(255),
    description: zod_1.z.string().max(10000).optional().default(''),
    type: zod_1.z.enum(['epic', 'story', 'task', 'bug', 'subtask']).default('task'),
    taskCategory: zod_1.z.string().max(60).optional(),
    status: zod_1.z.enum(['backlog', 'todo', 'in_progress', 'review', 'done']).default('backlog'),
    priority: zod_1.z.enum(['urgent', 'high', 'medium', 'low']).default('medium'),
    assigneeId: SafeId.optional(),
    estimatePoints: zod_1.z.number().int().min(0).max(100).optional(),
    progress: zod_1.z.number().int().min(0).max(100).optional(),
    startDate: zod_1.z.string().optional(),
    dueDate: zod_1.z.string().optional(),
    sprintId: SafeId.optional(),
    labels: zod_1.z.array(zod_1.z.string()).default([]),
});
exports.AssignTaskSchema = zod_1.z.object({
    idempotencyKey: zod_1.z.string().min(1).max(120),
    projectId: SafeId,
    title: zod_1.z.string().min(3).max(255),
    description: zod_1.z.string().max(10000).optional().default(''),
    type: zod_1.z.enum(['Development', 'Bug Fix', 'Research', 'Testing', 'Documentation', 'Design', 'Maintenance', 'Other']).optional().default('Development'),
    priority: zod_1.z.enum(['Low', 'Medium', 'High', 'Urgent']).optional().default('Medium'),
    status: zod_1.z.enum(['backlog', 'todo', 'in_progress', 'review', 'done']).optional().default('todo'),
    assigneeId: SafeId,
    startDate: zod_1.z.string().optional(),
    dueDate: zod_1.z.string().optional(),
    estimatePoints: zod_1.z.number().int().min(0).max(100).optional(),
    labels: zod_1.z.array(zod_1.z.string()).default([]),
    draftId: SafeId.optional(),
}).strict();
exports.SaveTaskDraftSchema = zod_1.z.object({
    draftId: SafeId.optional(),
    projectId: SafeId.optional(),
    title: zod_1.z.string().max(255).optional().default(''),
    description: zod_1.z.string().max(10000).optional().default(''),
    type: zod_1.z.string().optional().default('Development'),
    priority: zod_1.z.string().optional().default('Medium'),
    status: zod_1.z.string().optional().default('todo'),
    assigneeId: zod_1.z.string().optional().default(''),
    startDate: zod_1.z.string().optional().default(''),
    dueDate: zod_1.z.string().optional().default(''),
    estimatePoints: zod_1.z.number().int().min(0).max(100).nullable().optional(),
    labels: zod_1.z.array(zod_1.z.string()).optional().default([]),
});
exports.UpdateIssueSchema = zod_1.z.object({
    title: zod_1.z.string().min(3).max(255).optional(),
    description: zod_1.z.string().max(10000).optional(),
    type: zod_1.z.enum(['epic', 'story', 'task', 'bug', 'subtask']).optional(),
    taskCategory: zod_1.z.string().max(60).optional(),
    status: zod_1.z.enum(['backlog', 'todo', 'in_progress', 'review', 'done']).optional(),
    priority: zod_1.z.enum(['urgent', 'high', 'medium', 'low']).optional(),
    assigneeId: SafeId.nullable().optional(),
    estimatePoints: zod_1.z.number().int().min(0).max(100).nullable().optional(),
    progress: zod_1.z.number().int().min(0).max(100).optional(),
    startDate: zod_1.z.string().nullable().optional(),
    dueDate: zod_1.z.string().nullable().optional(),
    sprintId: SafeId.nullable().optional(),
    labels: zod_1.z.array(zod_1.z.string()).optional(),
    reason: zod_1.z.string().max(500).optional(),
    version: zod_1.z.number().int().optional(),
});
exports.BulkUpdateIssuesSchema = zod_1.z.object({
    issueIds: zod_1.z.array(SafeId).min(1).max(100),
    status: zod_1.z.enum(['backlog', 'todo', 'in_progress', 'review', 'done']).optional(),
    priority: zod_1.z.enum(['urgent', 'high', 'medium', 'low']).optional(),
    sprintId: SafeId.nullable().optional(),
    assigneeId: SafeId.nullable().optional(),
});
exports.CreateSprintSchema = zod_1.z.object({
    projectId: SafeId,
    name: zod_1.z.string().min(2).max(100),
    goal: zod_1.z.string().max(500).optional(),
    startDate: zod_1.z.string().optional(),
    endDate: zod_1.z.string().optional(),
});
exports.UpdateSprintSchema = zod_1.z.object({
    name: zod_1.z.string().min(2).max(100).optional(),
    goal: zod_1.z.string().max(500).nullable().optional(),
    startDate: zod_1.z.string().nullable().optional(),
    endDate: zod_1.z.string().nullable().optional(),
});
exports.LinkIssueSchema = zod_1.z.object({
    targetIssueId: SafeId,
    type: zod_1.z.enum(['blocks', 'is_blocked_by', 'relates_to', 'duplicates']),
});
exports.CreateChannelSchema = zod_1.z.object({
    name: zod_1.z.string().min(2).max(50).regex(/^[a-z0-9-_]+$/, 'Channel name must be lowercase alphanumeric with hyphens or underscores'),
    topic: zod_1.z.string().max(250).optional(),
    isPrivate: zod_1.z.boolean().default(false),
    projectId: SafeId.optional(),
});
exports.MessageAttachmentSchema = zod_1.z.object({
    id: zod_1.z.string().optional(),
    type: zod_1.z.enum(['file', 'code', 'voice', 'image']),
    name: zod_1.z.string().min(1).max(255),
    url: zod_1.z.string().max(1_100_000).optional(),
    size: zod_1.z.string().optional(),
    mimeType: zod_1.z.string().max(120).optional(),
    codeLang: zod_1.z.string().optional(),
    codeSnippet: zod_1.z.string().optional(),
    audioDuration: zod_1.z.number().optional(),
});
exports.SendMessageSchema = zod_1.z.object({
    content: zod_1.z.string().min(1).max(5000),
    parentId: SafeId.optional(),
    attachments: zod_1.z.array(exports.MessageAttachmentSchema).optional(),
    clientMessageId: zod_1.z.string().max(120).optional(),
});
exports.EditMessageSchema = zod_1.z.object({
    content: zod_1.z.string().min(1).max(5000),
});
exports.CreateMeetingSchema = zod_1.z.object({
    title: zod_1.z.string().min(2).max(100),
    channelId: SafeId.optional(),
    passcode: zod_1.z.string().max(20).optional(),
});
exports.UpdateMeetingStateSchema = zod_1.z.object({
    isMuted: zod_1.z.boolean().optional(),
    isCameraOff: zod_1.z.boolean().optional(),
    isHandRaised: zod_1.z.boolean().optional(),
    isScreenSharing: zod_1.z.boolean().optional(),
});
exports.ConvertMessageToIssueSchema = zod_1.z.object({
    projectId: SafeId,
    title: zod_1.z.string().min(3).max(255),
    description: zod_1.z.string().max(10000),
    type: zod_1.z.enum(['epic', 'story', 'task', 'bug', 'subtask']).default('task'),
    priority: zod_1.z.enum(['urgent', 'high', 'medium', 'low']).default('medium'),
    assigneeId: SafeId.optional(),
    dueDate: zod_1.z.string().optional(),
});
exports.CreateSpaceSchema = zod_1.z.object({
    name: zod_1.z.string().min(2).max(100),
    icon: zod_1.z.string().min(1).max(10).default('📁'),
    description: zod_1.z.string().max(500).optional(),
    isPrivate: zod_1.z.boolean().default(false),
});
exports.CreateDocumentSchema = zod_1.z.object({
    spaceId: SafeId,
    parentId: SafeId.nullable().optional(),
    title: zod_1.z.string().min(1).max(255),
    icon: zod_1.z.string().max(10).default('📄'),
    isPrivate: zod_1.z.boolean().default(false),
    linkedProjectId: SafeId.optional(),
    linkedIssueId: SafeId.optional(),
});
exports.UpdateDocumentSchema = zod_1.z.object({
    title: zod_1.z.string().min(1).max(255).optional(),
    icon: zod_1.z.string().max(10).optional(),
    parentId: SafeId.nullable().optional(),
    status: zod_1.z.enum(['draft', 'in_review', 'approved', 'archived']).optional(),
    blocks: zod_1.z.array(zod_1.z.object({
        id: zod_1.z.string(),
        type: zod_1.z.enum(['paragraph', 'h1', 'h2', 'h3', 'checklist', 'bullet', 'code', 'callout', 'table', 'image']),
        content: zod_1.z.string(),
        checked: zod_1.z.boolean().optional(),
        language: zod_1.z.string().optional(),
    })).optional(),
    isPrivate: zod_1.z.boolean().optional(),
    linkedProjectId: SafeId.nullable().optional(),
    linkedIssueId: SafeId.nullable().optional(),
});
exports.NotificationPreferencesSchema = zod_1.z.object({
    taskAssigned: zod_1.z.boolean().optional(),
    issueUpdated: zod_1.z.boolean().optional(),
    mentions: zod_1.z.boolean().optional(),
    securityAlerts: zod_1.z.boolean().optional(),
    digestMode: zod_1.z.enum(['instant', 'daily', 'off']).optional(),
});
