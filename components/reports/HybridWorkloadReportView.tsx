import React, { useMemo, useState } from 'react';
import {
    Bar,
    BarChart,
    CartesianGrid,
    Cell,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis
} from 'recharts';
import {
    DayOfWeek,
    HomeDayBracket,
    HybridWorkloadReportResult,
    Phase1AnalyticsPayload,
    Phase1CollaboratorHybridStats
} from '../../types';
import { computeHybridWorkloadReport, downloadCsvReport } from '../../utils/scheduleAnalytics';
import { BuildingOfficeIcon, DownloadIcon, HomeIcon, SearchIcon, UsersIcon } from '../Icons';
import MethodologyNote from './MethodologyNote';

interface HybridWorkloadReportViewProps {
    analyticsData: Phase1AnalyticsPayload | null;
    isLoading: boolean;
    startDate: string;
    endDate: string;
    selectedDepartment: string;
    availableDepartments: string[];
    onDepartmentChange: (dept: string) => void;
    activeWeekdayKeys?: DayOfWeek[];
    onApplyPresetRange?: (preset: 'current_week' | 'current_month' | 'hr_cycle') => void;
}

type SortField = 'name' | 'department' | 'homeDays' | 'presencialDays' | 'homeMonFriConcentrationPct' | 'homeSharePct';

const formatIsoToBr = (iso: string) => {
    if (!iso) return '-';
    const parts = iso.split('-');
    return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : iso;
};

