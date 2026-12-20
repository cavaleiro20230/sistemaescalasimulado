import {
    CollaboratorPeriodData,
    CollaboratorVacation,
    DayOfWeek,
    Department,
    Holiday,
    HomeDayBracket,
    HybridBracketDistribution,
    HybridWeekdayHomeDistribution,
    HybridWorkloadReportResult,
    OccupancyModalityFilter,
    OccupancyReportResult,
    Phase1CollaboratorHybridStats,
    Phase1DateOccupancy,
    Phase1DepartmentOccupancy,
    Phase1WeekdayOccupancy,
    StatusCategory
} from '../types';

export const BUSINESS_WEEKDAYS: { key: DayOfWeek; label: string; abbr: string }[] = [
    { key: 'seg', label: 'Segunda-feira', abbr: 'Seg' },
    { key: 'ter', label: 'Terça-feira', abbr: 'Ter' },
    { key: 'qua', label: 'Quarta-feira', abbr: 'Qua' },
    { key: 'qui', label: 'Quinta-feira', abbr: 'Qui' },
    { key: 'sex', label: 'Sexta-feira', abbr: 'Sex' }
];

const JS_UTC_DAY_TO_KEY: Record<number, DayOfWeek> = {
    0: 'dom',
    1: 'seg',
    2: 'ter',
    3: 'qua',
    4: 'qui',
    5: 'sex',
    6: 'sab'
};

export function normalizeIsoDate(value: unknown): string {
    if (!value) return '';
    if (value instanceof Date) {
        return Number.isNaN(value.getTime()) ? '' : value.toISOString().split('T')[0];
    }
    const str = String(value).trim();
    if (!str) return '';
    if (str.length >= 10 && /^\d{4}-\d{2}-\d{2}/.test(str)) {
        return str.slice(0, 10);
    }
    const parsed = new Date(str);
    return Number.isNaN(parsed.getTime()) ? '' : parsed.toISOString().split('T')[0];
}

export function getMondayOfIsoDate(isoDate: string): string {
    const normalized = normalizeIsoDate(isoDate);
    if (!normalized) return '';
    const d = new Date(`${normalized}T00:00:00Z`);
    const day = d.getUTCDay(); // 0=Sun..6=Sat
    const diffToMonday = day === 0 ? -6 : 1 - day;
    d.setUTCDate(d.getUTCDate() + diffToMonday);
    return d.toISOString().split('T')[0];
}

export function enumerateDatesInRange(startDate: string, endDate: string): string[] {
    const startNorm = normalizeIsoDate(startDate);
    const endNorm = normalizeIsoDate(endDate);
    if (!startNorm || !endNorm || startNorm > endNorm) return [];

    const dates: string[] = [];
    const current = new Date(`${startNorm}T00:00:00Z`);
    const end = new Date(`${endNorm}T00:00:00Z`);

    while (current <= end && dates.length < 370) {
        dates.push(current.toISOString().split('T')[0]);
        current.setUTCDate(current.getUTCDate() + 1);
    }
    return dates;
}

export function getDayKeyFromIsoDate(isoDate: string): DayOfWeek {
    const d = new Date(`${isoDate}T00:00:00Z`);
    return JS_UTC_DAY_TO_KEY[d.getUTCDay()] || 'seg';
}

export function classifyStatus(status: string | null | undefined): StatusCategory {
    const upper = (status || '').trim().toUpperCase();
    if (!upper || upper === '--' || upper === '-') {
        return 'unscheduled';
    }
    if (upper === 'FEMAR' || upper === 'PRESENCIAL' || upper === 'P' || upper.includes('FEMAR') || upper.includes('PRESENCIAL')) {
        return 'presencial_femar';
    }
    if (upper === 'HOME' || upper === 'HOME OFFICE' || upper === 'REMOTO' || upper === 'HO' || upper.includes('HOME') || upper.includes('REMOTO')) {
        return 'home';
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
        upper === 'FALTA' ||
        upper === 'FOLGA' ||
        upper === 'AFASTAMENTO' ||
        upper === 'COMPENSAÇÃO' ||
        upper === 'COMPENSACAO' ||
        upper === 'CURSO' ||
        upper.includes('ATESTADO') ||
        upper.includes('LICENÇ') ||
        upper.includes('LICENC') ||
        upper.includes('FALTA') ||
        upper.includes('FOLGA')
    ) {
        return 'leave';
    }
    return 'presencial_other';
}

