import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Modal from '../Modal';
import {
    DepartmentCompletenessAudit,
    IncompleteScheduleAuditPayload,
    IncompleteScheduleAiNotificationResponse,
    HrIncompleteAlertStatus,
    User
} from '../../types';
import {
    BellAlertIcon,
    ExclamationTriangleIcon,
    CheckCircleIcon,
    ClockIcon,
    MailIcon,
    SendIcon,
    SpinnerIcon,
    UsersIcon,
    InformationCircleIcon
} from '../Icons';

interface IncompleteScheduleAlertModalProps {
    isOpen: boolean;
    onClose: () => void;
    initialWeekStartDate?: string;
    availableDepartments: string[];
    initialDepartment?: string;
    apiFetch: (endpoint: string, options?: RequestInit) => Promise<any>;
    currentUser?: User | null;
}

export const IncompleteScheduleAlertModal: React.FC<IncompleteScheduleAlertModalProps> = ({
    isOpen,
    onClose,
    initialWeekStartDate,
    availableDepartments,
    initialDepartment,
    apiFetch
}) => {
    // Current date defaults to Monday of current week or initialWeekStartDate
    const [weekDate, setWeekDate] = useState<string>(() => {
        if (initialWeekStartDate) return initialWeekStartDate;
        const now = new Date();
        const day = now.getDay();
        const diff = now.getDate() - day + (day === 0 ? -6 : 1);
        const mon = new Date(now.setDate(diff));
        return mon.toISOString().split('T')[0];
    });

    const sanitizedDepts = useMemo(() => {
        return availableDepartments.filter(d => d !== 'TODOS');
    }, [availableDepartments]);

    const [selectedDept, setSelectedDept] = useState<string>(() => {
        if (initialDepartment && initialDepartment !== 'TODOS') return initialDepartment;
        return sanitizedDepts[0] || '';
    });

    const [auditPayload, setAuditPayload] = useState<IncompleteScheduleAuditPayload | null>(null);
    const [isLoadingAudit, setIsLoadingAudit] = useState<boolean>(false);
    const [auditError, setAuditError] = useState<string | null>(null);

    // Notification template state
    const [customInstructions, setCustomInstructions] = useState<string>('');
    const [isLoadingNotification, setIsLoadingNotification] = useState<boolean>(false);
    const [notificationResult, setNotificationResult] = useState<IncompleteScheduleAiNotificationResponse | null>(null);
    const [editableSubject, setEditableSubject] = useState<string>('');
    const [editableHtml, setEditableHtml] = useState<string>('');
    const [recipientEmail, setRecipientEmail] = useState<string>('');
    const [ccManager, setCcManager] = useState<boolean>(true);

    // Dispatch state
    const [isSending, setIsSending] = useState<boolean>(false);
    const [sendSuccessMessage, setSendSuccessMessage] = useState<string | null>(null);
    const [sendError, setSendError] = useState<string | null>(null);
    const [autoStatus, setAutoStatus] = useState<HrIncompleteAlertStatus | null>(null);

    // Sync selected department if initialDepartment changes
    useEffect(() => {
        if (initialDepartment && initialDepartment !== 'TODOS') {
            setSelectedDept(initialDepartment);
        } else if (!selectedDept && sanitizedDepts.length > 0) {
            setSelectedDept(sanitizedDepts[0]);
        }
    }, [initialDepartment, sanitizedDepts]);

    // Fetch audit data
    const fetchAudit = useCallback(async () => {
        if (!isOpen || !weekDate) return;
        setIsLoadingAudit(true);
        setAuditError(null);
        setSendSuccessMessage(null);
        try {
            const queryParams = new URLSearchParams({
                weekStartDate: weekDate
            });
            if (selectedDept && selectedDept !== 'TODOS') {
                queryParams.append('department', selectedDept);
            }
            const res = await apiFetch(`/reports/incomplete-schedules-audit?${queryParams.toString()}`);
            if (res && res.departments) {
                setAuditPayload(res);
            } else {
                setAuditError('Não foi possível obter os dados da auditoria.');
            }
        } catch (err: any) {
            console.error('Erro ao auditar preenchimento de escalas:', err);
            setAuditError(err.message || 'Erro ao carregar auditoria de escalas incompletas.');
        } finally {
            setIsLoadingAudit(false);
        }
    }, [isOpen, weekDate, selectedDept, apiFetch]);

    useEffect(() => {
        if (isOpen) {
            fetchAudit();
            apiFetch('/settings/hr-incomplete-alert/status')
                .then((st: HrIncompleteAlertStatus) => {
                    if (st) setAutoStatus(st);
                })
                .catch(() => {});
        }
    }, [isOpen, fetchAudit, apiFetch]);

    // Current department audit object
    const currentDeptAudit = useMemo<DepartmentCompletenessAudit | null>(() => {
        if (!auditPayload || !auditPayload.departments.length) return null;
        if (!selectedDept || selectedDept === 'TODOS') {
            return auditPayload.departments.find(d => d.isIncomplete) || auditPayload.departments[0];
        }
        return auditPayload.departments.find(d => d.department === selectedDept) || auditPayload.departments[0];
    }, [auditPayload, selectedDept]);

    // Pre-fill recipient when audit loads or changes
    useEffect(() => {
        if (!recipientEmail && currentDeptAudit?.managerEmail) {
            setRecipientEmail('rh@empresa.exemplo.br');
        }
    }, [currentDeptAudit, recipientEmail]);

    // Generate notification template
    const handleGenerateNotification = useCallback(async (instructions?: string) => {
        if (!currentDeptAudit) return;
        setIsLoadingNotification(true);
        setSendError(null);
        setSendSuccessMessage(null);
        try {
            const res: IncompleteScheduleAiNotificationResponse = await apiFetch(
                '/reports/incomplete-schedules/generate-notification',
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        weekStartDate: weekDate,
                        department: currentDeptAudit.department,
                        customInstructions: (instructions !== undefined ? instructions : customInstructions).trim() || undefined
                    })
                }
            );

            if (res && res.subject) {
                setNotificationResult(res);
                setEditableSubject(res.subject);
                setEditableHtml(res.bodyHtml);
                if (res.hrEmail) {
                    setRecipientEmail(res.hrEmail);
                }
            } else {
                setSendError('Falha ao gerar texto da notificação. Tente novamente.');
            }
        } catch (err: any) {
            console.error('Erro ao gerar notificação de escala incompleta:', err);
            setSendError(err.message || 'Erro ao gerar comunicado padrão.');
        } finally {
            setIsLoadingNotification(false);
        }
    }, [currentDeptAudit, weekDate, customInstructions, apiFetch]);

    // Automatically generate notification when audit finishes loading
    useEffect(() => {
        if (currentDeptAudit) {
            handleGenerateNotification();
        }
    }, [currentDeptAudit?.department, currentDeptAudit?.isPublished, currentDeptAudit?.missingSlots, weekDate]);

    // Handle sending alert
    const handleSendAlert = async () => {
        if (!currentDeptAudit) return;
        if (!recipientEmail || !recipientEmail.includes('@')) {
            setSendError('Por favor, informe um e-mail de destino válido para o RH.');
            return;
        }

        setIsSending(true);
        setSendError(null);
        setSendSuccessMessage(null);

        try {
            const res = await apiFetch('/reports/incomplete-schedules/send-alert', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    weekStartDate: weekDate,
                    department: currentDeptAudit.department,
                    customSubject: editableSubject.trim() || undefined,
                    customMessage: editableHtml.trim() || undefined,
                    recipientEmail: recipientEmail.trim(),
                    ccManager
                })
            });

            if (res && res.success) {
                setSendSuccessMessage(
                    `Notificação enviada com sucesso para ${recipientEmail}${
                        ccManager && currentDeptAudit.managerEmail ? ` com cópia para ${currentDeptAudit.managerEmail}` : ''
                    }. Registro gravado na auditoria do sistema.`
                );
            } else {
                setSendError(res.message || 'Não foi possível enviar o alerta.');
            }
        } catch (err: any) {
            console.error('Erro ao enviar alerta ao RH:', err);
            setSendError(err.message || 'Falha na comunicação ao despachar notificação.');
        } finally {
            setIsSending(false);
        }
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title="Notificação de Escala Incompleta para o RH"
            size="xl"
        >
            <div className="flex flex-col h-full max-h-[82vh] overflow-hidden text-slate-800">
                {/* Header Subtitle */}
                <div className="px-6 py-3 bg-gradient-to-r from-slate-900 via-slate-800 to-[#003366] text-white flex items-center justify-between gap-4 border-b border-slate-700">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-white/10 border border-white/20 rounded-xl text-amber-300">
                            <BellAlertIcon className="w-5 h-5" />
                        </div>
                        <div>
                            <h4 className="text-sm font-bold tracking-tight text-white flex items-center gap-2">
                                Auditoria e Notificação Automática de Escalas
                                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                                    Motor Nativo
                                </span>
                            </h4>
                            <p className="text-xs text-slate-300">
                                Cruza os preenchimentos com feriados e férias, identifica lacunas (`--`) e formata o comunicado formal de cobrança para o RH e Chefia.
                            </p>
                        </div>
                    </div>
                    {autoStatus && (
                        <div className={`px-3 py-1.5 rounded-lg border text-[11px] font-semibold flex-shrink-0 ${
                            autoStatus.enabled
                                ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                                : 'bg-white/10 border-white/20 text-slate-300'
                        }`}>
                            {autoStatus.enabled ? (
                                <span>
                                    Envio Pós-Expediente: <strong>Ativo</strong> ({autoStatus.mode === 'daily_after_shift' ? `Diário às ${autoStatus.alertTime}` : `+${autoStatus.delayMinutes}min após prazo`})
                                </span>
                            ) : (
                                <span>Envio Pós-Expediente: <strong>Manual</strong> (ativar em Configurações)</span>
                            )}
                        </div>
                    )}
                </div>

                {/* Filter and selector bar */}
                <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-3">
                        <div>
                            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                                Semana (Início na Segunda-feira)
                            </label>
                            <input
                                type="date"
                                value={weekDate}
                                onChange={e => setWeekDate(e.target.value)}
                                className="px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#003366] focus:border-[#003366]"
                            />
                        </div>

                        <div>
                            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                                Departamento / Setor
                            </label>
                            <select
                                value={selectedDept}
                                onChange={e => {
                                    setSelectedDept(e.target.value);
                                    setNotificationResult(null);
                                    setSendSuccessMessage(null);
                                }}
                                className="px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#003366] focus:border-[#003366]"
                            >
                                {sanitizedDepts.map(d => (
                                    <option key={d} value={d}>{d}</option>
                                ))}
                            </select>
                        </div>

                        <div className="self-end">
                            <button
                                type="button"
                                onClick={fetchAudit}
                                disabled={isLoadingAudit}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#003366] bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg transition disabled:opacity-50"
                            >
                                {isLoadingAudit ? <SpinnerIcon className="w-3.5 h-3.5 animate-spin" /> : <ClockIcon className="w-3.5 h-3.5" />}
                                Recarregar Auditoria
                            </button>
                        </div>
                    </div>

                    {auditPayload && auditPayload.summary && (
                        <div className="text-right text-xs text-slate-500">
                            Setores com pendência no ciclo:{' '}
                            <strong className="text-rose-600 font-bold">{auditPayload.summary.incompleteDepartmentsCount}</strong> de{' '}
                            <strong>{auditPayload.summary.totalDepartments}</strong>
                        </div>
                    )}
                </div>

                {/* Content body */}
                <div className="flex-1 overflow-y-auto px-6 py-4 space-y-6">
                    {auditError && (
                        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs flex items-center gap-2">
                            <ExclamationTriangleIcon className="w-4 h-4 text-rose-600 flex-shrink-0" />
                            <span>{auditError}</span>
                        </div>
                    )}

                    {sendSuccessMessage && (
                        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs flex items-center justify-between gap-2 animate-fade-in">
                            <div className="flex items-center gap-2">
                                <CheckCircleIcon className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                                <span>{sendSuccessMessage}</span>
                            </div>
                            <button
                                type="button"
                                onClick={() => setSendSuccessMessage(null)}
                                className="text-emerald-700 hover:text-emerald-900 font-bold text-xs"
                            >
                                Fechar
                            </button>
                        </div>
                    )}

                    {sendError && (
                        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                                <ExclamationTriangleIcon className="w-4 h-4 text-rose-600 flex-shrink-0" />
                                <span>{sendError}</span>
                            </div>
                            <button
                                type="button"
                                onClick={() => setSendError(null)}
                                className="text-rose-700 hover:text-rose-900 font-bold text-xs"
                            >
                                Fechar
                            </button>
                        </div>
                    )}

                    {/* Department Audit Snapshot */}
                    {isLoadingAudit ? (
                        <div className="p-12 text-center text-slate-500">
                            <SpinnerIcon className="w-8 h-8 mx-auto animate-spin text-[#003366] mb-3" />
                            <p className="text-sm font-semibold">Cruzando slots de escala com feriados e férias ativas...</p>
                        </div>
                    ) : currentDeptAudit ? (
                        <div className="space-y-4">
                            {/* KPI Cards */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                                <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-xl">
                                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Setor e Gestor</span>
                                    <p className="text-sm font-black text-slate-900 truncate">{currentDeptAudit.department}</p>
                                    <p className="text-xs text-slate-600 truncate mt-0.5" title={currentDeptAudit.managerEmail}>
                                        {currentDeptAudit.managerName}
                                    </p>
                                </div>

                                <div className={`p-3.5 rounded-xl border ${
                                    !currentDeptAudit.isIncomplete
                                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                                        : 'bg-rose-50 border-rose-200 text-rose-900'
                                }`}>
                                    <span className="text-[10px] font-bold uppercase tracking-wider block opacity-75">
                                        Taxa de Preenchimento
                                    </span>
                                    <div className="flex items-baseline gap-2 mt-0.5">
                                        <p className="text-2xl font-black">{currentDeptAudit.completionRatePct}%</p>
                                        <span className="text-xs font-semibold">
                                            ({currentDeptAudit.pendingCollaborators.length} pendente{currentDeptAudit.pendingCollaborators.length === 1 ? '' : 's'})
                                        </span>
                                    </div>
                                    <div className="w-full bg-slate-200/60 rounded-full h-1.5 mt-2 overflow-hidden">
                                        <div
                                            className={`h-full rounded-full ${
                                                currentDeptAudit.completionRatePct === 100
                                                    ? 'bg-emerald-500'
                                                    : currentDeptAudit.completionRatePct >= 75
                                                    ? 'bg-amber-500'
                                                    : 'bg-rose-500'
                                            }`}
                                            style={{ width: `${currentDeptAudit.completionRatePct}%` }}
                                        />
                                    </div>
                                </div>

                                <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-xl">
                                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Slots Válidos</span>
                                    <p className="text-lg font-black text-slate-900 mt-0.5">
                                        {currentDeptAudit.filledSlots} / {currentDeptAudit.applicableSlots}
                                    </p>
                                    <p className="text-[11px] text-slate-500">
                                        {currentDeptAudit.missingSlots} faltante{currentDeptAudit.missingSlots === 1 ? '' : 's'} • {currentDeptAudit.excusedSlots} justificado{currentDeptAudit.excusedSlots === 1 ? '' : 's'}
                                    </p>
                                </div>

                                <div className={`p-3.5 rounded-xl border ${
                                    currentDeptAudit.isDeadlineExpired
                                        ? 'bg-amber-50 border-amber-200 text-amber-900'
                                        : 'bg-indigo-50 border-indigo-200 text-indigo-900'
                                }`}>
                                    <span className="text-[10px] font-bold uppercase tracking-wider block opacity-75">
                                        Prazo Limite & Envio
                                    </span>
                                    <p className="text-xs font-bold mt-1">
                                        {currentDeptAudit.effectiveDeadlineAt || 'Sem prazo fixado'}
                                    </p>
                                    <div className="flex items-center gap-1.5 mt-1.5">
                                        {currentDeptAudit.isDeadlineExpired ? (
                                            <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-amber-200 text-amber-900">
                                                <ExclamationTriangleIcon className="w-3 h-3" /> Prazo Expirado
                                            </span>
                                        ) : (
                                            <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-emerald-200 text-emerald-900">
                                                <CheckCircleIcon className="w-3 h-3" /> Dentro do Prazo
                                            </span>
                                        )}
                                        <span className="text-[10px] text-slate-500">
                                            {currentDeptAudit.isPublished ? 'Publicada' : 'Rascunho'}
                                        </span>
                                    </div>
                                </div>
                            </div>

                            {/* Pending Collaborators Table */}
                            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
                                <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                                    <h5 className="text-xs font-bold text-slate-800 flex items-center gap-2">
                                        <UsersIcon className="w-4 h-4 text-slate-600" />
                                        Colaboradores com Escala Não Preenchida ({currentDeptAudit.pendingCollaborators.length})
                                    </h5>
                                    <span className="text-[11px] text-slate-500">
                                        Feriados nacionais/locais e férias ativas foram excluídos da cobrança
                                    </span>
                                </div>

                                {currentDeptAudit.pendingCollaborators.length === 0 ? (
                                    <div className="p-6 text-center text-slate-500">
                                        <CheckCircleIcon className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
                                        <p className="text-xs font-bold text-emerald-800">
                                            Parabéns! Todos os colaboradores deste setor possuem a escala 100% preenchida para esta semana.
                                        </p>
                                    </div>
                                ) : (
                                    <div className="max-h-56 overflow-y-auto divide-y divide-slate-100">
                                        {currentDeptAudit.pendingCollaborators.map((collab) => (
                                            <div key={collab.collaboratorId} className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50 transition">
                                                <div>
                                                    <span className="text-xs font-bold text-slate-900">{collab.name}</span>
                                                    <span className="text-[11px] text-slate-400 ml-2">ID #{collab.collaboratorId}</span>
                                                </div>
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    {collab.missingDays.map((day, idx) => (
                                                        <span
                                                            key={idx}
                                                            className="px-2 py-0.5 rounded text-[10px] font-semibold bg-rose-50 text-rose-700 border border-rose-200"
                                                        >
                                                            {day}
                                                        </span>
                                                    ))}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* Additional Custom Instructions bar */}
                            <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                    <div className="flex-1">
                                        <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                                            Observação Adicional do Emissor (Opcional)
                                        </label>
                                        <input
                                            type="text"
                                            value={customInstructions}
                                            onChange={e => setCustomInstructions(e.target.value)}
                                            placeholder="Ex.: Solicitar preenchimento impreterivelmente até as 14h de hoje por motivo de fechamento do ciclo de benefícios."
                                            className="w-full px-3 py-1.5 text-xs text-slate-800 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#003366]"
                                        />
                                    </div>
                                    <div className="sm:self-end">
                                        <button
                                            type="button"
                                            onClick={() => handleGenerateNotification(customInstructions)}
                                            disabled={isLoadingNotification}
                                            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-white bg-[#003366] hover:bg-[#002244] active:bg-slate-900 rounded-xl shadow-xs transition disabled:opacity-50"
                                        >
                                            {isLoadingNotification ? (
                                                <>
                                                    <SpinnerIcon className="w-4 h-4 animate-spin" />
                                                    Atualizando...
                                                </>
                                            ) : (
                                                'Atualizar Comunicado'
                                            )}
                                        </button>
                                    </div>
                                </div>
                            </div>

                            {/* Preview & Dispatch Section */}
                            {(notificationResult || editableSubject) && (
                                <div className="space-y-4 pt-2 border-t border-slate-200 animate-fade-in">
                                    <div className="flex items-center justify-between">
                                        <h5 className="text-xs font-bold text-slate-800 flex items-center gap-2">
                                            <MailIcon className="w-4 h-4 text-[#003366]" />
                                            Pré-visualização do Comunicado a ser Despachado
                                        </h5>
                                        <span className="text-[10px] font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                                            Comunicado Oficial
                                        </span>
                                    </div>

                                    {/* Subject */}
                                    <div>
                                        <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                                            Assunto do E-mail
                                        </label>
                                        <input
                                            type="text"
                                            value={editableSubject}
                                            onChange={e => setEditableSubject(e.target.value)}
                                            className="w-full px-3 py-2 text-xs font-bold text-slate-900 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#003366]"
                                        />
                                    </div>

                                    {/* HTML Preview Frame */}
                                    <div>
                                        <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                                            Corpo da Mensagem (HTML Renderizado)
                                        </label>
                                        <div
                                            className="p-4 bg-white border border-slate-300 rounded-xl max-h-64 overflow-y-auto text-xs text-slate-800 shadow-inner"
                                            dangerouslySetInnerHTML={{ __html: editableHtml }}
                                        />
                                    </div>

                                    {/* Recipients and Dispatch Controls */}
                                    <div className="bg-slate-50 border border-slate-200 p-4 rounded-xl space-y-3">
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                            <div>
                                                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                                                    Destinatário Principal (RH)
                                                </label>
                                                <input
                                                    type="email"
                                                    value={recipientEmail}
                                                    onChange={e => setRecipientEmail(e.target.value)}
                                                    placeholder="rh@empresa.exemplo.br"
                                                    className="w-full px-3 py-1.5 text-xs text-slate-800 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#003366]"
                                                />
                                            </div>

                                            <div className="flex items-center">
                                                <label className="flex items-center gap-2 cursor-pointer mt-4">
                                                    <input
                                                        type="checkbox"
                                                        checked={ccManager}
                                                        onChange={e => setCcManager(e.target.checked)}
                                                        className="w-4 h-4 text-[#003366] rounded border-slate-300 focus:ring-[#003366]"
                                                    />
                                                    <span className="text-xs text-slate-700">
                                                        Enviar com cópia (Cc) para o Gestor do Setor (
                                                        <strong className="text-slate-900">
                                                            {currentDeptAudit.managerName}
                                                        </strong>{' '}
                                                        - {currentDeptAudit.managerEmail || 'sem e-mail cadastrado'})
                                                    </span>
                                                </label>
                                            </div>
                                        </div>

                                        <div className="flex items-center justify-end gap-3 pt-2">
                                            <button
                                                type="button"
                                                onClick={handleSendAlert}
                                                disabled={isSending || !editableSubject}
                                                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 rounded-xl shadow-xs transition disabled:opacity-50"
                                            >
                                                {isSending ? (
                                                    <>
                                                        <SpinnerIcon className="w-4 h-4 animate-spin" />
                                                        Disparando Alerta...
                                                    </>
                                                ) : (
                                                    <>
                                                        <SendIcon className="w-4 h-4" />
                                                        Disparar Alerta por E-mail
                                                    </>
                                                )}
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="p-8 text-center text-slate-500">
                            Nenhum dado encontrado para a semana selecionada.
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
                    <span className="text-xs text-slate-500 flex items-center gap-1.5">
                        <InformationCircleIcon className="w-4 h-4 text-slate-400" />
                        Disparo registrado na trilha de auditoria sob a ação HR_INCOMPLETE_SCHEDULE_ALERT_SENT
                    </span>
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-200 rounded-xl transition"
                    >
                        Fechar
                    </button>
                </div>
            </div>
        </Modal>
    );
};

export default IncompleteScheduleAlertModal;
