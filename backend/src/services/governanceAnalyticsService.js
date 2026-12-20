const db = require('../config/db');
const holidayService = require('./holidayService');
const vacationService = require('./vacationService');
const emailService = require('./emailService');
const auditService = require('./auditService');

const WEEKDAY_KEYS = ['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom'];
const WEEKDAY_OFFSET_FROM_MONDAY = { seg: 0, ter: 1, qua: 2, qui: 3, sex: 4, sab: 5, dom: 6 };
const JS_DAY_TO_KEY = { 0: 'dom', 1: 'seg', 2: 'ter', 3: 'qua', 4: 'qui', 5: 'sex', 6: 'sab' };

function formatIsoToBr(iso) {
    if (!iso) return '-';
    const s = String(iso).slice(0, 10);
    const parts = s.split('-');
    return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : s;
}

function formatLocalDateTimeBr(dateTimeStr) {
    if (!dateTimeStr) return '-';
    const match = String(dateTimeStr).trim().match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/);
    if (match) {
        return `${match[3]}/${match[2]}/${match[1]} ${match[4]}:${match[5]}`;
    }
    const parsed = new Date(dateTimeStr);
    return Number.isNaN(parsed.getTime()) ? String(dateTimeStr) : parsed.toLocaleString('pt-BR');
}

function addDaysToIsoDate(isoDate, days) {
    const norm = normalizeIsoDate(isoDate);
    if (!norm) return null;
    const [y, m, d] = norm.split('-').map(Number);
    const date = new Date(y, m - 1, d + days);
    return formatDateIsoFromParts(date.getFullYear(), date.getMonth(), date.getDate());
}

function normalizeIsoDate(val) {
    if (!val) return null;
    if (val instanceof Date) {
        if (Number.isNaN(val.getTime())) return null;
        const y = val.getFullYear();
        const m = String(val.getMonth() + 1).padStart(2, '0');
        const d = String(val.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }
    const str = String(val).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
        return str.slice(0, 10);
    }
    const ptBrMatch = str.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (ptBrMatch) {
        return `${ptBrMatch[3]}-${ptBrMatch[2]}-${ptBrMatch[1]}`;
    }
    return null;
}

function formatLocalDateTimeMySql(date) {
    if (!(date instanceof Date) || Number.isNaN(date.getTime())) return null;
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    const hh = String(date.getHours()).padStart(2, '0');
    const mm = String(date.getMinutes()).padStart(2, '0');
    const ss = String(date.getSeconds()).padStart(2, '0');
    return `${y}-${m}-${d} ${hh}:${mm}:${ss}`;
}