const HybridWorkloadReportView: React.FC<HybridWorkloadReportViewProps> = ({
    analyticsData,
    isLoading,
    startDate,
    endDate,
    selectedDepartment,
    availableDepartments,
    onDepartmentChange,
    activeWeekdayKeys,
    onApplyPresetRange
}) => {
    const [collaboratorQuery, setCollaboratorQuery] = useState('');
    const [bracketFilter, setBracketFilter] = useState<HomeDayBracket>('ALL');
    const [sortField, setSortField] = useState<SortField>('homeDays');
    const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

    const report: HybridWorkloadReportResult | null = useMemo(() => {
        if (!analyticsData || !startDate || !endDate) return null;
        return computeHybridWorkloadReport({
            collaborators: analyticsData.collaborators,
            holidays: analyticsData.holidays,
            vacations: analyticsData.vacations,
            startDate,
            endDate,
            departmentFilter: selectedDepartment,
            collaboratorQuery,
            bracketFilter,
            activeWeekdayKeys
        });
    }, [analyticsData, startDate, endDate, selectedDepartment, collaboratorQuery, bracketFilter, activeWeekdayKeys]);

    const sortedCollaborators: Phase1CollaboratorHybridStats[] = useMemo(() => {
        if (!report) return [];
        const list = [...report.collaborators];
        list.sort((a, b) => {
            let cmp = 0;
            if (sortField === 'name') cmp = a.name.localeCompare(b.name);
            else if (sortField === 'department') cmp = a.department.localeCompare(b.department);
            else cmp = a[sortField] - b[sortField];
            return sortDir === 'asc' ? cmp : -cmp;
        });
        return list;
    }, [report, sortField, sortDir]);

    const handleToggleSort = (field: SortField) => {
        if (sortField === field) {
            setSortDir(prev => (prev === 'asc' ? 'desc' : 'asc'));
        } else {
            setSortField(field);
            setSortDir(field === 'name' || field === 'department' ? 'asc' : 'desc');
        }
    };

    const handleExportCsv = () => {
        if (!report) return;
        const headers = [
            'Colaborador',
            'Setor',
            'Dias Presenciais',
            'Dias HOME',
            'HOME na Segunda',
            'HOME na Sexta',
            'HOME Seg+Sex',
            '% Concentração Seg+Sex',
            'Dias Aplicáveis',
            '% HOME na Base',
            'Férias/Feriados/Licenças',
            'Sem Escala (--)',
            'Faixa HOME'
        ];
        const rows = sortedCollaborators.map(c => [
            c.name,
            c.department,
            c.presencialDays,
            c.homeDays,
            c.homeMonDays,
            c.homeFriDays,
            c.homeMonFriDays,
            `${c.homeMonFriConcentrationPct.toFixed(1)}%`,
            c.applicableDays,
            `${c.homeSharePct.toFixed(1)}%`,
            c.absenceHolidayDays,
            c.unscheduledDays,
            `${c.bracket} dias`
        ]);
        downloadCsvReport(`carga_hibrida_${startDate}_a_${endDate}.csv`, headers, rows);
    };

    if (isLoading) {
        return (
            <div className="p-10 text-center bg-white rounded-xl border border-slate-200">
                <p className="text-sm font-medium text-slate-600">Calculando distribuição de carga híbrida e concentração em segundas/sextas...</p>
            </div>
        );
    }

    if (!report) {
        return (
            <div className="p-8 text-center bg-slate-50 rounded-xl border border-slate-200">
                <p className="text-sm text-slate-500">Selecione um período válido para visualizar a distribuição híbrida.</p>
            </div>
        );
    }

    const totalUnscheduledInFiltered = sortedCollaborators.reduce((s, c) => s + c.unscheduledDays, 0);

    return (
        <div className="report-section-hybrid-load space-y-6">
            {/* Sub-header & Dedicated Filters */}
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs no-print space-y-3">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div>
                        <h3 className="text-lg font-bold text-slate-900">
                            Distribuição de Carga Híbrida (Home Office x Presencial)
                        </h3>
                        <p className="text-xs text-slate-500">
                            Média de dias em HOME por colaborador, faixas de volume remoto e concentração percentual em segundas e sextas-feiras.
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        {onApplyPresetRange && (
                            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                                <button
                                    type="button"
                                    onClick={() => onApplyPresetRange('current_week')}
                                    className="px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-white hover:text-[#003366] rounded-md transition"
                                >
                                    Semana Atual
                                </button>
                                <button
                                    type="button"
                                    onClick={() => onApplyPresetRange('current_month')}
                                    className="px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-white hover:text-[#003366] rounded-md transition"
                                >
                                    Mês Atual
                                </button>
                                <button
                                    type="button"
                                    onClick={() => onApplyPresetRange('hr_cycle')}
                                    className="px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-white hover:text-[#003366] rounded-md transition"
                                >
                                    Ciclo RH
                                </button>
                            </div>
                        )}
                        <button
                            type="button"
                            onClick={handleExportCsv}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg transition shadow-2xs"
                        >
                            <DownloadIcon className="w-4 h-4" />
                            Exportar CSV
                        </button>
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
                    <div>
                        <label htmlFor="hybrid-collab-search" className="block text-[11px] font-semibold text-slate-600 uppercase tracking-wider mb-1">
                            Colaborador
                        </label>
                        <div className="relative">
                            <SearchIcon className="w-4 h-4 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                            <input
                                id="hybrid-collab-search"
                                type="text"
                                value={collaboratorQuery}
                                onChange={e => setCollaboratorQuery(e.target.value)}
                                placeholder="Buscar por nome..."
                                className="w-full pl-8 pr-3 py-2 border border-slate-300 rounded-lg bg-slate-50 text-sm text-slate-800"
                            />
                        </div>
                    </div>
                    <div>
                        <label htmlFor="hybrid-dept-filter" className="block text-[11px] font-semibold text-slate-600 uppercase tracking-wider mb-1">
                            Departamento / Setor
                        </label>
                        <select
                            id="hybrid-dept-filter"
                            value={selectedDepartment}
                            onChange={e => onDepartmentChange(e.target.value)}
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-slate-50 text-sm text-slate-800"
                        >
                            {availableDepartments.map(d => (
                                <option key={d} value={d}>{d}</option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label htmlFor="hybrid-bracket-filter" className="block text-[11px] font-semibold text-slate-600 uppercase tracking-wider mb-1">
                            Faixa de Dias em HOME
                        </label>
                        <select
                            id="hybrid-bracket-filter"
                            value={bracketFilter}
                            onChange={e => setBracketFilter(e.target.value as HomeDayBracket)}
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-slate-50 text-sm text-slate-800"
                        >
                            <option value="ALL">Todas as faixas</option>
                            <option value="0">0 dias em HOME (100% Presencial)</option>
                            <option value="1-2">1 a 2 dias em HOME</option>
                            <option value="3-5">3 a 5 dias em HOME</option>
                            <option value="6+">6+ dias em HOME</option>
                        </select>
                    </div>
                    <div className="flex flex-col justify-end">
                        <div className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-center justify-between">
                            <span>Período ativo:</span>
                            <span className="font-semibold text-slate-900 tabular-nums">
                                {formatIsoToBr(startDate)} — {formatIsoToBr(endDate)}
                            </span>
                        </div>
                    </div>
                </div>
            </div>

            <MethodologyNote
                contextLabel="Carga Híbrida"
                totalBusinessDays={report.totalBusinessDays}
                holidayBusinessDays={0}
                unscheduledSlots={totalUnscheduledInFiltered}
                governance={analyticsData?.governance}
            />

            {/* KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
                    <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                            Média de Dias HOME / Colab.
                        </span>
                        <HomeIcon className="w-5 h-5 text-teal-600" />
                    </div>
                    <p className="text-2xl font-black text-slate-900 mt-1 tabular-nums">
                        {report.avgHomeDaysPerCollaborator.toFixed(1)} <span className="text-sm font-semibold text-slate-500">dias</span>
                    </p>
                    <p className="text-xs text-slate-500 mt-1 tabular-nums">
                        Média presencial: {report.avgPresencialDaysPerCollaborator.toFixed(1)} dias/colab.
                    </p>
                </div>

                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
                    <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                            Concentração Seg + Sex
                        </span>
                        <HomeIcon className="w-5 h-5 text-amber-600" />
                    </div>
                    <p className="text-2xl font-black text-slate-900 mt-1 tabular-nums">
                        {report.overallMonFriConcentrationPct.toFixed(1)}%
                    </p>
                    <p className="text-xs text-slate-500 mt-1 tabular-nums">
                        {report.totalHomeMonFriDays} de {report.totalHomeDays} dias HOME (ref. uniforme: 40%)
                    </p>
                </div>

                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
                    <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                            Volume HOME vs. Presencial
                        </span>
                        <BuildingOfficeIcon className="w-5 h-5 text-[#003366]" />
                    </div>
                    <p className="text-2xl font-black text-slate-900 mt-1 tabular-nums">
                        {report.totalHomeDays} <span className="text-sm font-normal text-slate-400">vs</span> {report.totalPresencialDays}
                    </p>
                    <p className="text-xs text-slate-500 mt-1 tabular-nums">
                        Total de dias previstos no recorte ({report.filteredCollaboratorsCount} colab.)
                    </p>
                </div>

                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
                    <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                            Concentração Seg/Sex &gt; 50%
                        </span>
                        <UsersIcon className="w-5 h-5 text-indigo-600" />
                    </div>
                    <p className="text-2xl font-black text-slate-900 mt-1 tabular-nums">
                        {report.highMonFriConcentrationCount}
                    </p>
                    <p className="text-xs text-slate-500 mt-1 tabular-nums">
                        {report.filteredCollaboratorsCount > 0
                            ? `${((report.highMonFriConcentrationCount / report.filteredCollaboratorsCount) * 100).toFixed(0)}% dos colaboradores filtrados`
                            : 'Sem colaboradores no filtro'}
                    </p>
                </div>
            </div>

            {/* Charts */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div id="chart-hybrid-brackets" className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs">
                    <div className="border-b border-slate-100 pb-3 mb-4">
                        <h4 className="text-sm font-bold text-slate-900 uppercase tracking-wide">
                            Colaboradores por Faixa de Dias em HOME
                        </h4>
                        <p className="text-xs text-slate-500">
                            Clique em uma faixa na barra ou no seletor acima para filtrar a tabela analítica.
                        </p>
                    </div>
                    <ResponsiveContainer width="100%" height={260}>
                        <BarChart data={report.bracketDistribution} margin={{ top: 10, right: 16, left: 0, bottom: 5 }}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                            <XAxis dataKey="label" tick={{ fill: '#334155', fontSize: 11, fontWeight: 600 }} />
                            <YAxis allowDecimals={false} tick={{ fill: '#64748b', fontSize: 11 }} />
                            <Tooltip
                                formatter={(value: any, _name: any, props: any) => [
                                    `${value} colaborador(es) (${Number(props?.payload?.sharePct || 0).toFixed(1)}%)`,
                                    'Quantidade'
                                ]}
                                contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0' }}
                            />
                            <Bar
                                dataKey="collaboratorsCount"
                                name="Colaboradores"
                                radius={[6, 6, 0, 0]}
                                isAnimationActive={false}
                                onClick={(data: any) => {
                                    if (data?.bracket) {
                                        setBracketFilter(prev => (prev === data.bracket ? 'ALL' : data.bracket));
                                    }
                                }}
                                style={{ cursor: 'pointer' }}
                            >
                                {report.bracketDistribution.map((entry, idx) => (
                                    <Cell
                                        key={`bracket-${idx}`}
                                        fill={bracketFilter === entry.bracket ? '#003366' : '#0d9488'}
                                    />
                                ))}
                            </Bar>
                        </BarChart>
                    </ResponsiveContainer>
                </div>

                <div id="chart-hybrid-weekday-concentration" className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs">
                    <div className="border-b border-slate-100 pb-3 mb-4">
                        <h4 className="text-sm font-bold text-slate-900 uppercase tracking-wide">
                            Distribuição Semanal do Home Office (Seg–Sex)
                        </h4>
                        <p className="text-xs text-slate-500">
                            Segundas e sextas destacadas em âmbar para evidenciar concentração de início/fim de semana.
                        </p>
                    </div>
                    <ResponsiveContainer width="100%" height={260}>
                        <BarChart data={report.weekdayHomeDistribution} margin={{ top: 10, right: 16, left: 0, bottom: 5 }}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                            <XAxis dataKey="dayAbbr" tick={{ fill: '#334155', fontSize: 12, fontWeight: 600 }} />
                            <YAxis allowDecimals={false} tick={{ fill: '#64748b', fontSize: 11 }} />
                            <Tooltip
                                formatter={(value: any, _name: any, props: any) => [
                                    `${value} dia(s) HOME (${Number(props?.payload?.shareOfHomePct || 0).toFixed(1)}% do total)`,
                                    props?.payload?.dayLabel || 'Dia'
                                ]}
                                contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0' }}
                            />
                            <Bar dataKey="homeCount" name="Dias HOME" radius={[6, 6, 0, 0]} isAnimationActive={false}>
                                {report.weekdayHomeDistribution.map((entry, idx) => (
                                    <Cell
                                        key={`wh-${idx}`}
                                        fill={entry.isMonOrFri ? '#d97706' : '#0284c7'}
                                    />
                                ))}
                            </Bar>
                        </BarChart>
                    </ResponsiveContainer>
                </div>
            </div>

            {/* Analytical Table */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                        <h4 className="text-sm font-bold text-slate-900 uppercase tracking-wide">
                            Tabela Analítica por Colaborador (Carga Híbrida)
                        </h4>
                        <p className="text-xs text-slate-500">
                            Clique nos cabeçalhos para ordenar. Concentração Seg+Sex = (HOME na Seg + HOME na Sex) / Total HOME no período.
                        </p>
                    </div>
                    <span className="text-xs text-slate-500 tabular-nums">
                        Exibindo {sortedCollaborators.length} de {report.totalCollaborators} colaborador(es)
                    </span>
                </div>

                {sortedCollaborators.length > 0 ? (
                    <div className="overflow-x-auto max-h-[460px] overflow-y-auto">
                        <table id="report-table-hybrid-collab" className="report-table">
                            <thead>
                                <tr>
                                    <th className="cursor-pointer select-none" onClick={() => handleToggleSort('name')}>
                                        Colaborador {sortField === 'name' ? (sortDir === 'asc' ? '▲' : '▼') : ''}
                                    </th>
                                    <th className="cursor-pointer select-none" onClick={() => handleToggleSort('department')}>
                                        Setor {sortField === 'department' ? (sortDir === 'asc' ? '▲' : '▼') : ''}
                                    </th>
                                    <th className="text-center cursor-pointer select-none" onClick={() => handleToggleSort('presencialDays')}>
                                        Presencial {sortField === 'presencialDays' ? (sortDir === 'asc' ? '▲' : '▼') : ''}
                                    </th>
                                    <th className="text-center cursor-pointer select-none" onClick={() => handleToggleSort('homeDays')}>
                                        HOME {sortField === 'homeDays' ? (sortDir === 'asc' ? '▲' : '▼') : ''}
                                    </th>
                                    <th className="text-center">HOME Seg / Sex</th>
                                    <th className="text-center cursor-pointer select-none" onClick={() => handleToggleSort('homeMonFriConcentrationPct')}>
                                        % Seg+Sex {sortField === 'homeMonFriConcentrationPct' ? (sortDir === 'asc' ? '▲' : '▼') : ''}
                                    </th>
                                    <th className="text-center cursor-pointer select-none" onClick={() => handleToggleSort('homeSharePct')}>
                                        % HOME na Base {sortField === 'homeSharePct' ? (sortDir === 'asc' ? '▲' : '▼') : ''}
                                    </th>
                                    <th className="text-center">Ausências/Fer.</th>
                                    <th className="text-center">Sem Escala (--)</th>
                                    <th className="text-center">Faixa</th>
                                </tr>
                            </thead>
                            <tbody>
                                {sortedCollaborators.map(item => {
                                    const isHighMonFri = item.homeDays > 0 && item.homeMonFriConcentrationPct > 50;
                                    return (
                                        <tr key={item.collaboratorId}>
                                            <td className="font-semibold text-slate-900">{item.name}</td>
                                            <td className="text-slate-600 text-xs">{item.department}</td>
                                            <td className="text-center font-semibold text-[#003366] tabular-nums">{item.presencialDays}</td>
                                            <td className="text-center font-bold text-teal-700 tabular-nums">{item.homeDays}</td>
                                            <td className="text-center text-xs tabular-nums">
                                                <span className="font-semibold text-amber-800">{item.homeMonDays}</span>
                                                <span className="text-slate-400 mx-1">/</span>
                                                <span className="font-semibold text-amber-800">{item.homeFriDays}</span>
                                            </td>
                                            <td className="text-center tabular-nums">
                                                {item.homeDays > 0 ? (
                                                    <span
                                                        className={`inline-flex px-2 py-0.5 rounded-md text-xs font-bold border ${
                                                            isHighMonFri
                                                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                                                : 'bg-slate-50 text-slate-700 border-slate-200'
                                                        }`}
                                                    >
                                                        {item.homeMonFriConcentrationPct.toFixed(1)}%
                                                    </span>
                                                ) : (
                                                    <span className="text-slate-400">-</span>
                                                )}
                                            </td>
                                            <td className="text-center tabular-nums text-xs font-semibold text-slate-700">
                                                {item.homeSharePct.toFixed(1)}%
                                            </td>
                                            <td className="text-center tabular-nums text-xs text-slate-600">{item.absenceHolidayDays}</td>
                                            <td className="text-center tabular-nums text-xs text-slate-500">{item.unscheduledDays}</td>
                                            <td className="text-center text-xs font-semibold text-slate-600">{item.bracket}</td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                ) : (
                    <div className="p-6 text-center text-sm text-slate-500">
                        Nenhum colaborador encontrado para os filtros selecionados.
                    </div>
                )}
            </div>
        </div>
    );
};

export default HybridWorkloadReportView;
