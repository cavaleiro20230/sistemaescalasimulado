const cron = require('node-cron');
const db = require('../config/db');
const emailService = require('./emailService');
const auditService = require('./auditService');
const holidayService = require('./holidayService');

const WEEKDAY_INDEX_MAP = {
    dom: 0,
    seg: 1,
    ter: 2,
    qua: 3,
    qui: 4,
    sex: 5,
    sab: 6
};

const WEEKDAY_NAMES = {
    dom: 'Domingo',
    seg: 'Segunda-feira',
    ter: 'Terça-feira',
    qua: 'Quarta-feira',
    qui: 'Quinta-feira',
    sex: 'Sexta-feira',
    sab: 'Sábado'
};

// Helper to get next month info
function getNextMonthInfo(targetDate = new Date()) {
    const nextMonth = new Date(targetDate.getFullYear(), targetDate.getMonth() + 1, 1);
    const monthNames = [
        'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
        'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
    ];
    return {
        monthIndex: nextMonth.getMonth(),
        monthName: monthNames[nextMonth.getMonth()],
        year: nextMonth.getFullYear(),
        label: `Mês de ${monthNames[nextMonth.getMonth()]} / ${nextMonth.getFullYear()}`,
        firstDay: nextMonth.toISOString().split('T')[0]
    };
}

// Helper to get next week info
function getNextWeekInfo(targetDate = new Date()) {
    const d = new Date(targetDate);
    const currentDay = d.getDay(); // 0 = Sunday, 1 = Monday, ...
    // Days until next Monday
    const daysUntilNextMonday = currentDay === 0 ? 1 : 8 - currentDay;
    const nextMonday = new Date(d);
    nextMonday.setDate(d.getDate() + daysUntilNextMonday);
    nextMonday.setHours(0, 0, 0, 0);

    const nextFriday = new Date(nextMonday);
    nextFriday.setDate(nextMonday.getDate() + 4);

    const formatShort = (date) => {
        const day = String(date.getDate()).padStart(2, '0');
        const month = String(date.getMonth() + 1).padStart(2, '0');
        return `${day}/${month}/${date.getFullYear()}`;
    };

    const weekStartDateStr = nextMonday.toISOString().split('T')[0];

    return {
        mondayDate: nextMonday,
        weekStartDate: weekStartDateStr,
        label: `Semana de ${formatShort(nextMonday)} a ${formatShort(nextFriday)}`,
        formattedRange: `${formatShort(nextMonday)} a ${formatShort(nextFriday)}`
    };
}

// Calculate the deadline Date object for Monthly or Weekly mode
function calculateDeadlineDate({
    deadlineType = 'monthly',
    deadlineDay = 25,
    deadlineWeekday = 'sex',
    deadlineTime = '18:00',
    now = new Date()
}) {
    const [hours, minutes] = (deadlineTime || '18:00').split(':').map(Number);

    if (deadlineType === 'weekly') {
        const targetWeekdayIdx = WEEKDAY_INDEX_MAP[deadlineWeekday] ?? 5; // default Friday (5)
        const currentWeekday = now.getDay();
        
        let diffDays = targetWeekdayIdx - currentWeekday;
        // If the target weekday is already in the past this week, take the upcoming one
        if (diffDays < 0) {
            diffDays += 7;
        }

        const deadline = new Date(now);
        deadline.setDate(now.getDate() + diffDays);
        deadline.setHours(hours || 18, minutes || 0, 0, 0);
        return deadline;
    } else {
        // Monthly mode
        const day = Math.max(1, Math.min(31, parseInt(deadlineDay, 10) || 25));
        const currentYear = now.getFullYear();
        const currentMonth = now.getMonth();

        const daysInCurrentMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
        const validDay = Math.min(day, daysInCurrentMonth);

        const deadline = new Date(currentYear, currentMonth, validDay, hours || 18, minutes || 0, 0);
        return deadline;
    }
}

