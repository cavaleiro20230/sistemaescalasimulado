
import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import Modal from './Modal';
import { Collaborator, ScheduleStatusOption, DayOfWeek, AppSettings, AuditLog, User, CollaboratorPeriodData, Holiday, Phase1AnalyticsPayload, OccupancyModalityFilter, Phase2GovernancePayload } from '../types';
import { PrintIcon, PdfIcon, SpinnerIcon, UsersIcon, BuildingOfficeIcon, HomeIcon, ClipboardCopyIcon, InformationCircleIcon, EyeIcon, EyeOffIcon, MailIcon, CalendarIcon } from './Icons';
import { PieChart, Pie, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, Cell } from 'recharts';
import OccupancyReportView from './reports/OccupancyReportView';
import HybridWorkloadReportView from './reports/HybridWorkloadReportView';
import ManagerAdherenceReportView from './reports/ManagerAdherenceReportView';
import AbsenceImpactReportView from './reports/AbsenceImpactReportView';

interface ReportsModalProps {
    isOpen: boolean;
    onClose: () => void;
    collaborators: Collaborator[];
    scheduleStatusOptions: ScheduleStatusOption[];
    weekStartDate: string;
    weekEndDate: string;
    displayedWeekdays: { key: DayOfWeek; label: string; abbr: string; }[];
    appSettings: AppSettings | null;
    auditLogs: AuditLog[];
    onFetchAuditLogs: () => void;
    isLoadingAudit: boolean;
    canReadAuditLog: boolean;
    apiFetch: (endpoint: string, options?: RequestInit) => Promise<any>;
    canSendHrReportEmail: boolean; // Nova prop para controlar a visibilidade do botão de e-mail do RH
    canReadPayrollOnly?: boolean;
    currentUser: User | null;
}

type ReportType = 'all' | 'occupancy' | 'hybrid-load' | 'manager-adherence' | 'absence-impact' | 'summary' | 'users' | 'exceptions' | 'audit' | 'status-distribution' | 'payroll' | 'manual-payroll';

const MetricCard = ({ title, value, icon: Icon }: { title: string; value: string | number; icon: React.ComponentType<{className?: string}> }) => (
    <div className="bg-white p-5 rounded-xl border border-gray-100 shadow-sm flex items-center gap-4 transition-all hover:shadow-md">
        <div className="p-3 bg-indigo-50 text-indigo-600 rounded-lg">
            <Icon className="w-6 h-6" />
        </div>
        <div>
            <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">{title}</p>
            <p className="text-2xl font-black text-gray-900 mt-0.5">{value}</p>
        </div>
    </div>
);

const getIconForStatus = (status: string) => {
    const s = status.toUpperCase();
    if (s === 'HOME') return HomeIcon;
    if (s === 'FEMAR') return BuildingOfficeIcon;
    return ClipboardCopyIcon;
};


const CustomizedAxisTick = (props: any) => {
    const { x, y, payload, dy } = props;
    return (
        <g transform={`translate(${x},${y})`}>
            <text
                x={0}
                y={0}
                dy={dy || 16}
                textAnchor="end"
                fill="#475569"
                fontSize={11}
                fontWeight={600}
                transform="rotate(-45)"
                style={{ fontFamily: 'Inter, sans-serif' }}
            >
                {payload.value.length > 22 ? `${payload.value.substring(0, 19)}...` : payload.value}
            </text>
        </g>
    );
};

