const cron = require('node-cron');
const db = require('../config/db');
const holidayService = require('./holidayService');
const governanceAnalyticsService = require('./governanceAnalyticsService');

const JS_DAY_TO_KEY = { 0: 'dom', 1: 'seg', 2: 'ter', 3: 'qua', 4: 'qui', 5: 'sex', 6: 'sab' };

let isJobRunning = false;

function getNowInTimezone(timezone = 'America/Sao_Paulo') {
    const now = new Date();
    const formatter = new Intl.DateTimeFormat('en-US', {
        timeZone: timezone,
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
        hour: 'numeric',
        minute: 'numeric',
        second: 'numeric',
        hour12: false,
        hourCycle: 'h23'
    });

    const parts = formatter.formatToParts(now);
    const dp = {};
    parts.forEach(p => {
        dp[p.type] = p.value;
    });

    const year = parseInt(dp.year, 10);
    const month = parseInt(dp.month, 10);
    const day = parseInt(dp.day, 10);
    const hour = parseInt(dp.hour, 10) % 24;
    const minute = parseInt(dp.minute, 10);
    const second = parseInt(dp.second, 10);

    const isoDate = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const localDateObj = new Date(year, month - 1, day, hour, minute, second, 0);
    const weekdayIdx = localDateObj.getDay();
    const weekdayKey = JS_DAY_TO_KEY[weekdayIdx] || 'seg';

    return {
        year,
        month,
        day,
        hour,
        minute,
        second,
        isoDate,
        weekdayKey,
        localDateObj,
        minutesOfDay: (hour * 60) + minute
    };
}