// Get summary for frontend & reminders
async function getManagerRemindersSummary() {
    // 1. Get settings
    const [settingsRows] = await db.query('SELECT * FROM app_settings LIMIT 1');
    const settings = settingsRows[0] || {};

    const deadlineType = settings.manager_schedule_deadline_type || 'monthly';
    const deadlineWeekday = settings.manager_schedule_deadline_weekday || 'sex';
    const deadlineDay = settings.manager_schedule_deadline_day || 25;
    const deadlineTime = settings.manager_schedule_deadline_time || '18:00';
    const reminderSendTime = settings.manager_schedule_reminder_send_time || '08:30';
    const deadlineEnabled = !!settings.manager_schedule_deadline_enabled;
    const daysBeforeStr = settings.manager_schedule_reminder_days_before || '3,1,0';
    const customMessage = settings.manager_schedule_reminder_custom_message || '';

    const nextMonth = getNextMonthInfo();
    const nextWeek = getNextWeekInfo();

    const isWeekly = deadlineType === 'weekly';
    const referencePeriodLabel = isWeekly ? nextWeek.label : nextMonth.label;

    // 2. Fetch all active departments (excluding SYSTEM)
    const [departments] = await db.query("SELECT * FROM departments WHERE name != 'SYSTEM' ORDER BY name");

    // 3. Fetch all active users with permissions and managed_departments
    const [users] = await db.query(`
        SELECT u.id, u.name, u.email, u.department, u.managed_departments, u.is_blocked,
               GROUP_CONCAT(p.name) as permissions
        FROM users u
        LEFT JOIN user_permissions up ON u.id = up.user_id
        LEFT JOIN permissions p ON up.permission_id = p.id
        WHERE u.is_blocked = 0
        GROUP BY u.id
    `);

    // 4. Check schedules for reference period
    // A collaborator's schedule for a week is ONLY considered completely filled if EVERY active weekday
    // (e.g. seg, ter, qua, qui, sex) has a valid status assigned (not '--', not null, and not empty).
    // If even a single day is left as '--' or unfilled, the collaborator's schedule is incomplete / pending.
    const activeWeekdaysStr = settings.activeWeekdays || 'seg,ter,qua,qui,sex';
    const validWeekdayColumns = ['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom'];
    const activeDays = activeWeekdaysStr
        .split(',')
        .map(d => d.trim().toLowerCase())
        .filter(d => validWeekdayColumns.includes(d));
    const effectiveActiveDays = activeDays.length > 0 ? activeDays : ['seg', 'ter', 'qua', 'qui', 'sex'];

    // SQL condition enforcing that EVERY active weekday in the week is filled with a valid status
    const filledCondition = effectiveActiveDays
        .map(d => `(s.${d} IS NOT NULL AND TRIM(s.${d}) != '' AND TRIM(s.${d}) != '--')`)
        .join(' AND ');

    let filledDeptMap = new Map();
    if (isWeekly) {
        // Query for the specific upcoming week: only count collaborators whose week is 100% complete
        const [schedulesNextWeek] = await db.query(`
            SELECT c.department, COUNT(DISTINCT s.collaborator_id) as filled_count
            FROM schedules s
            INNER JOIN collaborators c ON s.collaborator_id = c.id
            WHERE s.week_start_date = ?
              AND (${filledCondition})
            GROUP BY c.department
        `, [nextWeek.weekStartDate]);

        schedulesNextWeek.forEach(row => {
            filledDeptMap.set(row.department, row.filled_count);
        });
    } else {
        // Monthly: checks schedules for the upcoming month
        // In monthly mode, calculate all Mondays in the target month to ensure all weeks are completed
        const mondaysInNextMonth = [];
        const lastDayOfMonth = new Date(nextMonth.year, nextMonth.monthIndex + 1, 0).getDate();
        for (let day = 1; day <= lastDayOfMonth; day++) {
            const d = new Date(nextMonth.year, nextMonth.monthIndex, day);
            if (d.getDay() === 1) { // Monday
                const yyyy = d.getFullYear();
                const mm = String(d.getMonth() + 1).padStart(2, '0');
                const dd = String(d.getDate()).padStart(2, '0');
                mondaysInNextMonth.push(`${yyyy}-${mm}-${dd}`);
            }
        }

        if (mondaysInNextMonth.length > 0) {
            const placeholders = mondaysInNextMonth.map(() => '?').join(',');
            const [schedulesNextMonth] = await db.query(`
                SELECT c.department, s.collaborator_id, COUNT(DISTINCT s.week_start_date) as filled_weeks
                FROM schedules s
                INNER JOIN collaborators c ON s.collaborator_id = c.id
                WHERE s.week_start_date IN (${placeholders})
                  AND (${filledCondition})
                GROUP BY c.department, s.collaborator_id
                HAVING filled_weeks >= ?
            `, [...mondaysInNextMonth, mondaysInNextMonth.length]);

            schedulesNextMonth.forEach(row => {
                const current = filledDeptMap.get(row.department) || 0;
                filledDeptMap.set(row.department, current + 1);
            });
        } else {
            // Fallback: check LIKE target year-month
            const nextMonthYearMonth = `${nextMonth.year}-${String(nextMonth.monthIndex + 1).padStart(2, '0')}`;
            const [schedulesNextMonth] = await db.query(`
                SELECT c.department, COUNT(DISTINCT s.collaborator_id) as filled_count
                FROM schedules s
                INNER JOIN collaborators c ON s.collaborator_id = c.id
                WHERE s.week_start_date LIKE ?
                  AND (${filledCondition})
                GROUP BY c.department
            `, [`${nextMonthYearMonth}%`]);

            schedulesNextMonth.forEach(row => {
                filledDeptMap.set(row.department, row.filled_count);
            });
        }
    }

    // 5. Total active collaborators per department
    const [collaboratorsPerDept] = await db.query(`
        SELECT department, COUNT(*) as total_collabs
        FROM collaborators
        WHERE department != 'SYSTEM'
        GROUP BY department
    `);

    const totalCollabsMap = new Map();
    collaboratorsPerDept.forEach(row => {
        totalCollabsMap.set(row.department, row.total_collabs);
    });

    // 6. Department status list:
    // A department is ONLY 'COMPLETED' if all active collaborators in it have schedules created.
    // If totalCollaborators === 0, we treat it as completed (no pending action).
    // If filledCollaborators < totalCollaborators, it is strictly 'PENDING'.
    const departmentStatusList = departments.map(dept => {
        const total = totalCollabsMap.get(dept.name) || 0;
        const filled = filledDeptMap.get(dept.name) || 0;
        const isCompleted = total === 0 ? true : filled >= total;

        return {
            id: dept.id,
            name: dept.name,
            manager_email: dept.manager_email || '',
            totalCollaborators: total,
            filledCollaborators: filled,
            pendingCollaborators: Math.max(0, total - filled),
            status: isCompleted ? 'COMPLETED' : 'PENDING'
        };
    });

    // 7. Map all managers and users with permission to submit/send/edit schedules
    const managerMap = new Map();

    // 7.1 Include department managers defined in departments table
    departments.forEach(dept => {
        if (dept.manager_email && dept.manager_email.trim()) {
            const email = dept.manager_email.trim().toLowerCase();
            const deptStatusObj = departmentStatusList.find(d => d.name === dept.name);
            const isDeptPending = deptStatusObj?.status === 'PENDING';

            if (!managerMap.has(email)) {
                managerMap.set(email, {
                    name: `Gestor (${dept.name})`,
                    email: dept.manager_email.trim(),
                    role: 'Gestor Setorial',
                    departments: [dept.name],
                    pendingDepartments: isDeptPending ? [dept.name] : [],
                    completedDepartments: !isDeptPending ? [dept.name] : [],
                    hasPendingDept: isDeptPending
                });
            } else {
                const existing = managerMap.get(email);
                if (!existing.departments.includes(dept.name)) {
                    existing.departments.push(dept.name);
                }
                if (isDeptPending && !existing.pendingDepartments.includes(dept.name)) {
                    existing.pendingDepartments.push(dept.name);
                    existing.hasPendingDept = true;
                } else if (!isDeptPending && !existing.completedDepartments.includes(dept.name)) {
                    existing.completedDepartments.push(dept.name);
                }
            }
        }
    });

    // 7.2 Include all active users with permission to send, publish, edit, or request approval for schedules
    users.forEach(user => {
        if (!user.email || !user.email.trim()) return;
        const perms = user.permissions ? user.permissions.split(',') : [];
        
        const canPublish = perms.includes('schedule:publish');
        const canRequestApproval = perms.includes('schedule:request-approval');
        const canEditOwn = perms.includes('schedule:edit:own');
        const canEditAll = perms.includes('schedule:edit:all');
        const isSuperAdmin = Boolean(user.is_super_admin || perms.includes('users:manage'));

        const hasScheduleSendPermission = canPublish || 
                                          canRequestApproval || 
                                          canEditOwn || 
                                          canEditAll || 
                                          perms.includes('schedule:create') || 
                                          perms.includes('schedule:edit') || 
                                          perms.includes('schedule:manage:department') ||
                                          perms.includes('schedule:approve') ||
                                          isSuperAdmin;

        if (!hasScheduleSendPermission) return;

        let managed = [];
        if (user.managed_departments) {
            try {
                managed = typeof user.managed_departments === 'string' 
                    ? JSON.parse(user.managed_departments) 
                    : user.managed_departments;
            } catch (e) {
                managed = [];
            }
        }

        // Determine departments this user is responsible for
        let deptsForThisUser = Array.from(new Set([
            ...(Array.isArray(managed) ? managed : []),
            ...(user.department && user.department !== 'SYSTEM' ? [user.department] : [])
        ])).filter(dName => departmentStatusList.some(d => d.name === dName));

        // If user can edit all departments or is SuperAdmin and has no specific department assigned, include active departments
        if (deptsForThisUser.length === 0 && (canEditAll || isSuperAdmin)) {
            deptsForThisUser = departmentStatusList.map(d => d.name);
        }

        if (deptsForThisUser.length > 0) {
            const email = user.email.trim().toLowerCase();
            const pendingDeptsForUser = deptsForThisUser.filter(dName => 
                departmentStatusList.find(d => d.name === dName)?.status === 'PENDING'
            );
            const completedDeptsForUser = deptsForThisUser.filter(dName => 
                departmentStatusList.find(d => d.name === dName)?.status === 'COMPLETED'
            );
            const hasPending = pendingDeptsForUser.length > 0;

            // Determine friendly role badge
            let roleDescription = 'Responsável pelo Envio da Escala';
            if (isSuperAdmin) {
                roleDescription = 'Super Administrador / Gestor';
            } else if (canPublish) {
                roleDescription = 'Publicador de Escala (Envio Direto)';
            } else if (canRequestApproval) {
                roleDescription = 'Solicitante de Aprovação (Envio ao Gestor)';
            } else if (canEditOwn || canEditAll) {
                roleDescription = 'Editor de Escala Setorial';
            }

            if (!managerMap.has(email)) {
                managerMap.set(email, {
                    userId: user.id,
                    name: user.name,
                    email: user.email.trim(),
                    role: roleDescription,
                    departments: deptsForThisUser,
                    pendingDepartments: pendingDeptsForUser,
                    completedDepartments: completedDeptsForUser,
                    hasPendingDept: hasPending
                });
            } else {
                const existing = managerMap.get(email);
                existing.name = user.name || existing.name;
                existing.userId = user.id;
                existing.role = roleDescription || existing.role;
                deptsForThisUser.forEach(d => {
                    if (!existing.departments.includes(d)) existing.departments.push(d);
                });
                pendingDeptsForUser.forEach(d => {
                    if (!existing.pendingDepartments.includes(d)) existing.pendingDepartments.push(d);
                });
                completedDeptsForUser.forEach(d => {
                    if (!existing.completedDepartments.includes(d)) existing.completedDepartments.push(d);
                });
                existing.hasPendingDept = existing.pendingDepartments.length > 0;
            }
        }
    });

    const managersList = Array.from(managerMap.values());
    const pendingDepts = departmentStatusList.filter(d => d.status === 'PENDING');
    const completedDepts = departmentStatusList.filter(d => d.status === 'COMPLETED');

    const deadlineDate = calculateDeadlineDate({
        deadlineType,
        deadlineDay,
        deadlineWeekday,
        deadlineTime
    });

    const deadlineFormatted = `${String(deadlineDate.getDate()).padStart(2, '0')}/${String(deadlineDate.getMonth() + 1).padStart(2, '0')}/${deadlineDate.getFullYear()}`;
    const weekdayName = WEEKDAY_NAMES[deadlineWeekday] || 'Sexta-feira';

    // Last alert sent from audit log (with defensive fallback)
    let lastAlertSent = null;
    let lastAlertDetails = null;
    try {
        const [auditRows] = await db.query(`
            SELECT timestamp, details 
            FROM audit_logs 
            WHERE action_type = 'MANAGER_DEADLINE_REMINDER_SENT' 
            ORDER BY id DESC 
            LIMIT 1
        `);
        if (auditRows && auditRows.length > 0) {
            lastAlertSent = auditRows[0].timestamp;
            lastAlertDetails = auditRows[0].details;
        }
    } catch (auditErr) {
        // Fallback for legacy schemas with 'action' column if any
        try {
            const [fallbackRows] = await db.query(`
                SELECT timestamp, details 
                FROM audit_logs 
                WHERE action = 'MANAGER_DEADLINE_REMINDER_SENT' 
                ORDER BY id DESC 
                LIMIT 1
            `);
            if (fallbackRows && fallbackRows.length > 0) {
                lastAlertSent = fallbackRows[0].timestamp;
                lastAlertDetails = fallbackRows[0].details;
            }
        } catch (e) {
            console.warn('[ManagerReminderScheduler] Não foi possível consultar histórico de envio em audit_logs:', auditErr.message);
        }
    }

    // Fetch upcoming holidays in the reference period
    let upcomingHolidays = [];
    try {
        if (isWeekly) {
            const weekStart = nextWeek.weekStartDate;
            const dEnd = new Date(nextWeek.mondayDate.getTime());
            dEnd.setDate(dEnd.getDate() + 6);
            const weekEnd = dEnd.toISOString().split('T')[0];
            upcomingHolidays = await holidayService.getHolidaysInRange(weekStart, weekEnd, { activeOnly: true });
        } else {
            const firstDay = nextMonth.firstDay;
            const lastDayDate = new Date(nextMonth.year, nextMonth.monthIndex + 1, 0);
            const lastDay = `${lastDayDate.getFullYear()}-${String(lastDayDate.getMonth() + 1).padStart(2, '0')}-${String(lastDayDate.getDate()).padStart(2, '0')}`;
            upcomingHolidays = await holidayService.getHolidaysInRange(firstDay, lastDay, { activeOnly: true });
        }
    } catch (hErr) {
        // Non-blocking
    }

    return {
        enabled: deadlineEnabled,
        deadlineType: deadlineType, // 'monthly' | 'weekly'
        deadlineWeekday: deadlineWeekday, // 'seg' | 'ter' | 'qua' | 'qui' | 'sex' | 'sab' | 'dom'
        deadlineWeekdayName: weekdayName,
        deadlineDay: parseInt(deadlineDay, 10),
        deadlineTime: deadlineTime,
        reminderSendTime: reminderSendTime,
        deadlineFormatted: deadlineFormatted,
        deadlineDateIso: deadlineDate.toISOString(),
        daysBefore: daysBeforeStr,
        customMessage: customMessage,
        referenceMonth: referencePeriodLabel,
        referencePeriodType: deadlineType,
        totalDepartments: departmentStatusList.length,
        pendingDepartmentsCount: pendingDepts.length,
        completedDepartmentsCount: completedDepts.length,
        departments: departmentStatusList,
        managers: managersList,
        totalManagersCount: managersList.length,
        pendingManagersCount: managersList.filter(m => m.hasPendingDept).length,
        upcomingHolidays,
        lastAlertSent,
        lastAlertDetails
    };
}