function formatDateIsoFromParts(year, monthIndex, day) {
    return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function parseTimeParts(timeStr, fallback = '18:00') {
    const raw = String(timeStr || fallback).trim();
    const match = raw.match(/^(\d{1,2}):(\d{2})/);
    if (!match) return { hours: 18, minutes: 0 };
    return {
        hours: Math.max(0, Math.min(23, parseInt(match[1], 10))),
        minutes: Math.max(0, Math.min(59, parseInt(match[2], 10)))
    };
}

function parseLocalDateTime(value) {
    if (!value) return null;
    if (value instanceof Date) {
        return Number.isNaN(value.getTime()) ? null : value;
    }
    const str = String(value).trim();
    if (!str) return null;
    const match = str.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/);
    if (match && !str.endsWith('Z')) {
        return new Date(
            parseInt(match[1], 10),
            parseInt(match[2], 10) - 1,
            parseInt(match[3], 10),
            parseInt(match[4], 10),
            parseInt(match[5], 10),
            parseInt(match[6] || '0', 10),
            0
        );
    }
    const parsed = new Date(str);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Pure calculation: resolves effective cutoff Date for a schedule week,
 * supporting per-department overrides, global fallback, and automatic holiday/weekend shifting
 * so managers are never penalized with false-positive late flags on non-working days.
 */
function resolveEffectiveDepartmentDeadline(weekStartDateIso, deptConfig, globalSettings, holidaysList = []) {
    const weekStartIso = normalizeIsoDate(weekStartDateIso);
    if (!weekStartIso) return null;

    const deptMode = String(deptConfig?.deadline_mode || 'inherit').trim().toLowerCase();
    if (deptMode === 'none') {
        return null;
    }

    let effectiveType = null;
    let effectiveWeekday = 'sex';
    let effectiveDay = 25;
    let effectiveTime = '18:00';
    let weekOffset = -1;
    let shiftOnHoliday = true;
    let source = 'department';

    if (deptMode === 'weekly' || deptMode === 'monthly') {
        effectiveType = deptMode;
        effectiveWeekday = deptConfig.deadline_weekday || globalSettings?.manager_schedule_deadline_weekday || 'sex';
        effectiveDay = parseInt(deptConfig.deadline_day, 10) || parseInt(globalSettings?.manager_schedule_deadline_day, 10) || 25;
        effectiveTime = deptConfig.deadline_time || globalSettings?.manager_schedule_deadline_time || '18:00';
        weekOffset = deptConfig.deadline_week_offset === 0 ? 0 : -1;
        shiftOnHoliday = deptConfig.deadline_shift_on_holiday !== 0 && deptConfig.deadline_shift_on_holiday !== false;
    } else {
        source = 'global';
        if (!globalSettings?.manager_schedule_deadline_enabled) {
            return null;
        }
        effectiveType = globalSettings.manager_schedule_deadline_type === 'weekly' ? 'weekly' : 'monthly';
        effectiveWeekday = globalSettings.manager_schedule_deadline_weekday || 'sex';
        effectiveDay = parseInt(globalSettings.manager_schedule_deadline_day, 10) || 25;
        effectiveTime = globalSettings.manager_schedule_deadline_time || '18:00';
        weekOffset = -1;
        shiftOnHoliday = true;
    }

    const [wy, wm, wd] = weekStartIso.split('-').map(Number);
    const { hours, minutes } = parseTimeParts(effectiveTime, '18:00');
    let baseDate;

    if (effectiveType === 'weekly') {
        const dayOffset = WEEKDAY_OFFSET_FROM_MONDAY[String(effectiveWeekday).toLowerCase()] ?? 4; // Friday default
        baseDate = new Date(wy, wm - 1, wd, hours, minutes, 0, 0);
        baseDate.setDate(baseDate.getDate() + (weekOffset * 7) + dayOffset);
    } else {
        // Monthly cutoff belongs to the month preceding the week's month
        const prevMonthDate = new Date(wy, wm - 2, 1, hours, minutes, 0, 0);
        const daysInPrevMonth = new Date(prevMonthDate.getFullYear(), prevMonthDate.getMonth() + 1, 0).getDate();
        const clampedDay = Math.max(1, Math.min(daysInPrevMonth, effectiveDay));
        baseDate = new Date(prevMonthDate.getFullYear(), prevMonthDate.getMonth(), clampedDay, hours, minutes, 0, 0);
    }

    const originalDeadlineIso = formatLocalDateTimeMySql(baseDate);

    // Map active holidays for fast lookup
    const holidayByIso = new Map();
    (holidaysList || []).forEach(h => {
        if (!h || h.active === 0 || h.active === false) return;
        const iso = normalizeIsoDate(h.holiday_date);
        if (iso && !holidayByIso.has(iso)) {
            holidayByIso.set(iso, h);
        }
    });

    const effectiveDate = new Date(baseDate.getTime());
    const shiftReasons = [];
    let guard = 0;

    while (shiftOnHoliday && guard < 14) {
        const currentIso = formatDateIsoFromParts(
            effectiveDate.getFullYear(),
            effectiveDate.getMonth(),
            effectiveDate.getDate()
        );
        const holiday = holidayByIso.get(currentIso);
        const dow = effectiveDate.getDay(); // 0=Sun, 6=Sat

        if (holiday) {
            shiftReasons.push(`Feriado (${holiday.name})`);
            effectiveDate.setDate(effectiveDate.getDate() + 1);
            guard++;
            continue;
        }
        if (dow === 0 || dow === 6) {
            shiftReasons.push('Fim de semana');
            effectiveDate.setDate(effectiveDate.getDate() + 1);
            guard++;
            continue;
        }
        break;
    }

    const effectiveDeadlineIso = formatLocalDateTimeMySql(effectiveDate);
    const wasShifted = effectiveDeadlineIso !== originalDeadlineIso;

    return {
        mode: effectiveType,
        source,
        originalDeadlineIso,
        effectiveDeadlineIso,
        effectiveDeadlineDate: effectiveDate,
        wasShifted,
        shiftReason: wasShifted ? Array.from(new Set(shiftReasons)).join(' + ') : null
    };
}

/**
 * Pure calculation: evaluates submission timestamp against effective cutoff.
 */
function evaluateSubmissionTimeliness(submittedAtValue, effectiveDeadline) {
    if (!effectiveDeadline || !effectiveDeadline.effectiveDeadlineDate) {
        return { isLate: null, delayMinutes: null, timeliness: 'NO_DEADLINE' };
    }
    const submittedDate = parseLocalDateTime(submittedAtValue);
    if (!submittedDate) {
        return { isLate: null, delayMinutes: null, timeliness: 'NO_DEADLINE' };
    }

    const diffMs = submittedDate.getTime() - effectiveDeadline.effectiveDeadlineDate.getTime();
    if (diffMs <= 0) {
        return { isLate: false, delayMinutes: 0, timeliness: 'ON_TIME' };
    }
    const delayMinutes = Math.max(1, Math.round(diffMs / 60000));
    return { isLate: true, delayMinutes, timeliness: 'LATE' };
}

/**
 * Pure calculation: classifies a schedule cell status into operational absence vs work buckets.
 */
function classifyAbsenceCategory(statusName) {
    const upper = String(statusName || '').trim().toUpperCase();
    if (!upper || upper === '--' || upper === '-') {
        return 'unscheduled';
    }
    if (upper === 'FERIADO' || upper === 'FOLGA FERIADO' || upper === 'FF' || upper.includes('FERIADO')) {
        return 'holiday';
    }
    if (upper === 'FÉRIAS' || upper === 'FERIAS' || upper.includes('FÉRIAS') || upper.includes('FERIAS')) {
        return 'vacation';
    }
    if (
        upper === 'ATESTADO' ||
        upper === 'LICENÇA' ||
        upper === 'LICENCA' ||
        upper === 'AFASTAMENTO' ||
        upper.includes('ATESTADO') ||
        upper.includes('LICENÇ') ||
        upper.includes('LICENC')
    ) {
        return 'medical_leave';
    }
    if (
        upper === 'FALTA' ||
        upper === 'FOLGA' ||
        upper === 'COMPENSAÇÃO' ||
        upper === 'COMPENSACAO' ||
        upper === 'CURSO' ||
        upper.includes('FALTA') ||
        upper.includes('FOLGA')
    ) {
        return 'other_absence';
    }
    return 'work';
}

function getMondayOfIsoDate(isoDate) {
    const norm = normalizeIsoDate(isoDate);
    if (!norm) return '';
    const d = new Date(`${norm}T00:00:00Z`);
    const day = d.getUTCDay();
    const diffToMonday = day === 0 ? -6 : 1 - day;
    d.setUTCDate(d.getUTCDate() + diffToMonday);
    return d.toISOString().split('T')[0];
}

function enumerateDatesInRange(startDate, endDate) {
    const startNorm = normalizeIsoDate(startDate);
    const endNorm = normalizeIsoDate(endDate);
    if (!startNorm || !endNorm || startNorm > endNorm) return [];
    const dates = [];
    const curr = new Date(`${startNorm}T00:00:00Z`);
    const end = new Date(`${endNorm}T00:00:00Z`);
    while (curr <= end && dates.length < 370) {
        dates.push(curr.toISOString().split('T')[0]);
        curr.setUTCDate(curr.getUTCDate() + 1);
    }
    return dates;
}

/**
 * Pure calculation: cross-references active collaborators, holidays, vacations, and explicit schedule cells
 * across active business weekdays to measure net operational capacity by department and by department-month.
 */
function calculateDepartmentAbsenceImpact({
    collaborators = [],
    holidays = [],
    vacations = [],
    startDate,
    endDate,
    activeWeekdaysStr = 'seg,ter,qua,qui,sex'
}) {
    const parsedActiveDays = String(activeWeekdaysStr || 'seg,ter,qua,qui,sex')
        .split(',')
        .map(d => d.trim().toLowerCase())
        .filter(d => WEEKDAY_KEYS.includes(d));
    const activeDaySet = new Set(parsedActiveDays.length > 0 ? parsedActiveDays : ['seg', 'ter', 'qua', 'qui', 'sex']);

    const businessDates = enumerateDatesInRange(startDate, endDate).filter(iso => {
        const d = new Date(`${iso}T00:00:00Z`);
        const key = JS_DAY_TO_KEY[d.getUTCDay()];
        return activeDaySet.has(key);
    });

    const holidayByIso = new Map();
    (holidays || []).forEach(h => {
        if (!h || h.active === 0 || h.active === false) return;
        const iso = normalizeIsoDate(h.holiday_date);
        if (!iso) return;
        const existing = holidayByIso.get(iso);
        if (!existing || (existing.scope !== 'NACIONAL' && h.scope === 'NACIONAL')) {
            holidayByIso.set(iso, h);
        }
    });

    const vacationsByCollab = new Map();
    (vacations || []).forEach(v => {
        if (!v || v.active === 0 || v.active === false) return;
        if (!vacationsByCollab.has(v.collaborator_id)) {
            vacationsByCollab.set(v.collaborator_id, []);
        }
        vacationsByCollab.get(v.collaborator_id).push(v);
    });

    const scheduleByCollabWeek = new Map();
    collaborators.forEach(c => {
        const wMap = new Map();
        (c.schedules || []).forEach(s => {
            const ws = normalizeIsoDate(s.week_start_date);
            if (ws) wMap.set(ws, s);
        });
        scheduleByCollabWeek.set(c.id, wMap);
    });

    const deptNames = Array.from(new Set(collaborators.map(c => c.department))).sort();
    const deptMonthlyMap = new Map();

    const makeEmptyBucket = (department, monthKey = null) => ({
        department,
        monthKey,
        collaboratorsCount: 0,
        businessDaysCount: 0,
        grossCapacityDays: 0,
        holidayDays: 0,
        vacationDays: 0,
        medicalLeaveDays: 0,
        otherAbsenceDays: 0,
        totalAbsenceDays: 0,
        netOperationalCapacityDays: 0,
        netOperationalCapacityPct: 0,
        absenteeismLossPct: 0,
        scheduledWorkDays: 0,
        unscheduledDays: 0,
        netCoveragePct: 0
    });

    const deptMap = new Map();
    deptNames.forEach(name => {
        const b = makeEmptyBucket(name, null);
        b.collaboratorsCount = collaborators.filter(c => c.department === name).length;
        b.businessDaysCount = businessDates.length;
        deptMap.set(name, b);
    });

    const monthCountByKey = new Map();
    businessDates.forEach(iso => {
        const mKey = iso.slice(0, 7);
        monthCountByKey.set(mKey, (monthCountByKey.get(mKey) || 0) + 1);
    });

    businessDates.forEach(iso => {
        const d = new Date(`${iso}T00:00:00Z`);
        const dayKey = JS_DAY_TO_KEY[d.getUTCDay()];
        const weekMonday = getMondayOfIsoDate(iso);
        const monthKey = iso.slice(0, 7);
        const isWeekend = dayKey === 'sab' || dayKey === 'dom';

        collaborators.forEach(collab => {
            const deptAcc = deptMap.get(collab.department);
            const dmKey = `${collab.department}::${monthKey}`;
            if (!deptMonthlyMap.has(dmKey)) {
                const mb = makeEmptyBucket(collab.department, monthKey);
                mb.collaboratorsCount = deptAcc.collaboratorsCount;
                mb.businessDaysCount = monthCountByKey.get(monthKey) || 0;
                deptMonthlyMap.set(dmKey, mb);
            }
            const monthAcc = deptMonthlyMap.get(dmKey);

            // Precedence: explicit schedule (except vacation overridden by active holiday) -> active holiday -> active vacation -> unscheduled
            const weekRow = scheduleByCollabWeek.get(collab.id)?.get(weekMonday);
            const rawCell = weekRow?.[dayKey];
            const hol = holidayByIso.get(iso);
            let resolvedStatus = '--';

            if (rawCell && String(rawCell).trim() !== '' && String(rawCell).trim() !== '--') {
                const trimmedRaw = String(rawCell).trim();
                if (hol && classifyAbsenceCategory(trimmedRaw) === 'vacation') {
                    resolvedStatus = hol.default_status || 'FERIADO';
                } else {
                    resolvedStatus = trimmedRaw;
                }
            } else if (hol) {
                resolvedStatus = hol.default_status || 'FERIADO';
            } else {
                const cVacs = vacationsByCollab.get(collab.id) || [];
                const matchedVac = cVacs.find(v => {
                    const vs = normalizeIsoDate(v.start_date);
                    const ve = normalizeIsoDate(v.end_date);
                    if (!vs || !ve || iso < vs || iso > ve) return false;
                    if (isWeekend && !(v.include_weekends === true || v.include_weekends === 1)) return false;
                    return true;
                });
                if (matchedVac) {
                    resolvedStatus = matchedVac.status_name || 'FÉRIAS';
                }
            }

            const cat = classifyAbsenceCategory(resolvedStatus);
            const targets = [deptAcc, monthAcc];

            targets.forEach(acc => {
                acc.grossCapacityDays++;
                if (cat === 'holiday') {
                    acc.holidayDays++;
                    acc.totalAbsenceDays++;
                } else if (cat === 'vacation') {
                    acc.vacationDays++;
                    acc.totalAbsenceDays++;
                } else if (cat === 'medical_leave') {
                    acc.medicalLeaveDays++;
                    acc.totalAbsenceDays++;
                } else if (cat === 'other_absence') {
                    acc.otherAbsenceDays++;
                    acc.totalAbsenceDays++;
                } else {
                    acc.netOperationalCapacityDays++;
                    if (cat === 'work') {
                        acc.scheduledWorkDays++;
                    } else {
                        acc.unscheduledDays++;
                    }
                }
            });
        });
    });

    const finalizeBucket = (b) => {
        b.netOperationalCapacityPct = b.grossCapacityDays > 0
            ? Number(((b.netOperationalCapacityDays / b.grossCapacityDays) * 100).toFixed(1))
            : 0;
        b.absenteeismLossPct = b.grossCapacityDays > 0
            ? Number(((b.totalAbsenceDays / b.grossCapacityDays) * 100).toFixed(1))
            : 0;
        b.netCoveragePct = b.netOperationalCapacityDays > 0
            ? Number(((b.scheduledWorkDays / b.netOperationalCapacityDays) * 100).toFixed(1))
            : 0;
        return b;
    };

    const byDepartment = Array.from(deptMap.values())
        .map(finalizeBucket)
        .sort((a, b) => a.netOperationalCapacityPct - b.netOperationalCapacityPct || a.department.localeCompare(b.department));

    const byDepartmentMonth = Array.from(deptMonthlyMap.values())
        .map(finalizeBucket)
        .sort((a, b) => (a.monthKey || '').localeCompare(b.monthKey || '') || a.department.localeCompare(b.department));

    return {
        businessDaysCount: businessDates.length,
        byDepartment,
        byDepartmentMonth
    };
}

/**
 * Computes deadline snapshot at publication time so schedule_versions stores exact audit values.
 */
async function computeSubmissionDeadlineSnapshot(connection, { targetDepartment, weekStartDate, submittedAt }) {
    try {
        const weekIso = normalizeIsoDate(weekStartDate);
        if (!weekIso) return { deadlineAt: null, isLate: null, delayMinutes: null };

        const [settingsRows] = await connection.query('SELECT * FROM app_settings LIMIT 1');
        const settings = settingsRows[0] || {};

        let deptConfig = null;
        if (targetDepartment && targetDepartment !== 'TODOS') {
            const [deptRows] = await connection.query('SELECT * FROM departments WHERE name = ? LIMIT 1', [targetDepartment]);
            deptConfig = deptRows[0] || null;
        }

        // Load holidays covering 45 days before weekStartDate up to weekStartDate + 7 days
        const rangeStart = new Date(`${weekIso}T00:00:00Z`);
        rangeStart.setUTCDate(rangeStart.getUTCDate() - 45);
        const rangeEnd = new Date(`${weekIso}T00:00:00Z`);
        rangeEnd.setUTCDate(rangeEnd.getUTCDate() + 14);
        const holidays = await holidayService.getHolidaysInRange(
            rangeStart.toISOString().split('T')[0],
            rangeEnd.toISOString().split('T')[0],
            { activeOnly: true }
        );

        const effectiveDeadline = resolveEffectiveDepartmentDeadline(weekIso, deptConfig, settings, holidays);
        if (!effectiveDeadline) {
            return { deadlineAt: null, isLate: null, delayMinutes: null };
        }

        const evalResult = evaluateSubmissionTimeliness(submittedAt || new Date(), effectiveDeadline);
        return {
            deadlineAt: effectiveDeadline.effectiveDeadlineIso,
            isLate: evalResult.isLate === null ? null : (evalResult.isLate ? 1 : 0),
            delayMinutes: evalResult.delayMinutes
        };
    } catch (err) {
        console.warn('[GovernanceAnalytics] Non-blocking deadline snapshot warning:', err.message);
        return { deadlineAt: null, isLate: null, delayMinutes: null };
    }
}

/**
 * Main Phase 2 governance & operational capacity query service.
 */
async function getPhase2GovernanceReport({ startDate, endDate, allowedDepts = null }) {
    const startIso = normalizeIsoDate(startDate);
    const endIso = normalizeIsoDate(endDate);
    if (!startIso || !endIso) {
        throw new Error('Período inválido.');
    }

    const [settingsRows] = await db.query('SELECT * FROM app_settings LIMIT 1');
    const settings = settingsRows[0] || {};

    let deptQuery = "SELECT * FROM departments WHERE name != 'SYSTEM'";
    const deptParams = [];
    if (allowedDepts && allowedDepts.length > 0) {
        const placeholders = allowedDepts.map(() => '?').join(',');
        deptQuery += ` AND name IN (${placeholders})`;
        deptParams.push(...allowedDepts);
    }
    deptQuery += ' ORDER BY name ASC';
    const [departments] = await db.query(deptQuery, deptParams);

    const deptByName = new Map();
    departments.forEach(d => deptByName.set(d.name, d));

    let users = [];
    try {
        const [uRows] = await db.query('SELECT id, name, email, department, managed_departments FROM users WHERE (is_blocked = 0 OR is_blocked IS NULL)');
        users = uRows || [];
    } catch (userQueryErr) {
        const [uRows] = await db.query('SELECT id, name, email, department FROM users');
        users = uRows || [];
    }
    const userByEmail = new Map();
    const userById = new Map();
    users.forEach(u => {
        userById.set(u.id, u);
        if (u.email) userByEmail.set(u.email.trim().toLowerCase(), u);
    });

    // Extended holiday range (-45 days) to catch deadline shifts near start of period
    const holidayBufferStart = new Date(`${startIso}T00:00:00Z`);
    holidayBufferStart.setUTCDate(holidayBufferStart.getUTCDate() - 45);
    const holidayBufferEnd = new Date(`${endIso}T00:00:00Z`);
    holidayBufferEnd.setUTCDate(holidayBufferEnd.getUTCDate() + 14);

    const allRelevantHolidays = await holidayService.getHolidaysInRange(
        holidayBufferStart.toISOString().split('T')[0],
        holidayBufferEnd.toISOString().split('T')[0],
        { activeOnly: true }
    );

    const periodHolidays = allRelevantHolidays.filter(h => {
        const hIso = normalizeIsoDate(h.holiday_date);
        return hIso && hIso >= startIso && hIso <= endIso;
    });

    // 1. Submissions from schedule_versions
    let svQuery = `
        SELECT sv.*, u.name AS publisherName, u.email AS publisherEmail
        FROM schedule_versions sv
        LEFT JOIN users u ON sv.published_by_user_id = u.id
        WHERE sv.week_start_date <= ?
          AND sv.week_end_date >= ?
    `;
    const svParams = [endIso, startIso];
    if (allowedDepts && allowedDepts.length > 0) {
        const placeholders = allowedDepts.map(() => '?').join(',');
        svQuery += ` AND (sv.department IN (${placeholders}) OR sv.department = 'TODOS')`;
        svParams.push(...allowedDepts);
    }
    svQuery += ' ORDER BY sv.week_start_date DESC, sv.id DESC';
    const [versionRows] = await db.query(svQuery, svParams);

    // 2. Retroactive post-publish changes (structured table + legacy audit fallback)
    let structuredChanges = [];
    try {
        let sppcQuery = `
            SELECT sppc.*
            FROM schedule_post_publish_changes sppc
            WHERE sppc.week_start_date <= ?
              AND DATE_ADD(sppc.week_start_date, INTERVAL 6 DAY) >= ?
        `;
        const sppcParams = [endIso, startIso];
        if (allowedDepts && allowedDepts.length > 0) {
            const placeholders = allowedDepts.map(() => '?').join(',');
            sppcQuery += ` AND sppc.department IN (${placeholders})`;
            sppcParams.push(...allowedDepts);
        }
        sppcQuery += ' ORDER BY sppc.changed_at DESC, sppc.id DESC';
        const [rows] = await db.query(sppcQuery, sppcParams);
        structuredChanges = rows || [];
    } catch (e) {
        structuredChanges = [];
    }

    let legacyAuditEdits = [];
    try {
        let auditQuery = `
            SELECT al.id, al.user_id, al.details, al.department,
                   DATE_FORMAT(al.week_start_date, '%Y-%m-%d') AS week_start_date,
                   al.timestamp, u.name AS userName
            FROM audit_logs al
            LEFT JOIN users u ON al.user_id = u.id
            WHERE al.action_type = 'SCHEDULE_POST_PUBLISH_EDIT'
              AND al.week_start_date IS NOT NULL
              AND al.week_start_date <= ?
              AND DATE_ADD(al.week_start_date, INTERVAL 6 DAY) >= ?
        `;
        const auditParams = [endIso, startIso];
        if (allowedDepts && allowedDepts.length > 0) {
            const placeholders = allowedDepts.map(() => '?').join(',');
            auditQuery += ` AND al.department IN (${placeholders})`;
            auditParams.push(...allowedDepts);
        }
        auditQuery += ' ORDER BY al.timestamp DESC';
        const [rows] = await db.query(auditQuery, auditParams);
        legacyAuditEdits = rows || [];
    } catch (e) {
        legacyAuditEdits = [];
    }

    const structuredKeys = new Set(
        structuredChanges.map(c => `${normalizeIsoDate(c.week_start_date)}::${c.department}`)
    );

    const retroactiveChanges = [
        ...structuredChanges.map(c => ({
            id: `sppc-${c.id}`,
            weekStartDate: normalizeIsoDate(c.week_start_date),
            department: c.department,
            collaboratorId: c.collaborator_id || null,
            collaboratorName: c.collaborator_name,
            dayKey: c.day_key,
            fieldChanged: c.field_changed,
            oldValue: c.old_value || '--',
            newValue: c.new_value || '--',
            changeReason: c.change_reason || '',
            changedByUserId: c.changed_by_user_id || null,
            changedByName: c.changed_by_name || userById.get(c.changed_by_user_id)?.name || 'Usuário',
            versionIdAtChange: c.version_id_at_change || null,
            changedAt: c.changed_at instanceof Date ? c.changed_at.toISOString() : String(c.changed_at)
        })),
        ...legacyAuditEdits
            .filter(a => !structuredKeys.has(`${normalizeIsoDate(a.week_start_date)}::${a.department || ''}`))
            .map(a => ({
                id: `audit-${a.id}`,
                weekStartDate: normalizeIsoDate(a.week_start_date),
                department: a.department || '-',
                collaboratorId: null,
                collaboratorName: '-',
                dayKey: '-',
                fieldChanged: 'legado',
                oldValue: '-',
                newValue: '-',
                changeReason: a.details || 'Edição pós-publicação registrada em auditoria legada',
                changedByUserId: a.user_id || null,
                changedByName: a.userName || 'Usuário',
                versionIdAtChange: null,
                changedAt: a.timestamp instanceof Date ? a.timestamp.toISOString() : String(a.timestamp)
            }))
    ];

    const changesCountByDeptWeek = new Map();
    retroactiveChanges.forEach(rc => {
        const key = `${rc.weekStartDate}::${rc.department}`;
        changesCountByDeptWeek.set(key, (changesCountByDeptWeek.get(key) || 0) + 1);
    });

    let legacyTimestampCount = 0;

    const submissions = versionRows.map(sv => {
        const weekStartIso = normalizeIsoDate(sv.week_start_date);
        const weekEndIso = normalizeIsoDate(sv.week_end_date);
        const dept = deptByName.get(sv.department) || null;
        const rawSubmittedAt = sv.submitted_at || sv.published_at;
        const isLegacyTimestamp = !sv.submitted_at;
        if (isLegacyTimestamp) legacyTimestampCount++;

        const effectiveDeadline = resolveEffectiveDepartmentDeadline(
            weekStartIso,
            dept,
            settings,
            allRelevantHolidays
        );

        let isLate = null;
        let delayMinutes = null;
        let effectiveDeadlineAtIso = null;
        let deadlineShiftedReason = effectiveDeadline?.shiftReason || null;

        if (sv.deadline_at && sv.is_late_submission !== null && sv.is_late_submission !== undefined) {
            const persistedDeadline = parseLocalDateTime(sv.deadline_at);
            effectiveDeadlineAtIso = persistedDeadline ? formatLocalDateTimeMySql(persistedDeadline) : null;
            isLate = Boolean(sv.is_late_submission);
            delayMinutes = sv.delay_minutes != null ? Number(sv.delay_minutes) : (isLate ? 0 : 0);
        } else if (effectiveDeadline) {
            effectiveDeadlineAtIso = effectiveDeadline.effectiveDeadlineIso;
            const evalRes = evaluateSubmissionTimeliness(rawSubmittedAt, effectiveDeadline);
            isLate = evalRes.isLate;
            delayMinutes = evalRes.delayMinutes;
        }

        const managerEmail = (dept?.manager_email || sv.publisherEmail || '').trim();
        const matchedManager = managerEmail ? userByEmail.get(managerEmail.toLowerCase()) : null;
        const managerName = matchedManager?.name || sv.publisherName || (managerEmail ? managerEmail.split('@')[0] : 'Não atribuído');

        const postPublishChangesCount = changesCountByDeptWeek.get(`${weekStartIso}::${sv.department}`) || 0;
        const revisionNumber = Number(sv.revision_number || 1);

        let statusIndicator = 'NO_PRAZO';
        if (isLate === true) {
            statusIndicator = 'ATRASADO';
        } else if (postPublishChangesCount > 0 || revisionNumber > 1 || isLate === null) {
            statusIndicator = 'ATENCAO';
        }

        const parsedSub = parseLocalDateTime(rawSubmittedAt);

        return {
            versionId: sv.id,
            weekStartDate: weekStartIso,
            weekEndDate: weekEndIso,
            department: sv.department,
            managerName,
            managerEmail,
            publisherName: sv.publisherName || 'Sistema',
            submittedAt: parsedSub ? formatLocalDateTimeMySql(parsedSub) : null,
            isLegacyTimestamp,
            effectiveDeadlineAt: effectiveDeadlineAtIso,
            deadlineShiftedReason,
            deadlineMode: effectiveDeadline?.mode || (dept?.deadline_mode || 'inherit'),
            isLate,
            delayMinutes,
            revisionNumber,
            postPublishChangesCount,
            statusIndicator,
            notes: sv.notes || ''
        };
    });

    // 3. Operational Absence & Net Capacity Impact
    let collabQuery = "SELECT id, name, department FROM collaborators WHERE department != 'SYSTEM'";
    const collabParams = [];
    if (allowedDepts && allowedDepts.length > 0) {
        const placeholders = allowedDepts.map(() => '?').join(',');
        collabQuery += ` AND department IN (${placeholders})`;
        collabParams.push(...allowedDepts);
    }
    collabQuery += ' ORDER BY name ASC';
    const [collabRows] = await db.query(collabQuery, collabParams);
    const collabIds = collabRows.map(c => c.id);

    const schedulesByCollab = new Map();
    if (collabIds.length > 0) {
        const idPlaceholders = collabIds.map(() => '?').join(',');
        const [schedRows] = await db.query(
            `SELECT collaborator_id, DATE_FORMAT(week_start_date, '%Y-%m-%d') AS week_start_date,
                    seg, ter, qua, qui, sex, sab, dom
             FROM schedules
             WHERE collaborator_id IN (${idPlaceholders})
               AND week_start_date <= ?
               AND DATE_ADD(week_start_date, INTERVAL 6 DAY) >= ?`,
            [...collabIds, endIso, startIso]
        );
        schedRows.forEach(row => {
            if (!schedulesByCollab.has(row.collaborator_id)) {
                schedulesByCollab.set(row.collaborator_id, []);
            }
            schedulesByCollab.get(row.collaborator_id).push(row);
        });
    }

    const collaboratorsWithSchedules = collabRows.map(c => ({
        id: c.id,
        name: c.name,
        department: c.department,
        schedules: schedulesByCollab.get(c.id) || []
    }));

    const vacations = await vacationService.getVacationsInRange(startIso, endIso, {
        activeOnly: true,
        allowedDepartments: allowedDepts || undefined
    });

    const absenceImpact = calculateDepartmentAbsenceImpact({
        collaborators: collaboratorsWithSchedules,
        holidays: periodHolidays,
        vacations,
        startDate: startIso,
        endDate: endIso,
        activeWeekdaysStr: settings.activeWeekdays || 'seg,ter,qua,qui,sex'
    });

    return {
        startDate: startIso,
        endDate: endIso,
        adherence: {
            submissions,
            retroactiveChanges,
            legacyTimestampCount,
            departmentsConfig: departments.map(d => ({
                id: d.id,
                name: d.name,
                manager_email: d.manager_email || '',
                deadline_mode: d.deadline_mode || 'inherit',
                deadline_weekday: d.deadline_weekday || null,
                deadline_day: d.deadline_day || null,
                deadline_time: d.deadline_time || null,
                deadline_week_offset: d.deadline_week_offset ?? -1,
                deadline_shift_on_holiday: d.deadline_shift_on_holiday !== 0
            }))
        },
        absenceImpact: {
            ...absenceImpact,
            holidaysCount: periodHolidays.length,
            vacationsCount: vacations.length
        }
    };
}

/**
 * Inspeciona minuciosamente uma semana e setor(es) para identificar se a escala foi preenchida e publicada,
 * calculando alocações pendentes ('--') em dias úteis e desconsiderando feriados e férias.
 */
async function auditSectorScheduleCompleteness({ weekStartDate, departmentFilter, allowedDepts } = {}) {
    let weekMonday = normalizeIsoDate(weekStartDate);
    if (!weekMonday) {
        weekMonday = getMondayOfIsoDate(new Date());
    }
    const weekFriday = addDaysToIsoDate(weekMonday, 4);
    const weekSunday = addDaysToIsoDate(weekMonday, 6);

    const weekdays = [
        { key: 'seg', label: 'Segunda-feira', offset: 0 },
        { key: 'ter', label: 'Terça-feira', offset: 1 },
        { key: 'qua', label: 'Quarta-feira', offset: 2 },
        { key: 'qui', label: 'Quinta-feira', offset: 3 },
        { key: 'sex', label: 'Sexta-feira', offset: 4 }
    ];

    const [settingsRows] = await db.query('SELECT * FROM app_settings LIMIT 1');
    const settings = settingsRows[0] || {};

    const holidays = await holidayService.getHolidaysInRange(weekMonday, weekSunday, { activeOnly: true });
    const holidaysByDate = new Map();
    (holidays || []).forEach(h => {
        const iso = normalizeIsoDate(h.holiday_date);
        if (iso && (h.active !== 0 && h.active !== false)) holidaysByDate.set(iso, h);
    });

    const vacations = await vacationService.getVacationsInRange(weekMonday, weekSunday, {
        activeOnly: true,
        allowedDepartments: allowedDepts
    });

    const [deptRows] = await db.query("SELECT * FROM departments WHERE name != 'SYSTEM' ORDER BY name ASC");
    let departments = deptRows || [];
    if (allowedDepts && allowedDepts.length > 0 && !allowedDepts.includes('TODOS')) {
        departments = departments.filter(d => allowedDepts.includes(d.name));
    }
    if (departmentFilter && departmentFilter !== 'TODOS') {
        departments = departments.filter(d => d.name === departmentFilter);
    }

    let users = [];
    try {
        const [uRows] = await db.query('SELECT id, name, email FROM users WHERE (is_blocked = 0 OR is_blocked IS NULL)');
        users = uRows || [];
    } catch (userQueryErr) {
        const [uRows] = await db.query('SELECT id, name, email FROM users');
        users = uRows || [];
    }
    const userByEmail = new Map();
    (users || []).forEach(u => {
        if (u.email) userByEmail.set(u.email.toLowerCase().trim(), u);
    });

    // Versões publicadas para a semana
    const [publishedVersions] = await db.query(
        "SELECT * FROM schedule_versions WHERE week_start_date = ? ORDER BY id DESC",
        [weekMonday]
    );

    const deptNames = departments.map(d => d.name);
    let collaborators = [];
    if (deptNames.length > 0) {
        const placeholders = deptNames.map(() => '?').join(',');
        const [cRows] = await db.query(
            `SELECT id, name, department FROM collaborators WHERE department IN (${placeholders}) ORDER BY name ASC`,
            deptNames
        );
        collaborators = cRows || [];
    }

    const collabIds = collaborators.map(c => c.id);
    const schedulesByCollab = new Map();
    if (collabIds.length > 0) {
        const idPlaceholders = collabIds.map(() => '?').join(',');
        const [sRows] = await db.query(
            `SELECT collaborator_id, seg, ter, qua, qui, sex, sab, dom FROM schedules WHERE week_start_date = ? AND collaborator_id IN (${idPlaceholders})`,
            [weekMonday, ...collabIds]
        );
        (sRows || []).forEach(row => schedulesByCollab.set(row.collaborator_id, row));
    }

    const results = [];

    for (const dept of departments) {
        const deptCollabs = collaborators.filter(c => c.department === dept.name);
        const pubVer = (publishedVersions || []).find(v => v.department === dept.name || v.department === 'TODOS') || null;
        const isPublished = Boolean(pubVer);

        const effectiveDeadline = resolveEffectiveDepartmentDeadline(weekMonday, dept, settings, holidays);
        const now = new Date();
        const isDeadlineExpired = Boolean(effectiveDeadline?.effectiveDeadlineDate && now > effectiveDeadline.effectiveDeadlineDate);

        const managerEmail = (dept.manager_email || '').trim();
        const matchedManager = managerEmail ? userByEmail.get(managerEmail.toLowerCase()) : null;
        const managerName = matchedManager ? matchedManager.name : (managerEmail ? managerEmail.split('@')[0] : 'Não atribuído');

        let totalBusinessSlots = deptCollabs.length * 5;
        let excusedSlots = 0;
        let missingSlots = 0;
        let filledSlots = 0;
        const pendingCollaborators = [];

        for (const collab of deptCollabs) {
            const schedRow = schedulesByCollab.get(collab.id) || {};
            const missingDays = [];

            for (const wd of weekdays) {
                const dayIso = addDaysToIsoDate(weekMonday, wd.offset);
                const dayLabelWithDate = `${wd.label} (${formatIsoToBr(dayIso).slice(0, 5)})`;

                // 1. Feriado oficial
                const hol = holidaysByDate.get(dayIso);
                if (hol) {
                    excusedSlots++;
                    continue;
                }

                // 2. Férias homologadas
                const isVacation = (vacations || []).some(v => {
                    if (v.collaborator_id !== collab.id) return false;
                    const vStart = normalizeIsoDate(v.start_date);
                    const vEnd = normalizeIsoDate(v.end_date);
                    return vStart && vEnd && dayIso >= vStart && dayIso <= vEnd;
                });
                if (isVacation) {
                    excusedSlots++;
                    continue;
                }

                // 3. Valor da célula
                const cell = schedRow[wd.key];
                const upper = String(cell || '').trim().toUpperCase();

                if (!upper || upper === '--' || upper === '-') {
                    missingSlots++;
                    missingDays.push(dayLabelWithDate);
                } else {
                    filledSlots++;
                }
            }

            if (missingDays.length > 0) {
                pendingCollaborators.push({
                    collaboratorId: collab.id,
                    name: collab.name,
                    department: dept.name,
                    missingDays
                });
            }
        }

        const applicableSlots = Math.max(0, totalBusinessSlots - excusedSlots);
        const completionRatePct = applicableSlots > 0
            ? Number(((filledSlots / applicableSlots) * 100).toFixed(1))
            : 100;
        const isIncomplete = missingSlots > 0 || !isPublished;

        results.push({
            department: dept.name,
            managerName,
            managerEmail,
            isPublished,
            publishedAt: pubVer?.published_at ? formatLocalDateTimeMySql(new Date(pubVer.published_at)) : null,
            revisionNumber: pubVer ? Number(pubVer.revision_number || 1) : 0,
            effectiveDeadlineAt: effectiveDeadline?.effectiveDeadlineIso || null,
            deadlineShiftedReason: effectiveDeadline?.shiftReason || null,
            isDeadlineExpired,
            totalCollaborators: deptCollabs.length,
            totalBusinessSlots,
            excusedSlots,
            applicableSlots,
            filledSlots,
            missingSlots,
            completionRatePct,
            isIncomplete,
            pendingCollaborators
        });
    }

    const incompleteCount = results.filter(r => r.isIncomplete).length;
    const unsubmittedCount = results.filter(r => !r.isPublished).length;
    const totalApplicable = results.reduce((s, r) => s + r.applicableSlots, 0);
    const totalFilled = results.reduce((s, r) => s + r.filledSlots, 0);
    const overallCompletionRatePct = totalApplicable > 0
        ? Number(((totalFilled / totalApplicable) * 100).toFixed(1))
        : 100;

    return {
        weekStartDate: weekMonday,
        weekEndDate: weekFriday,
        generatedAt: formatLocalDateTimeMySql(new Date()),
        departments: results,
        summary: {
            totalDepartments: results.length,
            incompleteDepartmentsCount: incompleteCount,
            unsubmittedCount,
            overallCompletionRatePct
        }
    };
}

/**
 * Gera notificação formal e analítica de escala incompleta ao término do prazo regulamentar.
 * 100% nativa do sistema FEMAR, baseada nas regras de negócio e dados auditados da semana.
 */
async function generateIncompleteScheduleNotificationWithAI({ auditData, customInstructions }) {
    if (!auditData) {
        throw new Error('Nenhum dado de auditoria fornecido para gerar notificação.');
    }

    const deptAudit = auditData.department ? auditData : (auditData.departments?.find(d => d.isIncomplete) || auditData.departments?.[0]);
    if (!deptAudit) {
        throw new Error('Nenhum setor identificado na auditoria.');
    }

    const weekStartIso = auditData.weekStartDate || deptAudit.weekStartDate || '';
    const weekEndIso = auditData.weekEndDate || deptAudit.weekEndDate || '';

    const weekFormatted = `${formatIsoToBr(weekStartIso)} a ${formatIsoToBr(weekEndIso)}`;
    const deadlineFormatted = deptAudit.effectiveDeadlineAt ? formatLocalDateTimeBr(deptAudit.effectiveDeadlineAt) : 'Sem prazo configurado';
    const shiftNote = deptAudit.deadlineShiftedReason ? ` (Ajustado: ${deptAudit.deadlineShiftedReason})` : '';

    const subject = `[NOTIFICAÇÃO RH] Escala Incompleta - Setor ${deptAudit.department} - Semana ${weekFormatted}`;
    const summary = `O setor ${deptAudit.department} encerrou o período limite com ${deptAudit.missingSlots} alocação(ões) pendente(s) (${deptAudit.completionRatePct}% de preenchimento). A escala encontra-se ${deptAudit.isPublished ? 'publicada com lacunas' : 'em rascunho (não publicada)'}.`;

    const missingRowsMd = (deptAudit.pendingCollaborators || []).map(p => `| ${p.name} | ${p.missingDays.join(', ')} |`).join('\n');
    let bodyMarkdown = `## Notificação de Escala Incompleta ao Término do Prazo

Informamos que a auditoria automatizada do sistema identificou pendências no preenchimento e oficialização da escala semanal do setor **${deptAudit.department}**.

### Dados do Setor e Prazo:
- **Setor:** ${deptAudit.department}
- **Gestor Responsável:** ${deptAudit.managerName} (${deptAudit.managerEmail || 'E-mail não cadastrado'})
- **Semana de Referência:** ${weekFormatted}
- **Prazo Limite Regulamentar:** ${deadlineFormatted}${shiftNote}
- **Status da Publicação:** ${deptAudit.isPublished ? `Publicada (Revisão v${deptAudit.revisionNumber}) com lacunas` : 'Em Rascunho / Não Publicada'}
- **Índice de Preenchimento:** **${deptAudit.completionRatePct}%** (${deptAudit.filledSlots} de ${deptAudit.applicableSlots} alocações preenchidas)

### Colaboradores com Dias Pendentes (\`--\`):
| Colaborador | Dias da Semana sem Preenchimento |
| :--- | :--- |
${missingRowsMd || '| Todos os colaboradores estão com dias alocados | Nenhuma lacuna individual |'}

*(Nota metodológica: Férias homologadas e feriados oficiais já foram excluídos automaticamente das pendências).*

### Providências Necessárias:
Solicitamos à chefia responsável a conclusão do preenchimento e a oficialização pelo botão **"Publicar Escala"** no sistema para viabilizar os relatórios de frequência do RH e o dimensionamento predial.`;

    if (customInstructions && customInstructions.trim()) {
        bodyMarkdown += `\n\n### Observação do RH / Emissor:\n${customInstructions.trim()}`;
    }

    const missingRowsHtml = (deptAudit.pendingCollaborators || []).map(p => `
        <tr>
            <td style="padding: 10px 14px; border-bottom: 1px solid #f1f5f9; font-weight: 600; color: #1e293b;">${p.name}</td>
            <td style="padding: 10px 14px; border-bottom: 1px solid #f1f5f9; color: #b91c1c; font-size: 13px;">${p.missingDays.join(', ')}</td>
        </tr>
    `).join('');

    const customInstructionsHtml = customInstructions && customInstructions.trim() ? `
        <div style="padding: 14px 18px; background-color: #eff6ff; border: 1px solid #bfdbfe; border-radius: 8px; font-size: 13px; color: #1e40af; line-height: 1.5; margin-bottom: 20px;">
            <strong>Observação do Emissor:</strong> ${customInstructions.trim()}
        </div>
    ` : '';

    const bodyHtml = `
        <div style="font-family: Arial, sans-serif; color: #1e293b; max-width: 680px; margin: 0 auto;">
            <div style="text-align: center; margin-bottom: 24px;">
                <div style="display: inline-block; padding: 6px 16px; border-radius: 20px; font-weight: bold; font-size: 12px; text-transform: uppercase; letter-spacing: 1px; background-color: #fee2e2; color: #991b1b; border: 1px solid #fca5a5;">
                    ⚠️ Pendência de Preenchimento de Escala
                </div>
                <h2 style="margin: 14px 0 6px 0; color: #003366; font-size: 22px;">Notificação de Escala Incompleta</h2>
                <p style="margin: 0; color: #64748b; font-size: 14px;">Semana de Referência: <strong>${weekFormatted}</strong></p>
            </div>

            <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 18px; margin-bottom: 20px;">
                <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
                    <tr>
                        <td style="padding: 6px 0; color: #64748b; width: 35%;"><strong>Departamento / Setor:</strong></td>
                        <td style="padding: 6px 0; color: #003366; font-weight: bold;">${deptAudit.department}</td>
                    </tr>
                    <tr>
                        <td style="padding: 6px 0; color: #64748b;"><strong>Gestor Responsável:</strong></td>
                        <td style="padding: 6px 0; color: #1e293b;">${deptAudit.managerName} ${deptAudit.managerEmail ? `(${deptAudit.managerEmail})` : ''}</td>
                    </tr>
                    <tr>
                        <td style="padding: 6px 0; color: #64748b;"><strong>Prazo Limite Efetivo:</strong></td>
                        <td style="padding: 6px 0; color: #1e293b; font-weight: 600;">${deadlineFormatted}${shiftNote}</td>
                    </tr>
                    <tr>
                        <td style="padding: 6px 0; color: #64748b;"><strong>Situação Atual:</strong></td>
                        <td style="padding: 6px 0;">
                            <span style="display: inline-block; padding: 3px 10px; border-radius: 6px; font-weight: bold; font-size: 12px; ${deptAudit.isPublished ? 'background-color: #fef3c7; color: #92400e;' : 'background-color: #fee2e2; color: #991b1b;'}">
                                ${deptAudit.isPublished ? `Publicada (v${deptAudit.revisionNumber}) com lacunas` : 'Não Publicada (Rascunho)'}
                            </span>
                        </td>
                    </tr>
                    <tr>
                        <td style="padding: 6px 0; color: #64748b;"><strong>Índice de Preenchimento:</strong></td>
                        <td style="padding: 6px 0; color: #003366; font-weight: bold; font-size: 16px;">
                            ${deptAudit.completionRatePct}%
                            <span style="font-size: 12px; font-weight: normal; color: #64748b;">(${deptAudit.missingSlots} alocação(ões) pendente(s) de ${deptAudit.applicableSlots})</span>
                        </td>
                    </tr>
                </table>
            </div>

            ${customInstructionsHtml}

            <div style="margin-bottom: 22px;">
                <h3 style="color: #003366; font-size: 15px; margin: 0 0 10px 0; text-transform: uppercase; letter-spacing: 0.5px;">
                    Colaboradores com Dias Pendentes (<code style="background-color: #e2e8f0; padding: 2px 6px; border-radius: 4px;">--</code>):
                </h3>
                <div style="border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden;">
                    <table style="width: 100%; border-collapse: collapse; text-align: left; font-size: 13px;">
                        <thead>
                            <tr style="background-color: #f1f5f9; color: #475569; font-weight: bold;">
                                <th style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0;">Colaborador</th>
                                <th style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0;">Dias da Semana sem Marcação</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${missingRowsHtml || '<tr><td colspan="2" style="padding: 14px; text-align: center; color: #64748b;">Nenhuma lacuna individual encontrada.</td></tr>'}
                        </tbody>
                    </table>
                </div>
                <p style="margin: 8px 0 0 0; font-size: 11px; color: #64748b; font-style: italic;">
                    * Férias e feriados oficiais do período foram desconsiderados automaticamente desta lista.
                </p>
            </div>

            <div style="padding: 14px 18px; background-color: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; font-size: 13px; color: #166534; line-height: 1.5; margin-bottom: 24px;">
                <strong>Ação Necessária:</strong> Solicitamos que o gestor acesse a aplicação, complete as pendências e clique no botão <strong>"Publicar Escala"</strong> para oficializar os dados e liberar os relatórios do RH.
            </div>
        </div>
    `;

    const [settingsRows] = await db.query('SELECT hrEmail FROM app_settings LIMIT 1');
    const hrEmail = settingsRows?.[0]?.hrEmail || 'rh@fundacaofemar.org.br';

    return {
        subject,
        summary,
        bodyMarkdown,
        bodyHtml,
        usedAi: false,
        model: 'sistema-nativo-femar',
        audit: deptAudit,
        hrEmail,
        suggestedCc: deptAudit.managerEmail || ''
    };
}

/**
 * Envia notificação formal de escala incompleta para o e-mail do RH (com Cc opcional para a chefia).
 */
async function sendIncompleteScheduleNotificationToHr({
    weekStartDate,
    department,
    customSubject,
    customMessage,
    recipientEmail,
    ccManager = true,
    userId = null,
    isAutomated = false,
    auditPreloaded = null
}) {
    let targetDeptAudit = auditPreloaded;
    let resolvedWeekStart = normalizeIsoDate(weekStartDate);

    if (!targetDeptAudit) {
        const auditResult = await auditSectorScheduleCompleteness({
            weekStartDate,
            departmentFilter: department
        });
        resolvedWeekStart = auditResult.weekStartDate;
        targetDeptAudit = auditResult.departments.find(d => d.department === department) || auditResult.departments[0];
    }

    if (!targetDeptAudit) {
        throw new Error(`Setor "${department}" não encontrado para a semana informada.`);
    }

    const [settingsRows] = await db.query('SELECT * FROM app_settings LIMIT 1');
    const settings = settingsRows[0] || {};

    const targetRecipient = (recipientEmail || settings.hrEmail || '').trim();
    if (!targetRecipient) {
        throw new Error('E-mail do RH não configurado no sistema. Preencha o e-mail em Configurações > E-mail.');
    }

    const trimmedCustom = customMessage ? String(customMessage).trim() : '';
    const isCustomHtml = trimmedCustom.startsWith('<') && (trimmedCustom.includes('<div') || trimmedCustom.includes('<table'));

    const generated = await generateIncompleteScheduleNotificationWithAI({
        auditData: {
            ...targetDeptAudit,
            weekStartDate: resolvedWeekStart || weekStartDate
        },
        customInstructions: isCustomHtml ? undefined : trimmedCustom
    });

    const finalSubject = customSubject && customSubject.trim()
        ? customSubject.trim()
        : (isAutomated ? `[AUTO PÓS-EXPEDIENTE] ${generated.subject}` : generated.subject);

    const finalHtml = isCustomHtml ? trimmedCustom : generated.bodyHtml;

    const ccList = (ccManager && targetDeptAudit.managerEmail) ? [targetDeptAudit.managerEmail] : [];

    const mailResult = await emailService.sendMailWithQueue(settings, {
        from: `"Sistema de Escalas FEMAR" <${settings.smtpUser}>`,
        to: targetRecipient,
        cc: ccList.length > 0 ? ccList.join(', ') : undefined,
        subject: finalSubject,
        html: emailService.emailLayout(finalHtml, isAutomated ? 'Alerta Automático Pós-Expediente - Escala Incompleta' : 'Alerta de Escala Incompleta')
    }, {
        emailType: isAutomated ? 'HR_INCOMPLETE_SCHEDULE_AUTO_ALERT' : 'HR_INCOMPLETE_SCHEDULE_ALERT',
        contextLabel: `Alerta Incompletude: ${targetDeptAudit.department} (${resolvedWeekStart || weekStartDate})`,
        triggeredByUserId: userId
    });

    try {
        const actionCode = isAutomated ? 'HR_INCOMPLETE_SCHEDULE_AUTO_ALERT_SENT' : 'HR_INCOMPLETE_SCHEDULE_ALERT_SENT';
        const modeLabel = isAutomated ? 'automático pós-expediente' : 'manual';
        await auditService.logAction(
            userId || 1,
            actionCode,
            `Alerta ${modeLabel} de escala incompleta enviado ao RH (${targetRecipient}) | Setor: ${targetDeptAudit.department} | Semana: ${resolvedWeekStart || weekStartDate} | Preenchimento: ${targetDeptAudit.completionRatePct}% | Assunto: "${finalSubject}"`,
            {
                entityType: 'SCHEDULE_COMPLETENESS',
                department: targetDeptAudit.department,
                weekStartDate: resolvedWeekStart || weekStartDate
            }
        );
    } catch (e) {
        console.warn('Erro ao registrar log de auditoria do envio de alerta:', e.message);
    }

    return {
        success: true,
        recipient: targetRecipient,
        cc: ccList,
        subject: finalSubject,
        audit: targetDeptAudit,
        mailResult
    };
}

module.exports = {
    resolveEffectiveDepartmentDeadline,
    evaluateSubmissionTimeliness,
    classifyAbsenceCategory,
    calculateDepartmentAbsenceImpact,
    computeSubmissionDeadlineSnapshot,
    getPhase2GovernanceReport,
    auditSectorScheduleCompleteness,
    generateIncompleteScheduleNotificationWithAI,
    sendIncompleteScheduleNotificationToHr
};

