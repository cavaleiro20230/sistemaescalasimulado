export type DailySchedule = {
  seg: string;
  ter: string;
  qua: string;
  qui: string;
  sex: string;
  sab: string;
  dom: string;
  seg_comment?: string;
  ter_comment?: string;
  qua_comment?: string;
  qui_comment?: string;
  sex_comment?: string;
  sab_comment?: string;
  dom_comment?: string;
};

export type DayOfWeek = 'seg' | 'ter' | 'qua' | 'qui' | 'sex' | 'sab' | 'dom';
export type DayCommentKey = `${DayOfWeek}_comment`;


export interface Collaborator {
  id: number;
  name: string;
  schedule: DailySchedule;
  department: string;
}

export interface CollaboratorPeriodData {
  id: number;
  name: string;
  department: string;
  schedules: (DailySchedule & { week_start_date: string })[];
}

export interface User {
  id: number;
  username: string;
  name: string;
  email: string;
  role: string; // Kept for display purposes, will be derived from permissions
  department: string;
  managed_departments?: string[];
  permissions: string[];
  mustChangePassword?: boolean;
  saved_cc_emails?: string;
  isSuperAdmin?: boolean;
  is_super_admin?: boolean;
  is_blocked?: boolean;
}

export interface AppSettings {
  // Email settings
  hrEmail: string;
  smtpHost: string;
  smtpPort: number;
  smtpEncryption: 'none' | 'ssl' | 'starttls';
  smtpUser: string;
  smtpPass: string;
  smtpAuthType?: 'password' | 'app_password' | 'oauth2';
  smtpOAuthProvider?: 'google' | 'microsoft' | 'custom';
  smtpOAuthClientId?: string;
  smtpOAuthClientSecret?: string;
  smtpOAuthRefreshToken?: string;
  smtpOAuthAccessToken?: string;
  smtpOAuthTenantId?: string;

  // LDAP settings
  ldapHost: string;
  ldapPort: number;
  ldapUseSsl: boolean;
  ldapBindDn: string;
  ldapBindPass: string;
  ldapBaseDn: string;
  ldapSearchFilter: string;
  ldapAttrUsername: string;
  ldapAttrFullName: string;
  ldapAttrEmail: string;

  // Email Sync Settings
  syncEnabled: boolean;
  syncFrequency: 'daily' | 'weekly';
  
  // PDF Export Settings
  pdfExportMode: 'complete' | 'individual';

  // Backup Settings
  backup_mode: 'manual' | 'automatic';
  backup_type: 'complete' | 'incremental';
  backup_frequency: 'daily' | 'weekly' | null;
  backup_day_of_week: number | null; // 0 for Sunday, 1 for Monday, etc.
  backup_time: string | null; // HH:MM
  email_report_enabled: boolean;
  email_report_time: string | null; // HH:MM
  hr_monthly_report_enabled: boolean;
  hr_monthly_report_time: string | null; // HH:MM
  hr_monthly_report_day: number | null; // 1-31
  hr_report_period_type: 'same_month' | 'custom_days' | 'specific_dates';
  hr_report_period_start_day: number | null; // 1-31
  hr_report_period_end_day: number | null; // 1-31
  hr_report_period_start_date: string | null; // YYYY-MM-DD
  hr_report_period_end_date: string | null; // YYYY-MM-DD
  timezone: string;

  // Schedule Settings
  fixedFemarDay: DayOfWeek;
  activeWeekdays: string;
  warnOnMondayFridayHome: boolean;
  warnOnSingleMondayOrFridayHome: boolean;
  warnOnWorkInHoliday?: boolean;
  auto_fill_holidays?: boolean | number;
  holiday_default_uf?: string;
  holiday_default_city?: string;
  holiday_default_status?: string;
  holiday_api_provider?: 'auto' | 'apibrasil' | 'brasilapi' | 'local' | string;
  holiday_apibrasil_url?: string;
  holiday_apibrasil_token?: string;
  holiday_apibrasil_device_token?: string;
  holiday_apibrasil_include_local?: boolean | number;
  show_public_summary_counts?: boolean | number | string;