// Send automated or manual reminder emails
// STRICT RULE: ONLY notifies managers with pending (unfilled) schedules!
async function sendManagerReminders({
    targetDeadlineDate,
    targetDeadlineTime,
    referenceMonth,
    customMessage,
    recipientType = 'PENDING_ONLY',
    selectedEmails = null,
    triggeredByUserId = null,
    isAutomated = false
}) {
    const [settingsRows] = await db.query('SELECT * FROM app_settings LIMIT 1');
    const settings = settingsRows[0] || {};

    if (!settings.smtpUser || !settings.smtpHost) {
        throw new Error('Configurações de SMTP não configuradas no painel do sistema.');
    }

    const summary = await getManagerRemindersSummary();

    const deadlineDate = targetDeadlineDate || summary.deadlineFormatted;
    const deadlineTime = targetDeadlineTime || summary.deadlineTime;
    const refPeriod = referenceMonth || summary.referenceMonth;
    const message = customMessage !== undefined ? customMessage : summary.customMessage;

    // Filter recipients:
    // If automated or recipientType === 'PENDING_ONLY', strictly keep ONLY managers with pending schedules
    let recipients = summary.managers;
    if (selectedEmails && Array.isArray(selectedEmails) && selectedEmails.length > 0) {
        const emailSet = new Set(selectedEmails.map(e => e.trim().toLowerCase()));
        recipients = recipients.filter(m => emailSet.has(m.email.trim().toLowerCase()));
    } else {
        // Default and automated: ONLY managers with pending departments
        recipients = recipients.filter(m => m.hasPendingDept);
    }

    // Double check: remove any recipient who has 0 pending departments if recipientType is PENDING_ONLY
    if (recipientType === 'PENDING_ONLY') {
        recipients = recipients.filter(m => m.pendingDepartments && m.pendingDepartments.length > 0);
    }

    if (recipients.length === 0) {
        return {
            success: true,
            sentCount: 0,
            message: 'Nenhum gestor com escala pendente encontrado. Todas as escalas já estão devidamente preenchidas!'
        };
    }

    let daysLeftText = '';
    try {
        const [d, m, y] = deadlineDate.split('/').map(Number);
        if (d && m && y) {
            const target = new Date(y, m - 1, d);
            const now = new Date();
            now.setHours(0, 0, 0, 0);
            target.setHours(0, 0, 0, 0);
            const diffDays = Math.ceil((target - now) / (1000 * 60 * 60 * 24));
            if (diffDays === 0) {
                daysLeftText = '⚠️ HOJE É O ÚLTIMO DIA DO PRAZO!';
            } else if (diffDays === 1) {
                daysLeftText = '⚠️ RESTA APENAS 1 DIA PARA O PRAZO!';
            } else if (diffDays > 1) {
                daysLeftText = `Restam ${diffDays} dias para o encerramento do prazo`;
            }
        }
    } catch (e) {
        // ignore
    }

    let sentCount = 0;
    const errors = [];

    for (const manager of recipients) {
        // Determine which department names to display in the email:
        // Prioritize pending departments so the manager knows exactly what is missing
        const deptsToReport = (manager.pendingDepartments && manager.pendingDepartments.length > 0)
            ? manager.pendingDepartments
            : manager.departments;

        try {
            await emailService.sendManagerScheduleDeadlineEmail({
                settings,
                managerEmail: manager.email,
                managerName: manager.name,
                deadlineDate,
                deadlineTime,
                departmentNames: deptsToReport,
                referenceMonth: refPeriod,
                customMessage: message,
                daysLeftText,
                isPendingAlert: true,
                upcomingHolidays: summary.upcomingHolidays || []
            });
            sentCount++;
        } catch (err) {
            console.error(`Erro ao enviar aviso para gestor ${manager.email}:`, err.message);
            errors.push({ email: manager.email, error: err.message });
        }
    }

    const logDetails = `Aviso de pendência de escala enviado para ${sentCount} responsável(is)/gestor(es) com permissão de envio e escalas em aberto. Prazo: ${deadlineDate} às ${deadlineTime}. Ref: ${refPeriod}.`;
    await auditService.logAction(
        triggeredByUserId || 1,
        'MANAGER_DEADLINE_REMINDER_SENT',
        logDetails
    );

    return {
        success: true,
        sentCount,
        totalRecipients: recipients.length,
        errors,
        message: `Lembrete de escala pendente enviado com sucesso para ${sentCount} responsável(is) com permissão de envio e pendências!`
    };
}

