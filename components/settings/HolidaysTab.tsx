import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { AppSettings, Holiday, HolidayScope, ScheduleStatusOption } from '../../types';
import { CalendarIcon, SpinnerIcon, SparkleIcon, SyncIcon } from '../Icons';

interface HolidaysTabProps {
    settings: AppSettings;
    handleInputChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => void;
    scheduleStatusOptions: ScheduleStatusOption[];
    apiFetch: (endpoint: string, options?: RequestInit) => Promise<any>;
    showNotification: (message: string, type?: 'success' | 'error') => void;
    onHolidaysChanged?: () => void;
    onDefaultStatusSaved?: (status: string) => void;
}

const BRAZILIAN_UFS = [
    'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA',
    'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN',
    'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'
];

const SCOPE_LABELS: Record<HolidayScope, string> = {
    NACIONAL: 'Nacional',
    ESTADUAL: 'Estadual',
    MUNICIPAL: 'Municipal',
    FACULTATIVO: 'Ponto Facultativo'
};

const SCOPE_STYLES: Record<HolidayScope, string> = {
    NACIONAL: 'text-indigo-700 bg-indigo-50 border-indigo-200',
    ESTADUAL: 'text-sky-700 bg-sky-50 border-sky-200',
    MUNICIPAL: 'text-amber-800 bg-amber-50 border-amber-200',
    FACULTATIVO: 'text-purple-700 bg-purple-50 border-purple-200'
};