  // Identity & Branding
  system_name?: string | null;
  systemName?: string | null;
  institution_name?: string | null;
  institutionName?: string | null;

  // Login Customization
  login_logo_url: string | null;
  login_background_url: string | null;
  login_logo_size: number | null;
  intranet_url?: string | null;

  // TOTVS RM Integration
  totvs_enabled?: boolean;
  totvs_server_url?: string;
  totvs_user?: string;
  totvs_pass?: string;
  totvs_cod_coligada?: number;
  totvs_cod_filial?: number;
  totvs_dataserver_func?: string;
  totvs_dataserver_secao?: string;
  totvs_auto_sync?: boolean;
  totvs_sync_frequency?: 'daily' | 'weekly';
  totvs_last_sync?: string | null;
  totvs_alert_emails?: string;
  totvs_send_email_on_error?: boolean;
  totvs_permission_alerts_enabled?: boolean;
  totvs_sync_scope?: 'ONLY_REGISTERED' | 'FILTERED' | 'ALL';
  totvs_sync_exclude_keywords?: string;
  totvs_sync_allowed_departments?: string;
  totvs_sync_auto_create_collaborators?: boolean;

  // Manager Schedule Deadline & Reminders
  manager_schedule_deadline_enabled?: boolean;
  manager_schedule_deadline_type?: 'monthly' | 'weekly';
  manager_schedule_deadline_weekday?: string;
  manager_schedule_deadline_day?: number;
  manager_schedule_deadline_time?: string;
  manager_schedule_reminder_send_time?: string;
  manager_schedule_reminder_days_before?: string;
  manager_schedule_reminder_custom_message?: string;

  // System Recovery / Outage Email Notification
  system_recovery_email_enabled?: boolean | number;
  system_recovery_network_email_enabled?: boolean | number;
  system_recovery_min_downtime_minutes?: number;
  system_recovery_notify_admins?: boolean | number;
  system_recovery_notify_managers?: boolean | number;
  system_recovery_notify_hr?: boolean | number;
  system_recovery_additional_emails?: string;
  system_recovery_email_subject?: string;
  system_recovery_custom_message?: string;
  system_recovery_last_notified_at?: string;
  system_recovery_last_downtime_minutes?: number;

  // Email Contingency Queue (SMTP Instability / Outlook 365 Auto-Retry)
  email_queue_enabled?: boolean | number;
  email_queue_retry_interval_minutes?: number;
  email_queue_max_retries?: number;
  email_queue_last_smtp_status?: 'ONLINE' | 'UNSTABLE' | 'UNKNOWN' | string;
  email_queue_last_smtp_check?: string | null;
  email_queue_last_error?: string | null;

  // Automated Post-Shift HR Incomplete Schedule Alert
  hr_incomplete_alert_enabled?: boolean | number;
  hr_incomplete_alert_mode?: 'after_deadline' | 'daily_after_shift';
  hr_incomplete_alert_time?: string;
  hr_incomplete_alert_delay_minutes?: number;
  hr_incomplete_alert_cc_manager?: boolean | number;
  hr_incomplete_alert_skip_holidays?: boolean | number;
}

export interface EmailQueueItem {
  id: number;
  email_type: string;
  context_label: string | null;
  recipient_to: string;
  recipient_cc: string | null;
  subject: string;
  status: 'PENDING' | 'RETRYING' | 'SENT' | 'FAILED' | 'CANCELLED';
  attempts: number;
  max_attempts: number;
  last_error: string | null;
  next_retry_at: string | null;
  created_at: string;
  sent_at: string | null;
  has_attachments?: number | boolean;
}