// Scheduled check function - runs every minute and checks against configured reminder send time
async function checkScheduleDeadlinesAndNotify() {
    try {
        const [settingsRows] = await db.query('SELECT * FROM app_settings LIMIT 1');
        const settings = settingsRows[0] || {};

        if (!settings.manager_schedule_deadline_enabled) {
            return;
        }

        const reminderSendTime = settings.manager_schedule_reminder_send_time || '08:30';
        const [targetHour, targetMinute] = reminderSendTime.split(':').map(Number);

        const now = new Date();
        const currentHour = now.getHours();
        const currentMinute = now.getMinutes();

        // Only trigger when the current hour and minute match the configured send time
        if (currentHour !== targetHour || currentMinute !== targetMinute) {
            return;
        }

        const deadlineType = settings.manager_schedule_deadline_type || 'monthly';
        const deadlineWeekday = settings.manager_schedule_deadline_weekday || 'sex';
        const deadlineDay = parseInt(settings.manager_schedule_deadline_day, 10) || 25;
        const daysBeforeList = (settings.manager_schedule_reminder_days_before || '3,1,0')
            .split(',')
            .map(s => parseInt(s.trim(), 10))
            .filter(n => !isNaN(n));

        const currentYear = now.getFullYear();
        const currentMonth = now.getMonth();
        const currentDay = now.getDate();

        let daysToDeadline = 0;

        if (deadlineType === 'weekly') {
            const targetWeekdayIdx = WEEKDAY_INDEX_MAP[deadlineWeekday] ?? 5;
            const currentWeekday = now.getDay();
            let diffDays = targetWeekdayIdx - currentWeekday;
            if (diffDays < 0) diffDays += 7;
            daysToDeadline = diffDays;
        } else {
            daysToDeadline = deadlineDay - currentDay;
        }

        if (!daysBeforeList.includes(daysToDeadline)) {
            return;
        }

        // Anti-duplicate check: only 1 execution per day
        const todayStart = new Date(currentYear, currentMonth, currentDay, 0, 0, 0);
        let alreadySentToday = false;
        try {
            const [recentLogs] = await db.query(`
                SELECT id FROM audit_logs
                WHERE action_type = 'MANAGER_DEADLINE_REMINDER_SENT'
                  AND timestamp >= ?
                LIMIT 1
            `, [todayStart]);
            alreadySentToday = recentLogs.length > 0;
        } catch (auditErr) {
            try {
                const [fallbackLogs] = await db.query(`
                    SELECT id FROM audit_logs
                    WHERE action = 'MANAGER_DEADLINE_REMINDER_SENT'
                      AND timestamp >= ?
                    LIMIT 1
                `, [todayStart]);
                alreadySentToday = fallbackLogs.length > 0;
            } catch (e) {
                console.warn('[ManagerReminderScheduler] Verificação anti-duplicidade em audit_logs falhou:', auditErr.message);
            }
        }

        if (alreadySentToday) {
            console.log('[ManagerReminderScheduler] Lembrete automático de prazo já enviado hoje. Ignorando.');
            return;
        }

        console.log(`[ManagerReminderScheduler] Disparando lembrete automático às ${reminderSendTime} aos responsáveis com escalas NÃO preenchidas (${daysToDeadline} dias para o prazo)...`);
        
        // STRICTLY sends ONLY to managers / authorized senders who have NOT filled out their schedules!
        await sendManagerReminders({
            isAutomated: true,
            recipientType: 'PENDING_ONLY'
        });
    } catch (error) {
        console.error('[ManagerReminderScheduler] Erro ao executar verificação de prazo dos gestores/responsáveis:', error.message);
    }
}

function init() {
    console.log('[ManagerReminderScheduler] Inicializando agendador inteligente de lembretes de prazos...');
    // Checks every minute to dynamically match the hour/minute configured by the SuperAdmin
    cron.schedule('* * * * *', () => {
        checkScheduleDeadlinesAndNotify();
    });
}

module.exports = {
    init,
    getManagerRemindersSummary,
    sendManagerReminders,
    checkScheduleDeadlinesAndNotify
};
