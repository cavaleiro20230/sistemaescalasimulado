import React, { useState, useEffect, useCallback } from 'react';
import { AppSettings, DayOfWeek, User, ManagerRemindersSummary, HrIncompleteAlertStatus } from '../../types';
import { WEEKDAYS } from '../../constants';
import { 
    ClockIcon, 
    BellAlertIcon, 
    SpinnerIcon, 
    CheckCircleIcon, 
    InformationCircleIcon, 
    UsersIcon, 
    MailIcon, 
    CloseIcon,
    SendIcon,
    CalendarIcon
} from '../Icons';

interface ScheduleTabProps {
    settings: AppSettings;
    handleInputChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => void;
    apiFetch?: (endpoint: string, options?: RequestInit) => Promise<any>;
    showNotification?: (message: string, type?: 'success' | 'error') => void;
    currentUser?: User;
}

const ALL_WEEKDAYS_OPTIONS = [
    { key: 'seg', label: 'Segunda-feira' },
    { key: 'ter', label: 'Terça-feira' },
    { key: 'qua', label: 'Quarta-feira' },
    { key: 'qui', label: 'Quinta-feira' },
    { key: 'sex', label: 'Sexta-feira' },
    { key: 'sab', label: 'Sábado' },
    { key: 'dom', label: 'Domingo' },
];