const ReportsModal: React.FC<ReportsModalProps> = ({ isOpen, onClose, collaborators, scheduleStatusOptions, weekStartDate, weekEndDate, displayedWeekdays, appSettings, auditLogs, onFetchAuditLogs, isLoadingAudit, canReadAuditLog, apiFetch, canSendHrReportEmail, canReadPayrollOnly, currentUser }) => {
    // Filters State
    const [startDate, setStartDate] = useState(weekStartDate);
    const [endDate, setEndDate] = useState(weekEndDate);
    const [selectedStatus, setSelectedStatus] = useState<string>('HOME');
    
    // Determine available departments for the user
    const availableDepartments = useMemo(() => {
        const allDepts = Array.from(new Set(collaborators.map(c => c.department))).sort();
        if (!currentUser || currentUser.isSuperAdmin || currentUser.permissions.includes('schedule:read:all') || currentUser.permissions.includes('reports:read:all')) {
            return ['TODOS', ...allDepts];
        }
        
        const userDept = currentUser.department;
        const managedDepts = currentUser.managed_departments || [];
        const allowed = new Set([userDept, ...managedDepts]);
        
        const filtered = allDepts.filter(d => allowed.has(d));
        return filtered.length > 1 ? ['TODOS', ...filtered] : filtered;
    }, [collaborators, currentUser]);

    const [selectedDepartment, setSelectedDepartment] = useState<string>(availableDepartments[0] || 'TODOS');
    const [reportType, setReportType] = useState<ReportType>(canReadPayrollOnly ? 'payroll' : 'all');
    const [manualPayrollInputs, setManualPayrollInputs] = useState<Record<number, { atrasos: string, adicNoturno: string, observacoes: string, salario: string }>>({});
    const [isEditingPayroll, setIsEditingPayroll] = useState(false);
    const [payrollOverrides, setPayrollOverrides] = useState<Record<number, Record<string, string>>>({});
    const [globalShiftRate, setGlobalShiftRate] = useState<number>(0);
    const [isSendingToHr, setIsSendingToHr] = useState(false);
    const [showSendToHrModal, setShowSendToHrModal] = useState(false);
    const [sendToHrMessage, setSendToHrMessage] = useState('');
    const [chartLabelOffset, setChartLabelOffset] = useState(30);
    const [chartLabelHeight, setChartLabelHeight] = useState(180);
    const [pieRadius, setPieRadius] = useState(85);
    const [pieChartHeight, setPieChartHeight] = useState(450);
    const [pieLegendOffset, setPieLegendOffset] = useState(30);
    const [barLegendOffset, setBarLegendOffset] = useState(50);
    const [showChartAdjustments, setShowChartAdjustments] = useState(false);
    const [isPreviewMode, setIsPreviewMode] = useState(false);

    useEffect(() => {
        if (isOpen && reportType === 'audit' && auditLogs.length === 0 && canReadAuditLog) {
            onFetchAuditLogs();
        }
    }, [isOpen, reportType, onFetchAuditLogs, auditLogs.length, canReadAuditLog]);

    const statusColorsMap = useMemo(() => {
        return scheduleStatusOptions.reduce((acc, option) => {
            acc[option.name] = { 
                bg: option.backgroundColor, 
                text: option.textColor, 
                border: option.borderColor 
            };
            return acc;
        }, {} as Record<string, { bg: string, text: string, border: string }>);
    }, [scheduleStatusOptions]);
     const defaultColor = { bg: 'bg-white', text: 'text-gray-700', border: 'border-transparent' };

    const CHART_COLORS = [
        '#1e293b', // Slate 800
        '#4f46e5', // Indigo 600
        '#10b981', // Emerald 500
        '#f59e0b', // Amber 500
        '#ef4444', // Red 500
        '#8b5cf6', // Violet 500
        '#ec4899', // Pink 500
        '#06b6d4'  // Cyan 500
    ];

    const [isLoadingPdf, setIsLoadingPdf] = useState(false);
    const [isSendingEmail, setIsSendingEmail] = useState(false);
    const [isSendingHrEmail, setIsSendingHrEmail] = useState(false);
    const [periodCollaborators, setPeriodCollaborators] = useState<CollaboratorPeriodData[]>([]);
    const [periodHolidays, setPeriodHolidays] = useState<Holiday[]>([]);
    const [isLoadingPeriodData, setIsLoadingPeriodData] = useState(false);
    const [phase1Analytics, setPhase1Analytics] = useState<Phase1AnalyticsPayload | null>(null);
    const [isLoadingPhase1, setIsLoadingPhase1] = useState(false);
    const [phase1Error, setPhase1Error] = useState<string | null>(null);
    const [occupancyModality, setOccupancyModality] = useState<OccupancyModalityFilter>('FEMAR');
    const [phase2Governance, setPhase2Governance] = useState<Phase2GovernancePayload | null>(null);
    const [isLoadingPhase2, setIsLoadingPhase2] = useState(false);
    const [phase2Error, setPhase2Error] = useState<string | null>(null);
    const [totvsStatus, setTotvsStatus] = useState<{
        totvs_enabled?: boolean;
        isOnline?: boolean;
        statusText?: string;
        statusMessage?: string;
        alertMessage?: string | null;
        totvs_last_sync?: string | null;
        permittedUsersCount?: number;
        totalUsersCount?: number;
        hasUserTotvsPermission?: boolean;
        isLoading?: boolean;
        error?: string | null;
    }>({ isLoading: true });

    useEffect(() => {
        if (!isOpen) return;

        let isMounted = true;
        setTotvsStatus(prev => ({ ...prev, isLoading: true, error: null }));

        const loadTotvsIntegrationInfo = async () => {
            try {
                let statusRes: any = null;
                try {
                    statusRes = await apiFetch('/totvs/status');
                } catch (err: any) {
                    statusRes = { totvs_enabled: true, isOnline: false, errorPermission: true };
                }

                let permittedUsersCount = 0;
                let totalUsersCount = 0;
                let hasUserTotvsPermission = false;

                if (currentUser) {
                    hasUserTotvsPermission = !!(
                        currentUser.isSuperAdmin || 
                        (currentUser.permissions || []).includes('totvs:manage') || 
                        (currentUser.permissions || []).includes('totvs:sync') ||
                        (currentUser.permissions || []).includes('users:manage')
                    );
                }

                if (currentUser?.isSuperAdmin || (currentUser?.permissions || []).includes('users:manage')) {
                    try {
                        const permData = await apiFetch('/permissions/totvs-users');
                        if (Array.isArray(permData)) {
                            totalUsersCount = permData.length;
                            permittedUsersCount = permData.filter((u: any) => u.totvs_manage || u.totvs_sync).length;
                        }
                    } catch (e) {
                        console.warn('Could not fetch totvs permissions list:', e);
                    }
                }

                if (isMounted) {
                    setTotvsStatus({
                        totvs_enabled: statusRes?.totvs_enabled ?? false,
                        isOnline: statusRes?.isOnline ?? false,
                        statusText: statusRes?.statusText || (statusRes?.totvs_enabled ? 'Ativo' : 'Desativado'),
                        statusMessage: statusRes?.statusMessage || '',
                        alertMessage: statusRes?.alertMessage || null,
                        totvs_last_sync: statusRes?.totvs_last_sync || null,
                        permittedUsersCount,
                        totalUsersCount,
                        hasUserTotvsPermission,
                        isLoading: false
                    });
                }
            } catch (error: any) {
                if (isMounted) {
                    setTotvsStatus({ isLoading: false, error: error.message });
                }
            }
        };

        loadTotvsIntegrationInfo();

        return () => { isMounted = false; };
    }, [isOpen, apiFetch, currentUser]);

    const fetchPeriodData = useCallback(async () => {
        if (!startDate || !endDate) return;
        setIsLoadingPeriodData(true);
        try {
            const data = await apiFetch(`/data/period?startDate=${startDate}&endDate=${endDate}`);
            setPeriodCollaborators(Array.isArray(data) ? data : []);
        } catch (error) {
            console.error('Erro ao buscar dados do período:', error);
        } finally {
            setIsLoadingPeriodData(false);
        }
    }, [startDate, endDate, apiFetch]);

    useEffect(() => {
        if (isOpen && (reportType === 'all' || reportType === 'users')) {
            fetchPeriodData();
        }
    }, [isOpen, reportType, fetchPeriodData]);

    const fetchPhase1Analytics = useCallback(async () => {
        if (!startDate || !endDate) return;
        setIsLoadingPhase1(true);
        setPhase1Error(null);
        try {
            const data = await apiFetch(`/reports/phase1-analytics?startDate=${startDate}&endDate=${endDate}`);
            setPhase1Analytics(data || null);
        } catch (error: any) {
            console.error('Erro ao buscar dados analíticos Fase 1:', error);
            setPhase1Error(error?.message || 'Erro ao carregar dados gerenciais.');
        } finally {
            setIsLoadingPhase1(false);
        }
    }, [startDate, endDate, apiFetch]);

    useEffect(() => {
        if (isOpen && (reportType === 'occupancy' || reportType === 'hybrid-load')) {
            fetchPhase1Analytics();
        }
    }, [isOpen, reportType, fetchPhase1Analytics]);

    const fetchPhase2Governance = useCallback(async () => {
        if (!startDate || !endDate) return;
        setIsLoadingPhase2(true);
        setPhase2Error(null);
        try {
            const data = await apiFetch(`/reports/phase2-governance?startDate=${startDate}&endDate=${endDate}`);
            setPhase2Governance(data || null);
        } catch (error: any) {
            console.error('Erro ao buscar dados de governança Fase 2:', error);
            setPhase2Error(error?.message || 'Erro ao carregar dados de governança e capacidade.');
        } finally {
            setIsLoadingPhase2(false);
        }
    }, [startDate, endDate, apiFetch]);

    useEffect(() => {
        if (isOpen && (reportType === 'manager-adherence' || reportType === 'absence-impact')) {
            fetchPhase2Governance();
        }
    }, [isOpen, reportType, fetchPhase2Governance]);

    const handleApplyPresetRange = useCallback((preset: 'current_week' | 'current_month' | 'current_quarter' | 'hr_cycle') => {
        const pad2 = (n: number) => String(n).padStart(2, '0');
        const toIso = (y: number, mZero: number, d: number) => `${y}-${pad2(mZero + 1)}-${pad2(d)}`;
        const now = new Date();
        const year = now.getFullYear();
        const month = now.getMonth();

        if (preset === 'current_week') {
            setStartDate(weekStartDate);
            setEndDate(weekEndDate);
            return;
        }
        if (preset === 'current_month') {
            const lastDay = new Date(year, month + 1, 0).getDate();
            setStartDate(toIso(year, month, 1));
            setEndDate(toIso(year, month, lastDay));
            return;
        }
        if (preset === 'current_quarter') {
            const quarterStartMonth = Math.floor(month / 3) * 3;
            const quarterEndMonth = quarterStartMonth + 2;
            const lastDay = new Date(year, quarterEndMonth + 1, 0).getDate();
            setStartDate(toIso(year, quarterStartMonth, 1));
            setEndDate(toIso(year, quarterEndMonth, lastDay));
            return;
        }
        const cycleStartDay = appSettings?.hr_report_period_start_day || 16;
        const cycleEndDay = appSettings?.hr_report_period_end_day || 15;
        if (cycleStartDay > cycleEndDay) {
            const prevMonthDate = new Date(year, month - 1, 1);
            setStartDate(toIso(prevMonthDate.getFullYear(), prevMonthDate.getMonth(), cycleStartDay));
            setEndDate(toIso(year, month, cycleEndDay));
        } else {
            const lastDay = new Date(year, month + 1, 0).getDate();
            setStartDate(toIso(year, month, Math.min(cycleStartDay, lastDay)));
            setEndDate(toIso(year, month, Math.min(cycleEndDay, lastDay)));
        }
    }, [weekStartDate, weekEndDate, appSettings]);

    useEffect(() => {
        if (!isOpen || !startDate || !endDate) return;
        let isMounted = true;
        fetch(`/api/holidays/public?startDate=${startDate}&endDate=${endDate}`)
            .then(res => (res.ok ? res.json() : []))
            .then(data => {
                if (isMounted) {
                    setPeriodHolidays(
                        Array.isArray(data)
                            ? data.filter((h: Holiday) => h.active !== false && h.active !== 0)
                            : []
                    );
                }
            })
            .catch(() => {
                if (isMounted) setPeriodHolidays([]);
            });
        return () => { isMounted = false; };
    }, [isOpen, startDate, endDate]);

    const formatDate = useCallback((dateString: string) => {
        if (!dateString) return '';
        // If it's just a date (YYYY-MM-DD), parse it as UTC to avoid timezone shifts
        if (dateString.length === 10 && dateString.includes('-')) {
            const [y, m, d] = dateString.split('-').map(Number);
            return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('pt-BR', { timeZone: 'UTC' });
        }
        // For other formats, try to use UTC if possible or at least ensure date-only
        return new Date(dateString).toLocaleDateString('pt-BR', { timeZone: 'UTC' });
    }, []);

    const formatDateTime = useCallback((dateString: string) => {
        if (!dateString) return '';
        return new Date(dateString).toLocaleString('pt-BR', {
            dateStyle: 'short',
            timeStyle: 'medium',
        });
    }, []);

    const filteredCollaborators = useMemo(() => {
        const allowedDepts = new Set(availableDepartments);
        return collaborators.filter(c => {
            if (selectedDepartment === 'TODOS') {
                return allowedDepts.has(c.department);
            }
            return c.department === selectedDepartment;
        });
    }, [collaborators, selectedDepartment, availableDepartments, reportType]);

    const daysInPeriod = useMemo(() => {
        if (!startDate || !endDate) return [];
        const start = new Date(startDate + 'T00:00:00');
        const end = new Date(endDate + 'T00:00:00');
        const days = [];
        let current = new Date(start);
        while (current <= end) {
            days.push(new Date(current));
            current.setDate(current.getDate() + 1);
        }
        return days;
    }, [startDate, endDate]);

    const daysInPeriodSet = useMemo(() => new Set(daysInPeriod.map(d => d.toISOString().split('T')[0])), [daysInPeriod]);

    const periodHolidayByDate = useMemo(() => {
        const map = new Map<string, Holiday>();
        periodHolidays.forEach(h => {
            const iso = (h.holiday_date || '').split('T')[0];
            if (iso && !map.has(iso)) map.set(iso, h);
        });
        return map;
    }, [periodHolidays]);

    const filteredPeriodCollaborators = useMemo(() => {
        const allowedDepts = new Set(availableDepartments);
        return periodCollaborators.filter(c => {
            if (selectedDepartment === 'TODOS') {
                return allowedDepts.has(c.department);
            }
            return c.department === selectedDepartment;
        });
    }, [periodCollaborators, selectedDepartment, availableDepartments, reportType]);

    const reportableStatusOptions = useMemo(() => {
        let options = scheduleStatusOptions.filter(s => s.name !== '--');
        if (reportType === 'users') {
            const found = options.filter(s => s.name.trim().toUpperCase() === selectedStatus.trim().toUpperCase());
            return found.length > 0 ? found : options.slice(0, 2);
        }

        const source = (filteredPeriodCollaborators && filteredPeriodCollaborators.length > 0) ? filteredPeriodCollaborators : (filteredCollaborators || []);
        const usedStatusNames = new Set<string>();

        source.forEach((c: any) => {
            if ('schedules' in c && Array.isArray(c.schedules)) {
                c.schedules.forEach((s: any) => {
                    const dayKeys: DayOfWeek[] = ['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom'];
                    dayKeys.forEach(key => {
                        const st = s[key];
                        if (st && st !== '--') usedStatusNames.add(st.trim().toUpperCase());
                    });
                });
            } else if ('schedule' in c && c.schedule) {
                displayedWeekdays.forEach(day => {
                    const st = c.schedule[day.key];
                    if (st && st !== '--') usedStatusNames.add(st.trim().toUpperCase());
                });
            }
        });

        const active = options.filter(s => usedStatusNames.has(s.name.trim().toUpperCase()));
        if (active.length === 0) {
            return options.filter(s => ['FEMAR', 'HOME', 'PRESENCIAL', 'HOME OFFICE'].includes(s.name.trim().toUpperCase())).slice(0, 2);
        }

        return active;
    }, [scheduleStatusOptions, reportType, selectedStatus, filteredPeriodCollaborators, filteredCollaborators, displayedWeekdays]);

    const generalSummary = useMemo(() => {
        const cargaPorSetor: Record<string, Record<string, number>> = {};
        let totalAgendados = 0;
        const source = filteredPeriodCollaborators.length > 0 ? filteredPeriodCollaborators : filteredCollaborators;

        source.forEach(c => {
            if (!cargaPorSetor[c.department]) {
                cargaPorSetor[c.department] = {};
                scheduleStatusOptions.forEach(s => {
                    const normalizedName = s.name.trim().toUpperCase();
                    cargaPorSetor[c.department][normalizedName] = 0;
                });
            }

            if ('schedules' in c && Array.isArray(c.schedules)) {
                // This is a CollaboratorPeriodData
                c.schedules.forEach(s => {
                    if (!s.week_start_date) return;
                    
                    let datePart = '';
                    if (typeof s.week_start_date === 'string') {
                        datePart = s.week_start_date.split('T')[0];
                    } else if ((s.week_start_date as any) instanceof Date) {
                        datePart = (s.week_start_date as unknown as Date).toISOString().split('T')[0];
                    }
                    if (!datePart) return;
                    
                    const weekStart = new Date(datePart + 'T00:00:00');
                    if (isNaN(weekStart.getTime())) return;

                    const dayKeys: DayOfWeek[] = ['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom'];
                    dayKeys.forEach((key, index) => {
                        const date = new Date(weekStart);
                        date.setDate(date.getDate() + index);
                        if (isNaN(date.getTime())) return;
                        
                        const dateStr = date.toISOString().split('T')[0];
                        if (daysInPeriodSet.has(dateStr)) {
                            const status = s[key];
                            if (status?.trim().toUpperCase() === selectedStatus?.trim().toUpperCase()) {
                                totalAgendados++;
                            }
                            if (status) {
                                const upperStatus = status.trim().toUpperCase();
                                if (cargaPorSetor[c.department].hasOwnProperty(upperStatus)) {
                                    cargaPorSetor[c.department][upperStatus]++;
                                }
                            }
                        }
                    });
                });
            } else {
                // This is a regular Collaborator (current week only)
                displayedWeekdays.forEach(day => {
                    const status = (c as any).schedule[day.key];
                    if (status?.trim().toUpperCase() === selectedStatus?.trim().toUpperCase()) {
                        totalAgendados++;
                    }
                    if (status) {
                        const upperStatus = status.trim().toUpperCase();
                        if (cargaPorSetor[c.department].hasOwnProperty(upperStatus)) {
                            cargaPorSetor[c.department][upperStatus]++;
                        }
                    }
                });
            }
        });

        const dayKeyOffset: Record<DayOfWeek, number> = { seg: 0, ter: 1, qua: 2, qui: 3, sex: 4, sab: 5, dom: 6 };
        let effectiveDaysPerCollab = 0;
        if (filteredPeriodCollaborators.length > 0) {
            effectiveDaysPerCollab = daysInPeriod.filter(d => !periodHolidayByDate.has(d.toISOString().split('T')[0])).length;
        } else if (weekStartDate) {
            const startUtc = new Date(`${weekStartDate}T00:00:00Z`);
            effectiveDaysPerCollab = displayedWeekdays.filter(day => {
                const d = new Date(startUtc);
                d.setUTCDate(startUtc.getUTCDate() + (dayKeyOffset[day.key] ?? 0));
                return !periodHolidayByDate.has(d.toISOString().split('T')[0]);
            }).length;
        } else {
            effectiveDaysPerCollab = displayedWeekdays.length;
        }

        const totalDiasUteisPossiveis = source.length * effectiveDaysPerCollab;
        const taxaAdesao = totalDiasUteisPossiveis > 0 ? (totalAgendados / totalDiasUteisPossiveis) * 100 : 0;

        return { totalAgendados, taxaAdesao, cargaPorSetor };
    }, [filteredCollaborators, filteredPeriodCollaborators, scheduleStatusOptions, displayedWeekdays, daysInPeriod, daysInPeriodSet, selectedStatus, periodHolidayByDate, weekStartDate]);

    const cargaPorUsuario = useMemo(() => {
        const data: Record<string, { department: string; statuses: Record<string, number>; statusDates: Record<string, string[]> }> = {};
        const source = filteredPeriodCollaborators.length > 0 ? filteredPeriodCollaborators : filteredCollaborators;

        source.forEach(c => {
            if (!data[c.name]) {
                data[c.name] = {
                    department: c.department,
                    statuses: {},
                    statusDates: {}
                };
                scheduleStatusOptions.forEach(s => {
                    const normalizedName = s.name.trim().toUpperCase();
                    data[c.name].statuses[normalizedName] = 0;
                    data[c.name].statusDates[normalizedName] = [];
                });
            }

            if ('schedules' in c && Array.isArray(c.schedules)) {
                // This is a CollaboratorPeriodData
                c.schedules.forEach(s => {
                    if (!s.week_start_date) return;
                    
                    let datePart = '';
                    if (typeof s.week_start_date === 'string') {
                        datePart = s.week_start_date.split('T')[0];
                    } else if ((s.week_start_date as any) instanceof Date) {
                        datePart = (s.week_start_date as unknown as Date).toISOString().split('T')[0];
                    }
                    if (!datePart) return;
                    
                    const weekStart = new Date(datePart + 'T00:00:00');
                    if (isNaN(weekStart.getTime())) return;

                    const dayKeys: DayOfWeek[] = ['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom'];
                    dayKeys.forEach((key, index) => {
                        const date = new Date(weekStart);
                        date.setDate(date.getDate() + index);
                        if (isNaN(date.getTime())) return;
                        
                        const dateStr = date.toISOString().split('T')[0];
                        if (daysInPeriodSet.has(dateStr)) {
                            const status = s[key];
                            if (status) {
                                const upperStatus = status.trim().toUpperCase();
                                if (data[c.name].statuses.hasOwnProperty(upperStatus)) {
                                    data[c.name].statuses[upperStatus]++;
                                    const dayName = format(date, 'iii', { locale: ptBR });
                                    const capitalizedDay = dayName.charAt(0).toUpperCase() + dayName.slice(1);
                                    data[c.name].statusDates[upperStatus].push(`${capitalizedDay} (${format(date, 'dd/MM')})`);
                                }
                            }
                        }
                    });
                });
            } else {
                // This is a regular Collaborator (current week only)
                displayedWeekdays.forEach(day => {
                    const status = (c as any).schedule[day.key];
                    if (status) {
                        const upperStatus = status.trim().toUpperCase();
                        if (data[c.name].statuses.hasOwnProperty(upperStatus)) {
                            data[c.name].statuses[upperStatus]++;
                            
                            const dateObj = daysInPeriod.find(d => {
                                const dayKey = format(d, 'eee', { locale: ptBR }).toLowerCase() as DayOfWeek;
                                return dayKey === day.key;
                            });
                            
                            if (dateObj) {
                                const dayName = format(dateObj, 'iii', { locale: ptBR });
                                const capitalizedDay = dayName.charAt(0).toUpperCase() + dayName.slice(1);
                                data[c.name].statusDates[upperStatus].push(`${capitalizedDay} (${format(dateObj, 'dd/MM')})`);
                            }
                        }
                    }
                });
            }
        });

        return data;
    }, [filteredCollaborators, filteredPeriodCollaborators, scheduleStatusOptions, displayedWeekdays, daysInPeriod, daysInPeriodSet]);

    const collaboratorsInSelectedStatus = useMemo(() => {
        const source = filteredPeriodCollaborators.length > 0 ? filteredPeriodCollaborators : filteredCollaborators;
        
        return source
            .map(c => {
                let count = 0;
                if ('schedules' in c && Array.isArray(c.schedules)) {
                    c.schedules.forEach(s => {
                        if (!s.week_start_date) return;
                        let datePart = '';
                        if (typeof s.week_start_date === 'string') {
                            datePart = s.week_start_date.split('T')[0];
                        } else if ((s.week_start_date as any) instanceof Date) {
                            datePart = (s.week_start_date as unknown as Date).toISOString().split('T')[0];
                        }
                        if (!datePart) return;
                        const weekStart = new Date(datePart + 'T00:00:00');
                        if (isNaN(weekStart.getTime())) return;

                        const dayKeys: DayOfWeek[] = ['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom'];
                        dayKeys.forEach((key, index) => {
                            const date = new Date(weekStart);
                            date.setDate(date.getDate() + index);
                            if (isNaN(date.getTime())) return;
                            const dateStr = date.toISOString().split('T')[0];
                            if (daysInPeriodSet.has(dateStr)) {
                                if (s[key]?.trim().toUpperCase() === selectedStatus?.trim().toUpperCase()) {
                                    count++;
                                }
                            }
                        });
                    });
                } else {
                    count = displayedWeekdays.reduce((acc, day) => {
                        return acc + ((c as any).schedule[day.key]?.trim().toUpperCase() === selectedStatus?.trim().toUpperCase() ? 1 : 0);
                    }, 0);
                }

                return {
                    id: c.id,
                    name: c.name,
                    department: c.department,
                    count: count,
                };
            })
            .filter(item => item.count > 0)
            .sort((a, b) => b.count - a.name.localeCompare(b.name));
    }, [filteredCollaborators, filteredPeriodCollaborators, selectedStatus, displayedWeekdays, daysInPeriod, daysInPeriodSet]);

    const mondayFridayHomeOfficeUsers = useMemo(() => {
        return filteredCollaborators
            .filter(c =>
                c.schedule.seg?.toUpperCase() === 'HOME' &&
                c.schedule.sex?.toUpperCase() === 'HOME'
            )
            .map(c => ({ name: c.name, department: c.department }));
    }, [filteredCollaborators]);

    const singleMondayOrFridayHomeUsers = useMemo(() => {
        if (!appSettings?.warnOnSingleMondayOrFridayHome) {
            return [];
        }
        return filteredCollaborators
            .filter(c =>
                (c.schedule.seg?.toUpperCase() === 'HOME') !== (c.schedule.sex?.toUpperCase() === 'HOME')
            )
            .map(c => ({ name: c.name, department: c.department }));
    }, [filteredCollaborators, appSettings?.warnOnSingleMondayOrFridayHome]);

    const statusDistributionData = useMemo(() => {
        const data: Record<string, Record<string, number>> = {};
        const departmentTotals: Record<string, number> = {};

        filteredCollaborators.forEach(c => {
            if (!data[c.department]) {
                data[c.department] = {};
                departmentTotals[c.department] = 0;
                scheduleStatusOptions.forEach(s => data[c.department][s.name] = 0);
            }
            displayedWeekdays.forEach(day => {
                const status = c.schedule[day.key];
                if (status && data[c.department].hasOwnProperty(status)) {
                    data[c.department][status]++;
                    departmentTotals[c.department]++;
                }
            });
        });

        const formattedData = Object.keys(data).map(dept => {
            const deptData = { name: dept };
            scheduleStatusOptions.forEach(s => {
                (deptData as any)[s.name] = data[dept][s.name] || 0;
            });
            return deptData;
        });

        const totalOverall = Object.values(departmentTotals).reduce((sum, val) => sum + val, 0);
        const overallStatusCounts: Record<string, number> = {};
        scheduleStatusOptions.forEach(s => overallStatusCounts[s.name] = 0);

        Object.values(data).forEach(deptStatus => {
            Object.keys(deptStatus).forEach(statusName => {
                overallStatusCounts[statusName] += deptStatus[statusName];
            });
        });

        const overallPieData = Object.keys(overallStatusCounts)
            .filter(statusName => overallStatusCounts[statusName] > 0)
            .map(statusName => ({ name: statusName, value: overallStatusCounts[statusName] }));

        return { formattedData, overallPieData, totalOverall };
    }, [filteredCollaborators, displayedWeekdays, scheduleStatusOptions]);

    const exceptionsData = useMemo(() => {
        const exceptions: {
            id: number;
            collaboratorName: string;
            department: string;
            dayKey: DayOfWeek;
            dayLabel: string;
            status: string;
            comment?: string;
        }[] = [];

        const standardStatuses = new Set(['FEMAR', 'HOME', '--']);

        filteredCollaborators.forEach(collaborator => {
            displayedWeekdays.forEach(day => {
                const status = collaborator.schedule[day.key];
                const commentKey = `${day.key}_comment` as const;
                const comment = collaborator.schedule[commentKey];

                if (!standardStatuses.has(status) || (comment && comment.trim() !== '')) {
                    exceptions.push({
                        id: collaborator.id,
                        collaboratorName: collaborator.name,
                        department: collaborator.department,
                        dayKey: day.key,
                        dayLabel: day.label,
                        status,
                        comment,
                    });
                }
            });
        });

        return exceptions.sort((a, b) => {
            if (a.collaboratorName !== b.collaboratorName) {
                return a.collaboratorName.localeCompare(b.collaboratorName);
            }
            const dayOrder = displayedWeekdays.map(d => d.key);
            return dayOrder.indexOf(a.dayKey) - dayOrder.indexOf(b.dayKey);
        });
    }, [filteredCollaborators, displayedWeekdays]);

    const payrollData = useMemo(() => {
        const dayKeyOffset: Record<DayOfWeek, number> = { seg: 0, ter: 1, qua: 2, qui: 3, sex: 4, sab: 5, dom: 6 };
        const startUtc = weekStartDate ? new Date(`${weekStartDate}T00:00:00Z`) : null;
        const workingStatuses = new Set(['FEMAR', 'PRESENCIAL', 'HOME', 'HOME OFFICE', 'REMOTO']);

        return filteredCollaborators.map(c => {
            let presencialCount = 0;
            let homeOfficeCount = 0;
            let folgaCount = 0;
            let ausenciasCount = 0;
            let outrosCount = 0;
            let workedOnHolidayCount = 0;
            const workedOnHolidayLabels: string[] = [];
            
            displayedWeekdays.forEach(day => {
                const status = c.schedule[day.key];
                if (!status || status === '--') return;
                
                const upperStatus = status.trim().toUpperCase();
                
                if (upperStatus === 'FEMAR' || upperStatus === 'PRESENCIAL') {
                    presencialCount++;
                } else if (upperStatus === 'HOME' || upperStatus === 'HOME OFFICE' || upperStatus === 'REMOTO') {
                    homeOfficeCount++;
                } else if (upperStatus === 'FOLGA' || upperStatus === 'FERIADO' || upperStatus === 'FOLGA FERIADO' || upperStatus === 'FF') {
                    folgaCount++;
                } else if (upperStatus === 'FALTA' || upperStatus === 'ATESTADO' || upperStatus === 'LICENÇA' || upperStatus === 'LICENCA') {
                    ausenciasCount++;
                } else {
                    outrosCount++;
                }

                if (startUtc && workingStatuses.has(upperStatus)) {
                    const dayDate = new Date(startUtc);
                    dayDate.setUTCDate(startUtc.getUTCDate() + (dayKeyOffset[day.key] ?? 0));
                    const iso = dayDate.toISOString().split('T')[0];
                    const holiday = periodHolidayByDate.get(iso);
                    if (holiday) {
                        workedOnHolidayCount++;
                        workedOnHolidayLabels.push(`${day.abbr} (${holiday.name})`);
                    }
                }
            });

            const diasTrabalhados = presencialCount + homeOfficeCount;
            const totalHours = diasTrabalhados * 8;
            const missingHours = ausenciasCount * 8;

            return {
                id: c.id,
                name: c.name,
                department: c.department,
                presencialCount,
                homeOfficeCount,
                folgaCount,
                ausenciasCount,
                outrosCount,
                diasTrabalhados,
                totalHours,
                missingHours,
                workedOnHolidayCount,
                workedOnHolidayLabels
            };
        }).sort((a, b) => a.name.localeCompare(b.name));
    }, [filteredCollaborators, displayedWeekdays, weekStartDate, periodHolidayByDate]);

    const payrollIndicators = useMemo(() => {
        let totalDiasPlanejados = 0;
        let totalAusencias = 0;
        let totalHomeOffice = 0;

        payrollData.forEach(item => {
            totalDiasPlanejados += (item.diasTrabalhados + item.ausenciasCount);
            totalAusencias += item.ausenciasCount;
            totalHomeOffice += item.homeOfficeCount;
        });

        const taxaAbsenteismo = totalDiasPlanejados > 0 ? ((totalAusencias / totalDiasPlanejados) * 100).toFixed(1) : '0.0';
        const indiceHomeOffice = totalDiasPlanejados > 0 ? ((totalHomeOffice / totalDiasPlanejados) * 100).toFixed(1) : '0.0';

        return {
            taxaAbsenteismo,
            indiceHomeOffice
        };
    }, [payrollData]);

    const handleManualInputChange = (id: number, field: 'atrasos' | 'adicNoturno' | 'observacoes' | 'salario', value: string) => {
        setManualPayrollInputs(prev => ({
            ...prev,
            [id]: {
                ...(prev[id] || { atrasos: '', adicNoturno: '', observacoes: '', salario: '' }),
                [field]: value
            }
        }));
    };

    const handlePayrollOverrideChange = (id: number, field: string, value: string) => {
        setPayrollOverrides(prev => ({
            ...prev,
            [id]: {
                ...(prev[id] || {}),
                [field]: value
            }
        }));
    };

    const handleSendToHr = async () => {
        const jsPDF = window.jspdf?.jsPDF;
        if (!jsPDF) {
            alert('A biblioteca de PDF ainda não foi carregada.');
            return;
        }
        setIsSendingToHr(true);
        try {
            const pdf = await generatePdfContent();
            const pdfBase64 = pdf.output('datauristring').split(',')[1];
            const filename = `relatorio_escalas_${formatDate(weekStartDate)}_a_${formatDate(weekEndDate)}.pdf`;

            await apiFetch('/settings/send-report-to-hr', {
                method: 'POST',
                body: JSON.stringify({
                    pdfBase64,
                    filename,
                    message: sendToHrMessage
                })
            });

            alert('Relatório enviado com sucesso para o RH!');
            setShowSendToHrModal(false);
            setSendToHrMessage('');
        } catch (error: any) {
            console.error('Erro ao enviar relatório para o RH:', error);
            alert(`Erro ao enviar relatório: ${error.message}`);
        } finally {
            setIsSendingToHr(false);
        }
    };

    const handleGeneratePdf = async () => {
        const jsPDF = window.jspdf?.jsPDF;
        if (!jsPDF) {
            alert('A biblioteca de PDF ainda não foi carregada.');
            return;
        }
        setIsLoadingPdf(true);
        try {
            const pdf = await generatePdfContent();
            pdf.save(`relatorio_escalas_${formatDate(weekStartDate)}_a_${formatDate(weekEndDate)}.pdf`);
        } catch (error) {
            console.error('Erro ao gerar PDF:', error);
            alert('Ocorreu um erro ao gerar o PDF.');
        } finally {
            setIsLoadingPdf(false);
        }
    };

    const generatePdfContent = async () => {
        const jsPDF = window.jspdf?.jsPDF;
        if (!jsPDF) {
            throw new Error('A biblioteca de PDF ainda não foi carregada.');
        }
        const pdf = new jsPDF({ orientation: 'p' });
        const marginBottom = 25;
        const marginTop = 30;
        let sectionNum = 1;
        
        // Header
        pdf.setFontSize(16);
        pdf.setFont('helvetica', 'bold');
        pdf.setTextColor(15, 23, 42); // slate-900
        pdf.text('Relatório Analítico de Escalas', 14, 20);

        pdf.setFontSize(9);
        pdf.setFont('helvetica', 'normal');
        pdf.setTextColor(100, 116, 139); // slate-500
        const formattedStart = formatDate(startDate);
        const formattedEnd = formatDate(endDate);
        const nowStr = format(new Date(), 'dd/MM/yyyy HH:mm');
        const holidaySuffix = periodHolidays.length > 0 ? `  |  Feriados no período: ${periodHolidays.length}` : '';
        pdf.text(`Período: ${formattedStart} a ${formattedEnd}  |  Emissão: ${nowStr}${holidaySuffix}`, 14, 26);

        // Header Horizontal Separator Line
        pdf.setDrawColor(226, 232, 240); // slate-200
        pdf.line(14, 29, 196, 29);
        
        let lastY = 36;

        // Função para verificar espaço e quebrar página
        const checkPageBreak = (requiredSpace: number) => {
            const currentPageHeight = pdf.internal.pageSize.getHeight();
            if (lastY + requiredSpace >= currentPageHeight - marginBottom) {
                pdf.addPage();
                lastY = marginTop;
                return true;
            }
            return false;
        };

        // Helper para atualizar Y após tabela e garantir sincronia de página
        const updateCursorAfterTable = () => {
            const finalY = (pdf as any).lastAutoTable?.finalY;
            const currentPageHeight = pdf.internal.pageSize.getHeight();
            if (typeof finalY === 'number' && !isNaN(finalY)) {
                lastY = finalY + 12;
                const totalPages = pdf.internal.getNumberOfPages();
                pdf.setPage(totalPages);

                if (lastY >= currentPageHeight - marginBottom) {
                    pdf.addPage();
                    lastY = marginTop;
                }
            } else {
                pdf.addPage();
                lastY = marginTop;
            }
        };

        // --- SEÇÃO: RESUMO E CARGA GERAL ---
        if (reportType === 'all' || reportType === 'summary') {
            pdf.setFontSize(11);
            pdf.setFont('helvetica', 'bold');
            pdf.setTextColor(15, 23, 42);
            pdf.text(`${sectionNum++}. Resumo e Carga Geral`, 14, lastY);
            
            // Professional Summary Box in PDF
            pdf.setFillColor(248, 250, 252);
            pdf.roundedRect(14, lastY + 4, 182, 26, 3, 3, 'F');
            pdf.setDrawColor(226, 232, 240);
            pdf.roundedRect(14, lastY + 4, 182, 26, 3, 3, 'D');
            
            pdf.setFontSize(9);
            pdf.setTextColor(100, 116, 139);
            pdf.setFont('helvetica', 'bold');
            pdf.text(`RESUMO EXECUTIVO (${selectedStatus})`, 20, lastY + 11);
            
            pdf.setTextColor(30, 41, 59);
            pdf.setFont('helvetica', 'normal');
            pdf.text(`• Total de Agendamentos: ${generalSummary.totalAgendados}`, 20, lastY + 19);
            pdf.text(`• Colaboradores: ${filteredCollaborators.length}`, 85, lastY + 19);
            pdf.text(`• Taxa de Adesão: ${generalSummary.taxaAdesao.toFixed(1)}%`, 145, lastY + 19);
            
            pdf.setTextColor(0, 0, 0);
            lastY += 36;

            const summaryTable = document.getElementById('report-table-summary-content');
            if (summaryTable) {
                (pdf as any).autoTable({
                    html: summaryTable,
                    startY: lastY,
                    theme: 'grid',
                    tableWidth: 182,
                    headStyles: { fillColor: '#0f172a', textColor: '#ffffff', fontSize: 7.5, fontStyle: 'bold', cellPadding: 2, halign: 'center' },
                    alternateRowStyles: { fillColor: '#f8fafc' },
                    margin: { bottom: marginBottom, left: 14, right: 14 },
                    styles: { fontSize: 7.5, cellPadding: 2, overflow: 'linebreak', valign: 'middle' },
                    columnStyles: {
                        0: { cellWidth: 38, fontStyle: 'bold', halign: 'left' }
                    },
                    didParseCell: function(data: any) {
                        if (data.column.index > 0) {
                            data.cell.styles.halign = 'center';
                        }
                    }
                });
                updateCursorAfterTable();
            }
        }

        // --- SEÇÃO: DISTRIBUIÇÃO DE STATUS (GRÁFICOS) ---
        if (reportType === 'all' || reportType === 'status-distribution') {
            const pieChartElem = document.getElementById('chart-pie-container');
            const barChartElem = document.getElementById('chart-bar-container');
            
            if (pieChartElem || barChartElem) {
                checkPageBreak(30);
                pdf.setFontSize(11);
                pdf.setFont('helvetica', 'bold');
                pdf.setTextColor(15, 23, 42);
                pdf.text(`${sectionNum++}. Distribuição de Status por Setor`, 14, lastY);
                lastY += 8;

                const html2canvas = (window as any).html2canvas;
                if (html2canvas) {
                    if (pieChartElem) {
                        try {
                            const canvas = await html2canvas(pieChartElem, { scale: 3, logging: false, useCORS: true, backgroundColor: '#ffffff' });
                            const imgData = canvas.toDataURL('image/png', 1.0);
                            const imgWidth = 120;
                            const imgHeight = (canvas.height * imgWidth) / canvas.width;
                            checkPageBreak(imgHeight + 10);
                            const xPos = (pdf.internal.pageSize.getWidth() - imgWidth) / 2;
                            pdf.addImage(imgData, 'PNG', xPos, lastY, imgWidth, imgHeight, undefined, 'FAST');
                            lastY += imgHeight + 12;
                        } catch (err) { console.error('Error capturing pie chart:', err); }
                    }

                    if (barChartElem) {
                        try {
                            const canvas = await html2canvas(barChartElem, { scale: 3, logging: false, useCORS: true, backgroundColor: '#ffffff' });
                            const imgData = canvas.toDataURL('image/png', 1.0);
                            const imgWidth = 175;
                            const imgHeight = (canvas.height * imgWidth) / canvas.width;
                            checkPageBreak(imgHeight + 10);
                            const xPos = (pdf.internal.pageSize.getWidth() - imgWidth) / 2;
                            pdf.addImage(imgData, 'PNG', xPos, lastY, imgWidth, imgHeight, undefined, 'FAST');
                            lastY += imgHeight + 12;
                        } catch (err) { console.error('Error capturing bar chart:', err); }
                    }
                } else {
                    pdf.setFontSize(9);
                    pdf.setFont('helvetica', 'italic');
                    pdf.text('(Gráficos não disponíveis no PDF - Biblioteca html2canvas não carregada)', 14, lastY);
                    lastY += 10;
                }
            }
        }

        // --- SEÇÃO: USUÁRIOS (Carga Detalhada) ---
        if (reportType === 'all' || reportType === 'users') {
            const usersTable = document.getElementById('report-table-users-content');
            if (usersTable) {
                checkPageBreak(30);
                pdf.setFontSize(11);
                pdf.setFont('helvetica', 'bold');
                pdf.setTextColor(15, 23, 42);
                pdf.text(`${sectionNum++}. Carga Detalhada por Usuário`, 14, lastY);
                lastY += 6;

                (pdf as any).autoTable({
                    html: usersTable,
                    startY: lastY,
                    theme: 'grid',
                    tableWidth: 182,
                    headStyles: { fillColor: '#0f172a', textColor: '#ffffff', fontSize: 7.5, fontStyle: 'bold', cellPadding: 2, halign: 'center' },
                    alternateRowStyles: { fillColor: '#f8fafc' },
                    footStyles: { fillColor: '#f1f5f9', textColor: '#0f172a', fontStyle: 'bold', fontSize: 7, cellPadding: 2 },
                    margin: { bottom: marginBottom, left: 14, right: 14 },
                    styles: { fontSize: 7, cellPadding: 1.8, overflow: 'linebreak', valign: 'middle' },
                    columnStyles: {
                        0: { cellWidth: 36, fontStyle: 'bold', halign: 'left' },
                        1: { cellWidth: 26, halign: 'left' }
                    },
                    didParseCell: function(data: any) {
                        const totalCols = data.table.columns.length;
                        if (data.column.index > 1 && data.column.index < totalCols - 1) {
                            data.cell.styles.halign = 'center';
                        }
                        if (data.column.index === totalCols - 1) {
                            data.cell.styles.halign = 'left';
                            data.cell.styles.fontSize = 6.5;
                        }
                    }
                });
                updateCursorAfterTable();
            }
        }
        
        // --- SEÇÃO: EXCEÇÕES ---
        if (reportType === 'all' || reportType === 'exceptions') {
            const exceptionsTable = document.getElementById('report-table-exceptions-content');
            if (exceptionsTable) {
                checkPageBreak(30);
                pdf.setFontSize(11);
                pdf.setFont('helvetica', 'bold');
                pdf.setTextColor(15, 23, 42);
                pdf.text(`${sectionNum++}. Relatório de Exceções`, 14, lastY);
                lastY += 6;

                (pdf as any).autoTable({
                    html: exceptionsTable,
                    startY: lastY,
                    theme: 'grid',
                    tableWidth: 182,
                    headStyles: { fillColor: '#0f172a', textColor: '#ffffff', fontSize: 7.5, fontStyle: 'bold', cellPadding: 2 },
                    alternateRowStyles: { fillColor: '#f8fafc' },
                    margin: { bottom: marginBottom, left: 14, right: 14 },
                    styles: { fontSize: 7.5, cellPadding: 2, overflow: 'linebreak', valign: 'middle' }
                });
                updateCursorAfterTable();
            }
        }
        
        // --- SEÇÃO: AUDITORIA ---
        if ((reportType === 'all' || reportType === 'audit') && canReadAuditLog) {
            const auditTable = document.getElementById('report-table-audit-content');
            if (auditTable) {
                checkPageBreak(30);
                pdf.setFontSize(11);
                pdf.setFont('helvetica', 'bold');
                pdf.setTextColor(15, 23, 42);
                pdf.text(`${sectionNum++}. Histórico de Auditoria`, 14, lastY);
                lastY += 6;

                (pdf as any).autoTable({
                    html: auditTable,
                    startY: lastY,
                    theme: 'grid',
                    tableWidth: 182,
                    headStyles: { fillColor: '#0f172a', textColor: '#ffffff', fontSize: 7.5, fontStyle: 'bold', cellPadding: 2 },
                    alternateRowStyles: { fillColor: '#f8fafc' },
                    margin: { bottom: marginBottom, left: 14, right: 14 },
                    styles: { fontSize: 7.5, cellPadding: 2, overflow: 'linebreak', valign: 'middle' },
                    didParseCell: function(data: any) {
                        if (data.cell.section === 'body' && data.column.index === 3) {
                            data.cell.styles.cellWidth = 'wrap';
                        }
                    }
                });
                updateCursorAfterTable();
            }
        }

        // --- SEÇÃO: LISTA DE COLABORADORES ---
        if (reportType === 'all') {
            const listTable = document.getElementById('report-table-list-content');
            if (listTable) {
                checkPageBreak(30);
                pdf.setFontSize(11);
                pdf.setFont('helvetica', 'bold');
                pdf.setTextColor(15, 23, 42);
                pdf.text(`${sectionNum++}. Listagem de Colaboradores em '${selectedStatus}'`, 14, lastY);
                lastY += 6;

                (pdf as any).autoTable({
                    html: listTable,
                    startY: lastY,
                    theme: 'grid',
                    tableWidth: 182,
                    headStyles: { fillColor: '#0f172a', textColor: '#ffffff', fontSize: 7.5, fontStyle: 'bold', cellPadding: 2 },
                    alternateRowStyles: { fillColor: '#f8fafc' },
                    margin: { bottom: marginBottom, left: 14, right: 14 },
                    styles: { fontSize: 7.5, cellPadding: 2, overflow: 'linebreak', valign: 'middle' },
                    didParseCell: function(data: any) {
                        if (data.column.index === 2) {
                            data.cell.styles.halign = 'center';
                        }
                    }
                });
                updateCursorAfterTable();
            }
        }

        // --- SEÇÃO: RESUMO OPERACIONAL (FOLHA) ---
        if (reportType === 'all' || reportType === 'payroll') {
            checkPageBreak(30);
            pdf.setFontSize(11);
            pdf.setFont('helvetica', 'bold');
            pdf.setTextColor(15, 23, 42);
            pdf.text(`${sectionNum++}. Resumo Operacional de Jornada`, 14, lastY);
            lastY += 6;

            const payrollHead = [['Colaborador', 'Setor', 'Presencial', 'Home Office', 'Folgas/Fer.', 'Licenças/Atest.', 'Dias Trab.', 'Total Horas']];
            const payrollBody = payrollData.map(item => {
                const overrides = payrollOverrides[item.id] || {};
                return [
                    item.name,
                    item.department,
                    item.presencialCount || '-',
                    item.homeOfficeCount || '-',
                    item.folgaCount || '-',
                    item.ausenciasCount > 0 ? `${item.ausenciasCount}` : '-',
                    overrides.plantoesReais !== undefined ? overrides.plantoesReais : item.diasTrabalhados,
                    overrides.totalHours !== undefined ? overrides.totalHours : (item.totalHours > 0 ? `${item.totalHours}h` : '-')
                ];
            });

            (pdf as any).autoTable({
                head: payrollHead,
                body: payrollBody,
                startY: lastY,
                theme: 'grid',
                tableWidth: 182,
                headStyles: { fillColor: '#0f172a', textColor: '#ffffff', fontSize: 7.5, fontStyle: 'bold', cellPadding: 2 },
                alternateRowStyles: { fillColor: '#f8fafc' },
                margin: { bottom: marginBottom, left: 14, right: 14 },
                styles: { fontSize: 7.5, cellPadding: 2, overflow: 'linebreak', valign: 'middle' },
                columnStyles: {
                    0: { cellWidth: 38, fontStyle: 'bold' },
                    1: { cellWidth: 28 }
                },
                didParseCell: function(data: any) {
                    if (data.column.index >= 2) {
                        data.cell.styles.halign = 'center';
                    }
                }
            });
            updateCursorAfterTable();

            checkPageBreak(30);
            pdf.setFontSize(9.5);
            pdf.setFont('helvetica', 'bold');
            pdf.setTextColor(31, 41, 55);
            pdf.text("Notas do Resumo Operacional:", 14, lastY);
            lastY += 6;

            const payrollLegendBody = [
                ['Presencial', 'Dias de trabalho presencial nas dependências da sede.'],
                ['Home Office', 'Dias em regime de teletrabalho / trabalho remoto institucional.'],
                ['Folgas/Fer.', 'Dias de descanso semanal remunerado e feriados no período.'],
                ['Licenças/Atest.', 'Afastamentos amparados por atestado médico ou faltas justificadas.'],
                ['Total Horas', 'Cálculo de jornada estimada com base nos dias trabalhados (8h/dia).']
            ];

            (pdf as any).autoTable({
                startY: lastY,
                body: payrollLegendBody,
                theme: 'plain',
                styles: { fontSize: 7.5, cellPadding: 1.5, overflow: 'linebreak' },
                columnStyles: { 0: { fontStyle: 'bold', cellWidth: 32 } },
                margin: { left: 14, right: 14 },
                tableWidth: 182
            });
            updateCursorAfterTable();
        }

        // --- SEÇÃO: ESPELHO DE PONTO MANUAL ---
        if (reportType === 'all' || reportType === 'manual-payroll') {
            checkPageBreak(30);
            pdf.setFontSize(11);
            pdf.setFont('helvetica', 'bold');
            pdf.setTextColor(15, 23, 42);
            pdf.text(`${sectionNum++}. Espelho de Ponto Manual (Fechamento)`, 14, lastY);
            lastY += 6;

            const tableBody = payrollData.map(item => {
                const manualData = (manualPayrollInputs[item.id] || { atrasos: '', adicNoturno: '', observacoes: '', salario: '' }) as { atrasos: string, adicNoturno: string, observacoes: string, salario?: string };
                const calculatedSalario = globalShiftRate > 0 ? (item.diasTrabalhados * globalShiftRate).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : '';
                const finalSalario = manualData.salario !== undefined ? manualData.salario : calculatedSalario;

                return [
                    item.name,
                    item.department,
                    item.diasTrabalhados || '-',
                    item.ausenciasCount || '-',
                    manualData.atrasos,
                    manualData.adicNoturno,
                    finalSalario,
                    manualData.observacoes,
                    '' // Assinatura
                ];
            });

            (pdf as any).autoTable({
                head: [['Colaborador', 'Setor', 'Dias Trab.', 'Ausências', 'Atrasos (h)', 'H. Extras (h)', 'Salário/Valor', 'Observações', 'Assinatura']],
                body: tableBody,
                startY: lastY,
                theme: 'grid',
                tableWidth: 182,
                headStyles: { fillColor: '#0f172a', textColor: '#ffffff', fontSize: 7.5, fontStyle: 'bold', cellPadding: 2 },
                alternateRowStyles: { fillColor: '#f8fafc' },
                margin: { bottom: marginBottom, left: 14, right: 14 },
                styles: { fontSize: 7, minCellHeight: 9, valign: 'middle', overflow: 'linebreak' },
                columnStyles: {
                    0: { cellWidth: 34, fontStyle: 'bold' },
                    1: { cellWidth: 24 }
                },
                didParseCell: function(data: any) {
                    if (data.column.index >= 2 && data.column.index <= 5) {
                        data.cell.styles.halign = 'center';
                    }
                }
            });
            updateCursorAfterTable();
        }

        // --- SEÇÃO: FASE 1 BI - TAXA DE OCUPAÇÃO E LOTAÇÃO ---
        if (reportType === 'occupancy') {
            const pctChartElem = document.getElementById('chart-occupancy-weekday-pct');
            const hcChartElem = document.getElementById('chart-occupancy-weekday-headcount');
            const deptTable = document.getElementById('report-table-occupancy-dept');
            const html2canvas = (window as any).html2canvas;

            pdf.setFontSize(11);
            pdf.setFont('helvetica', 'bold');
            pdf.setTextColor(15, 23, 42);
            pdf.text(`${sectionNum++}. Taxa de Ocupação e Lotação Física Prevista (${occupancyModality})`, 14, lastY);
            lastY += 5;

            pdf.setFontSize(8);
            pdf.setFont('helvetica', 'italic');
            pdf.setTextColor(100, 116, 139);
            pdf.text('Nota: Indicadores baseados em escala prevista. Férias, feriados e licenças são deduzidos da base aplicável.', 14, lastY);
            lastY += 7;

            if (html2canvas) {
                for (const elem of [pctChartElem, hcChartElem]) {
                    if (!elem) continue;
                    try {
                        const canvas = await html2canvas(elem, { scale: 2.5, logging: false, useCORS: true, backgroundColor: '#ffffff' });
                        const imgData = canvas.toDataURL('image/png', 1.0);
                        const imgWidth = 175;
                        const imgHeight = (canvas.height * imgWidth) / canvas.width;
                        checkPageBreak(imgHeight + 10);
                        pdf.addImage(imgData, 'PNG', 17.5, lastY, imgWidth, imgHeight, undefined, 'FAST');
                        lastY += imgHeight + 10;
                    } catch (err) {
                        console.error('Error capturing occupancy chart:', err);
                    }
                }
            }

            if (deptTable) {
                checkPageBreak(30);
                (pdf as any).autoTable({
                    html: deptTable,
                    startY: lastY,
                    theme: 'grid',
                    tableWidth: 182,
                    headStyles: { fillColor: '#003366', textColor: '#ffffff', fontSize: 7, fontStyle: 'bold', cellPadding: 2, halign: 'center' },
                    alternateRowStyles: { fillColor: '#f8fafc' },
                    margin: { bottom: marginBottom, left: 14, right: 14 },
                    styles: { fontSize: 6.8, cellPadding: 1.8, overflow: 'linebreak', valign: 'middle' },
                    columnStyles: {
                        0: { cellWidth: 34, fontStyle: 'bold', halign: 'left' }
                    },
                    didParseCell: function(data: any) {
                        if (data.column.index > 0) {
                            data.cell.styles.halign = 'center';
                        }
                    }
                });
                updateCursorAfterTable();
            }
        }

        // --- SEÇÃO: FASE 1 BI - DISTRIBUIÇÃO DE CARGA HÍBRIDA ---
        if (reportType === 'hybrid-load') {
            const bracketChartElem = document.getElementById('chart-hybrid-brackets');
            const weekdayChartElem = document.getElementById('chart-hybrid-weekday-concentration');
            const hybridTable = document.getElementById('report-table-hybrid-collab');
            const html2canvas = (window as any).html2canvas;

            pdf.setFontSize(11);
            pdf.setFont('helvetica', 'bold');
            pdf.setTextColor(15, 23, 42);
            pdf.text(`${sectionNum++}. Distribuição de Carga Híbrida (Home Office x Presencial)`, 14, lastY);
            lastY += 5;

            pdf.setFontSize(8);
            pdf.setFont('helvetica', 'italic');
            pdf.setTextColor(100, 116, 139);
            pdf.text('Nota: Indicadores baseados em escala prevista. Concentração Seg+Sex = (HOME Seg + HOME Sex) / Total HOME.', 14, lastY);
            lastY += 7;

            if (html2canvas) {
                for (const elem of [bracketChartElem, weekdayChartElem]) {
                    if (!elem) continue;
                    try {
                        const canvas = await html2canvas(elem, { scale: 2.5, logging: false, useCORS: true, backgroundColor: '#ffffff' });
                        const imgData = canvas.toDataURL('image/png', 1.0);
                        const imgWidth = 175;
                        const imgHeight = (canvas.height * imgWidth) / canvas.width;
                        checkPageBreak(imgHeight + 10);
                        pdf.addImage(imgData, 'PNG', 17.5, lastY, imgWidth, imgHeight, undefined, 'FAST');
                        lastY += imgHeight + 10;
                    } catch (err) {
                        console.error('Error capturing hybrid chart:', err);
                    }
                }
            }

            if (hybridTable) {
                checkPageBreak(30);
                (pdf as any).autoTable({
                    html: hybridTable,
                    startY: lastY,
                    theme: 'grid',
                    tableWidth: 182,
                    headStyles: { fillColor: '#003366', textColor: '#ffffff', fontSize: 7, fontStyle: 'bold', cellPadding: 2, halign: 'center' },
                    alternateRowStyles: { fillColor: '#f8fafc' },
                    margin: { bottom: marginBottom, left: 14, right: 14 },
                    styles: { fontSize: 6.8, cellPadding: 1.8, overflow: 'linebreak', valign: 'middle' },
                    columnStyles: {
                        0: { cellWidth: 36, fontStyle: 'bold', halign: 'left' },
                        1: { cellWidth: 26, halign: 'left' }
                    },
                    didParseCell: function(data: any) {
                        if (data.column.index > 1) {
                            data.cell.styles.halign = 'center';
                        }
                    }
                });
                updateCursorAfterTable();
            }
        }

        // --- SEÇÃO: FASE 2 BI - ADERÊNCIA E PONTUALIDADE DAS CHEFIAS ---
        if (reportType === 'manager-adherence') {
            const adhChartElem = document.getElementById('chart-phase2-adherence');
            const adhTable = document.getElementById('report-table-phase2-adherence');
            const retroTable = document.getElementById('report-table-phase2-retroactive');
            const html2canvas = (window as any).html2canvas;

            pdf.setFontSize(11);
            pdf.setFont('helvetica', 'bold');
            pdf.setTextColor(15, 23, 42);
            pdf.text(`${sectionNum++}. Aderência e Pontualidade de Envio das Chefias`, 14, lastY);
            lastY += 5;

            pdf.setFontSize(8);
            pdf.setFont('helvetica', 'italic');
            pdf.setTextColor(100, 116, 139);
            pdf.text('Nota: Prazos em feriados/fins de semana são postergados para o próximo dia útil; edições pós-publicação auditadas por campo.', 14, lastY);
            lastY += 7;

            if (html2canvas && adhChartElem) {
                try {
                    const canvas = await html2canvas(adhChartElem, { scale: 2.5, logging: false, useCORS: true, backgroundColor: '#ffffff' });
                    const imgData = canvas.toDataURL('image/png', 1.0);
                    const imgWidth = 175;
                    const imgHeight = (canvas.height * imgWidth) / canvas.width;
                    checkPageBreak(imgHeight + 10);
                    pdf.addImage(imgData, 'PNG', 17.5, lastY, imgWidth, imgHeight, undefined, 'FAST');
                    lastY += imgHeight + 10;
                } catch (err) {
                    console.error('Error capturing adherence chart:', err);
                }
            }

            if (adhTable) {
                checkPageBreak(30);
                (pdf as any).autoTable({
                    html: adhTable,
                    startY: lastY,
                    theme: 'grid',
                    tableWidth: 182,
                    headStyles: { fillColor: '#003366', textColor: '#ffffff', fontSize: 6.8, fontStyle: 'bold', cellPadding: 2, halign: 'center' },
                    alternateRowStyles: { fillColor: '#f8fafc' },
                    margin: { bottom: marginBottom, left: 14, right: 14 },
                    styles: { fontSize: 6.5, cellPadding: 1.8, overflow: 'linebreak', valign: 'middle' }
                });
                updateCursorAfterTable();
            }

            if (retroTable) {
                checkPageBreak(30);
                pdf.setFontSize(10);
                pdf.setFont('helvetica', 'bold');
                pdf.setTextColor(15, 23, 42);
                pdf.text('Trilha de Alterações Retroativas Pós-Publicação', 14, lastY);
                lastY += 5;

                (pdf as any).autoTable({
                    html: retroTable,
                    startY: lastY,
                    theme: 'grid',
                    tableWidth: 182,
                    headStyles: { fillColor: '#1e293b', textColor: '#ffffff', fontSize: 6.8, fontStyle: 'bold', cellPadding: 2, halign: 'center' },
                    alternateRowStyles: { fillColor: '#f8fafc' },
                    margin: { bottom: marginBottom, left: 14, right: 14 },
                    styles: { fontSize: 6.5, cellPadding: 1.8, overflow: 'linebreak', valign: 'middle' }
                });
                updateCursorAfterTable();
            }
        }

        // --- SEÇÃO: FASE 2 BI - IMPACTO DE FÉRIAS E AUSÊNCIAS ---
        if (reportType === 'absence-impact') {
            const absChartElem = document.getElementById('chart-phase2-absence');
            const absTable = document.getElementById('report-table-phase2-absence');
            const html2canvas = (window as any).html2canvas;

            pdf.setFontSize(11);
            pdf.setFont('helvetica', 'bold');
            pdf.setTextColor(15, 23, 42);
            pdf.text(`${sectionNum++}. Impacto de Férias e Ausências na Produção Setorial`, 14, lastY);
            lastY += 5;

            pdf.setFontSize(8);
            pdf.setFont('helvetica', 'italic');
            pdf.setTextColor(100, 116, 139);
            pdf.text('Nota: Capacidade Líquida = Dias Úteis Brutos menos Férias, Feriados, Licenças e Folgas/Faltas do período.', 14, lastY);
            lastY += 7;

            if (html2canvas && absChartElem) {
                try {
                    const canvas = await html2canvas(absChartElem, { scale: 2.5, logging: false, useCORS: true, backgroundColor: '#ffffff' });
                    const imgData = canvas.toDataURL('image/png', 1.0);
                    const imgWidth = 175;
                    const imgHeight = (canvas.height * imgWidth) / canvas.width;
                    checkPageBreak(imgHeight + 10);
                    pdf.addImage(imgData, 'PNG', 17.5, lastY, imgWidth, imgHeight, undefined, 'FAST');
                    lastY += imgHeight + 10;
                } catch (err) {
                    console.error('Error capturing absence chart:', err);
                }
            }

            if (absTable) {
                checkPageBreak(30);
                (pdf as any).autoTable({
                    html: absTable,
                    startY: lastY,
                    theme: 'grid',
                    tableWidth: 182,
                    headStyles: { fillColor: '#003366', textColor: '#ffffff', fontSize: 6.8, fontStyle: 'bold', cellPadding: 2, halign: 'center' },
                    alternateRowStyles: { fillColor: '#f8fafc' },
                    margin: { bottom: marginBottom, left: 14, right: 14 },
                    styles: { fontSize: 6.5, cellPadding: 1.8, overflow: 'linebreak', valign: 'middle' }
                });
                updateCursorAfterTable();
            }
        }

        // Add page footers to all generated pages
        const totalPages = pdf.internal.getNumberOfPages();
        for (let i = 1; i <= totalPages; i++) {
            pdf.setPage(i);
            pdf.setFontSize(8);
            pdf.setFont('helvetica', 'normal');
            pdf.setTextColor(148, 163, 184); // slate-400
            const pageHeight = pdf.internal.pageSize.getHeight();
            const pageWidth = pdf.internal.pageSize.getWidth();
            
            // Footer border line
            pdf.setDrawColor(226, 232, 240);
            pdf.line(14, pageHeight - 12, pageWidth - 14, pageHeight - 12);
            
            // Footer text
            pdf.text('Sistema de Escalas • Relatório Analítico Executivo', 14, pageHeight - 6);
            pdf.text(`Página ${i} de ${totalPages}`, pageWidth - 14, pageHeight - 6, { align: 'right' });
        }

        return pdf;
    };


    const sendPdfToBackend = async (pdfBase64: string, subject: string, htmlContent: string) => {
        try {
            await apiFetch('/backup/email', {
                method: 'POST',
                body: JSON.stringify({ pdfBase64, subject, htmlContent })
            });

            alert('Backup de relatório enviado para o administrador com sucesso!');
        } catch (error: any) {
            console.error('Erro ao enviar backup por e-mail:', error);
            alert(`Erro ao enviar backup: ${error.message}`);
        }
    };

    const handleSendHrEmailReport = async () => {
        setIsSendingHrEmail(true);
        try {
            await apiFetch('/backup/email-hr-report', {
                method: 'POST',
                body: JSON.stringify({ startDate, endDate })
            });
            alert('Relatório do RH enviado por e-mail com sucesso!');
        } catch (error: any) {
            console.error('Erro ao enviar relatório do RH por e-mail:', error);
            alert(`Erro ao enviar relatório do RH: ${error.message}`);
        } finally {
            setIsSendingHrEmail(false);
        }
    };

    const handleSendEmailBackup = async () => {
        const jsPDF = window.jspdf?.jsPDF;
        if (!jsPDF) {
            alert('A biblioteca de PDF ainda não foi carregada.');
            return;
        }
        setIsSendingEmail(true);
        try {
            const pdf = await generatePdfContent();
            const pdfBase64 = pdf.output('datauristring').split(',')[1];
            const subject = `Relatório de Escalas ${formatDate(weekStartDate)} a ${formatDate(weekEndDate)}`;
            const htmlContent = `Relatório gerado para o período de ${formatDate(weekStartDate)} a ${formatDate(endDate)}.`;
            await sendPdfToBackend(pdfBase64, subject, htmlContent);
        } finally {
            setIsSendingEmail(false);
        }
    };

    const baseSelectClasses = "px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 bg-gray-50 text-gray-800 text-sm";

    // Determine visibility for HTML rendering
    const showPattern1 = appSettings?.warnOnMondayFridayHome && mondayFridayHomeOfficeUsers.length > 0;
    const showPattern2 = appSettings?.warnOnSingleMondayOrFridayHome && singleMondayOrFridayHomeUsers.length > 0;
    const showPatternsSection = showPattern1 || showPattern2;

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Relatórios Analíticos de Escala" size="xl">
            <div 
                className="flex flex-col h-[85vh] reports-modal-container overflow-x-hidden" 
                data-report-type={reportType}
                style={{ 
                    '--chart-label-height': `${chartLabelHeight}px`,
                    '--chart-container-height': `${chartLabelHeight + 400}px`,
                    '--pie-chart-height': `${pieChartHeight}px`
                } as React.CSSProperties}>
                <div id="report-filters" className="p-4 border-b bg-gray-50/50 no-print">
                    {!canReadPayrollOnly && (
                        <div className="flex flex-wrap items-center gap-2 pb-3 mb-3 border-b border-gray-200">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 mr-1">Visões:</span>
                            <button
                                type="button"
                                onClick={() => setReportType('all')}
                                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition ${reportType === 'all' ? 'bg-[#003366] text-white shadow-2xs' : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-100'}`}
                            >
                                Relatório Completo
                            </button>
                            <button
                                type="button"
                                onClick={() => setReportType('occupancy')}
                                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition ${reportType === 'occupancy' ? 'bg-[#003366] text-white shadow-2xs' : 'bg-white text-gray-700 border border-gray-200 hover:bg-blue-50 hover:text-[#003366]'}`}
                            >
                                Ocupação &amp; Lotação Física
                            </button>
                            <button
                                type="button"
                                onClick={() => setReportType('hybrid-load')}
                                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition ${reportType === 'hybrid-load' ? 'bg-[#003366] text-white shadow-2xs' : 'bg-white text-gray-700 border border-gray-200 hover:bg-teal-50 hover:text-teal-800'}`}
                            >
                                Carga Híbrida (Home x Presencial)
                            </button>
                            <button
                                type="button"
                                onClick={() => setReportType('manager-adherence')}
                                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition ${reportType === 'manager-adherence' ? 'bg-[#003366] text-white shadow-2xs' : 'bg-white text-gray-700 border border-gray-200 hover:bg-indigo-50 hover:text-[#003366]'}`}
                            >
                                Aderência &amp; Prazos
                            </button>
                            <button
                                type="button"
                                onClick={() => setReportType('absence-impact')}
                                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition ${reportType === 'absence-impact' ? 'bg-[#003366] text-white shadow-2xs' : 'bg-white text-gray-700 border border-gray-200 hover:bg-amber-50 hover:text-amber-900'}`}
                            >
                                Férias &amp; Capacidade
                            </button>
                            <button
                                type="button"
                                onClick={() => setReportType('payroll')}
                                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition ${reportType === 'payroll' ? 'bg-[#003366] text-white shadow-2xs' : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-100'}`}
                            >
                                Resumo Folha
                            </button>
                        </div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                        <div className="lg:col-span-2">
                            <label className="block text-xs font-medium text-gray-600 mb-1">Período</label>
                            <div className="flex items-center gap-2">
                                <input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className={baseSelectClasses} />
                                <input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} className={baseSelectClasses} />
                            </div>
                        </div>
                        <div>
                            <label htmlFor="report-type" className="block text-xs font-medium text-gray-600 mb-1">Tipo de Relatório</label>
                            <select id="report-type" value={reportType} onChange={e => setReportType(e.target.value as ReportType)} className={`${baseSelectClasses} w-full`} disabled={canReadPayrollOnly}>
                                {!canReadPayrollOnly && (
                                    <>
                                        <optgroup label="BI Gerencial (Fase 1 - MVP)">
                                            <option value="occupancy">Taxa de Ocupação e Lotação Física</option>
                                            <option value="hybrid-load">Distribuição de Carga Híbrida (HOME x Presencial)</option>
                                        </optgroup>
                                        <optgroup label="Governança & Capacidade (Fase 2)">
                                            <option value="manager-adherence">Aderência e Pontualidade das Chefias</option>
                                            <option value="absence-impact">Impacto de Férias e Ausências (Capacidade Líquida)</option>
                                        </optgroup>
                                        <optgroup label="Relatórios Operacionais">
                                            <option value="all">Completo</option>
                                            <option value="summary">Resumo e Carga por Setor</option>
                                            <option value="users">Carga Detalhada por Usuário</option>
                                            <option value="exceptions">Relatório de Exceções</option>
                                            <option value="status-distribution">Distribuição de Status por Setor</option>
                                        </optgroup>
                                    </>
                                )}
                                <option value="payroll">Resumo Operacional (Folha)</option>
                                <option value="manual-payroll">Espelho de Ponto Manual (Para Impressão)</option>
                                {!canReadPayrollOnly && canReadAuditLog && <option value="audit">Relatório de Auditoria</option>}
                            </select>
                        </div>
                        <div>
                            <label htmlFor="report-status" className="block text-xs font-medium text-gray-600 mb-1">Status</label>
                            <select id="report-status" value={selectedStatus} onChange={e => setSelectedStatus(e.target.value)} className={`${baseSelectClasses} w-full`} disabled={reportType === 'occupancy' || reportType === 'hybrid-load' || reportType === 'manager-adherence' || reportType === 'absence-impact'}>
                                {scheduleStatusOptions.map(s => <option key={s.id} value={s.name}>{s.name}</option>)}
                            </select>
                        </div>
                         <div>
                            <label htmlFor="report-dept" className="block text-xs font-medium text-gray-600 mb-1">Setor</label>
                            <select id="report-dept" value={selectedDepartment} onChange={e => setSelectedDepartment(e.target.value)} className={`${baseSelectClasses} w-full`}>
                                {availableDepartments.map(d => <option key={d} value={d}>{d}</option>)}
                            </select>
                        </div>
                    </div>

                    {reportType !== 'occupancy' && reportType !== 'hybrid-load' && reportType !== 'manager-adherence' && reportType !== 'absence-impact' && (
                    <>
                    <div className="mt-4 pt-4 border-t flex items-center justify-between">
                        <button 
                            onClick={() => setShowChartAdjustments(!showChartAdjustments)}
                            className="text-xs font-medium text-blue-600 hover:text-blue-800 flex items-center gap-1"
                        >
                            <InformationCircleIcon className="w-4 h-4" />
                            {showChartAdjustments ? 'Ocultar Ajustes de Gráfico' : 'Mostrar Ajustes de Gráfico'}
                        </button>
                        {showChartAdjustments && (
                            <button 
                                onClick={() => {
                                    setChartLabelOffset(25);
                                    setChartLabelHeight(250);
                                    setPieRadius(75);
                                    setPieChartHeight(400);
                                    setPieLegendOffset(20);
                                    setBarLegendOffset(40);
                                }}
                                className="text-[10px] font-bold text-gray-500 hover:text-gray-700 uppercase tracking-wider"
                            >
                                Resetar Ajustes
                            </button>
                        )}
                    </div>

                    {showChartAdjustments && (
                        <div className="mt-4 p-3 bg-blue-50 rounded-lg border border-blue-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                            <div>
                                <label className="block text-[10px] font-bold text-blue-800 uppercase mb-1">
                                    Posição Nomes Barras (dy: {chartLabelOffset})
                                </label>
                                <input 
                                    type="range" 
                                    min="0" 
                                    max="100" 
                                    value={chartLabelOffset} 
                                    onChange={(e) => setChartLabelOffset(parseInt(e.target.value))}
                                    className="w-full h-2 bg-blue-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                                />
                            </div>
                            <div>
                                <label className="block text-[10px] font-bold text-blue-800 uppercase mb-1">
                                    Espaço Nomes Barras (Altura: {chartLabelHeight}px)
                                </label>
                                <input 
                                    type="range" 
                                    min="100" 
                                    max="400" 
                                    value={chartLabelHeight} 
                                    onChange={(e) => setChartLabelHeight(parseInt(e.target.value))}
                                    className="w-full h-2 bg-blue-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                                />
                            </div>
                            <div>
                                <label className="block text-[10px] font-bold text-blue-800 uppercase mb-1">
                                    Raio do Gráfico Pizza ({pieRadius}px)
                                </label>
                                <input 
                                    type="range" 
                                    min="40" 
                                    max="150" 
                                    value={pieRadius} 
                                    onChange={(e) => setPieRadius(parseInt(e.target.value))}
                                    className="w-full h-2 bg-blue-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                                />
                            </div>
                            <div>
                                <label className="block text-[10px] font-bold text-blue-800 uppercase mb-1">
                                    Altura Gráfico Pizza ({pieChartHeight}px)
                                </label>
                                <input 
                                    type="range" 
                                    min="200" 
                                    max="600" 
                                    value={pieChartHeight} 
                                    onChange={(e) => setPieChartHeight(parseInt(e.target.value))}
                                    className="w-full h-2 bg-blue-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                                />
                            </div>
                            <div>
                                <label className="block text-[10px] font-bold text-blue-800 uppercase mb-1">
                                    Legenda Pizza (Offset: {pieLegendOffset}px)
                                </label>
                                <input 
                                    type="range" 
                                    min="0" 
                                    max="100" 
                                    value={pieLegendOffset} 
                                    onChange={(e) => setPieLegendOffset(parseInt(e.target.value))}
                                    className="w-full h-2 bg-blue-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                                />
                            </div>
                            <div>
                                <label className="block text-[10px] font-bold text-blue-800 uppercase mb-1">
                                    Legenda Barras (Offset: {barLegendOffset}px)
                                </label>
                                <input 
                                    type="range" 
                                    min="0" 
                                    max="150" 
                                    value={barLegendOffset} 
                                    onChange={(e) => setBarLegendOffset(parseInt(e.target.value))}
                                    className="w-full h-2 bg-blue-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                                />
                            </div>
                        </div>
                    )}
                    </>
                    )}
                </div>

                <main id="report-content" className={`flex-grow p-6 overflow-y-auto overflow-x-hidden ${isPreviewMode ? 'bg-gray-200 flex justify-center py-10' : ''}`}>
                    <div className={isPreviewMode ? 'bg-white w-[210mm] min-h-[297mm] p-[20mm] shadow-2xl mx-auto' : ''}>
                        <header className="mb-8 flex items-start justify-between border-b pb-6">
                        <div className="flex items-center gap-4">
                            <div className="w-12 h-12 bg-[#003366] rounded-lg flex items-center justify-center text-white shadow-lg">
                                <ClipboardCopyIcon className="w-8 h-8" />
                            </div>
                            <div>
                                <div className="print-header">
                                    <h2 className="text-2xl font-extrabold text-gray-900 tracking-tight">Relatório Executivo de Escalas</h2>
                                    <div className="flex items-center gap-4 mt-1 text-sm text-gray-500 font-medium">
                                        <span>Período: {formatDate(startDate)} - {formatDate(endDate)}</span>
                                        <span className="w-1 h-1 bg-gray-300 rounded-full"></span>
                                        <span>Gerado em: {format(new Date(), 'dd/MM/yyyy HH:mm')}</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <div className="flex items-center space-x-2 no-print">
                            <button 
                                onClick={() => setIsPreviewMode(!isPreviewMode)} 
                                className={`flex items-center gap-2 px-3 py-1.5 text-sm rounded-md transition shadow-sm ${isPreviewMode ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
                                title={isPreviewMode ? "Sair do Modo Visualização" : "Entrar no Modo Visualização"}
                            >
                                {isPreviewMode ? <EyeOffIcon /> : <EyeIcon />}
                                {isPreviewMode ? 'Sair da Prévia' : 'Prévia de Impressão'}
                            </button>
                            <button onClick={handleGeneratePdf} disabled={isLoadingPdf} className="flex items-center gap-2 px-3 py-1.5 text-sm bg-[#003366] hover:bg-[#004488] text-white rounded-md transition disabled:opacity-50 shadow-sm">{isLoadingPdf ? <SpinnerIcon /> : <PdfIcon />}{isLoadingPdf ? 'Gerando...' : 'Gerar PDF'}</button>
                            <button onClick={() => setShowSendToHrModal(true)} disabled={isSendingToHr || isLoadingPdf} className="flex items-center gap-2 px-3 py-1.5 text-sm bg-teal-600 hover:bg-teal-700 text-white rounded-md transition disabled:opacity-50 shadow-sm">{isSendingToHr ? <SpinnerIcon /> : <MailIcon />} {isSendingToHr ? 'Enviando...' : 'Enviar PDF p/ RH'}</button>
                            <button onClick={handleSendEmailBackup} disabled={isSendingEmail || isLoadingPdf} className="flex items-center gap-2 px-3 py-1.5 text-sm bg-emerald-600 hover:bg-emerald-700 text-white rounded-md transition disabled:opacity-50 shadow-sm">{isSendingEmail ? <SpinnerIcon /> : <MailIcon />} {isSendingEmail ? 'Enviando...' : 'Enviar Backup'}</button>
                            {canSendHrReportEmail && (
                                <button
                                    onClick={handleSendHrEmailReport}
                                    disabled={isSendingHrEmail}
                                    className="flex items-center gap-2 px-3 py-1.5 text-sm bg-teal-600 hover:bg-teal-700 text-white rounded-md transition disabled:opacity-50 shadow-sm"
                                >
                                    {isSendingHrEmail ? <SpinnerIcon /> : <MailIcon />} {isSendingHrEmail ? 'Enviando...' : 'Enviar RH'}
                                </button>
                            )}
                        </div>
                    </header>
                    
                    <div className="space-y-8">
                        {phase1Error && (reportType === 'occupancy' || reportType === 'hybrid-load') && (
                            <div className="p-4 rounded-xl border border-rose-200 bg-rose-50 text-sm text-rose-800 flex items-center justify-between gap-4">
                                <span>Não foi possível carregar os dados analíticos: {phase1Error}</span>
                                <button
                                    type="button"
                                    onClick={fetchPhase1Analytics}
                                    className="px-3 py-1 text-xs font-semibold bg-rose-700 text-white rounded-md hover:bg-rose-800"
                                >
                                    Tentar Novamente
                                </button>
                            </div>
                        )}

                        {reportType === 'occupancy' && (
                            <OccupancyReportView
                                analyticsData={phase1Analytics}
                                isLoading={isLoadingPhase1}
                                startDate={startDate}
                                endDate={endDate}
                                selectedDepartment={selectedDepartment}
                                availableDepartments={availableDepartments}
                                onDepartmentChange={setSelectedDepartment}
                                modalityFilter={occupancyModality}
                                onModalityChange={setOccupancyModality}
                                scheduleStatusOptions={scheduleStatusOptions}
                                activeWeekdayKeys={displayedWeekdays.map(d => d.key)}
                                onApplyPresetRange={handleApplyPresetRange}
                            />
                        )}

                        {reportType === 'hybrid-load' && (
                            <HybridWorkloadReportView
                                analyticsData={phase1Analytics}
                                isLoading={isLoadingPhase1}
                                startDate={startDate}
                                endDate={endDate}
                                selectedDepartment={selectedDepartment}
                                availableDepartments={availableDepartments}
                                onDepartmentChange={setSelectedDepartment}
                                activeWeekdayKeys={displayedWeekdays.map(d => d.key)}
                                onApplyPresetRange={handleApplyPresetRange}
                            />
                        )}

                        {phase2Error && (reportType === 'manager-adherence' || reportType === 'absence-impact') && (
                            <div className="p-4 rounded-xl border border-rose-200 bg-rose-50 text-sm text-rose-800 flex items-center justify-between gap-4">
                                <span>Não foi possível carregar os dados de governança e capacidade: {phase2Error}</span>
                                <button
                                    type="button"
                                    onClick={fetchPhase2Governance}
                                    className="px-3 py-1 text-xs font-semibold bg-rose-700 text-white rounded-md hover:bg-rose-800"
                                >
                                    Tentar Novamente
                                </button>
                            </div>
                        )}

                        {reportType === 'manager-adherence' && (
                            <ManagerAdherenceReportView
                                governanceData={phase2Governance}
                                isLoading={isLoadingPhase2}
                                startDate={startDate}
                                endDate={endDate}
                                selectedDepartment={selectedDepartment}
                                availableDepartments={availableDepartments}
                                onDepartmentChange={setSelectedDepartment}
                                onApplyPresetRange={handleApplyPresetRange}
                                apiFetch={apiFetch}
                                currentUser={currentUser}
                            />
                        )}

                        {reportType === 'absence-impact' && (
                            <AbsenceImpactReportView
                                governanceData={phase2Governance}
                                isLoading={isLoadingPhase2}
                                startDate={startDate}
                                endDate={endDate}
                                selectedDepartment={selectedDepartment}
                                availableDepartments={availableDepartments}
                                onDepartmentChange={setSelectedDepartment}
                                onApplyPresetRange={handleApplyPresetRange}
                            />
                        )}

                        {/* Widget Resumo do Status da Integração TOTVS RM */}
                        {reportType !== 'occupancy' && reportType !== 'hybrid-load' && reportType !== 'manager-adherence' && reportType !== 'absence-impact' && (
                        <div id="totvs-integration-summary" className="p-5 rounded-xl border bg-white shadow-sm border-gray-200 no-print transition-all">
                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-gray-100 pb-4 mb-4">
                                <div className="flex items-center gap-3">
                                    <div className={`w-10 h-10 rounded-lg flex items-center justify-center text-white font-bold shadow-sm ${
                                        totvsStatus.isLoading ? 'bg-gray-400' :
                                        !totvsStatus.totvs_enabled ? 'bg-gray-500' :
                                        totvsStatus.isOnline ? 'bg-emerald-600' : 'bg-amber-600'
                                    }`}>
                                        <BuildingOfficeIcon className="w-6 h-6" />
                                    </div>
                                    <div>
                                        <div className="flex items-center gap-2">
                                            <h3 className="text-base font-bold text-gray-900">Status da Integração ERP TOTVS RM</h3>
                                            {totvsStatus.isLoading ? (
                                                <span className="bg-gray-100 text-gray-600 text-xs px-2.5 py-0.5 rounded-full font-medium flex items-center gap-1 border border-gray-200">
                                                    <SpinnerIcon className="w-3 h-3 animate-spin" /> Verificando...
                                                </span>
                                            ) : !totvsStatus.totvs_enabled ? (
                                                <span className="bg-gray-100 text-gray-700 text-xs px-2.5 py-0.5 rounded-full font-bold border border-gray-200">
                                                    ⚪ Desativada
                                                </span>
                                            ) : totvsStatus.isOnline ? (
                                                <span className="bg-emerald-100 text-emerald-800 text-xs px-2.5 py-0.5 rounded-full font-bold border border-emerald-200 flex items-center gap-1">
                                                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                                                    🟢 Conectado e Sincronizado
                                                </span>
                                            ) : (
                                                <span className="bg-amber-100 text-amber-900 text-xs px-2.5 py-0.5 rounded-full font-bold border border-amber-200 flex items-center gap-1">
                                                    ⚠️ Instável / Servidor Off-line
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-xs text-gray-500 mt-0.5">
                                            Resumo do fluxo automático de colaboradores e espelho de ponto com o TOTVS RM.
                                        </p>
                                    </div>
                                </div>

                                <div className="flex items-center gap-3 text-right">
                                    <div>
                                        <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Última Sincronização RM</span>
                                        <span className="text-xs font-bold text-gray-800 font-mono">
                                            {totvsStatus.totvs_last_sync ? formatDateTime(totvsStatus.totvs_last_sync) : 'Nenhuma sincronização recente'}
                                        </span>
                                    </div>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                {/* Card 1: Status de Conexão com o Servidor */}
                                <div className="bg-gray-50 p-3 rounded-lg border border-gray-200 flex items-center justify-between">
                                    <div>
                                        <span className="text-[11px] font-semibold text-gray-500 uppercase">Servidor TOTVS RM</span>
                                        <p className="text-xs font-bold text-gray-900 mt-0.5">
                                            {!totvsStatus.totvs_enabled ? 'Inativo / Desativado' : totvsStatus.isOnline ? 'Online (HTTP 200 OK)' : 'Falha na Conexão HTTP'}
                                        </p>
                                    </div>
                                    <div className={`w-3 h-3 rounded-full flex-shrink-0 ${!totvsStatus.totvs_enabled ? 'bg-gray-400' : totvsStatus.isOnline ? 'bg-emerald-500' : 'bg-red-500'}`}></div>
                                </div>

                                {/* Card 2: Permissão do Operador Atual */}
                                <div className="bg-gray-50 p-3 rounded-lg border border-gray-200 flex items-center justify-between">
                                    <div>
                                        <span className="text-[11px] font-semibold text-gray-500 uppercase">Permissão Operacional</span>
                                        <p className="text-xs font-bold text-gray-900 mt-0.5">
                                            {totvsStatus.hasUserTotvsPermission ? 'Acesso Concedido (`totvs`)' : 'Pendência de Permissão'}
                                        </p>
                                    </div>
                                    {totvsStatus.hasUserTotvsPermission ? (
                                        <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded border border-emerald-300">LIBERADO</span>
                                    ) : (
                                        <span className="text-[10px] font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded border border-amber-300">PENDENTE</span>
                                    )}
                                </div>

                                {/* Card 3: Colaboradores Autorizados no Sistema */}
                                <div className="bg-gray-50 p-3 rounded-lg border border-gray-200 flex items-center justify-between">
                                    <div>
                                        <span className="text-[11px] font-semibold text-gray-500 uppercase">Colaboradores Autorizados</span>
                                        <p className="text-xs font-bold text-gray-900 mt-0.5">
                                            {totvsStatus.totalUsersCount && totvsStatus.totalUsersCount > 0 
                                                ? `${totvsStatus.permittedUsersCount} de ${totvsStatus.totalUsersCount} com permissão RM` 
                                                : (totvsStatus.hasUserTotvsPermission ? 'Permissão Ativa no Seu Perfil' : 'Sem Usuários com Permissão RM')}
                                        </p>
                                    </div>
                                    <UsersIcon className="w-5 h-5 text-gray-400 flex-shrink-0" />
                                </div>
                            </div>

                            {!totvsStatus.hasUserTotvsPermission && (
                                <div className="mt-3 bg-amber-50 border border-amber-200 p-2.5 rounded-lg flex items-start gap-2 text-xs text-amber-900">
                                    <InformationCircleIcon className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                                    <div>
                                        <span className="font-bold">Aviso de Acesso:</span> O seu usuário não possui a permissão de operador do TOTVS RM (`totvs:manage` / `totvs:sync`). Solicite ao Super Admin a concessão do acesso no painel de Permissões TOTVS.
                                    </div>
                                </div>
                            )}
                        </div>
                        )}
                        {periodHolidays.length > 0 && reportType !== 'manager-adherence' && reportType !== 'absence-impact' && (
                            <div className="p-4 rounded-xl border border-violet-200 bg-violet-50/70 flex flex-col gap-2">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 text-violet-900 font-bold text-sm">
                                        <CalendarIcon className="w-4 h-4 text-violet-700" />
                                        <span>Feriados Oficiais no Período ({periodHolidays.length})</span>
                                    </div>
                                    <span className="text-[11px] font-medium text-violet-700">
                                        Deduzidos automaticamente da base de dias úteis da taxa de adesão
                                    </span>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    {periodHolidays.map(h => (
                                        <span key={h.id} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-violet-200 text-xs text-slate-800 shadow-2xs tabular-nums">
                                            <span className="font-bold text-violet-800">{formatDate(h.holiday_date)}</span>
                                            <span>{h.name}</span>
                                            <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-violet-100 text-violet-700">
                                                {h.scope}
                                            </span>
                                        </span>
                                    ))}
                                </div>
                            </div>
                        )}
                        {(reportType === 'all' || reportType === 'summary') &&
                            <div className="report-section-summary space-y-8">
                                <div>
                                    <h3 className="text-xl font-bold text-gray-800">1. Resumo e Carga Geral</h3>
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4">
                                        <MetricCard title={`Total de Dias '${selectedStatus}'`} value={generalSummary.totalAgendados} icon={getIconForStatus(selectedStatus)} />
                                        <MetricCard title="Total de Colaboradores" value={filteredCollaborators.length} icon={UsersIcon} />
                                        <MetricCard title={`Taxa de Adesão '${selectedStatus}'`} value={`${generalSummary.taxaAdesao.toFixed(1)}%`} icon={ClipboardCopyIcon} />
                                    </div>
                                </div>
                                <div>
                                    <h4 className="font-semibold text-gray-700 mb-2">Carga Detalhada por Status e Setor</h4>
                                    <div className="overflow-x-auto border rounded-lg">
                                        <table id="report-table-summary-content" className="report-table">
                                            <thead>
                                                <tr>
                                                    <th>Setor</th>
                                                    {reportableStatusOptions.map(s => <th key={s.id}>{s.name}</th>)}
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {Object.keys(generalSummary.cargaPorSetor).sort().map((dept) => (
                                                    <tr key={dept}><td>{dept}</td>{reportableStatusOptions.map(s => <td key={s.id}>{generalSummary.cargaPorSetor[dept][s.name] || 0}</td>)}</tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            </div>
                        }
                        
                        {(reportType === 'all' || reportType === 'users') &&
                             <div className="report-section-users">
                                <h4 className="text-lg font-bold text-gray-800 mb-2">2. Carga Detalhada por Status e Usuários</h4>
                                <div className="overflow-x-auto border rounded-lg">
                                    <table id="report-table-users-content" className="report-table">
                                        <thead>
                                            <tr>
                                                <th>Usuário</th>
                                                <th>Setor</th>
                                                {reportableStatusOptions.map(s => <th key={s.id}>{s.name}</th>)}
                                                <th className="bg-blue-50 text-blue-800">Datas ({selectedStatus})</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {Object.keys(cargaPorUsuario).sort().map((userName) => (
                                                <tr key={userName}>
                                                    <td>{userName}</td>
                                                    <td>{cargaPorUsuario[userName].department}</td>
                                                    {reportableStatusOptions.map(s => <td key={s.id}>{cargaPorUsuario[userName].statuses[s.name.trim().toUpperCase()] || 0}</td>)}
                                                    <td className="text-xs text-blue-600 font-medium">
                                                        {cargaPorUsuario[userName].statusDates[selectedStatus.toUpperCase()]?.join(', ') || '-'}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                        <tfoot className="bg-gray-50 font-bold">
                                            <tr>
                                                <td colSpan={2}>TOTAL GERAL</td>
                                                {reportableStatusOptions.map(s => {
                                                    const total = Object.values(cargaPorUsuario).reduce((acc, curr) => acc + (curr.statuses[s.name.trim().toUpperCase()] || 0), 0);
                                                    return <td key={s.id}>{total}</td>;
                                                })}
                                                <td className="text-blue-800">
                                                    {Object.values(cargaPorUsuario).reduce((acc, curr) => acc + (curr.statusDates[selectedStatus.toUpperCase()]?.length || 0), 0)} dias
                                                </td>
                                            </tr>
                                        </tfoot>
                                    </table>
                                </div>
                            </div>
                        }

                        {(reportType === 'all' || reportType === 'status-distribution') &&
                            <div className="report-section-status-distribution">
                                <h4 className="text-lg font-bold text-gray-800 mb-2 mt-8 print:text-2xl print:mb-6">Distribuição de Status por Setor</h4>
                                {statusDistributionData.totalOverall > 0 ? (
                                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 print:block print:space-y-12">
                                        <div id="chart-pie-container" className="bg-white p-6 rounded-xl border border-gray-100 shadow-sm print:shadow-none print:border-2 print:border-gray-200 print:p-10">
                                            <h5 className="font-bold text-gray-900 mb-6 text-center border-b pb-3 uppercase tracking-wider text-sm print:text-lg">Distribuição Geral de Status</h5>
                                            <div className="flex justify-center print:w-full">
                                                <ResponsiveContainer width="100%" height={pieChartHeight}>
                                                    <PieChart>
                                                        <Pie
                                                            data={statusDistributionData.overallPieData}
                                                            cx="50%"
                                                            cy="45%"
                                                            labelLine={true}
                                                            outerRadius={pieRadius}
                                                            innerRadius={pieRadius * 0.6}
                                                            paddingAngle={2}
                                                            fill="#8884d8"
                                                            dataKey="value"
                                                            label={({ name, percent }) => percent > 0.03 ? `${name}: ${(percent * 100).toFixed(0)}%` : ''}
                                                            isAnimationActive={false}
                                                        >
                                                            {statusDistributionData.overallPieData.map((entry, index) => (
                                                                <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} stroke="rgba(255,255,255,0.2)" strokeWidth={1} />
                                                            ))}
                                                        </Pie>
                                                        <Tooltip 
                                                            contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                                                            itemStyle={{ fontWeight: 600 }}
                                                        />
                                                        <Legend verticalAlign="bottom" height={40} iconType="circle" wrapperStyle={{ paddingTop: `${pieLegendOffset}px`, fontSize: '12px', fontWeight: 500 }} />
                                                    </PieChart>
                                                </ResponsiveContainer>
                                            </div>
                                        </div>
                                        <div id="chart-bar-container" className="bg-white p-6 rounded-xl border border-gray-100 shadow-sm print:shadow-none print:border-2 print:border-gray-200 print:p-10">
                                            <h5 className="font-bold text-gray-900 mb-6 text-center border-b pb-3 uppercase tracking-wider text-sm print:text-lg">Status por Departamento</h5>
                                            <ResponsiveContainer width="100%" height={chartLabelHeight + 400}>
                                                <BarChart 
                                                    data={statusDistributionData.formattedData}
                                                    margin={{ top: 20, right: 30, left: 40, bottom: chartLabelHeight }}
                                                    barGap={8}
                                                >
                                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                                                    <XAxis 
                                                        dataKey="name" 
                                                        interval={0} 
                                                        height={chartLabelHeight}
                                                        tick={<CustomizedAxisTick dy={chartLabelOffset} />}
                                                        axisLine={{ stroke: '#e2e8f0' }}
                                                        tickLine={false}
                                                    />
                                                    <YAxis 
                                                        fontSize={11} 
                                                        tick={{ fill: '#64748b', fontWeight: 500 }} 
                                                        axisLine={{ stroke: '#e2e8f0' }}
                                                        tickLine={false}
                                                    />
                                                    <Tooltip 
                                                        cursor={{ fill: '#f8fafc' }}
                                                        contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                                                    />
                                                    <Legend verticalAlign="bottom" height={80} iconType="rect" wrapperStyle={{ paddingTop: `${barLegendOffset}px`, fontSize: '12px', fontWeight: 500 }} />
                                                    {reportableStatusOptions.map((s, index) => (
                                                        <Bar 
                                                            key={s.id} 
                                                            dataKey={s.name} 
                                                            stackId="a" 
                                                            fill={CHART_COLORS[index % CHART_COLORS.length]} 
                                                            isAnimationActive={false}
                                                            radius={[2, 2, 0, 0]}
                                                        />
                                                    ))}
                                                </BarChart>
                                            </ResponsiveContainer>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="text-center py-4 bg-gray-50 rounded-lg border">
                                        <p className="text-gray-500">Nenhum dado disponível para este relatório.</p>
                                    </div>
                                )}
                            </div>
                        }

                         {(reportType === 'all' || reportType === 'exceptions') && (
                            <div className="report-section-exceptions">
                                <h4 className="text-lg font-bold text-gray-800 mb-2 mt-8">3. Relatório de Exceções e Justificativas</h4>
                                <p className="text-sm text-gray-500 mb-4">
                                    Lista de status não convencionais (ex: FOLGA, CURSO) e dias com comentários.
                                </p>
                                {exceptionsData.length > 0 ? (
                                    <div className="overflow-x-auto border rounded-lg max-h-96 overflow-y-auto">
                                        <table id="report-table-exceptions-content" className="report-table">
                                            <thead>
                                                <tr>
                                                    <th>Colaborador</th>
                                                    <th>Setor</th>
                                                    <th>Dia</th>
                                                    <th>Status</th>
                                                    <th>Comentário</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {exceptionsData.map((item, index) => {
                                                    const colorInfo = statusColorsMap[item.status] || defaultColor;
                                                    return (
                                                        <tr key={`${item.id}-${item.dayKey}-${index}`}>
                                                            <td>{item.collaboratorName}</td>
                                                            <td>{item.department}</td>
                                                            <td>{item.dayLabel}</td>
                                                            <td>
                                                                <span className={`px-2 py-0.5 rounded-md border text-xs font-medium ${colorInfo.bg} ${colorInfo.text} ${colorInfo.border}`}>
                                                                    {item.status}
                                                                </span>
                                                            </td>
                                                            <td className="whitespace-pre-wrap">{item.comment}</td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                ) : (
                                    <div className="text-center py-4 bg-gray-50 rounded-lg border">
                                        <p className="text-gray-500">Nenhuma exceção ou comentário encontrado nos filtros selecionados.</p>
                                    </div>
                                )}
                            </div>
                        )}
                        
                        {(reportType === 'all' || reportType === 'audit') && canReadAuditLog && (
                            <div className="report-section-audit">
                                <h4 className="text-lg font-bold text-gray-800 mb-2 mt-8">4. Histórico de Auditoria do Sistema</h4>
                                <p className="text-sm text-gray-500 mb-4">
                                    Registro das 100 ações mais recentes realizadas no sistema.
                                </p>
                                {isLoadingAudit ? (
                                    <div className="text-center py-4"><SpinnerIcon className="w-8 h-8 mx-auto" /></div>
                                ) : auditLogs.length > 0 ? (
                                    <div className="overflow-x-auto border rounded-lg max-h-96 overflow-y-auto">
                                        <table id="report-table-audit-content" className="report-table">
                                            <thead>
                                                <tr>
                                                    <th>Data/Hora</th>
                                                    <th>Usuário</th>
                                                    <th>Ação</th>
                                                    <th>Detalhes</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {auditLogs.map((log) => (
                                                    <tr key={log.id}>
                                                        <td>{formatDateTime(log.timestamp)}</td>
                                                        <td>
                                                            <div>{log.userName || 'Sistema'}</div>
                                                            <div className="text-xs text-gray-500">{log.userEmail}</div>
                                                        </td>
                                                        <td>
                                                            <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-blue-100 text-blue-800">
                                                                {log.action_type}
                                                            </span>
                                                        </td>
                                                        <td className="whitespace-pre-wrap break-words">{log.details}</td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                ) : (
                                    <div className="text-center py-4 bg-gray-50 rounded-lg border">
                                        <p className="text-gray-500">Nenhum registro de auditoria encontrado.</p>
                                    </div>
                                )}
                            </div>
                        )}

                        {(reportType === 'all' || reportType === 'payroll') && (
                            <div className="report-section-payroll">
                                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end mb-4 mt-8 gap-4">
                                    <div>
                                        <h4 className="text-lg font-bold text-gray-800 mb-2">Resumo Operacional de Jornada</h4>
                                        <p className="text-sm text-gray-500">
                                            Consolidação de dias presenciais, home office, licenças e total de horas no período.
                                            <button 
                                                onClick={() => setIsEditingPayroll(!isEditingPayroll)}
                                                className="ml-2 text-blue-600 hover:text-blue-800 font-medium underline text-xs"
                                            >
                                                {isEditingPayroll ? 'Desativar Ajuste Manual' : 'Ativar Ajuste Manual'}
                                            </button>
                                        </p>
                                    </div>
                                    <div className="flex gap-4 bg-gray-50 p-3 rounded-lg border">
                                        <div className="text-center">
                                            <p className="text-xs text-gray-500 font-medium">Taxa de Absenteísmo</p>
                                            <p className="text-lg font-bold text-gray-800">{payrollIndicators.taxaAbsenteismo}%</p>
                                        </div>
                                        <div className="w-px bg-gray-200"></div>
                                        <div className="text-center">
                                            <p className="text-xs text-gray-500 font-medium">Índice de Home Office</p>
                                            <p className="text-lg font-bold text-gray-800">{payrollIndicators.indiceHomeOffice}%</p>
                                        </div>
                                    </div>
                                </div>
                                {payrollData.length > 0 ? (
                                    <div className="overflow-x-auto border rounded-lg">
                                        <table id="report-table-payroll-content" className="report-table">
                                            <thead>
                                                <tr>
                                                    <th>Colaborador</th>
                                                    <th>Setor</th>
                                                    <th className="text-center">Presencial (Sede)</th>
                                                    <th className="text-center">Home Office</th>
                                                    <th className="text-center">Folgas / Feriados</th>
                                                    <th className="text-center">Licenças / Atestados</th>
                                                    <th className="text-center">Dias Trabalhados</th>
                                                    <th className="text-center font-bold bg-gray-50">Total (Est. Horas)</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {payrollData.map((item) => (
                                                    <tr key={item.id}>
                                                        <td className="font-medium">{item.name}</td>
                                                        <td className="text-sm text-gray-500">{item.department}</td>
                                                        <td className="text-center text-blue-700 font-semibold">{item.presencialCount || '-'}</td>
                                                        <td className="text-center text-teal-700 font-semibold">{item.homeOfficeCount || '-'}</td>
                                                        <td className="text-center text-slate-600">{item.folgaCount || '-'}</td>
                                                        <td className="text-center text-rose-600 font-semibold">{item.ausenciasCount > 0 ? item.ausenciasCount : '-'}</td>
                                                        <td className="text-center font-bold">
                                                            {isEditingPayroll ? (
                                                                <input type="text" className="w-16 text-center text-sm border-gray-300 rounded-md" value={payrollOverrides[item.id]?.plantoesReais !== undefined ? payrollOverrides[item.id].plantoesReais : (item.diasTrabalhados || '')} onChange={(e) => handlePayrollOverrideChange(item.id, 'plantoesReais', e.target.value)} />
                                                            ) : (
                                                                <div className="inline-flex items-center gap-1.5 justify-center">
                                                                    <span>{payrollOverrides[item.id]?.plantoesReais !== undefined ? payrollOverrides[item.id].plantoesReais : (item.diasTrabalhados || '-')}</span>
                                                                    {item.workedOnHolidayCount > 0 && (
                                                                        <span
                                                                            title={`Trabalhou em feriado: ${item.workedOnHolidayLabels.join(', ')}`}
                                                                            className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200"
                                                                        >
                                                                            +{item.workedOnHolidayCount} fer.
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            )}
                                                        </td>
                                                        <td className="text-center font-bold bg-gray-50">
                                                            {isEditingPayroll ? (
                                                                <input type="text" className="w-16 text-center text-sm border-gray-300 rounded-md" value={payrollOverrides[item.id]?.totalHours !== undefined ? payrollOverrides[item.id].totalHours : (item.totalHours > 0 ? `${item.totalHours}h` : '')} onChange={(e) => handlePayrollOverrideChange(item.id, 'totalHours', e.target.value)} />
                                                            ) : (
                                                                <>
                                                                    {payrollOverrides[item.id]?.totalHours !== undefined ? payrollOverrides[item.id].totalHours : (item.totalHours > 0 ? `${item.totalHours}h` : '-')}
                                                                    {item.missingHours > 0 && <span className="text-red-600 ml-1">(-{item.missingHours}h)</span>}
                                                                </>
                                                            )}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                ) : (
                                    <div className="text-center py-4 bg-gray-50 rounded-lg border">
                                        <p className="text-gray-500">Nenhum dado operacional encontrado para o período.</p>
                                    </div>
                                )}
                                <div className="mt-6 bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
                                    <h5 className="text-sm font-black text-slate-800 mb-4 uppercase tracking-widest border-b pb-2">Informações da Jornada Operacional</h5>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="space-y-3">
                                            <div className="flex gap-3 p-3 rounded-lg bg-gray-50 border border-gray-100">
                                                <span className="flex-shrink-0 font-bold text-blue-700 bg-blue-50 px-2 py-1 rounded border border-blue-100 h-fit">Presencial</span>
                                                <div>
                                                    <p className="text-xs font-bold text-gray-800">Trabalho Presencial (Sede)</p>
                                                    <p className="text-[10px] text-gray-500 leading-tight">Dias em que o colaborador realizou jornada presencial nas instalações da empresa.</p>
                                                </div>
                                            </div>
                                            <div className="flex gap-3 p-3 rounded-lg bg-gray-50 border border-gray-100">
                                                <span className="flex-shrink-0 font-bold text-teal-700 bg-teal-50 px-2 py-1 rounded border border-teal-100 h-fit">Home Office</span>
                                                <div>
                                                    <p className="text-xs font-bold text-gray-800">Trabalho Remoto Institucional</p>
                                                    <p className="text-[10px] text-gray-500 leading-tight">Dias em regime de teletrabalho devidamente autorizado.</p>
                                                </div>
                                            </div>
                                        </div>
                                        <div className="space-y-3">
                                            <div className="flex gap-3 p-3 rounded-lg bg-gray-50 border border-gray-100">
                                                <span className="flex-shrink-0 font-bold text-slate-700 bg-slate-100 px-2 py-1 rounded border border-slate-200 h-fit">Folgas/Fer.</span>
                                                <div>
                                                    <p className="text-xs font-bold text-gray-800">Descanso e Feriados</p>
                                                    <p className="text-[10px] text-gray-500 leading-tight">Dias não trabalhados decorrentes de repouso semanal ou feriados oficiais.</p>
                                                </div>
                                            </div>
                                            <div className="flex gap-3 p-3 rounded-lg bg-gray-50 border border-gray-100">
                                                <span className="flex-shrink-0 font-bold text-rose-700 bg-rose-50 px-2 py-1 rounded border border-rose-100 h-fit">Licenças</span>
                                                <div>
                                                    <p className="text-xs font-bold text-gray-800">Licenças e Atestados</p>
                                                    <p className="text-[10px] text-gray-500 leading-tight">Afastamentos legais comprovados por atestado médico ou justificativas formais.</p>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}

                        {(reportType === 'all' || reportType === 'manual-payroll') && (
                            <div className="report-section-manual-payroll">
                                <h4 className="text-lg font-bold text-gray-800 mb-2 mt-8">Espelho de Ponto Manual (Para Preenchimento)</h4>
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
                                    <p className="text-sm text-gray-500">
                                        Tabela formatada para impressão. Utilize para preenchimento manual de atrasos, horas extras e coleta de assinaturas.
                                    </p>
                                    <div className="flex items-center gap-2 bg-blue-50 p-2 rounded-lg border border-blue-100">
                                        <label htmlFor="globalShiftRate" className="text-sm font-medium text-blue-800 whitespace-nowrap">
                                            Valor Base / Diária:
                                        </label>
                                        <div className="relative">
                                            <span className="absolute left-2 top-1/2 -translate-y-1/2 text-gray-500 text-sm">R$</span>
                                            <input
                                                id="globalShiftRate"
                                                type="number"
                                                min="0"
                                                step="0.01"
                                                className="pl-7 pr-2 py-1 w-24 text-sm border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
                                                value={globalShiftRate || ''}
                                                onChange={(e) => setGlobalShiftRate(parseFloat(e.target.value) || 0)}
                                                placeholder="0,00"
                                            />
                                        </div>
                                    </div>
                                </div>
                                {payrollData.length > 0 ? (
                                    <div className="overflow-x-auto border rounded-lg">
                                        <table id="report-table-manual-payroll-content" className="report-table">
                                            <thead>
                                                <tr>
                                                    <th className="w-48">Colaborador</th>
                                                    <th className="w-32">Setor</th>
                                                    <th className="text-center w-24">Dias Trab.</th>
                                                    <th className="text-center w-20">Ausências</th>
                                                    <th className="text-center w-24">Atrasos (h)</th>
                                                    <th className="text-center w-24">H. Extras (h)</th>
                                                    <th className="text-center w-32">Salário/Valor</th>
                                                    <th className="w-48">Observações</th>
                                                    <th className="w-48">Assinatura</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {payrollData.map((item) => (
                                                    <tr key={`manual-${item.id}`} className="h-12">
                                                        <td className="font-medium align-middle">{item.name}</td>
                                                        <td className="text-sm text-gray-500 align-middle">{item.department}</td>
                                                        <td className="text-center align-middle">{item.diasTrabalhados || '-'}</td>
                                                        <td className="text-center align-middle">{item.ausenciasCount || '-'}</td>
                                                        <td className="p-1 border-l border-gray-200">
                                                            <input 
                                                                type="text" 
                                                                className="w-full text-sm border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
                                                                value={manualPayrollInputs[item.id]?.atrasos || ''}
                                                                onChange={(e) => handleManualInputChange(item.id, 'atrasos', e.target.value)}
                                                                placeholder="Ex: 01:30"
                                                            />
                                                        </td>
                                                        <td className="p-1 border-l border-gray-200">
                                                            <input 
                                                                type="text" 
                                                                className="w-full text-sm border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
                                                                value={manualPayrollInputs[item.id]?.adicNoturno || ''}
                                                                onChange={(e) => handleManualInputChange(item.id, 'adicNoturno', e.target.value)}
                                                                placeholder="Ex: 10h"
                                                            />
                                                        </td>
                                                        <td className="p-1 border-l border-gray-200">
                                                            <input 
                                                                type="text" 
                                                                className="w-full text-sm border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
                                                                value={manualPayrollInputs[item.id]?.salario !== undefined ? manualPayrollInputs[item.id].salario : (globalShiftRate > 0 ? (item.diasTrabalhados * globalShiftRate).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : '')}
                                                                onChange={(e) => handleManualInputChange(item.id, 'salario', e.target.value)}
                                                                placeholder="Ex: R$ 1.500,00"
                                                            />
                                                        </td>
                                                        <td className="p-1 border-l border-gray-200">
                                                            <input 
                                                                type="text" 
                                                                className="w-full text-sm border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
                                                                value={manualPayrollInputs[item.id]?.observacoes || ''}
                                                                onChange={(e) => handleManualInputChange(item.id, 'observacoes', e.target.value)}
                                                                placeholder="Obs..."
                                                            />
                                                        </td>
                                                        <td className="border-l border-gray-200"></td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                ) : (
                                    <div className="text-center py-4 bg-gray-50 rounded-lg border">
                                        <p className="text-gray-500">Nenhum dado operacional encontrado para o período.</p>
                                    </div>
                                )}
                            </div>
                        )}

                        {reportType === 'all' && (
                          <>
                            <div className="report-section-list">
                                <h4 className="text-lg font-bold text-gray-800 mb-2 mt-8">5. Listagem de Colaboradores em '{selectedStatus}'</h4>
                                {collaboratorsInSelectedStatus.length > 0 ? (
                                    <div className="overflow-x-auto border rounded-lg max-h-96 overflow-y-auto">
                                        <table id="report-table-list-content" className="report-table">
                                            <thead>
                                                <tr>
                                                    <th>Colaborador</th>
                                                    <th>Departamento</th>
                                                    <th>Total de Dias</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {collaboratorsInSelectedStatus.map((item) => (
                                                    <tr key={item.id}>
                                                        <td>{item.name}</td>
                                                        <td>{item.department}</td>
                                                        <td>{item.count}</td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                ) : (
                                    <div className="text-center py-4 bg-gray-50 rounded-lg border">
                                        <p className="text-gray-500">Nenhum colaborador encontrado com o status '{selectedStatus}' nos filtros selecionados.</p>
                                    </div>
                                )}
                            </div>
                            {/* Only show section 6 if settings are enabled AND there is data to show */}
                            {showPatternsSection && (
                                <div className="report-section-patterns">
                                    <h4 className="text-lg font-bold text-gray-800 mb-2 mt-8">6. Análise de Padrões Semanais</h4>
                                    {showPattern1 && (
                                        <div className="bg-amber-50 border-l-4 border-amber-400 p-4 rounded-r-lg page-break-inside-avoid">
                                            <div className="flex">
                                                <div className="flex-shrink-0">
                                                    <InformationCircleIcon className="h-5 w-5 text-amber-500" />
                                                </div>
                                                <div className="ml-3">
                                                    <h3 className="text-sm font-semibold text-amber-800">Padrão de Home Office (Segunda E Sexta)</h3>
                                                    <div className="mt-2 text-sm text-amber-700">
                                                        <p className="mb-2">Os seguintes colaboradores estão agendados para Home Office tanto na Segunda quanto na Sexta-feira:</p>
                                                        <ul className="list-disc list-inside space-y-1">
                                                            {mondayFridayHomeOfficeUsers.map(user => (
                                                                <li key={user.name}>{user.name} ({user.department})</li>
                                                            ))}
                                                        </ul>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                    {showPattern2 && (
                                        <div className="bg-orange-50 border-l-4 border-orange-400 p-4 rounded-r-lg mt-4 page-break-inside-avoid">
                                            <div className="flex">
                                                <div className="flex-shrink-0">
                                                    <InformationCircleIcon className="h-5 w-5 text-orange-500" />
                                                </div>
                                                <div className="ml-3">
                                                    <h3 className="text-sm font-semibold text-orange-800">Padrão de Home Office Isolado (Segunda OU Sexta)</h3>
                                                    <div className="mt-2 text-sm text-orange-700">
                                                        <p className="mb-2">Os seguintes colaboradores estão agendados para Home Office apenas na Segunda ou apenas na Sexta-feira:</p>
                                                        <ul className="list-disc list-inside space-y-1">
                                                            {singleMondayOrFridayHomeUsers.map(user => (
                                                                <li key={user.name}>{user.name} ({user.department})</li>
                                                            ))}
                                                        </ul>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}
                          </>
                        )}
                        
                        {/* Professional Footer for Print */}
                        <footer className={`mt-12 pt-8 border-t border-gray-200 text-center ${isPreviewMode ? 'block' : 'hidden print:block'}`}>
                            <p className="text-xs text-gray-400 font-medium uppercase tracking-widest">
                                Sistema de Gestão de Escalas • Documento Interno • Página 1 de 1
                            </p>
                        </footer>
                    </div>
                </div>
            </main>
            </div>
            <style>{`
                .report-table { width: 100%; border-collapse: collapse; font-size: 0.875rem; }
                .report-table th, .report-table td { border: 1px solid #e5e7eb; padding: 8px 12px; text-align: left; }
                .report-table th { background-color: #f9fafb; font-weight: 600; color: #374151; }
                .report-table tbody tr:nth-child(even) { background-color: #f9fafb; }
                .print-header { 
                    display: block !important; 
                    margin-bottom: 40px; 
                    text-align: left; 
                    border-bottom: 2px solid #111827;
                    padding-bottom: 20px;
                }
                @media print {
                    @page { size: A4 portrait; margin: 15mm; }
                    
                    /* Professional Print Reset */
                    body { background: white !important; color: black !important; font-family: 'Inter', sans-serif !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
                    
                    /* Hide everything except the modal content */
                    body * { visibility: hidden; }
                    .reports-modal-container, .reports-modal-container * { visibility: visible; }
                    .reports-modal-container {
                        position: absolute;
                        left: 0;
                        top: 0;
                        width: 100%;
                        height: auto;
                        display: block !important;
                        visibility: visible !important;
                        padding: 0 !important;
                        margin: 0 !important;
                        transform: scale(0.9);
                        transform-origin: top left;
                    }
                    
                    .fixed.inset-0 { position: static !important; padding: 0 !important; background: none !important; display: block !important; }
                    .bg-white.rounded-lg.shadow-xl { width: 100% !important; max-width: 100% !important; height: auto !important; max-height: none !important; box-shadow: none !important; border: none !important; display: block !important; overflow: visible !important; }
                    .flex.flex-col { display: block !important; height: auto !important; }
                    .overflow-y-auto { overflow: visible !important; height: auto !important; max-height: none !important; }
                    .no-print, .no-print * { display: none !important; visibility: hidden !important; }
                    
                    main#report-content { 
                        width: 100% !important; 
                        padding: 0 !important; 
                        margin: 0 !important; 
                        display: block !important;
                    }
                    
                    .print-header { 
                        display: block !important; 
                        margin-bottom: 40px; 
                        text-align: left; 
                        border-bottom: 2px solid #111827;
                        padding-bottom: 20px;
                    }
                    .print-header h2 { font-size: 24pt; font-weight: 800; color: #111827; margin-bottom: 8px; letter-spacing: -0.03em; }
                    .print-header p, .print-header .flex { font-size: 11pt; color: #4b5563; font-weight: 500; }
                    
                    .report-table { 
                        font-size: 8pt; 
                        width: 100%; 
                        border-collapse: collapse; 
                        margin-top: 15px;
                        margin-bottom: 25px;
                        table-layout: auto;
                    }
                    .report-table th { 
                        background-color: #0f172a !important; 
                        color: #ffffff !important; 
                        border: 1px solid #334155 !important; 
                        font-weight: 700; 
                        text-transform: uppercase; 
                        letter-spacing: 0.02em;
                        padding: 5px 6px !important;
                    }
                    .report-table td { 
                        border: 1px solid #cbd5e1 !important; 
                        color: #1f2937 !important; 
                        padding: 4px 6px !important;
                    }
                    
                    /* Professional Chart Styling for Print */
                    .recharts-responsive-container {
                        width: 100% !important;
                        height: auto !important;
                        min-height: 500px !important;
                        page-break-inside: avoid;
                        display: block !important;
                        visibility: visible !important;
                        margin-bottom: 80px;
                        padding: 40px;
                        background: #fff;
                        border: 2px solid #e5e7eb;
                        border-radius: 20px;
                    }
                    
                    #chart-pie-container .recharts-responsive-container {
                        height: 500px !important;
                        min-height: 500px !important;
                    }
                    #chart-bar-container .recharts-responsive-container {
                        height: 800px !important;
                        min-height: 800px !important;
                    }
                    
                    #chart-pie-container, #chart-bar-container {
                        width: 100% !important;
                        max-width: 100% !important;
                        margin-bottom: 80px !important;
                        display: block !important;
                        visibility: visible !important;
                        page-break-after: always;
                    }
                    
                    .recharts-surface {
                        width: 100% !important;
                        height: 100% !important;
                        display: block !important;
                        visibility: visible !important;
                        overflow: visible !important;
                    }
                    .recharts-wrapper {
                        overflow: visible !important;
                        width: 100% !important;
                        height: 100% !important;
                        display: block !important;
                        visibility: visible !important;
                    }
                    svg {
                        display: block !important;
                        visibility: visible !important;
                        width: 100% !important;
                        height: 100% !important;
                    }
                    
                    .report-section-status-distribution {
                        margin-top: 60px;
                        page-break-before: always;
                    }
                    .report-section-status-distribution h4 {
                        font-size: 20pt;
                        font-weight: 800;
                        margin-bottom: 35px;
                        color: #111827;
                        border-left: 8px solid #4f46e5;
                        padding-left: 20px;
                        text-transform: uppercase;
                        letter-spacing: -0.02em;
                    }
                    .report-section-status-distribution .grid {
                        display: block !important;
                    }
                    .report-section-status-distribution .grid > div {
                        margin-bottom: 50px;
                        page-break-inside: avoid;
                        border: 1px solid #e5e7eb !important;
                        padding: 30px !important;
                    }

                    /* Metric Cards in Print */
                    .report-section-summary .grid {
                        display: grid !important;
                        grid-template-columns: repeat(3, 1fr) !important;
                        gap: 20px !important;
                        margin-bottom: 40px !important;
                    }
                    .report-section-summary .grid > div {
                        border: 1px solid #e2e8f0 !important;
                        background: #f8fafc !important;
                        padding: 20px !important;
                        border-radius: 12px !important;
                        display: flex !important;
                        align-items: center !important;
                        gap: 15px !important;
                    }
                    .report-section-summary .grid > div .bg-indigo-50 {
                        background: #eef2ff !important;
                        color: #4f46e5 !important;
                        padding: 10px !important;
                        border-radius: 8px !important;
                    }
                    .report-section-summary .grid > div p.text-2xl {
                        font-size: 20pt !important;
                        font-weight: 900 !important;
                        color: #0f172a !important;
                    }

                    /* Fix for Section 6 Overlap */
                    .report-section-list {
                        margin-bottom: 20px !important;
                    }
                    
                    .report-section-patterns {
                        display: block !important;
                        margin-top: 30px !important; 
                        padding-top: 10px !important;
                        width: 100% !important;
                        clear: both !important;
                        page-break-inside: avoid;
                        break-inside: avoid;
                        page-break-before: auto;
                    }

                    .report-section-patterns > div {
                        display: block !important;
                        margin-bottom: 20px !important;
                        page-break-inside: avoid !important;
                        break-inside: avoid !important;
                        height: auto !important;
                        overflow: visible !important;
                        background-color: white !important; /* Some browsers don't print background colors by default */
                        border: 1px solid #ddd !important;
                    }
                    
                    .page-break-inside-avoid { page-break-inside: avoid; }

                    [data-report-type="summary"] .report-section-users,
                    [data-report-type="summary"] .report-section-list,
                    [data-report-type="summary"] .report-section-patterns,
                    [data-report-type="summary"] .report-section-audit,
                    [data-report-type="summary"] .report-section-status-distribution,
                    [data-report-type="summary"] .report-section-exceptions { display: none !important; }

                    [data-report-type="users"] .report-section-summary,
                    [data-report-type="users"] .report-section-list,
                    [data-report-type="users"] .report-section-patterns,
                    [data-report-type="users"] .report-section-audit,
                    [data-report-type="users"] .report-section-status-distribution,
                    [data-report-type="users"] .report-section-exceptions { display: none !important; }

                    [data-report-type="exceptions"] .report-section-summary,
                    [data-report-type="exceptions"] .report-section-users,
                    [data-report-type="exceptions"] .report-section-list,
                    [data-report-type="exceptions"] .report-section-patterns,
                    [data-report-type="exceptions"] .report-section-status-distribution,
                    [data-report-type="exceptions"] .report-section-audit { display: none !important; }
                    
                    [data-report-type="audit"] .report-section-summary,
                    [data-report-type="audit"] .report-section-users,
                    [data-report-type="audit"] .report-section-list,
                    [data-report-type="audit"] .report-section-patterns,
                    [data-report-type="audit"] .report-section-status-distribution,
                    [data-report-type="audit"] .report-section-exceptions { display: none !important; }

                    [data-report-type="status-distribution"] .report-section-summary,
                    [data-report-type="status-distribution"] .report-section-users,
                    [data-report-type="status-distribution"] .report-section-list,
                    [data-report-type="status-distribution"] .report-section-patterns,
                    [data-report-type="status-distribution"] .report-section-audit,
                    [data-report-type="status-distribution"] .report-section-exceptions { display: none !important; }

                    [data-report-type="occupancy"] .report-section-summary,
                    [data-report-type="occupancy"] .report-section-users,
                    [data-report-type="occupancy"] .report-section-list,
                    [data-report-type="occupancy"] .report-section-patterns,
                    [data-report-type="occupancy"] .report-section-audit,
                    [data-report-type="occupancy"] .report-section-status-distribution,
                    [data-report-type="occupancy"] .report-section-exceptions,
                    [data-report-type="occupancy"] .report-section-payroll,
                    [data-report-type="occupancy"] .report-section-manual-payroll { display: none !important; }

                    [data-report-type="hybrid-load"] .report-section-summary,
                    [data-report-type="hybrid-load"] .report-section-users,
                    [data-report-type="hybrid-load"] .report-section-list,
                    [data-report-type="hybrid-load"] .report-section-patterns,
                    [data-report-type="hybrid-load"] .report-section-audit,
                    [data-report-type="hybrid-load"] .report-section-status-distribution,
                    [data-report-type="hybrid-load"] .report-section-exceptions,
                    [data-report-type="hybrid-load"] .report-section-payroll,
                    [data-report-type="hybrid-load"] .report-section-manual-payroll { display: none !important; }

                    [data-report-type="manager-adherence"] .report-section-summary,
                    [data-report-type="manager-adherence"] .report-section-users,
                    [data-report-type="manager-adherence"] .report-section-list,
                    [data-report-type="manager-adherence"] .report-section-patterns,
                    [data-report-type="manager-adherence"] .report-section-audit,
                    [data-report-type="manager-adherence"] .report-section-status-distribution,
                    [data-report-type="manager-adherence"] .report-section-exceptions,
                    [data-report-type="manager-adherence"] .report-section-payroll,
                    [data-report-type="manager-adherence"] .report-section-manual-payroll { display: none !important; }

                    [data-report-type="absence-impact"] .report-section-summary,
                    [data-report-type="absence-impact"] .report-section-users,
                    [data-report-type="absence-impact"] .report-section-list,
                    [data-report-type="absence-impact"] .report-section-patterns,
                    [data-report-type="absence-impact"] .report-section-audit,
                    [data-report-type="absence-impact"] .report-section-status-distribution,
                    [data-report-type="absence-impact"] .report-section-exceptions,
                    [data-report-type="absence-impact"] .report-section-payroll,
                    [data-report-type="absence-impact"] .report-section-manual-payroll { display: none !important; }
                }
            `}</style>
            
            {showSendToHrModal && (
                <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[60] p-4">
                    <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6">
                        <h3 className="text-xl font-bold text-gray-800 mb-4">Enviar Relatório para o RH</h3>
                        <p className="text-sm text-gray-600 mb-4">
                            O relatório atual (em formato PDF) será enviado para o e-mail do RH configurado no sistema.
                        </p>
                        <div className="mb-4">
                            <label className="block text-sm font-medium text-gray-700 mb-1">Mensagem (Opcional)</label>
                            <textarea
                                value={sendToHrMessage}
                                onChange={(e) => setSendToHrMessage(e.target.value)}
                                className="w-full border border-gray-300 rounded-md p-2 text-sm focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                                rows={4}
                                placeholder="Adicione uma mensagem ou observação para o RH..."
                            />
                        </div>
                        <div className="flex justify-end gap-3 mt-6">
                            <button
                                onClick={() => setShowSendToHrModal(false)}
                                className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50"
                            >
                                Cancelar
                            </button>
                            <button
                                onClick={handleSendToHr}
                                disabled={isSendingToHr}
                                className="px-4 py-2 text-sm font-medium text-white bg-teal-600 rounded-md hover:bg-teal-700 disabled:opacity-50 flex items-center gap-2"
                            >
                                {isSendingToHr ? <SpinnerIcon /> : <MailIcon />}
                                Enviar
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </Modal>
    );
};

export default ReportsModal;