export interface EmailQueueResponse {
  smtpStatus: 'ONLINE' | 'UNSTABLE' | 'UNKNOWN' | string;
  lastSmtpCheck: string | null;
  lastError: string | null;
  smtpHost: string;
  pendingCount: number;
  sentCount: number;
  failedCount: number;
  items: EmailQueueItem[];
}

export interface SystemRecoveryStatus {
  isOnline: boolean;
  powerAlertEnabled?: boolean;
  networkAlertEnabled?: boolean;
  uptimeSeconds: number;
  bootTimestamp: string | null;
  lastHeartbeat: string | null;
  lastDowntimeMinutes: number;
  lastNotificationSentAt: string | null;
  lastShutdownReason: string | null;
  serverStatus: string;
  networkStatus?: 'ONLINE' | 'OFFLINE' | 'DISABLED';
  networkLatencyMs?: number;
  networkTestedTarget?: string;
  lastNetworkDowntimeMinutes?: number;
  lastNetworkNotificationSentAt?: string | null;
  recipientsCount: {
    total: number;
    admins: number;
    managers: number;
    hr: boolean;
    additional: number;
  };
  sampleRecipients: string[];
  allRecipients: string[];
}

export interface ManagerReminderDeptStatus {
  id: number;
  name: string;
  manager_email: string;
  totalCollaborators: number;
  filledCollaborators: number;
  status: 'COMPLETED' | 'PENDING';
}

export interface ManagerReminderManagerInfo {
  userId?: number;
  name: string;
  email: string;
  role?: string;
  departments: string[];
  pendingDepartments?: string[];
  completedDepartments?: string[];
  hasPendingDept: boolean;
}

export interface ManagerRemindersSummary {
  enabled: boolean;
  deadlineType?: 'monthly' | 'weekly';
  deadlineWeekday?: string;
  deadlineWeekdayName?: string;
  deadlineDay: number;
  deadlineTime: string;
  reminderSendTime?: string;
  deadlineFormatted: string;
  deadlineDateIso: string;
  daysBefore: string;
  customMessage: string;
  referenceMonth: string;
  referenceMonthYear?: string;
  referencePeriodType?: string;
  totalDepartments: number;
  pendingDepartmentsCount: number;
  completedDepartmentsCount: number;
  departments: ManagerReminderDeptStatus[];
  managers: ManagerReminderManagerInfo[];
  totalManagersCount: number;
  pendingManagersCount: number;
  upcomingHolidays?: Holiday[];
  lastAlertSent: string | null;
  lastAlertDetails: string | null;
}

export type HolidayScope = 'NACIONAL' | 'ESTADUAL' | 'MUNICIPAL' | 'FACULTATIVO';

export interface Holiday {
  id: number;
  holiday_date: string; // YYYY-MM-DD
  name: string;
  scope: HolidayScope;
  state_uf?: string | null;
  city_name?: string | null;
  is_recurring: boolean | number;
  default_status: string;
  active: boolean | number;
}

export interface TotvsStatusInfo {
  totvs_enabled?: boolean;
  isOnline?: boolean;
  statusText?: 'Online' | 'Off-line' | 'Desativado';
  statusMessage?: string;
  alertMessage?: string | null;
  totvs_last_sync?: string | null;
}

export interface Permission {
  id: number;
  name: string;
  description: string;
  category: string;
}

export interface AuditLog {
  id: number;
  action_type: string;
  details: string;
  timestamp: string; // ISO date string from backend
  userName: string | null;
  userEmail: string | null;
}

export interface ScheduleStatusOption {
  id: number;
  name: string;
  backgroundColor: string;
  textColor: string;
  borderColor: string;
  abbreviation?: string;
  description?: string;
}

export type DepartmentDeadlineMode = 'inherit' | 'weekly' | 'monthly' | 'none';

export interface Department {
  id: number;
  name: string;
  manager_email: string;
  physical_capacity?: number | null;
  deadline_mode?: DepartmentDeadlineMode;
  deadline_weekday?: string | null;
  deadline_day?: number | null;
  deadline_time?: string | null;
  deadline_week_offset?: number | null;
  deadline_shift_on_holiday?: boolean | number;
}