export function isNonWorkingCategory(category: StatusCategory): boolean {
    return category === 'holiday' || category === 'vacation' || category === 'leave';
}

function matchesModalityFilter(status: string, category: StatusCategory, modality: OccupancyModalityFilter): boolean {
    const filterNorm = (modality || 'FEMAR').trim().toUpperCase();
    if (filterNorm === 'FEMAR') {
        return category === 'presencial_femar';
    }
    if (filterNorm === 'PRESENCIAL_ALL') {
        return category === 'presencial_femar' || category === 'presencial_other';
    }
    if (filterNorm === 'HOME') {
        return category === 'home';
    }
    return status.trim().toUpperCase() === filterNorm;
}

interface ResolvedDayCell {
    status: string;
    category: StatusCategory;
    source: 'schedule' | 'vacation' | 'holiday' | 'unscheduled';
}

function buildLookupStructures(
    collaborators: CollaboratorPeriodData[],
    holidays: Holiday[],
    vacations: CollaboratorVacation[]
) {
    // Map: collabId -> weekStartIso -> DailySchedule
    const scheduleByCollabWeek = new Map<number, Map<string, Record<string, string>>>();
    collaborators.forEach(c => {
        const weekMap = new Map<string, Record<string, string>>();
        (c.schedules || []).forEach(s => {
            const ws = normalizeIsoDate(s.week_start_date);
            if (ws) {
                weekMap.set(ws, s as unknown as Record<string, string>);
            }
        });
        scheduleByCollabWeek.set(c.id, weekMap);
    });

    // Map: isoDate -> Holiday (active only, preferring NACIONAL)
    const holidayByDate = new Map<string, Holiday>();
    (holidays || []).forEach(h => {
        if (h.active === false || h.active === 0) return;
        const iso = normalizeIsoDate(h.holiday_date);
        if (!iso) return;
        const existing = holidayByDate.get(iso);
        if (!existing || (existing.scope !== 'NACIONAL' && h.scope === 'NACIONAL')) {
            holidayByDate.set(iso, h);
        }
    });

    // Map: collabId -> CollaboratorVacation[] (active only)
    const vacationsByCollab = new Map<number, CollaboratorVacation[]>();
    (vacations || []).forEach(v => {
        if (v.active === false || v.active === 0) return;
        const list = vacationsByCollab.get(v.collaborator_id) || [];
        list.push(v);
        vacationsByCollab.set(v.collaborator_id, list);
    });

    return { scheduleByCollabWeek, holidayByDate, vacationsByCollab };
}

function resolveCollaboratorDateStatus(
    collabId: number,
    isoDate: string,
    dayKey: DayOfWeek,
    weekMondayIso: string,
    lookups: ReturnType<typeof buildLookupStructures>
): ResolvedDayCell {
    const weekMap = lookups.scheduleByCollabWeek.get(collabId);
    const weekRow = weekMap?.get(weekMondayIso);
    const rawCell = weekRow?.[dayKey];

    const holiday = lookups.holidayByDate.get(isoDate);

    if (rawCell && rawCell.trim() !== '' && rawCell.trim() !== '--') {
        const trimmedCell = rawCell.trim();
        const cellCategory = classifyStatus(trimmedCell);
        if (holiday && cellCategory === 'vacation') {
            const holStatus = holiday.default_status || 'FERIADO';
            return {
                status: holStatus,
                category: classifyStatus(holStatus) === 'unscheduled' ? 'holiday' : classifyStatus(holStatus),
                source: 'holiday'
            };
        }
        return {
            status: trimmedCell,
            category: cellCategory,
            source: 'schedule'
        };
    }

    if (holiday) {
        const holStatus = holiday.default_status || 'FERIADO';
        return {
            status: holStatus,
            category: classifyStatus(holStatus) === 'unscheduled' ? 'holiday' : classifyStatus(holStatus),
            source: 'holiday'
        };
    }

    const collabVacations = lookups.vacationsByCollab.get(collabId);
    if (collabVacations && collabVacations.length > 0) {
        const isWeekend = dayKey === 'sab' || dayKey === 'dom';
        const matchedVac = collabVacations.find(v => {
            const vStart = normalizeIsoDate(v.start_date);
            const vEnd = normalizeIsoDate(v.end_date);
            if (!vStart || !vEnd) return false;
            if (isoDate < vStart || isoDate > vEnd) return false;
            if (isWeekend && !(v.include_weekends === true || v.include_weekends === 1)) return false;
            return true;
        });
        if (matchedVac) {
            const vacStatus = matchedVac.status_name || 'FÉRIAS';
            return {
                status: vacStatus,
                category: classifyStatus(vacStatus) === 'unscheduled' ? 'vacation' : classifyStatus(vacStatus),
                source: 'vacation'
            };
        }
    }

    return {
        status: '--',
        category: 'unscheduled',
        source: 'unscheduled'
    };
}