const ScheduleTab: React.FC<ScheduleTabProps> = ({ 
    settings, 
    handleInputChange,
    apiFetch,
    showNotification,
    currentUser
}) => {
    const baseInputClasses = "mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm bg-blue-100 text-gray-900 disabled:bg-gray-200 disabled:cursor-not-allowed";

    const activeDays = settings.activeWeekdays ? settings.activeWeekdays.split(',') : [];

    // State for Manager Deadline Reminders
    const [summary, setSummary] = useState<ManagerRemindersSummary | null>(null);
    const [isLoadingSummary, setIsLoadingSummary] = useState(false);
    const [isTriggerModalOpen, setIsTriggerModalOpen] = useState(false);
    const [isSendingReminders, setIsSendingReminders] = useState(false);

    // Modal Trigger parameters
    const [manualDeadlineDate, setManualDeadlineDate] = useState('');
    const [manualDeadlineTime, setManualDeadlineTime] = useState('18:00');
    const [manualRecipientType, setManualRecipientType] = useState<'PENDING_ONLY' | 'ALL'>('PENDING_ONLY');
    const [manualCustomMessage, setManualCustomMessage] = useState('');
    const [selectedManagerEmails, setSelectedManagerEmails] = useState<string[]>([]);

    // Automated Post-Shift HR Incomplete Alert state
    const [hrAutoStatus, setHrAutoStatus] = useState<HrIncompleteAlertStatus | null>(null);
    const [isRunningHrAutoCheck, setIsRunningHrAutoCheck] = useState(false);

    const deadlineType = settings.manager_schedule_deadline_type || 'monthly';
    const deadlineWeekday = settings.manager_schedule_deadline_weekday || 'sex';
    const hrAutoMode = settings.hr_incomplete_alert_mode || 'after_deadline';

    const fetchSummary = useCallback(async () => {
        if (!apiFetch) return;
        setIsLoadingSummary(true);
        try {
            const data = await apiFetch('/settings/manager-reminders/summary');
            setSummary(data);
            setManualDeadlineDate(data.deadlineFormatted || '');
            setManualDeadlineTime(data.deadlineTime || '18:00');
            setManualCustomMessage(data.customMessage || '');
            
            // Default selected emails based on pending
            const pendingEmails = (data.managers || [])
                .filter((m: any) => m.hasPendingDept)
                .map((m: any) => m.email);
            setSelectedManagerEmails(pendingEmails);
        } catch (err: any) {
            console.error('Erro ao carregar resumo de prazos dos gestores:', err);
        } finally {
            setIsLoadingSummary(false);
        }
    }, [apiFetch]);

    const fetchHrAutoStatus = useCallback(async () => {
        if (!apiFetch) return;
        try {
            const st = await apiFetch('/settings/hr-incomplete-alert/status');
            if (st) setHrAutoStatus(st);
        } catch (err) {
            // non-blocking
        }
    }, [apiFetch]);

    useEffect(() => {
        fetchSummary();
        fetchHrAutoStatus();
    }, [fetchSummary, fetchHrAutoStatus]);

    const handleHrAutoModeSelect = (mode: 'after_deadline' | 'daily_after_shift') => {
        const event = {
            target: {
                name: 'hr_incomplete_alert_mode',
                value: mode,
            }
        } as React.ChangeEvent<HTMLInputElement>;
        handleInputChange(event);
    };

    const handleRunHrAutoCheckNow = async () => {
        if (!apiFetch) return;
        setIsRunningHrAutoCheck(true);
        try {
            const res = await apiFetch('/settings/hr-incomplete-alert/run-now', {
                method: 'POST',
                body: JSON.stringify({})
            });
            if (showNotification) {
                showNotification(res?.message || 'Verificação pós-expediente concluída.', 'success');
            }
            await fetchHrAutoStatus();
        } catch (err: any) {
            if (showNotification) {
                showNotification(err.message || 'Erro ao executar verificação automática ao RH.', 'error');
            }
        } finally {
            setIsRunningHrAutoCheck(false);
        }
    };

    const handleWeekdayChange = (dayKey: DayOfWeek, isChecked: boolean) => {
        const newActiveDays = isChecked
            ? [...activeDays, dayKey]
            : activeDays.filter(d => d !== dayKey);
        
        const orderedActiveDays = WEEKDAYS
            .map(d => d.key)
            .filter(key => newActiveDays.includes(key));

        const event = {
            target: {
                name: 'activeWeekdays',
                value: orderedActiveDays.join(','),
            }
        } as React.ChangeEvent<HTMLInputElement>;
        handleInputChange(event);
    };

    const handleDaysBeforeToggle = (day: number) => {
        const currentDays = (settings.manager_schedule_reminder_days_before || '3,1,0')
            .split(',')
            .map(s => s.trim())
            .filter(Boolean);
        
        const dayStr = String(day);
        const newDays = currentDays.includes(dayStr)
            ? currentDays.filter(d => d !== dayStr)
            : [...currentDays, dayStr];
        
        const event = {
            target: {
                name: 'manager_schedule_reminder_days_before',
                value: newDays.join(','),
            }
        } as React.ChangeEvent<HTMLInputElement>;
        handleInputChange(event);
    };

    const handleDeadlineTypeSelect = (type: 'monthly' | 'weekly') => {
        const event = {
            target: {
                name: 'manager_schedule_deadline_type',
                value: type,
            }
        } as React.ChangeEvent<HTMLInputElement>;
        handleInputChange(event);
    };

    const handleOpenTriggerModal = () => {
        if (summary) {
            setManualDeadlineDate(summary.deadlineFormatted);
            setManualDeadlineTime(summary.deadlineTime);
            setManualCustomMessage(summary.customMessage || '');
            const filtered = manualRecipientType === 'PENDING_ONLY'
                ? summary.managers.filter(m => m.hasPendingDept).map(m => m.email)
                : summary.managers.map(m => m.email);
            setSelectedManagerEmails(filtered);
        }
        setIsTriggerModalOpen(true);
    };

    const handleRecipientTypeChange = (type: 'PENDING_ONLY' | 'ALL') => {
        setManualRecipientType(type);
        if (summary) {
            const filtered = type === 'PENDING_ONLY'
                ? summary.managers.filter(m => m.hasPendingDept).map(m => m.email)
                : summary.managers.map(m => m.email);
            setSelectedManagerEmails(filtered);
        }
    };

    const handleToggleEmailSelection = (email: string) => {
        setSelectedManagerEmails(prev => 
            prev.includes(email) ? prev.filter(e => e !== email) : [...prev, email]
        );
    };

    const handleSendManualReminders = async () => {
        if (!apiFetch || !showNotification) return;
        if (selectedManagerEmails.length === 0) {
            showNotification('Selecione pelo menos um gestor destinatário.', 'error');
            return;
        }

        setIsSendingReminders(true);
        try {
            const res = await apiFetch('/settings/manager-reminders/send-now', {
                method: 'POST',
                body: JSON.stringify({
                    targetDeadlineDate: manualDeadlineDate,
                    targetDeadlineTime: manualDeadlineTime,
                    referenceMonth: summary?.referenceMonth,
                    customMessage: manualCustomMessage,
                    recipientType: manualRecipientType,
                    selectedEmails: selectedManagerEmails
                })
            });

            showNotification(res.message || 'Lembretes de prazo enviados com sucesso!', 'success');
            setIsTriggerModalOpen(false);
            fetchSummary();
        } catch (error: any) {
            showNotification(error.message || 'Erro ao enviar lembretes para os gestores.', 'error');
        } finally {
            setIsSendingReminders(false);
        }
    };

    const daysBeforeArr = (settings.manager_schedule_reminder_days_before || '3,1,0')
        .split(',')
        .map(s => s.trim());

    return (
        <div className="space-y-8">
            {/* Seção 1: Configuração Geral */}
            <div>
                <h3 className="text-lg font-semibold text-gray-800">Configurações Gerais da Escala</h3>
                <p className="text-sm text-gray-500 mb-4">Configure o comportamento da geração de escala e os dias da semana visíveis.</p>
                <div className="p-4 border rounded-xl bg-white shadow-sm space-y-4">
                    <div>
                        <label htmlFor="fixedFemarDay" className="block text-sm font-medium text-gray-700">Dia da semana fixo presencial (Sede)</label>
                        <select 
                            id="fixedFemarDay" 
                            name="fixedFemarDay" 
                            value={settings.fixedFemarDay || 'qua'} 
                            onChange={handleInputChange} 
                            className={`${baseInputClasses} max-w-md`}
                        >
                            {WEEKDAYS.map(day => (
                                <option key={day.key} value={day.key}>{day.label}</option>
                            ))}
                        </select>
                        <p className="mt-1 text-xs text-gray-500">Este será o dia da semana em que todos os colaboradores serão alocados como "PRESENCIAL" ao usar a função de preenchimento automático.</p>
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-700">Dias da Semana Ativos na Tabela</label>
                        <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-2">
                            {WEEKDAYS.map(day => (
                                <label key={day.key} className="flex items-center space-x-2 cursor-pointer text-sm">
                                    <input
                                        type="checkbox"
                                        checked={activeDays.includes(day.key)}
                                        onChange={(e) => handleWeekdayChange(day.key, e.target.checked)}
                                        className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                                    />
                                    <span className="font-medium text-gray-700">{day.label}</span>
                                </label>
                            ))}
                        </div>
                        <p className="mt-1 text-xs text-gray-500">Selecione os dias que devem aparecer na tabela da escala.</p>
                    </div>
                </div>
            </div>

            {/* Seção 2: Prazos e Avisos de Escala aos Gestores e Responsáveis */}
            <div className="border-t pt-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                    <div>
                        <div className="flex items-center gap-2">
                            <ClockIcon className="w-6 h-6 text-blue-600" />
                            <h3 className="text-lg font-bold text-gray-800">Avisos e Lembretes de Prazo para Envio da Escala</h3>
                        </div>
                        <p className="text-sm text-gray-500">
                            Defina o dia da semana ou dia do mês e o horário limite para que todos os gestores e usuários com permissão de enviar a escala façam o preenchimento, com disparo automático ou sob demanda.
                        </p>
                    </div>

                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={handleOpenTriggerModal}
                            disabled={!apiFetch || isLoadingSummary}
                            className="inline-flex items-center gap-2 px-3.5 py-2 bg-amber-500 hover:bg-amber-600 text-white font-medium text-xs sm:text-sm rounded-lg transition shadow-sm disabled:opacity-50"
                        >
                            <BellAlertIcon className="w-4 h-4" />
                            <span>Disparar Aviso Agora</span>
                        </button>
                    </div>
                </div>

                <div className="p-5 border border-blue-200 bg-gradient-to-br from-blue-50/60 to-white rounded-xl space-y-6 shadow-sm">
                    {/* Toggle Principal de Ativação */}
                    <div className="flex items-center justify-between p-3.5 bg-white border border-blue-200 rounded-lg">
                        <div className="pr-4">
                            <h4 className="text-sm font-bold text-gray-800">Ativar Notificações Automáticas de Prazo</h4>
                            <p className="text-xs text-gray-500 mt-0.5">
                                Quando ativado, o sistema envia e-mails diários de lembrete <strong>exclusivamente para os gestores e responsáveis que possuem permissão de envio e ainda NÃO preencheram a escala</strong> nos dias programados.
                            </p>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer">
                            <input 
                                type="checkbox" 
                                name="manager_schedule_deadline_enabled" 
                                checked={!!settings.manager_schedule_deadline_enabled} 
                                onChange={handleInputChange} 
                                className="sr-only peer"
                            />
                            <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-blue-500 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                        </label>
                    </div>

                    {/* Aviso de Regra de Negócio: Apenas Escalas Pendentes */}
                    <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-lg flex items-start gap-2.5 text-xs text-amber-900 leading-relaxed">
                        <span className="text-base">🛡️</span>
                        <div>
                            <strong>Regra de Envio Inteligente Ativa:</strong> O sistema notifica <strong>todos os usuários com permissão de envio da escala</strong> (gestores, coordenadores e editores autorizados) cujos setores ainda NÃO tiveram a escala preenchida. Responsáveis com todas as escalas concluídas <u>não</u> recebem avisos de cobrança.
                        </div>
                    </div>

                    {/* Seleção de Frequência / Tipo de Prazo: Semanal vs Mensal */}
                    <div className="bg-white p-4 rounded-lg border border-gray-200 space-y-3">
                        <label className="block text-xs font-bold text-gray-700 uppercase tracking-wide">
                            📌 Modelo do Prazo de Elaboração da Escala
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <button
                                type="button"
                                onClick={() => handleDeadlineTypeSelect('weekly')}
                                className={`flex items-start gap-3 p-3.5 rounded-xl border text-left transition ${
                                    deadlineType === 'weekly'
                                        ? 'border-blue-500 bg-blue-50/80 ring-2 ring-blue-500/20'
                                        : 'border-gray-200 hover:bg-gray-50'
                                }`}
                            >
                                <div className={`p-2 rounded-lg ${deadlineType === 'weekly' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-600'}`}>
                                    <ClockIcon className="w-5 h-5" />
                                </div>
                                <div>
                                    <div className="font-bold text-sm text-gray-900">Prazo Semanal (Dia da Semana)</div>
                                    <p className="text-xs text-gray-500 mt-0.5">
                                        Ex: Fazer a escala da próxima semana até toda <strong>Sexta-feira às 14:00</strong> ou Quinta-feira.
                                    </p>
                                </div>
                            </button>

                            <button
                                type="button"
                                onClick={() => handleDeadlineTypeSelect('monthly')}
                                className={`flex items-start gap-3 p-3.5 rounded-xl border text-left transition ${
                                    deadlineType === 'monthly'
                                        ? 'border-blue-500 bg-blue-50/80 ring-2 ring-blue-500/20'
                                        : 'border-gray-200 hover:bg-gray-50'
                                }`}
                            >
                                <div className={`p-2 rounded-lg ${deadlineType === 'monthly' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-600'}`}>
                                    <CalendarIcon className="w-5 h-5" />
                                </div>
                                <div>
                                    <div className="font-bold text-sm text-gray-900">Prazo Mensal (Dia do Mês)</div>
                                    <p className="text-xs text-gray-500 mt-0.5">
                                        Ex: Fazer a escala do próximo mês até todo <strong>dia 25 às 18:00</strong>.
                                    </p>
                                </div>
                            </button>
                        </div>
                    </div>

                    {/* Bloco de Configuração de Data/Dia da Semana, Hora Limite e Hora do Disparo */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        {deadlineType === 'weekly' ? (
                            <div className="bg-white p-4 rounded-lg border border-gray-200 space-y-2">
                                <label htmlFor="manager_schedule_deadline_weekday" className="block text-xs font-bold text-gray-700 uppercase tracking-wide">
                                    🗓️ Dia da Semana Limite
                                </label>
                                <select 
                                    id="manager_schedule_deadline_weekday" 
                                    name="manager_schedule_deadline_weekday" 
                                    value={deadlineWeekday} 
                                    onChange={handleInputChange} 
                                    className={`${baseInputClasses} font-semibold`}
                                >
                                    {ALL_WEEKDAYS_OPTIONS.map(day => (
                                        <option key={day.key} value={day.key}>{day.label}</option>
                                    ))}
                                </select>
                                <p className="text-[11px] text-gray-500">
                                    Finalizar escala até toda <strong>{ALL_WEEKDAYS_OPTIONS.find(d => d.key === deadlineWeekday)?.label || 'Sexta-feira'}</strong>.
                                </p>
                            </div>
                        ) : (
                            <div className="bg-white p-4 rounded-lg border border-gray-200 space-y-2">
                                <label htmlFor="manager_schedule_deadline_day" className="block text-xs font-bold text-gray-700 uppercase tracking-wide">
                                    📅 Dia do Mês Limite
                                </label>
                                <div className="flex items-center gap-3">
                                    <input 
                                        type="number" 
                                        id="manager_schedule_deadline_day" 
                                        name="manager_schedule_deadline_day" 
                                        min="1" 
                                        max="31" 
                                        value={settings.manager_schedule_deadline_day ?? 25} 
                                        onChange={handleInputChange} 
                                        className={`${baseInputClasses} max-w-[100px] font-bold text-base text-center`} 
                                    />
                                    <span className="text-xs text-gray-600">
                                        Todo dia <strong>{settings.manager_schedule_deadline_day || 25}</strong>.
                                    </span>
                                </div>
                                <p className="text-[11px] text-gray-500">Prazo mensal para a escala do mês seguinte.</p>
                            </div>
                        )}

                        <div className="bg-white p-4 rounded-lg border border-gray-200 space-y-2">
                            <label htmlFor="manager_schedule_deadline_time" className="block text-xs font-bold text-gray-700 uppercase tracking-wide">
                                ⏰ Horário Limite de Entrega
                            </label>
                            <div className="flex items-center gap-3">
                                <input 
                                    type="time" 
                                    id="manager_schedule_deadline_time" 
                                    name="manager_schedule_deadline_time" 
                                    value={settings.manager_schedule_deadline_time || '18:00'} 
                                    onChange={handleInputChange} 
                                    className={`${baseInputClasses} max-w-[130px] font-bold text-base text-center`} 
                                />
                                <span className="text-xs text-gray-600">
                                    Até as <strong>{settings.manager_schedule_deadline_time || '18:00'}h</strong>.
                                </span>
                            </div>
                            <p className="text-[11px] text-gray-500">Prazo final comunicado formalmente no e-mail.</p>
                        </div>

                        <div className="bg-white p-4 rounded-lg border border-blue-200 bg-blue-50/30 space-y-2">
                            <label htmlFor="manager_schedule_reminder_send_time" className="block text-xs font-bold text-blue-900 uppercase tracking-wide">
                                📨 Horário do Envio do Lembrete
                            </label>
                            <div className="flex items-center gap-3">
                                <input 
                                    type="time" 
                                    id="manager_schedule_reminder_send_time" 
                                    name="manager_schedule_reminder_send_time" 
                                    value={settings.manager_schedule_reminder_send_time || '08:30'} 
                                    onChange={handleInputChange} 
                                    className={`${baseInputClasses} max-w-[130px] font-bold text-base text-center text-blue-800 border-blue-300 focus:ring-blue-600`} 
                                />
                                <span className="text-xs text-blue-900 font-medium">
                                    Disparo às <strong>{settings.manager_schedule_reminder_send_time || '08:30'}h</strong>.
                                </span>
                            </div>
                            <p className="text-[11px] text-blue-700">Hora do dia em que o robô dispara os e-mails automáticos.</p>
                        </div>
                    </div>

                    {/* Antecedência dos Lembretes Automáticos */}
                    <div className="bg-white p-4 rounded-lg border border-gray-200 space-y-3">
                        <div>
                            <label className="block text-xs font-bold text-gray-700 uppercase tracking-wide">
                                🔔 Antecedência dos Lembretes Automáticos
                            </label>
                            <p className="text-xs text-gray-500 mt-0.5">Selecione em quais momentos os gestores com pendências devem ser avisados:</p>
                        </div>

                        <div className="flex flex-wrap gap-3">
                            <label className={`flex items-center gap-2 px-3 py-2 border rounded-lg cursor-pointer text-xs font-medium transition ${daysBeforeArr.includes('3') ? 'bg-blue-50 border-blue-400 text-blue-800' : 'bg-gray-50 border-gray-200 text-gray-600'}`}>
                                <input 
                                    type="checkbox" 
                                    checked={daysBeforeArr.includes('3')} 
                                    onChange={() => handleDaysBeforeToggle(3)} 
                                    className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                                />
                                <span>3 dias antes do prazo</span>
                            </label>

                            <label className={`flex items-center gap-2 px-3 py-2 border rounded-lg cursor-pointer text-xs font-medium transition ${daysBeforeArr.includes('2') ? 'bg-blue-50 border-blue-400 text-blue-800' : 'bg-gray-50 border-gray-200 text-gray-600'}`}>
                                <input 
                                    type="checkbox" 
                                    checked={daysBeforeArr.includes('2')} 
                                    onChange={() => handleDaysBeforeToggle(2)} 
                                    className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                                />
                                <span>2 dias antes do prazo</span>
                            </label>

                            <label className={`flex items-center gap-2 px-3 py-2 border rounded-lg cursor-pointer text-xs font-medium transition ${daysBeforeArr.includes('1') ? 'bg-blue-50 border-blue-400 text-blue-800' : 'bg-gray-50 border-gray-200 text-gray-600'}`}>
                                <input 
                                    type="checkbox" 
                                    checked={daysBeforeArr.includes('1')} 
                                    onChange={() => handleDaysBeforeToggle(1)} 
                                    className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                                />
                                <span>1 dia antes (Véspera)</span>
                            </label>

                            <label className={`flex items-center gap-2 px-3 py-2 border rounded-lg cursor-pointer text-xs font-medium transition ${daysBeforeArr.includes('0') ? 'bg-amber-50 border-amber-400 text-amber-900 font-bold' : 'bg-gray-50 border-gray-200 text-gray-600'}`}>
                                <input 
                                    type="checkbox" 
                                    checked={daysBeforeArr.includes('0')} 
                                    onChange={() => handleDaysBeforeToggle(0)} 
                                    className="rounded border-amber-400 text-amber-600 focus:ring-amber-500"
                                />
                                <span>No próprio dia do prazo (Último dia)</span>
                            </label>
                        </div>
                    </div>

                    {/* Mensagem Personalizada do Administrador */}
                    <div className="bg-white p-4 rounded-lg border border-gray-200 space-y-2">
                        <label htmlFor="manager_schedule_reminder_custom_message" className="block text-xs font-bold text-gray-700 uppercase tracking-wide">
                            📝 Orientações Adicionais / Mensagem da Administração (Opcional)
                        </label>
                        <textarea
                            id="manager_schedule_reminder_custom_message"
                            name="manager_schedule_reminder_custom_message"
                            rows={3}
                            placeholder="Ex: Prezado(a) Gestor(a), favor atentar para a alocação de pelo menos 1 dia presencial na sede e justificar as folgas no campo de comentários."
                            value={settings.manager_schedule_reminder_custom_message || ''}
                            onChange={handleInputChange}
                            className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm bg-blue-50 text-gray-900"
                        />
                        <p className="text-[11px] text-gray-500">Esta mensagem será exibida em destaque em uma caixa azul no corpo do e-mail enviado aos gestores.</p>
                    </div>

                    {/* Card de Diagnóstico e Próxima Execução */}
                    {summary && (
                        <div className="bg-white p-4 rounded-lg border border-gray-200 shadow-xs space-y-3">
                            <div className="flex items-center justify-between border-b pb-2">
                                <span className="text-xs font-bold text-gray-700 uppercase">📊 Status do Próximo Ciclo de Escala</span>
                                <span className="text-xs font-semibold px-2 py-0.5 bg-blue-100 text-blue-800 rounded-full">
                                    Ref: {summary.referenceMonth}
                                </span>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
                                <div className="p-2.5 bg-gray-50 rounded-lg border border-gray-100">
                                    <div className="text-xs text-gray-500">Prazo Limite</div>
                                    <div className="text-sm font-bold text-[#003366]">{summary.deadlineFormatted} às {summary.deadlineTime}</div>
                                </div>
                                <div className="p-2.5 bg-blue-50 rounded-lg border border-blue-100">
                                    <div className="text-xs text-blue-700">Hora do Disparo</div>
                                    <div className="text-sm font-bold text-blue-800">Às {settings.manager_schedule_reminder_send_time || summary.reminderSendTime || '08:30'}</div>
                                </div>
                                <div className="p-2.5 bg-gray-50 rounded-lg border border-gray-100">
                                    <div className="text-xs text-gray-500">Total de Setores</div>
                                    <div className="text-sm font-bold text-gray-800">{summary.totalDepartments}</div>
                                </div>
                                <div className="p-2.5 bg-amber-50 rounded-lg border border-amber-100">
                                    <div className="text-xs text-amber-700">Setores Pendentes</div>
                                    <div className="text-sm font-bold text-amber-800">{summary.pendingDepartmentsCount}</div>
                                </div>
                                <div className="p-2.5 bg-green-50 rounded-lg border border-green-100 col-span-2 sm:col-span-1">
                                    <div className="text-xs text-green-700">Setores Concluídos</div>
                                    <div className="text-sm font-bold text-green-800">{summary.completedDepartmentsCount}</div>
                                </div>
                            </div>

                            {summary.lastAlertSent && (
                                <p className="text-[11px] text-gray-500 italic">
                                    Último disparo efetuado em: {new Date(summary.lastAlertSent).toLocaleString('pt-BR')} ({summary.lastAlertDetails})
                                </p>
                            )}

                            {summary.departments && summary.departments.length > 0 && (
                                <div className="mt-3 pt-3 border-t border-gray-200">
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-2">
                                        <span className="text-xs font-bold text-gray-700">Status Detalhado por Setor:</span>
                                        <span className="text-[11px] text-gray-500">
                                            A escala é considerada 100% concluída quando todos os dias úteis estiverem definidos.
                                        </span>
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 max-h-48 overflow-y-auto pr-1">
                                        {summary.departments.map((dept: any) => {
                                            const isCompleted = dept.status === 'COMPLETED';
                                            return (
                                                <div 
                                                    key={dept.id || dept.name}
                                                    className={`p-2 rounded-lg border text-xs flex items-center justify-between transition ${
                                                        isCompleted 
                                                            ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900' 
                                                            : 'bg-amber-50/70 border-amber-200 text-amber-900'
                                                    }`}
                                                >
                                                    <div className="truncate pr-2">
                                                        <div className="font-bold truncate">{dept.name}</div>
                                                        <div className="text-[10px] text-gray-500">
                                                            {dept.filledCollaborators} de {dept.totalCollaborators} colab. completos
                                                        </div>
                                                    </div>
                                                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold flex-shrink-0 ${
                                                        isCompleted ? 'bg-emerald-200 text-emerald-800' : 'bg-amber-200 text-amber-900'
                                                    }`}>
                                                        {isCompleted ? 'Concluído' : 'Pendente'}
                                                    </span>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}

                            {summary.upcomingHolidays && summary.upcomingHolidays.length > 0 && (
                                <div className="mt-3 pt-3 border-t border-gray-200">
                                    <span className="block text-xs font-bold text-purple-900 mb-1.5">
                                        📅 Feriados no Próximo Período (incluídos automaticamente nos e-mails aos gestores):
                                    </span>
                                    <div className="flex flex-wrap gap-2">
                                        {summary.upcomingHolidays.map(h => (
                                            <span key={h.id} className="text-xs px-2.5 py-1 rounded-md bg-purple-50 border border-purple-200 text-purple-900 font-medium">
                                                <strong>{h.holiday_date.split('-').reverse().join('/')}</strong> — {h.name} ({h.scope})
                                            </span>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>

            {/* Seção 2B: Notificação Automática ao RH após o Expediente (Escala Incompleta) */}
            <div className="border-t pt-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                    <div>
                        <div className="flex items-center gap-2">
                            <MailIcon className="w-6 h-6 text-[#003366]" />
                            <h3 className="text-lg font-bold text-gray-800">Notificação Automática ao RH (Pós-Expediente)</h3>
                        </div>
                        <p className="text-sm text-gray-500">
                            Envia automaticamente um relatório por e-mail ao RH (com cópia opcional para a chefia) sempre que algum setor encerrar o expediente ou o prazo limite com lacunas (<code className="bg-gray-100 px-1 rounded">--</code>) ou sem publicação, descontando feriados e férias.
                        </p>
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={handleRunHrAutoCheckNow}
                            disabled={!apiFetch || isRunningHrAutoCheck}
                            className="inline-flex items-center gap-2 px-3.5 py-2 bg-[#003366] hover:bg-[#002244] text-white font-medium text-xs sm:text-sm rounded-lg transition shadow-sm disabled:opacity-50"
                        >
                            {isRunningHrAutoCheck ? (
                                <SpinnerIcon className="w-4 h-4 animate-spin" />
                            ) : (
                                <SendIcon className="w-4 h-4" />
                            )}
                            <span>{isRunningHrAutoCheck ? 'Verificando...' : 'Verificar e Enviar Pendentes Agora'}</span>
                        </button>
                    </div>
                </div>

                <div className="p-5 border border-slate-200 bg-gradient-to-br from-slate-50 to-white rounded-xl space-y-5 shadow-sm">
                    {/* Toggle Ativação */}
                    <div className="flex items-center justify-between p-3.5 bg-white border border-slate-200 rounded-lg">
                        <div className="pr-4">
                            <h4 className="text-sm font-bold text-gray-800">Ativar Envio Automático Pós-Expediente para o RH</h4>
                            <p className="text-xs text-gray-500 mt-0.5">
                                Quando ativado, o robô audita os setores automaticamente após o fim do expediente/prazo programado e dispara o alerta para <strong>{settings.hrEmail || 'e-mail do RH (configure na aba E-mail)'}</strong>.
                            </p>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer">
                            <input
                                type="checkbox"
                                name="hr_incomplete_alert_enabled"
                                checked={!!settings.hr_incomplete_alert_enabled}
                                onChange={handleInputChange}
                                className="sr-only peer"
                            />
                            <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-[#003366] rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#003366]"></div>
                        </label>
                    </div>

                    {/* Modo de Disparo */}
                    <div className="bg-white p-4 rounded-lg border border-gray-200 space-y-3">
                        <label className="block text-xs font-bold text-gray-700 uppercase tracking-wide">
                            Regra de Disparo Automático
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <button
                                type="button"
                                onClick={() => handleHrAutoModeSelect('after_deadline')}
                                className={`flex items-start gap-3 p-3.5 rounded-xl border text-left transition ${
                                    hrAutoMode === 'after_deadline'
                                        ? 'border-[#003366] bg-blue-50/70 ring-2 ring-[#003366]/15'
                                        : 'border-gray-200 hover:bg-gray-50'
                                }`}
                            >
                                <div className={`p-2 rounded-lg ${hrAutoMode === 'after_deadline' ? 'bg-[#003366] text-white' : 'bg-gray-100 text-gray-600'}`}>
                                    <ClockIcon className="w-5 h-5" />
                                </div>
                                <div>
                                    <div className="font-bold text-sm text-gray-900">Após o Prazo / Expediente do Setor</div>
                                    <p className="text-xs text-gray-500 mt-0.5">
                                        Dispara uma vez por ciclo assim que o prazo limite do setor (ou regra global, ex: {settings.manager_schedule_deadline_time || '18:00'}) expirar + tolerância.
                                    </p>
                                </div>
                            </button>

                            <button
                                type="button"
                                onClick={() => handleHrAutoModeSelect('daily_after_shift')}
                                className={`flex items-start gap-3 p-3.5 rounded-xl border text-left transition ${
                                    hrAutoMode === 'daily_after_shift'
                                        ? 'border-[#003366] bg-blue-50/70 ring-2 ring-[#003366]/15'
                                        : 'border-gray-200 hover:bg-gray-50'
                                }`}
                            >
                                <div className={`p-2 rounded-lg ${hrAutoMode === 'daily_after_shift' ? 'bg-[#003366] text-white' : 'bg-gray-100 text-gray-600'}`}>
                                    <CalendarIcon className="w-5 h-5" />
                                </div>
                                <div>
                                    <div className="font-bold text-sm text-gray-900">Diário após Fim do Expediente</div>
                                    <p className="text-xs text-gray-500 mt-0.5">
                                        Verifica todos os dias úteis ({settings.activeWeekdays || 'seg a sex'}) no horário programado abaixo e notifica o RH se houver pendências.
                                    </p>
                                </div>
                            </button>
                        </div>
                    </div>

                    {/* Horário, Tolerância e Opções */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {hrAutoMode === 'daily_after_shift' ? (
                            <div className="bg-white p-4 rounded-lg border border-gray-200 space-y-2">
                                <label htmlFor="hr_incomplete_alert_time" className="block text-xs font-bold text-gray-700 uppercase tracking-wide">
                                    Horário Programado Após o Expediente
                                </label>
                                <div className="flex items-center gap-3">
                                    <input
                                        type="time"
                                        id="hr_incomplete_alert_time"
                                        name="hr_incomplete_alert_time"
                                        value={settings.hr_incomplete_alert_time || '18:05'}
                                        onChange={handleInputChange}
                                        className={`${baseInputClasses} max-w-[130px] font-bold text-base text-center`}
                                    />
                                    <span className="text-xs text-gray-600">
                                        Disparo diário às <strong>{settings.hr_incomplete_alert_time || '18:05'}h</strong> ({settings.timezone || 'America/Sao_Paulo'}).
                                    </span>
                                </div>
                            </div>
                        ) : (
                            <div className="bg-white p-4 rounded-lg border border-gray-200 space-y-2">
                                <label htmlFor="hr_incomplete_alert_delay_minutes" className="block text-xs font-bold text-gray-700 uppercase tracking-wide">
                                    Tolerância Após Fim do Expediente / Prazo (Minutos)
                                </label>
                                <div className="flex items-center gap-3">
                                    <input
                                        type="number"
                                        id="hr_incomplete_alert_delay_minutes"
                                        name="hr_incomplete_alert_delay_minutes"
                                        min="0"
                                        max="240"
                                        value={settings.hr_incomplete_alert_delay_minutes ?? 5}
                                        onChange={handleInputChange}
                                        className={`${baseInputClasses} max-w-[100px] font-bold text-base text-center`}
                                    />
                                    <span className="text-xs text-gray-600">
                                        Aguarda <strong>{settings.hr_incomplete_alert_delay_minutes ?? 5} min</strong> após o horário de corte antes de notificar o RH.
                                    </span>
                                </div>
                            </div>
                        )}

                        <div className="bg-white p-4 rounded-lg border border-gray-200 space-y-2.5 flex flex-col justify-center">
                            <label className="flex items-center gap-2.5 cursor-pointer text-xs text-gray-700 font-medium">
                                <input
                                    type="checkbox"
                                    name="hr_incomplete_alert_cc_manager"
                                    checked={settings.hr_incomplete_alert_cc_manager !== false && settings.hr_incomplete_alert_cc_manager !== 0}
                                    onChange={handleInputChange}
                                    className="h-4 w-4 rounded border-gray-300 text-[#003366] focus:ring-[#003366]"
                                />
                                <span>Enviar cópia (Cc) automática para o e-mail do gestor do setor</span>
                            </label>

                            <label className="flex items-center gap-2.5 cursor-pointer text-xs text-gray-700 font-medium">
                                <input
                                    type="checkbox"
                                    name="hr_incomplete_alert_skip_holidays"
                                    checked={settings.hr_incomplete_alert_skip_holidays !== false && settings.hr_incomplete_alert_skip_holidays !== 0}
                                    onChange={handleInputChange}
                                    className="h-4 w-4 rounded border-gray-300 text-[#003366] focus:ring-[#003366]"
                                />
                                <span>Ignorar fins de semana, dias fora do expediente e feriados cadastrados</span>
                            </label>
                        </div>
                    </div>

                    {hrAutoStatus && hrAutoStatus.lastSentAt && (
                        <div className="px-3.5 py-2.5 bg-slate-100/80 border border-slate-200 rounded-lg text-[11px] text-slate-600 flex items-center gap-2">
                            <CheckCircleIcon className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                            <span>
                                <strong>Último disparo automático pós-expediente:</strong>{' '}
                                {new Date(hrAutoStatus.lastSentAt).toLocaleString('pt-BR')} — {hrAutoStatus.lastDetails}
                            </span>
                        </div>
                    )}
                </div>
            </div>

            {/* Seção 3: Regras da Escala */}
            <div className="border-t pt-6">
                <h3 className="text-lg font-semibold text-gray-800">Regras de Validação da Escala</h3>
                <p className="text-sm text-gray-500 mb-4">Ative ou desative avisos para padrões de agendamento específicos.</p>
                <div className="p-4 border rounded-xl bg-white shadow-sm space-y-4 divide-y divide-gray-200">
                    <div className="flex items-center justify-between pt-2">
                        <div>
                            <h4 className="font-medium text-gray-700">Aviso para Home Office na Segunda E Sexta</h4>
                            <p className="text-xs text-gray-500 max-w-md">Exibe um alerta amarelo quando um colaborador é agendado para Home Office tanto na segunda quanto na sexta-feira da mesma semana.</p>
                        </div>
                        <label className="flex items-center space-x-2 cursor-pointer">
                            <input 
                                type="checkbox" 
                                name="warnOnMondayFridayHome" 
                                checked={!!settings.warnOnMondayFridayHome} 
                                onChange={handleInputChange} 
                                className="h-5 w-5 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                            />
                            <span className="text-sm font-medium text-gray-700">Ativar Regra</span>
                        </label>
                    </div>
                    <div className="flex items-center justify-between pt-4">
                        <div>
                            <h4 className="font-medium text-gray-700">Aviso para Home Office na Segunda OU Sexta</h4>
                            <p className="text-xs text-gray-500 max-w-md">Exibe um alerta laranja quando um colaborador é agendado para Home Office apenas na segunda ou apenas na sexta-feira.</p>
                        </div>
                        <label className="flex items-center space-x-2 cursor-pointer">
                            <input 
                                type="checkbox" 
                                name="warnOnSingleMondayOrFridayHome" 
                                checked={!!settings.warnOnSingleMondayOrFridayHome} 
                                onChange={handleInputChange} 
                                className="h-5 w-5 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                            />
                            <span className="text-sm font-medium text-gray-700">Ativar Regra</span>
                        </label>
                    </div>
                    <div className="flex items-center justify-between pt-4">
                        <div>
                            <h4 className="font-medium text-gray-700">Aviso para Trabalho em Dia de Feriado</h4>
                            <p className="text-xs text-gray-500 max-w-md">Exibe um alerta visual quando um colaborador estiver marcado como PRESENCIAL, HOME ou sem definição (--) em um feriado nacional, estadual ou municipal cadastrado.</p>
                        </div>
                        <label className="flex items-center space-x-2 cursor-pointer">
                            <input 
                                type="checkbox" 
                                name="warnOnWorkInHoliday" 
                                checked={settings.warnOnWorkInHoliday !== false} 
                                onChange={handleInputChange} 
                                className="h-5 w-5 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                            />
                            <span className="text-sm font-medium text-gray-700">Ativar Regra</span>
                        </label>
                    </div>
                </div>
            </div>

            {/* Seção 4: Visualização Pública & Contagem de Home/Presencial */}
            <div className="border-t pt-6">
                <h3 className="text-lg font-semibold text-gray-800">Visualização Pública & Contagem de Colaboradores</h3>
                <p className="text-sm text-gray-500 mb-4">Controle se os visitantes e colaboradores na consulta pública podem ver o painel e os totais de Home Office e Presencial.</p>
                <div className="p-4 border rounded-xl bg-white shadow-sm space-y-4">
                    <div className="flex items-center justify-between">
                        <div className="pr-4">
                            <h4 className="font-medium text-gray-700">Exibir Contagem de Home Office e Presencial</h4>
                            <p className="text-xs text-gray-500 max-w-lg">
                                Quando ativado, exibe o painel de contadores (hoje, por dia da semana e porcentagens) e os totais no rodapé da tabela para o público. Quando desativado, oculta os contadores e exibe apenas a grade padrão.
                            </p>
                        </div>
                        <label className="flex items-center space-x-2 cursor-pointer flex-shrink-0">
                            <input 
                                type="checkbox" 
                                name="show_public_summary_counts" 
                                checked={settings.show_public_summary_counts !== false && settings.show_public_summary_counts !== 0 && settings.show_public_summary_counts !== '0'} 
                                onChange={handleInputChange} 
                                className="h-5 w-5 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                            />
                            <span className="text-sm font-semibold text-blue-700">
                                {settings.show_public_summary_counts !== false && settings.show_public_summary_counts !== 0 && settings.show_public_summary_counts !== '0' ? 'Ativado' : 'Desativado'}
                            </span>
                        </label>
                    </div>
                </div>
            </div>

            {/* Modal para Disparo Imediato aos Gestores e Responsáveis */}
            {isTriggerModalOpen && summary && (
                <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                        {/* Header */}
                        <div className="flex items-center justify-between px-6 py-4 border-b bg-[#003366] text-white">
                            <div className="flex items-center gap-2">
                                <BellAlertIcon className="w-5 h-5 text-amber-300" />
                                <h3 className="font-bold text-lg">Disparar Lembrete para Responsáveis pelo Envio da Escala</h3>
                            </div>
                            <button
                                onClick={() => setIsTriggerModalOpen(false)}
                                className="text-white/80 hover:text-white transition p-1 rounded-md"
                            >
                                <CloseIcon className="w-5 h-5" />
                            </button>
                        </div>

                        {/* Body */}
                        <div className="p-6 overflow-y-auto space-y-5 flex-1">
                            <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-900 leading-relaxed">
                                💡 <strong>Como funciona:</strong> Todos os gestores e usuários com permissão de envio (publicadores, solicitantes e editores) com <strong>escalas pendentes</strong> receberão um e-mail formal contendo o prazo limite e especificando exclusivamente os setores sob sua responsabilidade que ainda não foram preenchidos. Responsáveis com todas as escalas concluídas ficam isentos de notificações.
                            </div>

                            {/* Data e Hora Limite do Disparo */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                                        Data Limite Comunicada
                                    </label>
                                    <input
                                        type="text"
                                        value={manualDeadlineDate}
                                        onChange={(e) => setManualDeadlineDate(e.target.value)}
                                        placeholder="DD/MM/AAAA"
                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm font-semibold bg-gray-50 focus:bg-white focus:ring-2 focus:ring-blue-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                                        Horário Limite
                                    </label>
                                    <input
                                        type="time"
                                        value={manualDeadlineTime}
                                        onChange={(e) => setManualDeadlineTime(e.target.value)}
                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm font-semibold bg-gray-50 focus:bg-white focus:ring-2 focus:ring-blue-500"
                                    />
                                </div>
                            </div>

                            {/* Mensagem Personalizada */}
                            <div>
                                <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                                    Mensagem Adicional / Orientações aos Responsáveis
                                </label>
                                <textarea
                                    rows={2}
                                    value={manualCustomMessage}
                                    onChange={(e) => setManualCustomMessage(e.target.value)}
                                    placeholder="Orientações opcionais da Administração..."
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs bg-gray-50 focus:bg-white focus:ring-2 focus:ring-blue-500"
                                />
                            </div>

                            {/* Filtro de Destinatários */}
                            <div>
                                <label className="block text-xs font-bold text-gray-700 uppercase mb-2">
                                    Filtrar Destinatários
                                </label>
                                <div className="flex gap-2">
                                    <button
                                        type="button"
                                        onClick={() => handleRecipientTypeChange('PENDING_ONLY')}
                                        className={`flex-1 py-2 px-3 text-xs font-semibold rounded-lg border transition ${
                                            manualRecipientType === 'PENDING_ONLY'
                                                ? 'bg-amber-100 border-amber-400 text-amber-900 shadow-xs'
                                                : 'bg-gray-50 border-gray-200 text-gray-600 hover:bg-gray-100'
                                        }`}
                                    >
                                        Apenas Escalas Pendentes ({summary.pendingManagersCount})
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleRecipientTypeChange('ALL')}
                                        className={`flex-1 py-2 px-3 text-xs font-semibold rounded-lg border transition ${
                                            manualRecipientType === 'ALL'
                                                ? 'bg-blue-100 border-blue-400 text-blue-900 shadow-xs'
                                                : 'bg-gray-50 border-gray-200 text-gray-600 hover:bg-gray-100'
                                        }`}
                                    >
                                        Todos com Permissão de Envio ({summary.totalManagersCount})
                                    </button>
                                </div>
                            </div>

                            {/* Lista de Destinatários com Checkboxes */}
                            <div className="border border-gray-200 rounded-xl overflow-hidden">
                                <div className="bg-gray-100 px-4 py-2.5 flex items-center justify-between text-xs font-bold text-gray-700">
                                    <span>Responsável / E-mail / Setores</span>
                                    <span>{selectedManagerEmails.length} selecionado(s)</span>
                                </div>
                                <div className="max-h-52 overflow-y-auto divide-y divide-gray-100 bg-white">
                                    {summary.managers.length === 0 ? (
                                        <div className="p-4 text-center text-xs text-gray-500">
                                            Nenhum usuário com permissão de envio e e-mail cadastrado encontrado.
                                        </div>
                                    ) : (
                                        summary.managers.map(manager => {
                                            const isSelected = selectedManagerEmails.includes(manager.email);
                                            return (
                                                <label 
                                                    key={manager.email}
                                                    className={`flex items-start gap-3 p-3 text-xs cursor-pointer hover:bg-blue-50/50 transition ${
                                                        isSelected ? 'bg-blue-50/30' : ''
                                                    }`}
                                                >
                                                    <input
                                                        type="checkbox"
                                                        checked={isSelected}
                                                        onChange={() => handleToggleEmailSelection(manager.email)}
                                                        className="mt-0.5 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                                                    />
                                                    <div className="flex-1">
                                                        <div className="flex flex-wrap items-center gap-1.5">
                                                            <span className="font-bold text-gray-800">{manager.name}</span>
                                                            <span className="text-gray-500 text-[11px]">&lt;{manager.email}&gt;</span>
                                                            {manager.role && (
                                                                <span className="px-1.5 py-0.2 text-[9px] font-medium bg-slate-100 text-slate-700 rounded border border-slate-200">
                                                                    {manager.role}
                                                                </span>
                                                            )}
                                                            {manager.hasPendingDept ? (
                                                                <span className="px-1.5 py-0.5 bg-amber-100 text-amber-800 text-[10px] font-bold rounded">
                                                                    Pendente
                                                                </span>
                                                            ) : (
                                                                <span className="px-1.5 py-0.5 bg-green-100 text-green-800 text-[10px] font-semibold rounded">
                                                                    Preenchido
                                                                </span>
                                                            )}
                                                        </div>
                                                        <div className="text-[11px] text-gray-500 mt-0.5">
                                                            Setor(es): <strong>{manager.departments.join(', ') || 'Geral'}</strong>
                                                            {manager.pendingDepartments && manager.pendingDepartments.length > 0 && manager.pendingDepartments.length < manager.departments.length && (
                                                                <span className="text-amber-700 ml-1">
                                                                    (Pendentes: {manager.pendingDepartments.join(', ')})
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                </label>
                                            );
                                        })
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Footer */}
                        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t bg-gray-50">
                            <button
                                type="button"
                                onClick={() => setIsTriggerModalOpen(false)}
                                disabled={isSendingReminders}
                                className="px-4 py-2 text-sm text-gray-600 hover:text-gray-800 font-medium rounded-lg"
                            >
                                Cancelar
                            </button>
                            <button
                                type="button"
                                onClick={handleSendManualReminders}
                                disabled={isSendingReminders || selectedManagerEmails.length === 0}
                                className="flex items-center gap-2 px-5 py-2 text-sm bg-[#003366] hover:bg-[#004488] text-white font-bold rounded-lg shadow-sm transition disabled:opacity-50"
                            >
                                {isSendingReminders ? (
                                    <>
                                        <SpinnerIcon className="w-4 h-4" />
                                        <span>Enviando E-mails...</span>
                                    </>
                                ) : (
                                    <>
                                        <SendIcon className="w-4 h-4" />
                                        <span>Enviar {selectedManagerEmails.length} Notificação(ões)</span>
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default ScheduleTab;