export interface ScheduleVersion {
  id: number;
  published_by_user_id: number;
  published_at: string; // ISO date string
  week_start_date: string; // YYYY-MM-DD
  week_end_date: string; // YYYY-MM-DD
  department: string;
  notes?: string;
  publisherName: string | null;
  submitted_at?: string | null;
  revision_number?: number;
  supersedes_version_id?: number | null;
  deadline_at?: string | null;
  is_late_submission?: boolean | number | null;
  delay_minutes?: number | null;
}

export interface ScheduleVersionData {
  id: number;
  version_id: number;
  collaborator_id?: number | null;
  collaborator_name: string;
  collaborator_department: string;
  seg: string;
  ter: string;
  qua: string;
  qui: string;
  sex: string;
  sab: string;
  dom: string;
  seg_comment?: string;
  ter_comment?: string;
  qua_comment?: string;
  qui_comment?: string;
  sex_comment?: string;
  sab_comment?: string;
  dom_comment?: string;
}

export interface ExtractedCollaborator {
  name: string;
  department: string;
}

export interface ServerBackupFile {
  filename: string;
  size: string; // e.g., "12.3 KB"
  createdAt: string; // ISO date string
}

export interface CollaboratorVacation {
  id: number;
  collaborator_id: number;
  collaborator_name?: string;
  collaborator_department?: string;
  start_date: string; // YYYY-MM-DD
  end_date: string; // YYYY-MM-DD
  status_name: string;
  notes?: string | null;
  overwrite_existing: boolean | number;
  include_weekends: boolean | number;
  active: boolean | number;
  created_by_user_id?: number | null;
  created_by_name?: string | null;
  created_at?: string;
  updated_at?: string;
}

// --- Phase 1 BI Analytics Interfaces ---

export interface Phase1GovernanceInfo {
  postPublishEditsCount: number;
  republicationsCount: number;
}

export interface Phase1AnalyticsPayload {
  collaborators: CollaboratorPeriodData[];
  departments: Department[];
  holidays: Holiday[];
  vacations: CollaboratorVacation[];
  governance: Phase1GovernanceInfo;
}

export type StatusCategory =
  | 'presencial_femar'
  | 'presencial_other'
  | 'home'
  | 'holiday'
  | 'vacation'
  | 'leave'
  | 'unscheduled';

export type OccupancyModalityFilter = 'FEMAR' | 'PRESENCIAL_ALL' | 'HOME' | string;

export interface Phase1WeekdayOccupancy {
  dayKey: DayOfWeek;
  dayLabel: string;
  dayAbbr: string;
  occurrencesCount: number;
  collaboratorsCount: number;
  targetCount: number;
  presencialCount: number;
  homeCount: number;
  absenceHolidayCount: number;
  unscheduledCount: number;
  applicableSlots: number;
  avgTargetPerDay: number;
  avgApplicablePerDay: number;
  occupancyPct: number;
  peakDateIso: string | null;
  peakDateCount: number;
  isHolidayAllDates: boolean;
}

export interface Phase1DateOccupancy {
  dateIso: string;
  dayKey: DayOfWeek;
  dayLabel: string;
  isOfficialHoliday: boolean;
  holidayName: string | null;
  totalCollaborators: number;
  targetCount: number;
  presencialCount: number;
  homeCount: number;
  absenceHolidayCount: number;
  unscheduledCount: number;
  applicableSlots: number;
  occupancyPct: number;
}

export interface Phase1DepartmentOccupancy {
  department: string;
  collaboratorsCount: number;
  physicalCapacity: number | null;
  targetSlots: number;
  presencialSlots: number;
  homeSlots: number;
  absenceHolidaySlots: number;
  unscheduledSlots: number;
  applicableSlots: number;
  occupancyPct: number;
  avgDailyTarget: number;
  peakDailyTarget: number;
  capacityUtilizationAvgPct: number | null;
  capacityUtilizationPeakPct: number | null;
}

