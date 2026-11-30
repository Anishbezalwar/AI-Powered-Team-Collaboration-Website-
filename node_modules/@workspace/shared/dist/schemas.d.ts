import { z } from 'zod';
export declare const SignUpSchema: z.ZodObject<{
    email: z.ZodString;
    password: z.ZodString;
    fullName: z.ZodString;
    tenantName: z.ZodOptional<z.ZodString>;
}, "strip", z.ZodTypeAny, {
    email: string;
    password: string;
    fullName: string;
    tenantName?: string | undefined;
}, {
    email: string;
    password: string;
    fullName: string;
    tenantName?: string | undefined;
}>;
export declare const LoginSchema: z.ZodObject<{
    email: z.ZodString;
    password: z.ZodString;
    totpCode: z.ZodOptional<z.ZodString>;
    recoveryCode: z.ZodOptional<z.ZodString>;
    rememberMe: z.ZodOptional<z.ZodBoolean>;
}, "strip", z.ZodTypeAny, {
    email: string;
    password: string;
    totpCode?: string | undefined;
    recoveryCode?: string | undefined;
    rememberMe?: boolean | undefined;
}, {
    email: string;
    password: string;
    totpCode?: string | undefined;
    recoveryCode?: string | undefined;
    rememberMe?: boolean | undefined;
}>;
export declare const MfaVerifySchema: z.ZodObject<{
    totpCode: z.ZodString;
}, "strip", z.ZodTypeAny, {
    totpCode: string;
}, {
    totpCode: string;
}>;
export declare const DisableMfaSchema: z.ZodObject<{
    password: z.ZodOptional<z.ZodString>;
    totpCode: z.ZodOptional<z.ZodString>;
}, "strip", z.ZodTypeAny, {
    password?: string | undefined;
    totpCode?: string | undefined;
}, {
    password?: string | undefined;
    totpCode?: string | undefined;
}>;
export declare const ChangePasswordSchema: z.ZodObject<{
    currentPassword: z.ZodString;
    newPassword: z.ZodString;
    revokeOtherSessions: z.ZodDefault<z.ZodOptional<z.ZodBoolean>>;
}, "strip", z.ZodTypeAny, {
    currentPassword: string;
    newPassword: string;
    revokeOtherSessions: boolean;
}, {
    currentPassword: string;
    newPassword: string;
    revokeOtherSessions?: boolean | undefined;
}>;
export declare const PasswordResetRequestSchema: z.ZodObject<{
    email: z.ZodString;
}, "strip", z.ZodTypeAny, {
    email: string;
}, {
    email: string;
}>;
export declare const PasswordResetConfirmSchema: z.ZodObject<{
    token: z.ZodString;
    newPassword: z.ZodString;
}, "strip", z.ZodTypeAny, {
    newPassword: string;
    token: string;
}, {
    newPassword: string;
    token: string;
}>;
export declare const InviteUserSchema: z.ZodObject<{
    email: z.ZodString;
    role: z.ZodEnum<["Admin", "Member", "Guest"]>;
}, "strip", z.ZodTypeAny, {
    email: string;
    role: "Admin" | "Member" | "Guest";
}, {
    email: string;
    role: "Admin" | "Member" | "Guest";
}>;
export declare const UserStatusSchema: z.ZodObject<{
    isActive: z.ZodBoolean;
}, "strip", z.ZodTypeAny, {
    isActive: boolean;
}, {
    isActive: boolean;
}>;
export declare const UpdateTenantSettingsSchema: z.ZodObject<{
    name: z.ZodString;
    slug: z.ZodOptional<z.ZodString>;
}, "strip", z.ZodTypeAny, {
    name: string;
    slug?: string | undefined;
}, {
    name: string;
    slug?: string | undefined;
}>;
export declare const CreateProjectSchema: z.ZodObject<{
    key: z.ZodString;
    name: z.ZodString;
    description: z.ZodDefault<z.ZodOptional<z.ZodString>>;
}, "strip", z.ZodTypeAny, {
    name: string;
    key: string;
    description: string;
}, {
    name: string;
    key: string;
    description?: string | undefined;
}>;
export declare const UpdateProjectSchema: z.ZodObject<{
    name: z.ZodOptional<z.ZodString>;
    description: z.ZodOptional<z.ZodString>;
    status: z.ZodOptional<z.ZodEnum<["active", "archived"]>>;
    leadId: z.ZodOptional<z.ZodString>;
}, "strip", z.ZodTypeAny, {
    status?: "active" | "archived" | undefined;
    name?: string | undefined;
    description?: string | undefined;
    leadId?: string | undefined;
}, {
    status?: "active" | "archived" | undefined;
    name?: string | undefined;
    description?: string | undefined;
    leadId?: string | undefined;
}>;
export declare const AddProjectMemberSchema: z.ZodObject<{
    userId: z.ZodString;
}, "strip", z.ZodTypeAny, {
    userId: string;
}, {
    userId: string;
}>;
export declare const CreateIssueSchema: z.ZodObject<{
    projectId: z.ZodString;
    title: z.ZodString;
    description: z.ZodDefault<z.ZodOptional<z.ZodString>>;
    type: z.ZodDefault<z.ZodEnum<["epic", "story", "task", "bug", "subtask"]>>;
    taskCategory: z.ZodOptional<z.ZodString>;
    status: z.ZodDefault<z.ZodEnum<["backlog", "todo", "in_progress", "review", "done"]>>;
    priority: z.ZodDefault<z.ZodEnum<["urgent", "high", "medium", "low"]>>;
    assigneeId: z.ZodOptional<z.ZodString>;
    estimatePoints: z.ZodOptional<z.ZodNumber>;
    progress: z.ZodOptional<z.ZodNumber>;
    startDate: z.ZodOptional<z.ZodString>;
    dueDate: z.ZodOptional<z.ZodString>;
    sprintId: z.ZodOptional<z.ZodString>;
    labels: z.ZodDefault<z.ZodArray<z.ZodString, "many">>;
}, "strip", z.ZodTypeAny, {
    type: "epic" | "story" | "task" | "bug" | "subtask";
    status: "backlog" | "todo" | "in_progress" | "review" | "done";
    description: string;
    projectId: string;
    title: string;
    priority: "urgent" | "high" | "medium" | "low";
    labels: string[];
    taskCategory?: string | undefined;
    assigneeId?: string | undefined;
    estimatePoints?: number | undefined;
    progress?: number | undefined;
    startDate?: string | undefined;
    dueDate?: string | undefined;
    sprintId?: string | undefined;
}, {
    projectId: string;
    title: string;
    type?: "epic" | "story" | "task" | "bug" | "subtask" | undefined;
    status?: "backlog" | "todo" | "in_progress" | "review" | "done" | undefined;
    description?: string | undefined;
    taskCategory?: string | undefined;
    priority?: "urgent" | "high" | "medium" | "low" | undefined;
    assigneeId?: string | undefined;
    estimatePoints?: number | undefined;
    progress?: number | undefined;
    startDate?: string | undefined;
    dueDate?: string | undefined;
    sprintId?: string | undefined;
    labels?: string[] | undefined;
}>;
export declare const AssignTaskSchema: z.ZodObject<{
    idempotencyKey: z.ZodString;
    projectId: z.ZodString;
    title: z.ZodString;
    description: z.ZodDefault<z.ZodOptional<z.ZodString>>;
    type: z.ZodDefault<z.ZodOptional<z.ZodEnum<["Development", "Bug Fix", "Research", "Testing", "Documentation", "Design", "Maintenance", "Other"]>>>;
    priority: z.ZodDefault<z.ZodOptional<z.ZodEnum<["Low", "Medium", "High", "Urgent"]>>>;
    status: z.ZodDefault<z.ZodOptional<z.ZodEnum<["backlog", "todo", "in_progress", "review", "done"]>>>;
    assigneeId: z.ZodString;
    startDate: z.ZodOptional<z.ZodString>;
    dueDate: z.ZodOptional<z.ZodString>;
    estimatePoints: z.ZodOptional<z.ZodNumber>;
    labels: z.ZodDefault<z.ZodArray<z.ZodString, "many">>;
    draftId: z.ZodOptional<z.ZodString>;
}, "strict", z.ZodTypeAny, {
    type: "Development" | "Bug Fix" | "Research" | "Testing" | "Documentation" | "Design" | "Maintenance" | "Other";
    status: "backlog" | "todo" | "in_progress" | "review" | "done";
    description: string;
    projectId: string;
    title: string;
    priority: "Low" | "Medium" | "High" | "Urgent";
    assigneeId: string;
    labels: string[];
    idempotencyKey: string;
    estimatePoints?: number | undefined;
    startDate?: string | undefined;
    dueDate?: string | undefined;
    draftId?: string | undefined;
}, {
    projectId: string;
    title: string;
    assigneeId: string;
    idempotencyKey: string;
    type?: "Development" | "Bug Fix" | "Research" | "Testing" | "Documentation" | "Design" | "Maintenance" | "Other" | undefined;
    status?: "backlog" | "todo" | "in_progress" | "review" | "done" | undefined;
    description?: string | undefined;
    priority?: "Low" | "Medium" | "High" | "Urgent" | undefined;
    estimatePoints?: number | undefined;
    startDate?: string | undefined;
    dueDate?: string | undefined;
    labels?: string[] | undefined;
    draftId?: string | undefined;
}>;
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
    labels: z.ZodDefault<z.ZodOptional<z.ZodArray<z.ZodString, "many">>>;
}, "strip", z.ZodTypeAny, {
    type: string;
    status: string;
    description: string;
    title: string;
    priority: string;
    assigneeId: string;
    startDate: string;
    dueDate: string;
    labels: string[];
    projectId?: string | undefined;
    estimatePoints?: number | null | undefined;
    draftId?: string | undefined;
}, {
    type?: string | undefined;
    status?: string | undefined;
    description?: string | undefined;
    projectId?: string | undefined;
    title?: string | undefined;
    priority?: string | undefined;
    assigneeId?: string | undefined;
    estimatePoints?: number | null | undefined;
    startDate?: string | undefined;
    dueDate?: string | undefined;
    labels?: string[] | undefined;
    draftId?: string | undefined;
}>;
export declare const UpdateIssueSchema: z.ZodObject<{
    title: z.ZodOptional<z.ZodString>;
    description: z.ZodOptional<z.ZodString>;
    type: z.ZodOptional<z.ZodEnum<["epic", "story", "task", "bug", "subtask"]>>;
    taskCategory: z.ZodOptional<z.ZodString>;
    status: z.ZodOptional<z.ZodEnum<["backlog", "todo", "in_progress", "review", "done"]>>;
    priority: z.ZodOptional<z.ZodEnum<["urgent", "high", "medium", "low"]>>;
    assigneeId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    estimatePoints: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
    progress: z.ZodOptional<z.ZodNumber>;
    startDate: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    dueDate: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    sprintId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    labels: z.ZodOptional<z.ZodArray<z.ZodString, "many">>;
    reason: z.ZodOptional<z.ZodString>;
    version: z.ZodOptional<z.ZodNumber>;
}, "strip", z.ZodTypeAny, {
    type?: "epic" | "story" | "task" | "bug" | "subtask" | undefined;
    status?: "backlog" | "todo" | "in_progress" | "review" | "done" | undefined;
    description?: string | undefined;
    title?: string | undefined;
    taskCategory?: string | undefined;
    priority?: "urgent" | "high" | "medium" | "low" | undefined;
    assigneeId?: string | null | undefined;
    estimatePoints?: number | null | undefined;
    progress?: number | undefined;
    startDate?: string | null | undefined;
    dueDate?: string | null | undefined;
    sprintId?: string | null | undefined;
    labels?: string[] | undefined;
    reason?: string | undefined;
    version?: number | undefined;
}, {
    type?: "epic" | "story" | "task" | "bug" | "subtask" | undefined;
    status?: "backlog" | "todo" | "in_progress" | "review" | "done" | undefined;
    description?: string | undefined;
    title?: string | undefined;
    taskCategory?: string | undefined;
    priority?: "urgent" | "high" | "medium" | "low" | undefined;
    assigneeId?: string | null | undefined;
    estimatePoints?: number | null | undefined;
    progress?: number | undefined;
    startDate?: string | null | undefined;
    dueDate?: string | null | undefined;
    sprintId?: string | null | undefined;
    labels?: string[] | undefined;
    reason?: string | undefined;
    version?: number | undefined;
}>;
export declare const BulkUpdateIssuesSchema: z.ZodObject<{
    issueIds: z.ZodArray<z.ZodString, "many">;
    status: z.ZodOptional<z.ZodEnum<["backlog", "todo", "in_progress", "review", "done"]>>;
    priority: z.ZodOptional<z.ZodEnum<["urgent", "high", "medium", "low"]>>;
    sprintId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    assigneeId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
}, "strip", z.ZodTypeAny, {
    issueIds: string[];
    status?: "backlog" | "todo" | "in_progress" | "review" | "done" | undefined;
    priority?: "urgent" | "high" | "medium" | "low" | undefined;
    assigneeId?: string | null | undefined;
    sprintId?: string | null | undefined;
}, {
    issueIds: string[];
    status?: "backlog" | "todo" | "in_progress" | "review" | "done" | undefined;
    priority?: "urgent" | "high" | "medium" | "low" | undefined;
    assigneeId?: string | null | undefined;
    sprintId?: string | null | undefined;
}>;
export declare const CreateSprintSchema: z.ZodObject<{
    projectId: z.ZodString;
    name: z.ZodString;
    goal: z.ZodOptional<z.ZodString>;
    startDate: z.ZodOptional<z.ZodString>;
    endDate: z.ZodOptional<z.ZodString>;
}, "strip", z.ZodTypeAny, {
    name: string;
    projectId: string;
    startDate?: string | undefined;
    goal?: string | undefined;
    endDate?: string | undefined;
}, {
    name: string;
    projectId: string;
    startDate?: string | undefined;
    goal?: string | undefined;
    endDate?: string | undefined;
}>;
export declare const UpdateSprintSchema: z.ZodObject<{
    name: z.ZodOptional<z.ZodString>;
    goal: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    startDate: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    endDate: z.ZodOptional<z.ZodNullable<z.ZodString>>;
}, "strip", z.ZodTypeAny, {
    name?: string | undefined;
    startDate?: string | null | undefined;
    goal?: string | null | undefined;
    endDate?: string | null | undefined;
}, {
    name?: string | undefined;
    startDate?: string | null | undefined;
    goal?: string | null | undefined;
    endDate?: string | null | undefined;
}>;
export declare const LinkIssueSchema: z.ZodObject<{
    targetIssueId: z.ZodString;
    type: z.ZodEnum<["blocks", "is_blocked_by", "relates_to", "duplicates"]>;
}, "strip", z.ZodTypeAny, {
    type: "blocks" | "is_blocked_by" | "relates_to" | "duplicates";
    targetIssueId: string;
}, {
    type: "blocks" | "is_blocked_by" | "relates_to" | "duplicates";
    targetIssueId: string;
}>;
export declare const CreateChannelSchema: z.ZodObject<{
    name: z.ZodString;
    topic: z.ZodOptional<z.ZodString>;
    isPrivate: z.ZodDefault<z.ZodBoolean>;
    projectId: z.ZodOptional<z.ZodString>;
}, "strip", z.ZodTypeAny, {
    name: string;
    isPrivate: boolean;
    projectId?: string | undefined;
    topic?: string | undefined;
}, {
    name: string;
    projectId?: string | undefined;
    topic?: string | undefined;
    isPrivate?: boolean | undefined;
}>;
export declare const MessageAttachmentSchema: z.ZodObject<{
    id: z.ZodOptional<z.ZodString>;
    type: z.ZodEnum<["file", "code", "voice", "image"]>;
    name: z.ZodString;
    url: z.ZodOptional<z.ZodString>;
    size: z.ZodOptional<z.ZodString>;
    mimeType: z.ZodOptional<z.ZodString>;
    codeLang: z.ZodOptional<z.ZodString>;
    codeSnippet: z.ZodOptional<z.ZodString>;
    audioDuration: z.ZodOptional<z.ZodNumber>;
}, "strip", z.ZodTypeAny, {
    type: "file" | "code" | "voice" | "image";
    name: string;
    id?: string | undefined;
    url?: string | undefined;
    size?: string | undefined;
    mimeType?: string | undefined;
    codeLang?: string | undefined;
    codeSnippet?: string | undefined;
    audioDuration?: number | undefined;
}, {
    type: "file" | "code" | "voice" | "image";
    name: string;
    id?: string | undefined;
    url?: string | undefined;
    size?: string | undefined;
    mimeType?: string | undefined;
    codeLang?: string | undefined;
    codeSnippet?: string | undefined;
    audioDuration?: number | undefined;
}>;
export declare const SendMessageSchema: z.ZodObject<{
    content: z.ZodString;
    parentId: z.ZodOptional<z.ZodString>;
    attachments: z.ZodOptional<z.ZodArray<z.ZodObject<{
        id: z.ZodOptional<z.ZodString>;
        type: z.ZodEnum<["file", "code", "voice", "image"]>;
        name: z.ZodString;
        url: z.ZodOptional<z.ZodString>;
        size: z.ZodOptional<z.ZodString>;
        mimeType: z.ZodOptional<z.ZodString>;
        codeLang: z.ZodOptional<z.ZodString>;
        codeSnippet: z.ZodOptional<z.ZodString>;
        audioDuration: z.ZodOptional<z.ZodNumber>;
    }, "strip", z.ZodTypeAny, {
        type: "file" | "code" | "voice" | "image";
        name: string;
        id?: string | undefined;
        url?: string | undefined;
        size?: string | undefined;
        mimeType?: string | undefined;
        codeLang?: string | undefined;
        codeSnippet?: string | undefined;
        audioDuration?: number | undefined;
    }, {
        type: "file" | "code" | "voice" | "image";
        name: string;
        id?: string | undefined;
        url?: string | undefined;
        size?: string | undefined;
        mimeType?: string | undefined;
        codeLang?: string | undefined;
        codeSnippet?: string | undefined;
        audioDuration?: number | undefined;
    }>, "many">>;
    clientMessageId: z.ZodOptional<z.ZodString>;
}, "strip", z.ZodTypeAny, {
    content: string;
    parentId?: string | undefined;
    attachments?: {
        type: "file" | "code" | "voice" | "image";
        name: string;
        id?: string | undefined;
        url?: string | undefined;
        size?: string | undefined;
        mimeType?: string | undefined;
        codeLang?: string | undefined;
        codeSnippet?: string | undefined;
        audioDuration?: number | undefined;
    }[] | undefined;
    clientMessageId?: string | undefined;
}, {
    content: string;
    parentId?: string | undefined;
    attachments?: {
        type: "file" | "code" | "voice" | "image";
        name: string;
        id?: string | undefined;
        url?: string | undefined;
        size?: string | undefined;
        mimeType?: string | undefined;
        codeLang?: string | undefined;
        codeSnippet?: string | undefined;
        audioDuration?: number | undefined;
    }[] | undefined;
    clientMessageId?: string | undefined;
}>;
export declare const EditMessageSchema: z.ZodObject<{
    content: z.ZodString;
}, "strip", z.ZodTypeAny, {
    content: string;
}, {
    content: string;
}>;
export declare const CreateMeetingSchema: z.ZodObject<{
    title: z.ZodString;
    channelId: z.ZodOptional<z.ZodString>;
    passcode: z.ZodOptional<z.ZodString>;
}, "strip", z.ZodTypeAny, {
    title: string;
    channelId?: string | undefined;
    passcode?: string | undefined;
}, {
    title: string;
    channelId?: string | undefined;
    passcode?: string | undefined;
}>;
export declare const UpdateMeetingStateSchema: z.ZodObject<{
    isMuted: z.ZodOptional<z.ZodBoolean>;
    isCameraOff: z.ZodOptional<z.ZodBoolean>;
    isHandRaised: z.ZodOptional<z.ZodBoolean>;
    isScreenSharing: z.ZodOptional<z.ZodBoolean>;
}, "strip", z.ZodTypeAny, {
    isMuted?: boolean | undefined;
    isCameraOff?: boolean | undefined;
    isHandRaised?: boolean | undefined;
    isScreenSharing?: boolean | undefined;
}, {
    isMuted?: boolean | undefined;
    isCameraOff?: boolean | undefined;
    isHandRaised?: boolean | undefined;
    isScreenSharing?: boolean | undefined;
}>;
export declare const ConvertMessageToIssueSchema: z.ZodObject<{
    projectId: z.ZodString;
    title: z.ZodString;
    description: z.ZodString;
    type: z.ZodDefault<z.ZodEnum<["epic", "story", "task", "bug", "subtask"]>>;
    priority: z.ZodDefault<z.ZodEnum<["urgent", "high", "medium", "low"]>>;
    assigneeId: z.ZodOptional<z.ZodString>;
    dueDate: z.ZodOptional<z.ZodString>;
}, "strip", z.ZodTypeAny, {
    type: "epic" | "story" | "task" | "bug" | "subtask";
    description: string;
    projectId: string;
    title: string;
    priority: "urgent" | "high" | "medium" | "low";
    assigneeId?: string | undefined;
    dueDate?: string | undefined;
}, {
    description: string;
    projectId: string;
    title: string;
    type?: "epic" | "story" | "task" | "bug" | "subtask" | undefined;
    priority?: "urgent" | "high" | "medium" | "low" | undefined;
    assigneeId?: string | undefined;
    dueDate?: string | undefined;
}>;
export declare const CreateSpaceSchema: z.ZodObject<{
    name: z.ZodString;
    icon: z.ZodDefault<z.ZodString>;
    description: z.ZodOptional<z.ZodString>;
    isPrivate: z.ZodDefault<z.ZodBoolean>;
}, "strip", z.ZodTypeAny, {
    name: string;
    isPrivate: boolean;
    icon: string;
    description?: string | undefined;
}, {
    name: string;
    description?: string | undefined;
    isPrivate?: boolean | undefined;
    icon?: string | undefined;
}>;
export declare const CreateDocumentSchema: z.ZodObject<{
    spaceId: z.ZodString;
    parentId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    title: z.ZodString;
    icon: z.ZodDefault<z.ZodString>;
    isPrivate: z.ZodDefault<z.ZodBoolean>;
    linkedProjectId: z.ZodOptional<z.ZodString>;
    linkedIssueId: z.ZodOptional<z.ZodString>;
}, "strip", z.ZodTypeAny, {
    title: string;
    isPrivate: boolean;
    icon: string;
    spaceId: string;
    parentId?: string | null | undefined;
    linkedProjectId?: string | undefined;
    linkedIssueId?: string | undefined;
}, {
    title: string;
    spaceId: string;
    isPrivate?: boolean | undefined;
    parentId?: string | null | undefined;
    icon?: string | undefined;
    linkedProjectId?: string | undefined;
    linkedIssueId?: string | undefined;
}>;
export declare const UpdateDocumentSchema: z.ZodObject<{
    title: z.ZodOptional<z.ZodString>;
    icon: z.ZodOptional<z.ZodString>;
    parentId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    status: z.ZodOptional<z.ZodEnum<["draft", "in_review", "approved", "archived"]>>;
    blocks: z.ZodOptional<z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        type: z.ZodEnum<["paragraph", "h1", "h2", "h3", "checklist", "bullet", "code", "callout", "table", "image"]>;
        content: z.ZodString;
        checked: z.ZodOptional<z.ZodBoolean>;
        language: z.ZodOptional<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        type: "code" | "image" | "paragraph" | "h1" | "h2" | "h3" | "checklist" | "bullet" | "callout" | "table";
        id: string;
        content: string;
        checked?: boolean | undefined;
        language?: string | undefined;
    }, {
        type: "code" | "image" | "paragraph" | "h1" | "h2" | "h3" | "checklist" | "bullet" | "callout" | "table";
        id: string;
        content: string;
        checked?: boolean | undefined;
        language?: string | undefined;
    }>, "many">>;
    isPrivate: z.ZodOptional<z.ZodBoolean>;
    linkedProjectId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    linkedIssueId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
}, "strip", z.ZodTypeAny, {
    blocks?: {
        type: "code" | "image" | "paragraph" | "h1" | "h2" | "h3" | "checklist" | "bullet" | "callout" | "table";
        id: string;
        content: string;
        checked?: boolean | undefined;
        language?: string | undefined;
    }[] | undefined;
    status?: "archived" | "draft" | "in_review" | "approved" | undefined;
    title?: string | undefined;
    isPrivate?: boolean | undefined;
    parentId?: string | null | undefined;
    icon?: string | undefined;
    linkedProjectId?: string | null | undefined;
    linkedIssueId?: string | null | undefined;
}, {
    blocks?: {
        type: "code" | "image" | "paragraph" | "h1" | "h2" | "h3" | "checklist" | "bullet" | "callout" | "table";
        id: string;
        content: string;
        checked?: boolean | undefined;
        language?: string | undefined;
    }[] | undefined;
    status?: "archived" | "draft" | "in_review" | "approved" | undefined;
    title?: string | undefined;
    isPrivate?: boolean | undefined;
    parentId?: string | null | undefined;
    icon?: string | undefined;
    linkedProjectId?: string | null | undefined;
    linkedIssueId?: string | null | undefined;
}>;
export declare const NotificationPreferencesSchema: z.ZodObject<{
    taskAssigned: z.ZodOptional<z.ZodBoolean>;
    issueUpdated: z.ZodOptional<z.ZodBoolean>;
    mentions: z.ZodOptional<z.ZodBoolean>;
    securityAlerts: z.ZodOptional<z.ZodBoolean>;
    digestMode: z.ZodOptional<z.ZodEnum<["instant", "daily", "off"]>>;
}, "strip", z.ZodTypeAny, {
    taskAssigned?: boolean | undefined;
    issueUpdated?: boolean | undefined;
    mentions?: boolean | undefined;
    securityAlerts?: boolean | undefined;
    digestMode?: "instant" | "daily" | "off" | undefined;
}, {
    taskAssigned?: boolean | undefined;
    issueUpdated?: boolean | undefined;
    mentions?: boolean | undefined;
    securityAlerts?: boolean | undefined;
    digestMode?: "instant" | "daily" | "off" | undefined;
}>;
//# sourceMappingURL=schemas.d.ts.map