export function computeOccupancyReport(params: {
    collaborators: CollaboratorPeriodData[];
    departments: Department[];
    holidays: Holiday[];
    vacations: CollaboratorVacation[];
    startDate: string;
    endDate: string;
    departmentFilter: string;
    modalityFilter: OccupancyModalityFilter;
    activeWeekdayKeys?: DayOfWeek[];
}): OccupancyReportResult {
    const {
        collaborators,
        departments,
        holidays,
        vacations,
        startDate,
        endDate,
        departmentFilter,
        modalityFilter,
        activeWeekdayKeys
    } = params;

    const scopedCollabs = (collaborators || []).filter(c =>
        departmentFilter === 'TODOS' ? true : c.department === departmentFilter
    );

    const activeDaysList = (activeWeekdayKeys && activeWeekdayKeys.length > 0
        ? BUSINESS_WEEKDAYS.filter(w => activeWeekdayKeys.includes(w.key))
        : BUSINESS_WEEKDAYS);
    const activeDaySet = new Set<DayOfWeek>(activeDaysList.map(w => w.key));

    const allDates = enumerateDatesInRange(startDate, endDate).filter(iso => activeDaySet.has(getDayKeyFromIsoDate(iso)));
    const lookups = buildLookupStructures(scopedCollabs, holidays, vacations);

    const deptCapacityMap = new Map<string, number | null>();
    (departments || []).forEach(d => {
        deptCapacityMap.set(d.name, d.physical_capacity != null && d.physical_capacity > 0 ? Number(d.physical_capacity) : null);
    });

    // Dept accumulators
    const deptNames = Array.from(new Set(scopedCollabs.map(c => c.department))).sort();
    const deptStatsMap = new Map<string, {
        collaboratorsCount: number;
        physicalCapacity: number | null;
        targetSlots: number;
        presencialSlots: number;
        homeSlots: number;
        absenceHolidaySlots: number;
        unscheduledSlots: number;
        applicableSlots: number;
        peakDailyTarget: number;
        activeDaysCount: number;
    }>();

    deptNames.forEach(name => {
        const count = scopedCollabs.filter(c => c.department === name).length;
        deptStatsMap.set(name, {
            collaboratorsCount: count,
            physicalCapacity: deptCapacityMap.get(name) ?? null,
            targetSlots: 0,
            presencialSlots: 0,
            homeSlots: 0,
            absenceHolidaySlots: 0,
            unscheduledSlots: 0,
            applicableSlots: 0,
            peakDailyTarget: 0,
            activeDaysCount: 0
        });
    });

    // Weekday accumulators (seg..sex)
    const weekdayAccMap = new Map<DayOfWeek, {
        occurrencesCount: number;
        targetCount: number;
        presencialCount: number;
        homeCount: number;
        absenceHolidayCount: number;
        unscheduledCount: number;
        applicableSlots: number;
        peakDateIso: string | null;
        peakDateCount: number;
        holidayDatesCount: number;
    }>();
    activeDaysList.forEach(w => {
        weekdayAccMap.set(w.key, {
            occurrencesCount: 0,
            targetCount: 0,
            presencialCount: 0,
            homeCount: 0,
            absenceHolidayCount: 0,
            unscheduledCount: 0,
            applicableSlots: 0,
            peakDateIso: null,
            peakDateCount: 0,
            holidayDatesCount: 0
        });
    });

    const byDate: Phase1DateOccupancy[] = [];
    let holidayBusinessDays = 0;

    allDates.forEach(isoDate => {
        const dayKey = getDayKeyFromIsoDate(isoDate);
        const weekMondayIso = getMondayOfIsoDate(isoDate);
        const dayMeta = BUSINESS_WEEKDAYS.find(w => w.key === dayKey) || { key: dayKey, label: dayKey, abbr: dayKey };
        const holiday = lookups.holidayByDate.get(isoDate) || null;
        if (holiday) holidayBusinessDays++;

        let dayTarget = 0;
        let dayPresencial = 0;
        let dayHome = 0;
        let dayAbsenceHoliday = 0;
        let dayUnscheduled = 0;
        let dayApplicable = 0;

        const dayDeptTarget = new Map<string, number>();
        const dayDeptApplicable = new Map<string, number>();

        scopedCollabs.forEach(c => {
            const cell = resolveCollaboratorDateStatus(c.id, isoDate, dayKey, weekMondayIso, lookups);
            const deptAcc = deptStatsMap.get(c.department)!;

            const isNonWork = isNonWorkingCategory(cell.category);
            if (isNonWork) {
                dayAbsenceHoliday++;
                deptAcc.absenceHolidaySlots++;
            } else {
                dayApplicable++;
                deptAcc.applicableSlots++;
                dayDeptApplicable.set(c.department, (dayDeptApplicable.get(c.department) || 0) + 1);

                if (cell.category === 'unscheduled') {
                    dayUnscheduled++;
                    deptAcc.unscheduledSlots++;
                }
            }

            if (cell.category === 'presencial_femar' || cell.category === 'presencial_other') {
                dayPresencial++;
                deptAcc.presencialSlots++;
            }
            if (cell.category === 'home') {
                dayHome++;
                deptAcc.homeSlots++;
            }

            if (matchesModalityFilter(cell.status, cell.category, modalityFilter)) {
                dayTarget++;
                deptAcc.targetSlots++;
                dayDeptTarget.set(c.department, (dayDeptTarget.get(c.department) || 0) + 1);
            }
        });

        deptNames.forEach(name => {
            const deptAcc = deptStatsMap.get(name)!;
            const dTarget = dayDeptTarget.get(name) || 0;
            const dApp = dayDeptApplicable.get(name) || 0;
            if (dApp > 0) {
                deptAcc.activeDaysCount++;
            }
            if (dTarget > deptAcc.peakDailyTarget) {
                deptAcc.peakDailyTarget = dTarget;
            }
        });

        const occupancyPct = dayApplicable > 0 ? (dayTarget / dayApplicable) * 100 : 0;

        byDate.push({
            dateIso: isoDate,
            dayKey,
            dayLabel: dayMeta.label,
            isOfficialHoliday: Boolean(holiday),
            holidayName: holiday?.name || null,
            totalCollaborators: scopedCollabs.length,
            targetCount: dayTarget,
            presencialCount: dayPresencial,
            homeCount: dayHome,
            absenceHolidayCount: dayAbsenceHoliday,
            unscheduledCount: dayUnscheduled,
            applicableSlots: dayApplicable,
            occupancyPct
        });

        const wAcc = weekdayAccMap.get(dayKey);
        if (wAcc) {
            wAcc.occurrencesCount++;
            wAcc.targetCount += dayTarget;
            wAcc.presencialCount += dayPresencial;
            wAcc.homeCount += dayHome;
            wAcc.absenceHolidayCount += dayAbsenceHoliday;
            wAcc.unscheduledCount += dayUnscheduled;
            wAcc.applicableSlots += dayApplicable;
            if (holiday && dayApplicable === 0) {
                wAcc.holidayDatesCount++;
            }
            if (dayTarget >= wAcc.peakDateCount) {
                wAcc.peakDateCount = dayTarget;
                wAcc.peakDateIso = isoDate;
            }
        }
    });

    const byWeekday: Phase1WeekdayOccupancy[] = activeDaysList.map(w => {
        const acc = weekdayAccMap.get(w.key)!;
        const occ = Math.max(1, acc.occurrencesCount);
        const avgTargetPerDay = acc.occurrencesCount > 0 ? acc.targetCount / occ : 0;
        const avgApplicablePerDay = acc.occurrencesCount > 0 ? acc.applicableSlots / occ : 0;
        const occupancyPct = acc.applicableSlots > 0 ? (acc.targetCount / acc.applicableSlots) * 100 : 0;

        return {
            dayKey: w.key,
            dayLabel: w.label,
            dayAbbr: w.abbr,
            occurrencesCount: acc.occurrencesCount,
            collaboratorsCount: scopedCollabs.length,
            targetCount: acc.targetCount,
            presencialCount: acc.presencialCount,
            homeCount: acc.homeCount,
            absenceHolidayCount: acc.absenceHolidayCount,
            unscheduledCount: acc.unscheduledCount,
            applicableSlots: acc.applicableSlots,
            avgTargetPerDay,
            avgApplicablePerDay,
            occupancyPct,
            peakDateIso: acc.peakDateIso,
            peakDateCount: acc.peakDateCount,
            isHolidayAllDates: acc.occurrencesCount > 0 && acc.holidayDatesCount === acc.occurrencesCount
        };
    });

    const byDepartment: Phase1DepartmentOccupancy[] = deptNames.map(name => {
        const acc = deptStatsMap.get(name)!;
        const occupancyPct = acc.applicableSlots > 0 ? (acc.targetSlots / acc.applicableSlots) * 100 : 0;
        const divisor = acc.activeDaysCount > 0 ? acc.activeDaysCount : Math.max(1, allDates.length);
        const avgDailyTarget = acc.targetSlots / divisor;
        const cap = acc.physicalCapacity;

        return {
            department: name,
            collaboratorsCount: acc.collaboratorsCount,
            physicalCapacity: cap,
            targetSlots: acc.targetSlots,
            presencialSlots: acc.presencialSlots,
            homeSlots: acc.homeSlots,
            absenceHolidaySlots: acc.absenceHolidaySlots,
            unscheduledSlots: acc.unscheduledSlots,
            applicableSlots: acc.applicableSlots,
            occupancyPct,
            avgDailyTarget,
            peakDailyTarget: acc.peakDailyTarget,
            capacityUtilizationAvgPct: cap && cap > 0 ? (avgDailyTarget / cap) * 100 : null,
            capacityUtilizationPeakPct: cap && cap > 0 ? (acc.peakDailyTarget / cap) * 100 : null
        };
    }).sort((a, b) => b.occupancyPct - a.occupancyPct || a.department.localeCompare(b.department));

    const totalTargetSlots = byDate.reduce((s, d) => s + d.targetCount, 0);
    const totalApplicableSlots = byDate.reduce((s, d) => s + d.applicableSlots, 0);
    const totalUnscheduledSlots = byDate.reduce((s, d) => s + d.unscheduledCount, 0);
    const totalAbsenceHolidaySlots = byDate.reduce((s, d) => s + d.absenceHolidayCount, 0);
    const overallOccupancyPct = totalApplicableSlots > 0 ? (totalTargetSlots / totalApplicableSlots) * 100 : 0;

    const activeBusinessDays = byDate.filter(d => d.applicableSlots > 0).length;
    const avgDailyTarget = activeBusinessDays > 0 ? totalTargetSlots / activeBusinessDays : 0;

    const peakDate = byDate.length > 0
        ? byDate.reduce<Phase1DateOccupancy | null>((best, curr) => {
            if (!best) return curr;
            if (curr.targetCount !== best.targetCount) return curr.targetCount > best.targetCount ? curr : best;
            return curr.occupancyPct > best.occupancyPct ? curr : best;
        }, null)
        : null;

    const peakWeekday = byWeekday.length > 0
        ? byWeekday.reduce<Phase1WeekdayOccupancy | null>((best, curr) => {
            if (!best) return curr;
            if (curr.occupancyPct !== best.occupancyPct) return curr.occupancyPct > best.occupancyPct ? curr : best;
            return curr.avgTargetPerDay > best.avgTargetPerDay ? curr : best;
        }, null)
        : null;

    // Total configured capacity across visible departments (only when ALL visible departments have capacity configured, or sum of configured ones if single/partial)
    const configuredCaps = byDepartment.filter(d => d.physicalCapacity != null && d.physicalCapacity > 0);
    const totalConfiguredCapacity = configuredCaps.length > 0
        ? configuredCaps.reduce((sum, d) => sum + (d.physicalCapacity || 0), 0)
        : null;

    const overallCapacityUtilizationAvgPct = totalConfiguredCapacity && totalConfiguredCapacity > 0
        ? (avgDailyTarget / totalConfiguredCapacity) * 100
        : null;
    const overallCapacityUtilizationPeakPct = totalConfiguredCapacity && totalConfiguredCapacity > 0 && peakDate
        ? (peakDate.targetCount / totalConfiguredCapacity) * 100
        : null;

    return {
        startDate,
        endDate,
        totalBusinessDays: allDates.length,
        holidayBusinessDays,
        totalCollaborators: scopedCollabs.length,
        totalTargetSlots,
        totalApplicableSlots,
        totalUnscheduledSlots,
        totalAbsenceHolidaySlots,
        overallOccupancyPct,
        avgDailyTarget,
        peakDate,
        peakWeekday,
        totalConfiguredCapacity,
        overallCapacityUtilizationAvgPct,
        overallCapacityUtilizationPeakPct,
        byWeekday,
        byDate,
        byDepartment
    };
}