export interface OccupancyReportResult {
  startDate: string;
  endDate: string;
  totalBusinessDays: number;
  holidayBusinessDays: number;
  totalCollaborators: number;
  totalTargetSlots: number;
  totalApplicableSlots: number;
  totalUnscheduledSlots: number;
  totalAbsenceHolidaySlots: number;
  overallOccupancyPct: number;
  avgDailyTarget: number;
  peakDate: Phase1DateOccupancy | null;
  peakWeekday: Phase1WeekdayOccupancy | null;
  totalConfiguredCapacity: number | null;
  overallCapacityUtilizationAvgPct: number | null;
  overallCapacityUtilizationPeakPct: number | null;
  byWeekday: Phase1WeekdayOccupancy[];
  byDate: Phase1DateOccupancy[];
  byDepartment: Phase1DepartmentOccupancy[];
}

export type HomeDayBracket = 'ALL' | '0' | '1-2' | '3-5' | '6+';

export interface Phase1CollaboratorHybridStats {
  collaboratorId: number;
  name: string;
  department: string;
  presencialDays: number;
  homeDays: number;
  homeMonDays: number;
  homeFriDays: number;
  homeMonFriDays: number;
  homeMonFriConcentrationPct: number;
  applicableDays: number;
  homeSharePct: number;
  absenceHolidayDays: number;
  unscheduledDays: number;
  bracket: Exclude<HomeDayBracket, 'ALL'>;
}

export interface HybridBracketDistribution {
  bracket: Exclude<HomeDayBracket, 'ALL'>;
  label: string;
  collaboratorsCount: number;
  sharePct: number;
}

export interface HybridWeekdayHomeDistribution {
  dayKey: DayOfWeek;
  dayLabel: string;
  dayAbbr: string;
  homeCount: number;
  shareOfHomePct: number;
  isMonOrFri: boolean;
}

export interface HybridWorkloadReportResult {
  startDate: string;
  endDate: string;
  totalBusinessDays: number;
  totalCollaborators: number;
  filteredCollaboratorsCount: number;
  avgHomeDaysPerCollaborator: number;
  avgPresencialDaysPerCollaborator: number;
  totalHomeDays: number;
  totalPresencialDays: number;
  totalHomeMonFriDays: number;
  overallMonFriConcentrationPct: number;
  highMonFriConcentrationCount: number;
  collaborators: Phase1CollaboratorHybridStats[];
  bracketDistribution: HybridBracketDistribution[];
  weekdayHomeDistribution: HybridWeekdayHomeDistribution[];
}

// --- Phase 2 Governance & Operational Capacity BI Interfaces ---

export type Phase2SubmissionStatus = 'NO_PRAZO' | 'ATENCAO' | 'ATRASADO';

export interface Phase2AdherenceSubmission {
  versionId: number;
  weekStartDate: string;
  weekEndDate: string;
  department: string;
  managerName: string;
  managerEmail: string;
  publisherName: string;
  submittedAt: string | null;
  isLegacyTimestamp: boolean;
  effectiveDeadlineAt: string | null;
  deadlineShiftedReason: string | null;
  deadlineMode: string;
  isLate: boolean | null;
  delayMinutes: number | null;
  revisionNumber: number;
  postPublishChangesCount: number;
  statusIndicator: Phase2SubmissionStatus;
  notes: string;
}

export interface Phase2RetroactiveChange {
  id: string;
  weekStartDate: string;
  department: string;
  collaboratorId: number | null;
  collaboratorName: string;
  dayKey: string;
  fieldChanged: string;
  oldValue: string;
  newValue: string;
  changeReason: string;
  changedByUserId: number | null;
  changedByName: string;
  versionIdAtChange: number | null;
  changedAt: string;
}