const HolidaysTab: React.FC<HolidaysTabProps> = ({
    settings,
    handleInputChange,
    scheduleStatusOptions,
    apiFetch,
    showNotification,
    onHolidaysChanged,
    onDefaultStatusSaved
}) => {
    const currentYear = new Date().getFullYear();
    const [selectedYear, setSelectedYear] = useState<number>(currentYear);
    const [scopeFilter, setScopeFilter] = useState<'TODOS' | HolidayScope>('TODOS');
    const [holidays, setHolidays] = useState<Holiday[]>([]);
    const [isLoadingList, setIsLoadingList] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isSyncing, setIsSyncing] = useState(false);
    const [isReplicating, setIsReplicating] = useState(false);
    const [updatingStatusId, setUpdatingStatusId] = useState<number | null>(null);
    const [isBulkUpdatingStatus, setIsBulkUpdatingStatus] = useState(false);

    // APIBrasil / API Integration state
    const [showApiToken, setShowApiToken] = useState(false);
    const [isTestingApi, setIsTestingApi] = useState(false);
    const [apiTestResult, setApiTestResult] = useState<{
        ok: boolean;
        source?: string;
        count?: number;
        message: string;
    } | null>(null);
    const [lastSyncInfo, setLastSyncInfo] = useState<{
        source?: string;
        warning?: string | null;
    } | null>(null);

    // Decree AI extraction state
    const [showAiExtract, setShowAiExtract] = useState(false);
    const [decreeText, setDecreeText] = useState('');
    const [isExtractingAi, setIsExtractingAi] = useState(false);
    const [extractedCandidates, setExtractedCandidates] = useState<Array<{
        holiday_date: string;
        name: string;
        scope: HolidayScope;
        is_recurring: boolean;
        selected: boolean;
    }>>([]);

    const defaultStatusName = useMemo(() => {
        if (settings.holiday_default_status && settings.holiday_default_status.trim()) {
            return settings.holiday_default_status.trim();
        }
        const exactFeriado = scheduleStatusOptions.find(s => s.name.toUpperCase() === 'FERIADO');
        if (exactFeriado) return exactFeriado.name;
        const feriado = scheduleStatusOptions.find(s => s.name.toUpperCase().includes('FERIADO'));
        if (feriado) return feriado.name;
        const ff = scheduleStatusOptions.find(s => s.name.toUpperCase() === 'FF');
        return ff ? ff.name : (scheduleStatusOptions[0]?.name || 'FERIADO');
    }, [scheduleStatusOptions, settings.holiday_default_status]);

    const availableStatusOptions = useMemo(
        () => scheduleStatusOptions.filter(opt => opt.name !== '--'),
        [scheduleStatusOptions]
    );

    const initialFormState = useMemo(() => ({
        id: undefined as number | undefined,
        holiday_date: `${selectedYear}-01-01`,
        name: '',
        scope: 'MUNICIPAL' as HolidayScope,
        state_uf: settings.holiday_default_uf || 'RJ',
        city_name: settings.holiday_default_city || 'Rio de Janeiro',
        is_recurring: true,
        default_status: defaultStatusName,
        active: true
    }), [selectedYear, settings.holiday_default_uf, settings.holiday_default_city, defaultStatusName]);

    const [form, setForm] = useState(initialFormState);

    useEffect(() => {
        if (!form.id) {
            setForm(prev => ({
                ...prev,
                state_uf: prev.state_uf || settings.holiday_default_uf || 'RJ',
                city_name: prev.city_name || settings.holiday_default_city || 'Rio de Janeiro',
                default_status: prev.default_status || defaultStatusName
            }));
        }
    }, [settings.holiday_default_uf, settings.holiday_default_city, defaultStatusName, form.id]);

    const loadHolidays = useCallback(async () => {
        setIsLoadingList(true);
        try {
            const data = await apiFetch(`/holidays?year=${selectedYear}`);
            setHolidays(Array.isArray(data) ? data : []);
        } catch (err: any) {
            showNotification(err.message || 'Erro ao carregar feriados.', 'error');
        } finally {
            setIsLoadingList(false);
        }
    }, [apiFetch, selectedYear, showNotification]);

    useEffect(() => {
        loadHolidays();
    }, [loadHolidays]);

    const filteredHolidays = useMemo(() => {
        if (scopeFilter === 'TODOS') return holidays;
        return holidays.filter(h => h.scope === scopeFilter);
    }, [holidays, scopeFilter]);

    const buildApiConfigPayload = () => ({
        year: selectedYear,
        provider: settings.holiday_api_provider || 'auto',
        apiUrl: settings.holiday_apibrasil_url || 'https://feriados.apibrasil.pro/feriados',
        token: settings.holiday_apibrasil_token || '',
        deviceToken: settings.holiday_apibrasil_device_token || '',
        includeLocal: Boolean(settings.holiday_apibrasil_include_local),
        uf: settings.holiday_default_uf || 'RJ',
        city: settings.holiday_default_city || '',
        defaultStatus: defaultStatusName
    });

    const handleTestApiConnection = async () => {
        setIsTestingApi(true);
        setApiTestResult(null);
        try {
            const res = await apiFetch('/holidays/test-api', {
                method: 'POST',
                body: JSON.stringify(buildApiConfigPayload())
            });
            setApiTestResult({
                ok: Boolean(res.ok),
                source: res.source,
                count: res.count,
                message: res.message || (res.ok ? 'Conexão estabelecida com sucesso!' : 'Falha na conexão.')
            });
            if (res.ok) {
                showNotification(res.message || 'API conectada com sucesso!', 'success');
            } else {
                showNotification(res.message || 'Falha ao testar API.', 'error');
            }
        } catch (err: any) {
            const msg = err.message || 'Erro ao testar conexão com a API.';
            setApiTestResult({ ok: false, message: msg });
            showNotification(msg, 'error');
        } finally {
            setIsTestingApi(false);
        }
    };

    const handleSyncNational = async () => {
        setIsSyncing(true);
        setLastSyncInfo(null);
        try {
            const res = await apiFetch('/holidays/sync-national', {
                method: 'POST',
                body: JSON.stringify(buildApiConfigPayload())
            });
            setLastSyncInfo({
                source: res.source,
                warning: res.warning || null
            });
            showNotification(
                res.message || 'Feriados nacionais sincronizados!',
                res.warning ? 'error' : 'success'
            );
            await loadHolidays();
            onHolidaysChanged?.();
        } catch (err: any) {
            showNotification(err.message || 'Erro ao sincronizar feriados nacionais.', 'error');
        } finally {
            setIsSyncing(false);
        }
    };

    const handleReplicateToNextYear = async () => {
        setIsReplicating(true);
        try {
            const res = await apiFetch('/holidays/replicate-recurring', {
                method: 'POST',
                body: JSON.stringify({ fromYear: selectedYear, toYear: selectedYear + 1 })
            });
            showNotification(res.message || `Feriados fixos copiados para ${selectedYear + 1}.`, 'success');
            onHolidaysChanged?.();
        } catch (err: any) {
            showNotification(err.message || 'Erro ao replicar feriados.', 'error');
        } finally {
            setIsReplicating(false);
        }
    };

    const handleSaveHoliday = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!form.holiday_date || !form.name.trim()) return;

        setIsSubmitting(true);
        try {
            const payload = {
                ...form,
                state_uf: form.scope === 'NACIONAL' ? null : form.state_uf,
                city_name: form.scope === 'MUNICIPAL' ? form.city_name : null
            };

            if (form.id) {
                await apiFetch(`/holidays/${form.id}`, {
                    method: 'PUT',
                    body: JSON.stringify(payload)
                });
                showNotification('Feriado atualizado com sucesso!');
            } else {
                await apiFetch('/holidays', {
                    method: 'POST',
                    body: JSON.stringify(payload)
                });
                showNotification('Feriado cadastrado com sucesso!');
            }
            setForm(initialFormState);
            await loadHolidays();
            onHolidaysChanged?.();
        } catch (err: any) {
            showNotification(err.message || 'Erro ao salvar feriado.', 'error');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleEditClick = (h: Holiday) => {
        setForm({
            id: h.id,
            holiday_date: h.holiday_date,
            name: h.name,
            scope: h.scope,
            state_uf: h.state_uf || settings.holiday_default_uf || 'RJ',
            city_name: h.city_name || settings.holiday_default_city || 'Rio de Janeiro',
            is_recurring: Boolean(h.is_recurring),
            default_status: h.default_status || defaultStatusName,
            active: Boolean(h.active)
        });
    };

    const handleToggleActive = async (h: Holiday) => {
        try {
            await apiFetch(`/holidays/${h.id}`, {
                method: 'PUT',
                body: JSON.stringify({
                    ...h,
                    active: !Boolean(h.active)
                })
            });
            await loadHolidays();
            onHolidaysChanged?.();
        } catch (err: any) {
            showNotification(err.message || 'Erro ao alterar status do feriado.', 'error');
        }
    };

    const handleInlineDefaultStatusChange = async (h: Holiday, newStatus: string) => {
        const cleanStatus = newStatus.trim();
        if (!cleanStatus || cleanStatus === h.default_status) return;
        setUpdatingStatusId(h.id);
        try {
            const updated = await apiFetch(`/holidays/${h.id}`, {
                method: 'PUT',
                body: JSON.stringify({
                    ...h,
                    default_status: cleanStatus
                })
            });
            setHolidays(prev => prev.map(item => (item.id === h.id ? { ...item, default_status: updated?.default_status || cleanStatus } : item)));
            if (form.id === h.id) {
                setForm(prev => ({ ...prev, default_status: cleanStatus }));
            }
            showNotification(`Status padrão de "${h.name}" alterado para ${cleanStatus}.`);
            onHolidaysChanged?.();
        } catch (err: any) {
            showNotification(err.message || 'Erro ao atualizar status padrão do feriado.', 'error');
        } finally {
            setUpdatingStatusId(null);
        }
    };

    const handleDefaultStatusPreferenceChange = async (e: React.ChangeEvent<HTMLSelectElement>) => {
        const newStatus = e.target.value;
        handleInputChange(e);
        if (!form.id) {
            setForm(prev => ({ ...prev, default_status: newStatus }));
        }
        try {
            await apiFetch('/holidays/default-status-setting', {
                method: 'POST',
                body: JSON.stringify({ defaultStatus: newStatus })
            });
            onDefaultStatusSaved?.(newStatus);
            showNotification(`Status padrão dos feriados salvo como "${newStatus}".`);
        } catch (err: any) {
            showNotification(err.message || 'Erro ao salvar status padrão dos feriados.', 'error');
        }
    };

    const handleBulkApplyDefaultStatus = async () => {
        const targetStatus = defaultStatusName;
        if (!targetStatus) return;
        if (!window.confirm(`Deseja alterar o Status Padrão de todos os feriados cadastrados em ${selectedYear} para "${targetStatus}"?`)) return;

        setIsBulkUpdatingStatus(true);
        try {
            const res = await apiFetch('/holidays/bulk-default-status', {
                method: 'POST',
                body: JSON.stringify({ year: selectedYear, defaultStatus: targetStatus })
            });
            onDefaultStatusSaved?.(targetStatus);
            showNotification(res.message || `Status padrão atualizado para ${targetStatus}.`);
            await loadHolidays();
            onHolidaysChanged?.();
        } catch (err: any) {
            showNotification(err.message || 'Erro ao atualizar status padrão em lote.', 'error');
        } finally {
            setIsBulkUpdatingStatus(false);
        }
    };

    const handleDeleteHoliday = async (h: Holiday) => {
        if (!window.confirm(`Deseja remover o feriado "${h.name}" (${h.holiday_date.split('-').reverse().join('/')})?`)) return;
        try {
            await apiFetch(`/holidays/${h.id}`, { method: 'DELETE' });
            showNotification('Feriado removido.');
            await loadHolidays();
            onHolidaysChanged?.();
        } catch (err: any) {
            showNotification(err.message || 'Erro ao remover feriado.', 'error');
        }
    };

    const handleExtractWithAi = async () => {
        if (!decreeText.trim()) return;
        setIsExtractingAi(true);
        try {
            const res = await apiFetch('/holidays/extract-ai', {
                method: 'POST',
                body: JSON.stringify({
                    text: decreeText,
                    defaultYear: selectedYear,
                    defaultUf: settings.holiday_default_uf || 'RJ',
                    defaultCity: settings.holiday_default_city || ''
                })
            });
            if (!Array.isArray(res) || res.length === 0) {
                showNotification('Nenhuma data de feriado foi identificada no texto.', 'error');
                return;
            }
            setExtractedCandidates(res.map((item: any) => ({
                holiday_date: item.holiday_date,
                name: item.name,
                scope: (['NACIONAL', 'ESTADUAL', 'MUNICIPAL', 'FACULTATIVO'].includes(item.scope) ? item.scope : 'MUNICIPAL') as HolidayScope,
                is_recurring: Boolean(item.is_recurring),
                selected: true
            })));
            showNotification(`${res.length} feriado(s) extraído(s). Revise e clique em Importar Selecionados.`);
        } catch (err: any) {
            showNotification(err.message || 'Erro ao extrair feriados com IA.', 'error');
        } finally {
            setIsExtractingAi(false);
        }
    };

    const handleImportExtracted = async () => {
        const toImport = extractedCandidates.filter(c => c.selected);
        if (toImport.length === 0) return;

        setIsSubmitting(true);
        let saved = 0;
        for (const item of toImport) {
            try {
                await apiFetch('/holidays', {
                    method: 'POST',
                    body: JSON.stringify({
                        holiday_date: item.holiday_date,
                        name: item.name,
                        scope: item.scope,
                        state_uf: item.scope === 'NACIONAL' ? null : (settings.holiday_default_uf || 'RJ'),
                        city_name: item.scope === 'MUNICIPAL' ? (settings.holiday_default_city || '') : null,
                        is_recurring: item.is_recurring,
                        default_status: defaultStatusName,
                        active: true
                    })
                });
                saved++;
            } catch {
                // Skip duplicates silently during batch import
            }
        }
        setIsSubmitting(false);
        setExtractedCandidates([]);
        setDecreeText('');
        setShowAiExtract(false);
        showNotification(`${saved} feriado(s) importado(s) para o calendário!`);
        await loadHolidays();
        onHolidaysChanged?.();
    };

    const formatDateDisplay = (isoDate: string) => {
        if (!isoDate) return '';
        const [y, m, d] = isoDate.split('-');
        const dt = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
        const weekday = dt.toLocaleDateString('pt-BR', { weekday: 'short', timeZone: 'UTC' }).replace('.', '');
        return { formatted: `${d}/${m}/${y}`, weekday };
    };

    const scopeCounts = useMemo(() => {
        const counts = { NACIONAL: 0, ESTADUAL: 0, MUNICIPAL: 0, FACULTATIVO: 0 };
        holidays.forEach(h => {
            if (counts[h.scope] !== undefined) counts[h.scope]++;
        });
        return counts;
    }, [holidays]);

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h3 className="text-lg font-semibold text-gray-800">Calendário de Feriados (Nacional, Estadual e Municipal)</h3>
                    <p className="text-sm text-gray-500">
                        Mantenha os feriados do ano atualizados para alertas automáticos na grade da escala, no calendário e nos e-mails aos gestores.
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        onClick={handleSyncNational}
                        disabled={isSyncing}
                        className="inline-flex items-center gap-2 px-3.5 py-2 bg-[#003366] hover:bg-[#004488] text-white text-xs font-semibold rounded-lg transition shadow-xs disabled:opacity-50 whitespace-nowrap"
                    >
                        {isSyncing ? <SpinnerIcon className="w-4 h-4" /> : <SyncIcon className="w-4 h-4" />}
                        <span>Sincronizar Nacionais ({selectedYear})</span>
                    </button>
                    <button
                        type="button"
                        onClick={handleReplicateToNextYear}
                        disabled={isReplicating}
                        className="inline-flex items-center gap-2 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 text-xs font-semibold rounded-lg transition disabled:opacity-50 whitespace-nowrap"
                        title="Copia todos os feriados marcados como recorrentes para o ano seguinte"
                    >
                        {isReplicating ? <SpinnerIcon className="w-4 h-4" /> : <CalendarIcon className="w-4 h-4 text-slate-600" />}
                        <span>Copiar Fixos p/ {selectedYear + 1}</span>
                    </button>
                </div>
            </div>

            {/* Preferências de Localização Padrão, Status Padrão e Regra de Alerta */}
            <div className="p-4 border border-gray-200 rounded-xl bg-white grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
                <div className="min-w-0">
                    <label htmlFor="holiday_default_uf" className="block text-xs font-bold text-gray-600 uppercase mb-1">
                        Estado Padrão (UF)
                    </label>
                    <select
                        id="holiday_default_uf"
                        name="holiday_default_uf"
                        value={settings.holiday_default_uf || 'RJ'}
                        onChange={handleInputChange}
                        className="block w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-blue-50 text-gray-900 font-medium focus:ring-2 focus:ring-blue-500 outline-none"
                    >
                        {BRAZILIAN_UFS.map(uf => (
                            <option key={uf} value={uf}>{uf}</option>
                        ))}
                    </select>
                </div>
                <div className="min-w-0">
                    <label htmlFor="holiday_default_city" className="block text-xs font-bold text-gray-600 uppercase mb-1">
                        Município Padrão da Unidade
                    </label>
                    <input
                        type="text"
                        id="holiday_default_city"
                        name="holiday_default_city"
                        value={settings.holiday_default_city || ''}
                        onChange={handleInputChange}
                        placeholder="Ex: Rio de Janeiro"
                        className="block w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-blue-50 text-gray-900 font-medium focus:ring-2 focus:ring-blue-500 outline-none"
                    />
                </div>
                <div className="min-w-0">
                    <div className="flex items-center justify-between gap-2 mb-1">
                        <label htmlFor="holiday_default_status" className="block text-xs font-bold text-gray-600 uppercase truncate">
                            Status Padrão (Feriados)
                        </label>
                        {holidays.length > 0 && (
                            <button
                                type="button"
                                onClick={handleBulkApplyDefaultStatus}
                                disabled={isBulkUpdatingStatus}
                                className="text-[11px] font-semibold text-blue-600 hover:text-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                                title={`Alterar o status padrão de todos os feriados de ${selectedYear} para ${defaultStatusName}`}
                            >
                                {isBulkUpdatingStatus ? 'Aplicando...' : `Aplicar em ${selectedYear}`}
                            </button>
                        )}
                    </div>
                    <select
                        id="holiday_default_status"
                        name="holiday_default_status"
                        value={defaultStatusName}
                        onChange={handleDefaultStatusPreferenceChange}
                        className="block w-full max-w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-blue-50 text-gray-900 font-medium focus:ring-2 focus:ring-blue-500 outline-none"
                    >
                        {!availableStatusOptions.some(o => o.name === defaultStatusName) && (
                            <option value={defaultStatusName}>{defaultStatusName}</option>
                        )}
                        {availableStatusOptions.map(opt => (
                            <option key={opt.id} value={opt.name}>
                                {opt.name}
                                {opt.description ? ` — ${opt.description.slice(0, 22)}${opt.description.length > 22 ? '…' : ''}` : ''}
                            </option>
                        ))}
                    </select>
                </div>
                <div className="min-w-0 flex flex-col gap-2">
                    <label className="min-w-0 flex items-center justify-between gap-3 p-2.5 border border-gray-200 rounded-lg bg-slate-50 cursor-pointer">
                        <div>
                            <span className="block text-xs font-bold text-gray-800">Preencher Feriados Automaticamente</span>
                            <span className="block text-[11px] text-gray-500">Preencher dias em aberto (--) com o status do feriado</span>
                        </div>
                        <input
                            type="checkbox"
                            name="auto_fill_holidays"
                            checked={settings.auto_fill_holidays !== false && settings.auto_fill_holidays !== 0 && (settings as any).auto_fill_holidays !== '0'}
                            onChange={handleInputChange}
                            className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                        />
                    </label>
                    <label className="min-w-0 flex items-center justify-between gap-3 p-2.5 border border-gray-200 rounded-lg bg-slate-50 cursor-pointer">
                        <div>
                            <span className="block text-xs font-bold text-gray-800">Alertar Trabalho em Feriado</span>
                            <span className="block text-[11px] text-gray-500">Destacar na tabela se marcar PRESENCIAL/HOME no feriado</span>
                        </div>
                        <input
                            type="checkbox"
                            name="warnOnWorkInHoliday"
                            checked={settings.warnOnWorkInHoliday !== false}
                            onChange={handleInputChange}
                            className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                        />
                    </label>
                </div>
            </div>

            {/* Integração APIBrasil / API Externa de Feriados */}
            <div className="p-4 border border-blue-200 rounded-xl bg-slate-50/70 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-3">
                    <div>
                        <h4 className="text-sm font-bold text-slate-900">
                            Integração de Feriados via APIBrasil
                        </h4>
                        <p className="text-xs text-slate-600">
                            Configure seu Token Bearer da <strong>APIBrasil</strong> (<code className="text-[11px] bg-white px-1 py-0.5 rounded border border-slate-200">feriados.apibrasil.pro</code>) para sincronizar os feriados nacionais e opcionais automaticamente. Lembre-se de clicar em <strong>Salvar Configurações</strong> para persistir as credenciais.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={handleTestApiConnection}
                        disabled={isTestingApi}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-white hover:bg-blue-50 text-blue-700 border border-blue-300 text-xs font-semibold rounded-lg transition disabled:opacity-50 whitespace-nowrap"
                    >
                        {isTestingApi ? <SpinnerIcon className="w-3.5 h-3.5" /> : <SyncIcon className="w-3.5 h-3.5" />}
                        <span>{isTestingApi ? 'Testando...' : `Testar Conexão (${selectedYear})`}</span>
                    </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                        <label htmlFor="holiday_api_provider" className="block text-xs font-bold text-gray-600 uppercase mb-1">
                            Provedor de Sincronização
                        </label>
                        <select
                            id="holiday_api_provider"
                            name="holiday_api_provider"
                            value={settings.holiday_api_provider || 'auto'}
                            onChange={handleInputChange}
                            className="block w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white text-gray-900 font-medium focus:ring-2 focus:ring-blue-500 outline-none"
                        >
                            <option value="auto">Automático (APIBrasil se houver token → BrasilAPI → Local)</option>
                            <option value="apibrasil">APIBrasil (feriados.apibrasil.pro)</option>
                            <option value="brasilapi">BrasilAPI (Pública sem chave)</option>
                            <option value="local">Somente Cálculo Oficial Local</option>
                        </select>
                    </div>

                    <div>
                        <label htmlFor="holiday_apibrasil_url" className="block text-xs font-bold text-gray-600 uppercase mb-1">
                            Endpoint URL da APIBrasil
                        </label>
                        <input
                            type="text"
                            id="holiday_apibrasil_url"
                            name="holiday_apibrasil_url"
                            value={settings.holiday_apibrasil_url ?? 'https://feriados.apibrasil.pro/feriados'}
                            onChange={handleInputChange}
                            placeholder="https://feriados.apibrasil.pro/feriados"
                            className="block w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white text-gray-900 font-mono focus:ring-2 focus:ring-blue-500 outline-none"
                        />
                    </div>

                    <div>
                        <label htmlFor="holiday_apibrasil_token" className="block text-xs font-bold text-gray-600 uppercase mb-1">
                            Token Bearer / API Key (APIBrasil)
                        </label>
                        <div className="relative flex items-center">
                            <input
                                type={showApiToken ? 'text' : 'password'}
                                id="holiday_apibrasil_token"
                                name="holiday_apibrasil_token"
                                value={settings.holiday_apibrasil_token || ''}
                                onChange={handleInputChange}
                                placeholder="Cole seu Token Bearer da APIBrasil"
                                autoComplete="off"
                                className="block w-full pr-16 px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white text-gray-900 font-mono focus:ring-2 focus:ring-blue-500 outline-none"
                            />
                            <button
                                type="button"
                                onClick={() => setShowApiToken(prev => !prev)}
                                className="absolute right-2 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 rounded"
                            >
                                {showApiToken ? 'Ocultar' : 'Mostrar'}
                            </button>
                        </div>
                    </div>

                    <div>
                        <label htmlFor="holiday_apibrasil_device_token" className="block text-xs font-bold text-gray-600 uppercase mb-1">
                            DeviceToken (Opcional — Gateway APIBrasil)
                        </label>
                        <input
                            type={showApiToken ? 'text' : 'password'}
                            id="holiday_apibrasil_device_token"
                            name="holiday_apibrasil_device_token"
                            value={settings.holiday_apibrasil_device_token || ''}
                            onChange={handleInputChange}
                            placeholder="Necessário apenas se usar gateway.apibrasil.io"
                            autoComplete="off"
                            className="block w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white text-gray-900 font-mono focus:ring-2 focus:ring-blue-500 outline-none"
                        />
                    </div>
                </div>

                <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer pt-1">
                    <input
                        type="checkbox"
                        name="holiday_apibrasil_include_local"
                        checked={Boolean(settings.holiday_apibrasil_include_local)}
                        onChange={handleInputChange}
                        className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span>
                        Ao sincronizar pela APIBrasil, importar também feriados estaduais ({settings.holiday_default_uf || 'UF'}) e municipais ({settings.holiday_default_city || 'Município'}) quando disponíveis
                    </span>
                </label>

                {apiTestResult && (
                    <div className={`p-3 rounded-lg border text-xs ${
                        apiTestResult.ok
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                            : 'bg-red-50 border-red-200 text-red-900'
                    }`}>
                        <span className="font-bold">{apiTestResult.ok ? 'Teste aprovado:' : 'Falha no teste:'}</span>{' '}
                        {apiTestResult.message}
                    </div>
                )}

                {lastSyncInfo && (
                    <div className={`p-3 rounded-lg border text-xs ${
                        lastSyncInfo.warning
                            ? 'bg-amber-50 border-amber-200 text-amber-900'
                            : 'bg-blue-50 border-blue-200 text-blue-900'
                    }`}>
                        <span><strong>Fonte utilizada na última sincronização:</strong> {lastSyncInfo.source}</span>
                        {lastSyncInfo.warning && (
                            <span className="block mt-1 text-amber-800">{lastSyncInfo.warning}</span>
                        )}
                    </div>
                )}
            </div>

            {/* Layout Principal: Formulário à esquerda + Lista Anual à direita */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Formulário de Cadastro / Edição */}
                <div className="lg:col-span-5 space-y-4">
                    <form onSubmit={handleSaveHoliday} className="p-4 border border-gray-200 rounded-xl bg-white space-y-4">
                        <div className="flex items-center justify-between border-b border-gray-100 pb-2.5">
                            <h4 className="font-bold text-sm text-gray-800">
                                {form.id ? 'Editar Feriado' : 'Cadastrar Feriado Estadual / Municipal'}
                            </h4>
                            <button
                                type="button"
                                onClick={() => setShowAiExtract(prev => !prev)}
                                className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 hover:text-indigo-900 px-2.5 py-1 rounded-md bg-indigo-50 hover:bg-indigo-100 transition"
                            >
                                <SparkleIcon className="w-3.5 h-3.5" />
                                <span>{showAiExtract ? 'Fechar Extrator IA' : 'Importar de Decreto (IA)'}</span>
                            </button>
                        </div>

                        {showAiExtract && (
                            <div className="p-3 bg-indigo-50/70 border border-indigo-200 rounded-lg space-y-2.5">
                                <p className="text-xs text-indigo-900 leading-relaxed">
                                    Cole o texto do decreto municipal/estadual ou lista de feriados da prefeitura para extrair as datas automaticamente:
                                </p>
                                <textarea
                                    rows={3}
                                    value={decreeText}
                                    onChange={e => setDecreeText(e.target.value)}
                                    placeholder="Ex: Art. 1º Ficam decretados pontos facultativos os dias 20/01 (São Sebastião), 23/04 (São Jorge - RJ)..."
                                    className="w-full px-3 py-2 text-xs border border-indigo-200 rounded-lg bg-white text-gray-900 focus:ring-2 focus:ring-indigo-500 outline-none"
                                />
                                <div className="flex justify-end">
                                    <button
                                        type="button"
                                        onClick={handleExtractWithAi}
                                        disabled={isExtractingAi || !decreeText.trim()}
                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg disabled:opacity-50"
                                    >
                                        {isExtractingAi ? <SpinnerIcon className="w-3.5 h-3.5" /> : <SparkleIcon className="w-3.5 h-3.5" />}
                                        <span>{isExtractingAi ? 'Analisando...' : 'Extrair Datas'}</span>
                                    </button>
                                </div>

                                {extractedCandidates.length > 0 && (
                                    <div className="space-y-2 pt-2 border-t border-indigo-200">
                                        <p className="text-[11px] font-bold text-indigo-900">Datas encontradas:</p>
                                        <div className="max-h-40 overflow-y-auto space-y-1.5">
                                            {extractedCandidates.map((cand, idx) => (
                                                <label key={idx} className="flex items-center gap-2 p-2 bg-white rounded border border-indigo-100 text-xs cursor-pointer">
                                                    <input
                                                        type="checkbox"
                                                        checked={cand.selected}
                                                        onChange={e => setExtractedCandidates(prev => prev.map((c, i) => i === idx ? { ...c, selected: e.target.checked } : c))}
                                                        className="rounded border-gray-300 text-indigo-600"
                                                    />
                                                    <span className="font-mono font-bold text-gray-700 tabular-nums">{cand.holiday_date.split('-').reverse().join('/')}</span>
                                                    <span className="flex-1 truncate font-medium text-gray-800">{cand.name}</span>
                                                    <span className="text-[10px] font-semibold text-indigo-700">{SCOPE_LABELS[cand.scope]}</span>
                                                </label>
                                            ))}
                                        </div>
                                        <button
                                            type="button"
                                            onClick={handleImportExtracted}
                                            disabled={isSubmitting}
                                            className="w-full py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg transition"
                                        >
                                            Importar Selecionados
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                                <label className="block text-xs font-bold text-gray-600 uppercase mb-1">Data</label>
                                <input
                                    type="date"
                                    value={form.holiday_date}
                                    onChange={e => setForm(p => ({ ...p, holiday_date: e.target.value }))}
                                    required
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-blue-50 text-gray-900 font-medium tabular-nums focus:ring-2 focus:ring-blue-500 outline-none"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-gray-600 uppercase mb-1">Esfera / Tipo</label>
                                <select
                                    value={form.scope}
                                    onChange={e => setForm(p => ({ ...p, scope: e.target.value as HolidayScope }))}
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-blue-50 text-gray-900 font-medium focus:ring-2 focus:ring-blue-500 outline-none"
                                >
                                    <option value="NACIONAL">Nacional</option>
                                    <option value="ESTADUAL">Estadual</option>
                                    <option value="MUNICIPAL">Municipal</option>
                                    <option value="FACULTATIVO">Ponto Facultativo</option>
                                </select>
                            </div>
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-gray-600 uppercase mb-1">Nome / Motivo do Feriado</label>
                            <input
                                type="text"
                                value={form.name}
                                onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
                                placeholder="Ex: Dia de São Jorge, Aniversário da Cidade..."
                                required
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-blue-50 text-gray-900 font-medium focus:ring-2 focus:ring-blue-500 outline-none"
                            />
                        </div>

                        {form.scope !== 'NACIONAL' && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-bold text-gray-600 uppercase mb-1">Estado (UF)</label>
                                    <select
                                        value={form.state_uf}
                                        onChange={e => setForm(p => ({ ...p, state_uf: e.target.value }))}
                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-blue-50 text-gray-900 font-medium focus:ring-2 focus:ring-blue-500 outline-none"
                                    >
                                        {BRAZILIAN_UFS.map(uf => <option key={uf} value={uf}>{uf}</option>)}
                                    </select>
                                </div>
                                {form.scope === 'MUNICIPAL' && (
                                    <div>
                                        <label className="block text-xs font-bold text-gray-600 uppercase mb-1">Município</label>
                                        <input
                                            type="text"
                                            value={form.city_name}
                                            onChange={e => setForm(p => ({ ...p, city_name: e.target.value }))}
                                            placeholder="Ex: Rio de Janeiro"
                                            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-blue-50 text-gray-900 font-medium focus:ring-2 focus:ring-blue-500 outline-none"
                                        />
                                    </div>
                                )}
                            </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                            <div className="min-w-0">
                                <label className="block text-xs font-bold text-gray-600 uppercase mb-1">Status Padrão na Escala</label>
                                <select
                                    value={form.default_status}
                                    onChange={e => setForm(p => ({ ...p, default_status: e.target.value }))}
                                    className="w-full max-w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-blue-50 text-gray-900 font-medium focus:ring-2 focus:ring-blue-500 outline-none"
                                >
                                    {availableStatusOptions.map(opt => (
                                        <option key={opt.id} value={opt.name}>
                                            {opt.name}
                                            {opt.description ? ` — ${opt.description.slice(0, 22)}${opt.description.length > 22 ? '…' : ''}` : ''}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div className="pt-4">
                                <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-gray-700">
                                    <input
                                        type="checkbox"
                                        checked={form.is_recurring}
                                        onChange={e => setForm(p => ({ ...p, is_recurring: e.target.checked }))}
                                        className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                                    />
                                    <span>Data fixa (repetir todo ano)</span>
                                </label>
                            </div>
                        </div>

                        <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
                            {form.id && (
                                <button
                                    type="button"
                                    onClick={() => setForm(initialFormState)}
                                    className="px-3 py-2 text-xs font-semibold bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition"
                                >
                                    Cancelar Edição
                                </button>
                            )}
                            <button
                                type="submit"
                                disabled={isSubmitting}
                                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold bg-[#003366] hover:bg-[#004488] text-white rounded-lg transition disabled:opacity-50"
                            >
                                {isSubmitting && <SpinnerIcon className="w-3.5 h-3.5" />}
                                <span>{form.id ? 'Salvar Alterações' : 'Adicionar Feriado'}</span>
                            </button>
                        </div>
                    </form>
                </div>

                {/* Lista de Feriados do Ano */}
                <div className="lg:col-span-7 border border-gray-200 rounded-xl bg-white flex flex-col overflow-hidden">
                    <div className="p-4 border-b border-gray-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                            <label className="text-xs font-bold text-gray-600 uppercase">Ano:</label>
                            <select
                                value={selectedYear}
                                onChange={e => setSelectedYear(Number(e.target.value))}
                                className="px-2.5 py-1.5 border border-gray-300 rounded-lg text-xs font-bold bg-white text-gray-900 tabular-nums"
                            >
                                {[currentYear - 1, currentYear, currentYear + 1, currentYear + 2].map(y => (
                                    <option key={y} value={y}>{y}</option>
                                ))}
                            </select>
                            <span className="text-xs text-gray-500 tabular-nums ml-1">
                                {holidays.length} feriado(s)
                            </span>
                        </div>

                        {/* Interactive Scope Filter Controls */}
                        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg flex-wrap">
                            {(['TODOS', 'NACIONAL', 'ESTADUAL', 'MUNICIPAL', 'FACULTATIVO'] as const).map(sc => (
                                <button
                                    key={sc}
                                    type="button"
                                    onClick={() => setScopeFilter(sc)}
                                    className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition whitespace-nowrap ${
                                        scopeFilter === sc
                                            ? 'bg-white text-slate-900 shadow-2xs'
                                            : 'text-slate-600 hover:text-slate-900'
                                    }`}
                                >
                                    {sc === 'TODOS' ? `Todos (${holidays.length})` : `${SCOPE_LABELS[sc]} (${scopeCounts[sc]})`}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="overflow-y-auto max-h-[430px] divide-y divide-gray-100">
                        {isLoadingList ? (
                            <div className="p-10 flex items-center justify-center gap-2 text-xs text-gray-500">
                                <SpinnerIcon className="w-4 h-4 text-blue-600" />
                                <span>Carregando feriados de {selectedYear}...</span>
                            </div>
                        ) : filteredHolidays.length === 0 ? (
                            <div className="p-10 text-center space-y-2">
                                <p className="text-sm font-semibold text-gray-700">Nenhum feriado cadastrado para este filtro em {selectedYear}.</p>
                                <p className="text-xs text-gray-500">
                                    Clique em <strong>Sincronizar Nacionais ({selectedYear})</strong> acima ou adicione feriados estaduais e municipais ao lado.
                                </p>
                            </div>
                        ) : (
                            filteredHolidays.map(h => {
                                const dateInfo = formatDateDisplay(h.holiday_date) as { formatted: string; weekday: string };
                                const isActive = Boolean(h.active);
                                return (
                                    <div key={h.id} className={`px-4 py-3 flex items-start sm:items-center justify-between gap-3 hover:bg-slate-50/80 transition ${!isActive ? 'opacity-50' : ''}`}>
                                        <div className="min-w-0 flex-1 overflow-hidden">
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <span className="font-mono text-xs font-bold text-slate-900 tabular-nums">
                                                    {dateInfo.formatted}
                                                </span>
                                                <span className="text-xs text-slate-400">·</span>
                                                <span className="text-xs capitalize text-slate-500">{dateInfo.weekday}</span>
                                                <span className="text-xs text-slate-300">·</span>
                                                <span className={`px-2 py-0.5 text-[10px] font-bold rounded border ${SCOPE_STYLES[h.scope]}`}>
                                                    {SCOPE_LABELS[h.scope]}
                                                </span>
                                                {(h.state_uf || h.city_name) && (
                                                    <span className="text-[11px] text-slate-500">
                                                        {[h.city_name, h.state_uf].filter(Boolean).join(' / ')}
                                                    </span>
                                                )}
                                            </div>
                                            <div className="mt-1 flex items-center gap-2 text-sm font-semibold text-slate-800 truncate">
                                                <span className="truncate">{h.name}</span>
                                            </div>
                                            <div className="mt-1.5 flex items-center gap-x-2.5 gap-y-1 text-[11px] text-slate-500 flex-wrap">
                                                <label className="inline-flex items-center gap-1.5 whitespace-nowrap">
                                                    <span>Status padrão:</span>
                                                    <select
                                                        value={h.default_status || defaultStatusName}
                                                        disabled={updatingStatusId === h.id}
                                                        onChange={e => handleInlineDefaultStatusChange(h, e.target.value)}
                                                        aria-label={`Status padrão para ${h.name}`}
                                                        title={availableStatusOptions.find(o => o.name === (h.default_status || defaultStatusName))?.description || `Status padrão: ${h.default_status || defaultStatusName}`}
                                                        className="w-auto max-w-[130px] px-2 py-0.5 text-[11px] font-bold text-slate-800 bg-slate-100 hover:bg-blue-50 border border-slate-300 rounded cursor-pointer focus:ring-1 focus:ring-blue-500 outline-none disabled:opacity-50"
                                                    >
                                                        {!availableStatusOptions.some(o => o.name === (h.default_status || defaultStatusName)) && (
                                                            <option value={h.default_status || defaultStatusName}>{h.default_status || defaultStatusName}</option>
                                                        )}
                                                        {availableStatusOptions.map(opt => (
                                                            <option key={opt.id} value={opt.name}>
                                                                {opt.name}
                                                            </option>
                                                        ))}
                                                    </select>
                                                    {updatingStatusId === h.id && <SpinnerIcon className="w-3 h-3 text-blue-600" />}
                                                </label>
                                                {Boolean(h.is_recurring) && (
                                                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                                                        <span>·</span>
                                                        <span>Data fixa anual</span>
                                                    </span>
                                                )}
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-2 flex-shrink-0">
                                            <button
                                                type="button"
                                                onClick={() => handleToggleActive(h)}
                                                className={`px-2 py-1 text-[11px] font-semibold rounded border transition ${
                                                    isActive
                                                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                                                        : 'bg-gray-100 text-gray-600 border-gray-200 hover:bg-gray-200'
                                                }`}
                                                title={isActive ? 'Desativar temporariamente este feriado' : 'Ativar feriado'}
                                            >
                                                {isActive ? 'Ativo' : 'Inativo'}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleEditClick(h)}
                                                className="text-xs font-semibold text-blue-600 hover:text-blue-800 px-1.5 py-1"
                                            >
                                                Editar
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleDeleteHoliday(h)}
                                                className="text-xs font-semibold text-red-600 hover:text-red-800 px-1.5 py-1"
                                            >
                                                Excluir
                                            </button>
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default HolidaysTab;