function addDaysToIso(isoDate, days) {
    const [y, m, d] = isoDate.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    dt.setDate(dt.getDate() + days);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function getMondayOfIso(isoDate) {
    const [y, m, d] = isoDate.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    const day = dt.getDay();
    const diff = day === 0 ? -6 : 1 - day;
    dt.setDate(dt.getDate() + diff);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function parseLocalDateTimeMs(dateTimeStr) {
    if (!dateTimeStr) return null;
    const match = String(dateTimeStr).trim().match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/);
    if (match) {
        return new Date(
            parseInt(match[1], 10),
            parseInt(match[2], 10) - 1,
            parseInt(match[3], 10),
            parseInt(match[4], 10),
            parseInt(match[5], 10),
            parseInt(match[6] || '0', 10),
            0
        ).getTime();
    }
    const parsed = new Date(dateTimeStr);
    return Number.isNaN(parsed.getTime()) ? null : parsed.getTime();
}

function parseTimeToMinutes(timeStr, fallback = '18:05') {
    const clean = String(timeStr || fallback).trim();
    const parts = clean.split(':').map(Number);
    const h = Number.isFinite(parts[0]) ? Math.max(0, Math.min(23, parts[0])) : 18;
    const m = Number.isFinite(parts[1]) ? Math.max(0, Math.min(59, parts[1])) : 5;
    return (h * 60) + m;
}

async function wasAutoAlertAlreadySent({ department, weekStartDate, todayIso, onlyCheckToday }) {
    try {
        if (onlyCheckToday) {
            const [rows] = await db.query(
                `SELECT id FROM audit_logs
                 WHERE action_type = 'HR_INCOMPLETE_SCHEDULE_AUTO_ALERT_SENT'
                   AND DATE(timestamp) = ?
                   AND (
                       (department = ? AND week_start_date = ?)
                       OR (details LIKE ? AND details LIKE ?)
                   )
                 LIMIT 1`,
                [todayIso, department, weekStartDate, `%Setor: ${department}%`, `%Semana: ${weekStartDate}%`]
            );
            return rows.length > 0;
        }

        const [rows] = await db.query(
            `SELECT id FROM audit_logs
             WHERE action_type = 'HR_INCOMPLETE_SCHEDULE_AUTO_ALERT_SENT'
               AND (
                   (department = ? AND week_start_date = ?)
                   OR (details LIKE ? AND details LIKE ?)
               )
             LIMIT 1`,
            [department, weekStartDate, `%Setor: ${department}%`, `%Semana: ${weekStartDate}%`]
        );
        return rows.length > 0;
    } catch (err) {
        // Fallback for older audit_logs schemas without department/week_start_date columns
        try {
            const sql = onlyCheckToday
                ? `SELECT id FROM audit_logs WHERE action_type = 'HR_INCOMPLETE_SCHEDULE_AUTO_ALERT_SENT' AND DATE(timestamp) = ? AND details LIKE ? AND details LIKE ? LIMIT 1`
                : `SELECT id FROM audit_logs WHERE action_type = 'HR_INCOMPLETE_SCHEDULE_AUTO_ALERT_SENT' AND details LIKE ? AND details LIKE ? LIMIT 1`;
            const params = onlyCheckToday
                ? [todayIso, `%Setor: ${department}%`, `%Semana: ${weekStartDate}%`]
                : [`%Setor: ${department}%`, `%Semana: ${weekStartDate}%`];
            const [fallbackRows] = await db.query(sql, params);
            return fallbackRows.length > 0;
        } catch (innerErr) {
            console.warn('[HrIncompleteAlertScheduler] Erro na checagem anti-duplicidade:', innerErr.message);
            return false;
        }
    }
}

/**
 * Executa a verificação automática de escalas incompletas após o expediente/prazo
 * e envia notificação ao RH (e Cc para o gestor, se configurado).
 */
async function checkAndSendIncompleteScheduleAlerts({ forceNow = false, triggeredByUserId = null } = {}) {
    if (isJobRunning && !forceNow) {
        return { success: false, skipped: true, reason: 'Verificação já em andamento.' };
    }
    isJobRunning = true;

    try {
        try {
            await db.query('SELECT 1');
        } catch (connError) {
            return { success: false, skipped: true, reason: 'Banco de dados indisponível.' };
        }

        const [settingsRows] = await db.query('SELECT * FROM app_settings WHERE id = 1 LIMIT 1');
        const settings = settingsRows[0];
        if (!settings) {
            return { success: false, skipped: true, reason: 'Configurações não encontradas.' };
        }

        if (!forceNow && !settings.hr_incomplete_alert_enabled) {
            return { success: true, skipped: true, reason: 'Envio automático desativado nas configurações.' };
        }

        if (!settings.hrEmail || !settings.hrEmail.trim()) {
            if (forceNow) {
                throw new Error('E-mail do RH não configurado em Configurações > E-mail.');
            }
            return { success: false, skipped: true, reason: 'hrEmail não configurado.' };
        }

        const timezone = settings.timezone || 'America/Sao_Paulo';
        const tzNow = getNowInTimezone(timezone);
        const mode = settings.hr_incomplete_alert_mode === 'daily_after_shift' ? 'daily_after_shift' : 'after_deadline';
        const alertTime = settings.hr_incomplete_alert_time || '18:05';
        const delayMinutes = Math.max(0, parseInt(settings.hr_incomplete_alert_delay_minutes, 10) || 5);
        const ccManager = settings.hr_incomplete_alert_cc_manager !== 0 && settings.hr_incomplete_alert_cc_manager !== false;
        const skipHolidays = settings.hr_incomplete_alert_skip_holidays !== 0 && settings.hr_incomplete_alert_skip_holidays !== false;

        // Respeita dias de expediente e feriados quando execução é automática
        if (!forceNow && skipHolidays) {
            const activeWeekdays = (settings.activeWeekdays || 'seg,ter,qua,qui,sex')
                .split(',')
                .map(d => d.trim().toLowerCase())
                .filter(Boolean);

            if (!activeWeekdays.includes(tzNow.weekdayKey)) {
                return { success: true, skipped: true, reason: `Dia (${tzNow.weekdayKey}) fora do expediente configurado.` };
            }

            const holidaysToday = await holidayService.getHolidaysInRange(tzNow.isoDate, tzNow.isoDate, { activeOnly: true });
            if (holidaysToday.length > 0) {
                return { success: true, skipped: true, reason: `Hoje (${tzNow.isoDate}) é feriado cadastrado.` };
            }
        }

        // No modo diário após expediente, só dispara após o horário configurado (ex: 18:05)
        if (!forceNow && mode === 'daily_after_shift') {
            const targetMinutes = parseTimeToMinutes(alertTime, '18:05');
            if (tzNow.minutesOfDay < targetMinutes) {
                return { success: true, skipped: true, reason: `Aguardando fim do expediente (${alertTime}).` };
            }
        }

        // Semanas candidatas para auditoria: semana atual e próxima semana
        const currentWeekMonday = getMondayOfIso(tzNow.isoDate);
        const nextWeekMonday = addDaysToIso(currentWeekMonday, 7);
        const candidateWeeks = Array.from(new Set([currentWeekMonday, nextWeekMonday]));

        const nowMs = tzNow.localDateObj.getTime();
        const recentWindowStartIso = addDaysToIso(tzNow.isoDate, -3);

        let sentCount = 0;
        let skippedCount = 0;
        let incompleteFoundCount = 0;
        const sentDepartments = [];
        const errors = [];

        for (const weekStartDate of candidateWeeks) {
            const auditPayload = await governanceAnalyticsService.auditSectorScheduleCompleteness({
                weekStartDate
            });

            for (const deptAudit of auditPayload.departments) {
                if (!deptAudit.isIncomplete) {
                    continue;
                }

                let shouldTrigger = false;

                if (mode === 'after_deadline') {
                    if (deptAudit.effectiveDeadlineAt) {
                        const deadlineMs = parseLocalDateTimeMs(deptAudit.effectiveDeadlineAt);
                        const deadlineDateIso = String(deptAudit.effectiveDeadlineAt).slice(0, 10);
                        if (deadlineMs !== null) {
                            const triggerAfterMs = deadlineMs + (delayMinutes * 60 * 1000);
                            if (forceNow) {
                                shouldTrigger = nowMs >= deadlineMs;
                            } else {
                                // Só dispara automaticamente após vencimento + tolerância e dentro da janela recente (evita spam retroativo ao ligar recurso)
                                shouldTrigger = nowMs >= triggerAfterMs && deadlineDateIso >= recentWindowStartIso && deadlineDateIso <= tzNow.isoDate;
                            }
                        }
                    } else if (forceNow) {
                        // Na execução manual forçada, verifica também semana atual se sem regra de prazo
                        shouldTrigger = weekStartDate === currentWeekMonday;
                    }
                } else {
                    // daily_after_shift: verifica semana atual sempre e próxima semana se já passou do meio da semana/sexta ou prazo expirado
                    if (weekStartDate === currentWeekMonday || deptAudit.isDeadlineExpired || tzNow.weekdayKey === 'sex' || tzNow.weekdayKey === 'qui') {
                        shouldTrigger = true;
                    }
                }

                if (!shouldTrigger) {
                    continue;
                }

                incompleteFoundCount++;

                const alreadySent = await wasAutoAlertAlreadySent({
                    department: deptAudit.department,
                    weekStartDate,
                    todayIso: tzNow.isoDate,
                    onlyCheckToday: mode === 'daily_after_shift' || forceNow
                });

                if (alreadySent) {
                    skippedCount++;
                    continue;
                }

                try {
                    await governanceAnalyticsService.sendIncompleteScheduleNotificationToHr({
                        weekStartDate,
                        department: deptAudit.department,
                        ccManager,
                        userId: triggeredByUserId,
                        isAutomated: true,
                        auditPreloaded: deptAudit
                    });

                    sentCount++;
                    sentDepartments.push({
                        department: deptAudit.department,
                        weekStartDate,
                        completionRatePct: deptAudit.completionRatePct,
                        missingSlots: deptAudit.missingSlots
                    });
                } catch (sendErr) {
                    console.error(`[HrIncompleteAlertScheduler] Erro ao enviar alerta do setor ${deptAudit.department} (${weekStartDate}):`, sendErr.message);
                    errors.push({ department: deptAudit.department, weekStartDate, error: sendErr.message });
                }
            }
        }

        if (sentCount > 0) {
            console.log(`[HrIncompleteAlertScheduler] ${sentCount} notificação(ões) automática(s) pós-expediente enviada(s) ao RH (${settings.hrEmail}).`);
        }

        return {
            success: true,
            sentCount,
            skippedCount,
            incompleteFoundCount,
            sentDepartments,
            errors,
            message: sentCount > 0
                ? `${sentCount} notificação(ões) de escala incompleta enviada(s) para ${settings.hrEmail}.`
                : (incompleteFoundCount > 0
                    ? `Encontrados ${incompleteFoundCount} setor(es) pendente(s), mas todos já haviam sido notificados hoje/neste ciclo.`
                    : 'Nenhuma pendência de escala vencida encontrada para notificação no momento.')
        };
    } catch (error) {
        console.error('[HrIncompleteAlertScheduler] Erro na execução:', error.message);
        if (forceNow) throw error;
        return { success: false, error: error.message };
    } finally {
        isJobRunning = false;
    }
}

async function getAutoAlertStatus() {
    const [settingsRows] = await db.query('SELECT * FROM app_settings WHERE id = 1 LIMIT 1');
    const settings = settingsRows[0] || {};

    let lastSentAt = null;
    let lastDetails = null;
    try {
        const [rows] = await db.query(
            `SELECT timestamp, details
             FROM audit_logs
             WHERE action_type = 'HR_INCOMPLETE_SCHEDULE_AUTO_ALERT_SENT'
             ORDER BY id DESC
             LIMIT 1`
        );
        if (rows.length > 0) {
            lastSentAt = rows[0].timestamp;
            lastDetails = rows[0].details;
        }
    } catch (err) {
        // non-blocking
    }

    return {
        enabled: !!settings.hr_incomplete_alert_enabled,
        mode: settings.hr_incomplete_alert_mode || 'after_deadline',
        alertTime: settings.hr_incomplete_alert_time || '18:05',
        delayMinutes: settings.hr_incomplete_alert_delay_minutes != null ? Number(settings.hr_incomplete_alert_delay_minutes) : 5,
        ccManager: settings.hr_incomplete_alert_cc_manager !== 0 && settings.hr_incomplete_alert_cc_manager !== false,
        skipHolidays: settings.hr_incomplete_alert_skip_holidays !== 0 && settings.hr_incomplete_alert_skip_holidays !== false,
        hrEmail: settings.hrEmail || '',
        activeWeekdays: settings.activeWeekdays || 'seg,ter,qua,qui,sex',
        timezone: settings.timezone || 'America/Sao_Paulo',
        lastSentAt,
        lastDetails
    };
}

function init() {
    console.log('[HrIncompleteAlertScheduler] Agendador pós-expediente de escalas incompletas para o RH iniciado.');
    cron.schedule('* * * * *', () => {
        checkAndSendIncompleteScheduleAlerts({ forceNow: false });
    });
}

module.exports = {
    init,
    checkAndSendIncompleteScheduleAlerts,
    getAutoAlertStatus
};