export interface Phase2DepartmentDeadlineConfig {
  id: number;
  name: string;
  manager_email: string;
  deadline_mode: DepartmentDeadlineMode | string;
  deadline_weekday: string | null;
  deadline_day: number | null;
  deadline_time: string | null;
  deadline_week_offset: number;
  deadline_shift_on_holiday: boolean;
}

export interface Phase2ManagerSummaryRow {
  managerKey: string;
  managerName: string;
  managerEmail: string;
  departments: string[];
  totalSubmissions: number;
  onTimeCount: number;
  attentionCount: number;
  lateCount: number;
  onTimePct: number | null;
  avgDelayMinutes: number;
  postPublishChangesCount: number;
}

export type Phase2AbsenceTypeFilter = 'ALL' | 'VACATION' | 'HOLIDAY' | 'MEDICAL_LEAVE' | 'OTHER';

export interface Phase2DepartmentAbsenceImpact {
  department: string;
  monthKey: string | null;
  collaboratorsCount: number;
  businessDaysCount: number;
  grossCapacityDays: number;
  holidayDays: number;
  vacationDays: number;
  medicalLeaveDays: number;
  otherAbsenceDays: number;
  totalAbsenceDays: number;
  netOperationalCapacityDays: number;
  netOperationalCapacityPct: number;
  absenteeismLossPct: number;
  scheduledWorkDays: number;
  unscheduledDays: number;
  netCoveragePct: number;
}

export interface Phase2GovernancePayload {
  startDate: string;
  endDate: string;
  adherence: {
    submissions: Phase2AdherenceSubmission[];
    retroactiveChanges: Phase2RetroactiveChange[];
    legacyTimestampCount: number;
    departmentsConfig: Phase2DepartmentDeadlineConfig[];
  };
  absenceImpact: {
    businessDaysCount: number;
    byDepartment: Phase2DepartmentAbsenceImpact[];
    byDepartmentMonth: Phase2DepartmentAbsenceImpact[];
    holidaysCount: number;
    vacationsCount: number;
  };
}

// --- Incomplete Schedule Audit & AI Notification Interfaces ---

export interface PendingCollaboratorInfo {
  collaboratorId: number;
  name: string;
  department: string;
  missingDays: string[];
}

export interface DepartmentCompletenessAudit {
  department: string;
  managerName: string;
  managerEmail: string;
  isPublished: boolean;
  publishedAt: string | null;
  revisionNumber: number;
  effectiveDeadlineAt: string | null;
  deadlineShiftedReason: string | null;
  isDeadlineExpired: boolean;
  totalCollaborators: number;
  totalBusinessSlots: number;
  excusedSlots: number;
  applicableSlots: number;
  filledSlots: number;
  missingSlots: number;
  completionRatePct: number;
  isIncomplete: boolean;
  pendingCollaborators: PendingCollaboratorInfo[];
}

export interface IncompleteScheduleAuditPayload {
  weekStartDate: string;
  weekEndDate: string;
  generatedAt: string;
  departments: DepartmentCompletenessAudit[];
  summary: {
    totalDepartments: number;
    incompleteDepartmentsCount: number;
    unsubmittedCount: number;
    overallCompletionRatePct: number;
  };
}

export interface IncompleteScheduleAiNotificationResponse {
  success?: boolean;
  subject: string;
  summary: string;
  bodyMarkdown: string;
  bodyHtml: string;
  usedAi: boolean;
  model: string;
  audit: DepartmentCompletenessAudit;
  hrEmail: string;
  suggestedCc: string;
}

export interface HrIncompleteAlertStatus {
  enabled: boolean;
  mode: 'after_deadline' | 'daily_after_shift';
  alertTime: string;
  delayMinutes: number;
  ccManager: boolean;
  skipHolidays: boolean;
  hrEmail: string;
  activeWeekdays: string;
  timezone: string;
  lastSentAt: string | null;
  lastDetails: string | null;
}