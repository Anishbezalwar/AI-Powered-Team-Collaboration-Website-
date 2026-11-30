import { z } from 'zod';
export declare const SignUpSchema: z.ZodObject<{
    email: z.ZodString;
    password: z.ZodString;
    fullName: z.ZodString;
    tenantName: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export declare const LoginSchema: z.ZodObject<{
    email: z.ZodString;
    password: z.ZodString;
    totpCode: z.ZodOptional<z.ZodString>;
    recoveryCode: z.ZodOptional<z.ZodString>;
    rememberMe: z.ZodOptional<z.ZodBoolean>;
}, z.core.$strip>;
export declare const MfaVerifySchema: z.ZodObject<{
    totpCode: z.ZodString;
}, z.core.$strip>;
export declare const DisableMfaSchema: z.ZodObject<{
    password: z.ZodOptional<z.ZodString>;
    totpCode: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export declare const ChangePasswordSchema: z.ZodObject<{
    currentPassword: z.ZodString;
    newPassword: z.ZodString;
    revokeOtherSessions: z.ZodDefault<z.ZodOptional<z.ZodBoolean>>;
}, z.core.$strip>;
export declare const PasswordResetRequestSchema: z.ZodObject<{
    email: z.ZodString;
}, z.core.$strip>;
export declare const PasswordResetConfirmSchema: z.ZodObject<{
    token: z.ZodString;
    newPassword: z.ZodString;
}, z.core.$strip>;
export declare const InviteUserSchema: z.ZodObject<{
    email: z.ZodString;
    role: z.ZodEnum<{
        Admin: "Admin";
        Member: "Member";
        Guest: "Guest";
    }>;
}, z.core.$strip>;
export declare const UserStatusSchema: z.ZodObject<{
    isActive: z.ZodBoolean;
}, z.core.$strip>;
export declare const UpdateTenantSettingsSchema: z.ZodObject<{
    name: z.ZodString;
    slug: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export declare const CreateProjectSchema: z.ZodObject<{
    key: z.ZodString;
    name: z.ZodString;
    description: z.ZodDefault<z.ZodOptional<z.ZodString>>;
}, z.core.$strip>;
export declare const UpdateProjectSchema: z.ZodObject<{
    name: z.ZodOptional<z.ZodString>;
    description: z.ZodOptional<z.ZodString>;
    status: z.ZodOptional<z.ZodEnum<{
        active: "active";
        archived: "archived";
    }>>;
    leadId: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export declare const AddProjectMemberSchema: z.ZodObject<{
    userId: z.ZodString;
}, z.core.$strip>;
export declare const CreateIssueSchema: z.ZodObject<{
    projectId: z.ZodString;
    title: z.ZodString;
    description: z.ZodDefault<z.ZodOptional<z.ZodString>>;
    type: z.ZodDefault<z.ZodEnum<{
        epic: "epic";
        story: "story";
        task: "task";
        bug: "bug";
        subtask: "subtask";
    }>>;
    taskCategory: z.ZodOptional<z.ZodString>;
    status: z.ZodDefault<z.ZodEnum<{
        backlog: "backlog";
        todo: "todo";
        in_progress: "in_progress";
        review: "review";
        done: "done";
    }>>;
    priority: z.ZodDefault<z.ZodEnum<{
        urgent: "urgent";
        high: "high";
        medium: "medium";
        low: "low";
    }>>;
    assigneeId: z.ZodOptional<z.ZodString>;
    estimatePoints: z.ZodOptional<z.ZodNumber>;
    progress: z.ZodOptional<z.ZodNumber>;
    startDate: z.ZodOptional<z.ZodString>;
    dueDate: z.ZodOptional<z.ZodString>;
    sprintId: z.ZodOptional<z.ZodString>;
    labels: z.ZodDefault<z.ZodArray<z.ZodString>>;
}, z.core.$strip>;
export declare const AssignTaskSchema: z.ZodObject<{
    idempotencyKey: z.ZodString;
    projectId: z.ZodString;
    title: z.ZodString;
    description: z.ZodDefault<z.ZodOptional<z.ZodString>>;
    type: z.ZodDefault<z.ZodOptional<z.ZodEnum<{
        Development: "Development";
        "Bug Fix": "Bug Fix";
        Research: "Research";
        Testing: "Testing";
        Documentation: "Documentation";
        Design: "Design";
        Maintenance: "Maintenance";
        Other: "Other";
    }>>>;
    priority: z.ZodDefault<z.ZodOptional<z.ZodEnum<{
        Low: "Low";
        Medium: "Medium";
        High: "High";
        Urgent: "Urgent";
    }>>>;
    status: z.ZodDefault<z.ZodOptional<z.ZodEnum<{
        backlog: "backlog";
        todo: "todo";
        in_progress: "in_progress";
        review: "review";
        done: "done";
    }>>>;
    assigneeId: z.ZodString;
    startDate: z.ZodOptional<z.ZodString>;
    dueDate: z.ZodOptional<z.ZodString>;
    estimatePoints: z.ZodOptional<z.ZodNumber>;
    labels: z.ZodDefault<z.ZodArray<z.ZodString>>;
    draftId: z.ZodOptional<z.ZodString>;
}, z.core.$strict>;
export declare const SaveTaskDraftSchema: z.ZodObject<{
    draftId: z.ZodOptional<z.ZodString>;
    projectId: z.ZodOptional<z.ZodString>;
    title: z.ZodDefault<z.ZodOptional<z.ZodString>>;
    description: z.ZodDefault<z.ZodOptional<z.ZodString>>;
    type: z.ZodDefault<z.ZodOptional<z.ZodString>>;
    priority: z.ZodDefault<z.ZodOptional<z.ZodString>>;
    status: z.ZodDefault<z.ZodOptional<z.ZodString>>;
    assigneeId: z.ZodDefault<z.ZodOptional<z.ZodString>>;
    startDate: z.ZodDefault<z.ZodOptional<z.ZodString>>;
    dueDate: z.ZodDefault<z.ZodOptional<z.ZodString>>;
    estimatePoints: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
    labels: z.ZodDefault<z.ZodOptional<z.ZodArray<z.ZodString>>>;
}, z.core.$strip>;
export declare const UpdateIssueSchema: z.ZodObject<{
    title: z.ZodOptional<z.ZodString>;
    description: z.ZodOptional<z.ZodString>;
    type: z.ZodOptional<z.ZodEnum<{
        epic: "epic";
        story: "story";
        task: "task";
        bug: "bug";
        subtask: "subtask";
    }>>;
    taskCategory: z.ZodOptional<z.ZodString>;
    status: z.ZodOptional<z.ZodEnum<{
        backlog: "backlog";
        todo: "todo";
        in_progress: "in_progress";
        review: "review";
        done: "done";
    }>>;
    priority: z.ZodOptional<z.ZodEnum<{
        urgent: "urgent";
        high: "high";
        medium: "medium";
        low: "low";
    }>>;
    assigneeId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    estimatePoints: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
    progress: z.ZodOptional<z.ZodNumber>;
    startDate: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    dueDate: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    sprintId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    labels: z.ZodOptional<z.ZodArray<z.ZodString>>;
    reason: z.ZodOptional<z.ZodString>;
    version: z.ZodOptional<z.ZodNumber>;
}, z.core.$strip>;
export declare const BulkUpdateIssuesSchema: z.ZodObject<{
    issueIds: z.ZodArray<z.ZodString>;
    status: z.ZodOptional<z.ZodEnum<{
        backlog: "backlog";
        todo: "todo";
        in_progress: "in_progress";
        review: "review";
        done: "done";
    }>>;
    priority: z.ZodOptional<z.ZodEnum<{
        urgent: "urgent";
        high: "high";
        medium: "medium";
        low: "low";
    }>>;
    sprintId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    assigneeId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
}, z.core.$strip>;
export declare const CreateSprintSchema: z.ZodObject<{
    projectId: z.ZodString;
    name: z.ZodString;
    goal: z.ZodOptional<z.ZodString>;
    startDate: z.ZodOptional<z.ZodString>;
    endDate: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export declare const UpdateSprintSchema: z.ZodObject<{
    name: z.ZodOptional<z.ZodString>;
    goal: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    startDate: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    endDate: z.ZodOptional<z.ZodNullable<z.ZodString>>;
}, z.core.$strip>;
export declare const LinkIssueSchema: z.ZodObject<{
    targetIssueId: z.ZodString;
    type: z.ZodEnum<{
        blocks: "blocks";
        is_blocked_by: "is_blocked_by";
        relates_to: "relates_to";
        duplicates: "duplicates";
    }>;
}, z.core.$strip>;
export declare const CreateChannelSchema: z.ZodObject<{
    name: z.ZodString;
    topic: z.ZodOptional<z.ZodString>;
    isPrivate: z.ZodDefault<z.ZodBoolean>;
    projectId: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export declare const MessageAttachmentSchema: z.ZodObject<{
    id: z.ZodOptional<z.ZodString>;
    type: z.ZodEnum<{
        file: "file";
        code: "code";
        voice: "voice";
        image: "image";
    }>;
    name: z.ZodString;
    url: z.ZodOptional<z.ZodString>;
    size: z.ZodOptional<z.ZodString>;
    mimeType: z.ZodOptional<z.ZodString>;
    codeLang: z.ZodOptional<z.ZodString>;
    codeSnippet: z.ZodOptional<z.ZodString>;
    audioDuration: z.ZodOptional<z.ZodNumber>;
}, z.core.$strip>;
export declare const SendMessageSchema: z.ZodObject<{
    content: z.ZodString;
    parentId: z.ZodOptional<z.ZodString>;
    attachments: z.ZodOptional<z.ZodArray<z.ZodObject<{
        id: z.ZodOptional<z.ZodString>;
        type: z.ZodEnum<{
            file: "file";
            code: "code";
            voice: "voice";
            image: "image";
        }>;
        name: z.ZodString;
        url: z.ZodOptional<z.ZodString>;
        size: z.ZodOptional<z.ZodString>;
        mimeType: z.ZodOptional<z.ZodString>;
        codeLang: z.ZodOptional<z.ZodString>;
        codeSnippet: z.ZodOptional<z.ZodString>;
        audioDuration: z.ZodOptional<z.ZodNumber>;
    }, z.core.$strip>>>;
    clientMessageId: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export declare const EditMessageSchema: z.ZodObject<{
    content: z.ZodString;
}, z.core.$strip>;
export declare const CreateMeetingSchema: z.ZodObject<{
    title: z.ZodString;
    channelId: z.ZodOptional<z.ZodString>;
    passcode: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export declare const UpdateMeetingStateSchema: z.ZodObject<{
    isMuted: z.ZodOptional<z.ZodBoolean>;
    isCameraOff: z.ZodOptional<z.ZodBoolean>;
    isHandRaised: z.ZodOptional<z.ZodBoolean>;
    isScreenSharing: z.ZodOptional<z.ZodBoolean>;
}, z.core.$strip>;
export declare const ConvertMessageToIssueSchema: z.ZodObject<{
    projectId: z.ZodString;
    title: z.ZodString;
    description: z.ZodString;
    type: z.ZodDefault<z.ZodEnum<{
        epic: "epic";
        story: "story";
        task: "task";
        bug: "bug";
        subtask: "subtask";
    }>>;
    priority: z.ZodDefault<z.ZodEnum<{
        urgent: "urgent";
        high: "high";
        medium: "medium";
        low: "low";
    }>>;
    assigneeId: z.ZodOptional<z.ZodString>;
    dueDate: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export declare const CreateSpaceSchema: z.ZodObject<{
    name: z.ZodString;
    icon: z.ZodDefault<z.ZodString>;
    description: z.ZodOptional<z.ZodString>;
    isPrivate: z.ZodDefault<z.ZodBoolean>;
}, z.core.$strip>;
export declare const CreateDocumentSchema: z.ZodObject<{
    spaceId: z.ZodString;
    parentId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    title: z.ZodString;
    icon: z.ZodDefault<z.ZodString>;
    isPrivate: z.ZodDefault<z.ZodBoolean>;
    linkedProjectId: z.ZodOptional<z.ZodString>;
    linkedIssueId: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export declare const UpdateDocumentSchema: z.ZodObject<{
    title: z.ZodOptional<z.ZodString>;
    icon: z.ZodOptional<z.ZodString>;
    parentId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    status: z.ZodOptional<z.ZodEnum<{
        archived: "archived";
        draft: "draft";
        in_review: "in_review";
        approved: "approved";
    }>>;
    blocks: z.ZodOptional<z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        type: z.ZodEnum<{
            code: "code";
            image: "image";
            paragraph: "paragraph";
            h1: "h1";
            h2: "h2";
            h3: "h3";
            checklist: "checklist";
            bullet: "bullet";
            callout: "callout";
            table: "table";
        }>;
        content: z.ZodString;
        checked: z.ZodOptional<z.ZodBoolean>;
        language: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>>>;
    isPrivate: z.ZodOptional<z.ZodBoolean>;
    linkedProjectId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    linkedIssueId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
}, z.core.$strip>;
export declare const NotificationPreferencesSchema: z.ZodObject<{
    taskAssigned: z.ZodOptional<z.ZodBoolean>;
    issueUpdated: z.ZodOptional<z.ZodBoolean>;
    mentions: z.ZodOptional<z.ZodBoolean>;
    securityAlerts: z.ZodOptional<z.ZodBoolean>;
    digestMode: z.ZodOptional<z.ZodEnum<{
        instant: "instant";
        daily: "daily";
        off: "off";
    }>>;
}, z.core.$strip>;
//# sourceMappingURL=schemas.d.ts.map