export function getHomeDayBracket(homeDays: number): Exclude<HomeDayBracket, 'ALL'> {
    if (homeDays <= 0) return '0';
    if (homeDays <= 2) return '1-2';
    if (homeDays <= 5) return '3-5';
    return '6+';
}

export function computeHybridWorkloadReport(params: {
    collaborators: CollaboratorPeriodData[];
    holidays: Holiday[];
    vacations: CollaboratorVacation[];
    startDate: string;
    endDate: string;
    departmentFilter: string;
    collaboratorQuery: string;
    bracketFilter: HomeDayBracket;
    activeWeekdayKeys?: DayOfWeek[];
}): HybridWorkloadReportResult {
    const {
        collaborators,
        holidays,
        vacations,
        startDate,
        endDate,
        departmentFilter,
        collaboratorQuery,
        bracketFilter,
        activeWeekdayKeys
    } = params;

    const deptScopedCollabs = (collaborators || []).filter(c =>
        departmentFilter === 'TODOS' ? true : c.department === departmentFilter
    );

    const activeDaysList = (activeWeekdayKeys && activeWeekdayKeys.length > 0
        ? BUSINESS_WEEKDAYS.filter(w => activeWeekdayKeys.includes(w.key))
        : BUSINESS_WEEKDAYS);
    const activeDaySet = new Set<DayOfWeek>(activeDaysList.map(w => w.key));
    const allDates = enumerateDatesInRange(startDate, endDate).filter(iso => activeDaySet.has(getDayKeyFromIsoDate(iso)));
    const lookups = buildLookupStructures(deptScopedCollabs, holidays, vacations);

    const searchNorm = (collaboratorQuery || '').trim().toLowerCase();

    const allStats: Phase1CollaboratorHybridStats[] = deptScopedCollabs.map(c => {
        let presencialDays = 0;
        let homeDays = 0;
        let homeMonDays = 0;
        let homeFriDays = 0;
        let applicableDays = 0;
        let absenceHolidayDays = 0;
        let unscheduledDays = 0;

        allDates.forEach(isoDate => {
            const dayKey = getDayKeyFromIsoDate(isoDate);
            const weekMondayIso = getMondayOfIsoDate(isoDate);
            const cell = resolveCollaboratorDateStatus(c.id, isoDate, dayKey, weekMondayIso, lookups);

            if (isNonWorkingCategory(cell.category)) {
                absenceHolidayDays++;
            } else {
                applicableDays++;
                if (cell.category === 'unscheduled') {
                    unscheduledDays++;
                }
            }

            if (cell.category === 'presencial_femar' || cell.category === 'presencial_other') {
                presencialDays++;
            } else if (cell.category === 'home') {
                homeDays++;
                if (dayKey === 'seg') homeMonDays++;
                if (dayKey === 'sex') homeFriDays++;
            }
        });

        const homeMonFriDays = homeMonDays + homeFriDays;
        const homeMonFriConcentrationPct = homeDays > 0 ? (homeMonFriDays / homeDays) * 100 : 0;
        const homeSharePct = applicableDays > 0 ? (homeDays / applicableDays) * 100 : 0;

        return {
            collaboratorId: c.id,
            name: c.name,
            department: c.department,
            presencialDays,
            homeDays,
            homeMonDays,
            homeFriDays,
            homeMonFriDays,
            homeMonFriConcentrationPct,
            applicableDays,
            homeSharePct,
            absenceHolidayDays,
            unscheduledDays,
            bracket: getHomeDayBracket(homeDays)
        };
    });

    // Apply collaborator search & bracket filter
    const searchFiltered = searchNorm
        ? allStats.filter(item =>
            item.name.toLowerCase().includes(searchNorm) ||
            item.department.toLowerCase().includes(searchNorm)
        )
        : allStats;

    const bracketLabels: { bracket: Exclude<HomeDayBracket, 'ALL'>; label: string }[] = [
        { bracket: '0', label: '0 dias HOME' },
        { bracket: '1-2', label: '1 a 2 dias HOME' },
        { bracket: '3-5', label: '3 a 5 dias HOME' },
        { bracket: '6+', label: '6+ dias HOME' }
    ];

    const bracketDistribution: HybridBracketDistribution[] = bracketLabels.map(b => {
        const count = searchFiltered.filter(item => item.bracket === b.bracket).length;
        return {
            bracket: b.bracket,
            label: b.label,
            collaboratorsCount: count,
            sharePct: searchFiltered.length > 0 ? (count / searchFiltered.length) * 100 : 0
        };
    });

    const filteredCollaborators = (bracketFilter === 'ALL'
        ? searchFiltered
        : searchFiltered.filter(item => item.bracket === bracketFilter)
    ).sort((a, b) => b.homeDays - a.homeDays || b.homeMonFriConcentrationPct - a.homeMonFriConcentrationPct || a.name.localeCompare(b.name));

    const filteredIdSet = new Set(filteredCollaborators.map(c => c.collaboratorId));
    const weekdayHomeMap = new Map<DayOfWeek, number>();
    activeDaysList.forEach(w => weekdayHomeMap.set(w.key, 0));

    deptScopedCollabs.forEach(c => {
        if (!filteredIdSet.has(c.id)) return;
        allDates.forEach(isoDate => {
            const dayKey = getDayKeyFromIsoDate(isoDate);
            const weekMondayIso = getMondayOfIsoDate(isoDate);
            const cell = resolveCollaboratorDateStatus(c.id, isoDate, dayKey, weekMondayIso, lookups);
            if (cell.category === 'home') {
                weekdayHomeMap.set(dayKey, (weekdayHomeMap.get(dayKey) || 0) + 1);
            }
        });
    });

    const totalHomeDays = filteredCollaborators.reduce((sum, item) => sum + item.homeDays, 0);
    const totalPresencialDays = filteredCollaborators.reduce((sum, item) => sum + item.presencialDays, 0);
    const totalHomeMonFriDays = filteredCollaborators.reduce((sum, item) => sum + item.homeMonFriDays, 0);

    const avgHomeDaysPerCollaborator = filteredCollaborators.length > 0
        ? totalHomeDays / filteredCollaborators.length
        : 0;
    const avgPresencialDaysPerCollaborator = filteredCollaborators.length > 0
        ? totalPresencialDays / filteredCollaborators.length
        : 0;
    const overallMonFriConcentrationPct = totalHomeDays > 0
        ? (totalHomeMonFriDays / totalHomeDays) * 100
        : 0;
    const highMonFriConcentrationCount = filteredCollaborators.filter(
        item => item.homeDays > 0 && item.homeMonFriConcentrationPct > 50
    ).length;

    const weekdayHomeDistribution: HybridWeekdayHomeDistribution[] = activeDaysList.map(w => {
        const count = weekdayHomeMap.get(w.key) || 0;
        return {
            dayKey: w.key,
            dayLabel: w.label,
            dayAbbr: w.abbr,
            homeCount: count,
            shareOfHomePct: totalHomeDays > 0 ? (count / totalHomeDays) * 100 : 0,
            isMonOrFri: w.key === 'seg' || w.key === 'sex'
        };
    });

    return {
        startDate,
        endDate,
        totalBusinessDays: allDates.length,
        totalCollaborators: deptScopedCollabs.length,
        filteredCollaboratorsCount: filteredCollaborators.length,
        avgHomeDaysPerCollaborator,
        avgPresencialDaysPerCollaborator,
        totalHomeDays,
        totalPresencialDays,
        totalHomeMonFriDays,
        overallMonFriConcentrationPct,
        highMonFriConcentrationCount,
        collaborators: filteredCollaborators,
        bracketDistribution,
        weekdayHomeDistribution
    };
}

export function downloadCsvReport(filename: string, headers: string[], rows: (string | number)[][]) {
    const escapeCell = (val: string | number) => {
        const str = String(val ?? '');
        if (str.includes(';') || str.includes('"') || str.includes('\n')) {
            return `"${str.replace(/"/g, '""')}"`;
        }
        return str;
    };

    const lines = [
        headers.map(escapeCell).join(';'),
        ...rows.map(row => row.map(escapeCell).join(';'))
    ];

    const csvContent = '\uFEFF' + lines.join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}
