import React, { useState, useEffect } from 'react';
import { AppSettings, User, TotvsStatusInfo } from '../../types';
import { SpinnerIcon, BuildingOfficeIcon, ShieldCheckIcon, ClipboardCopyIcon, MailIcon, SendIcon } from '../Icons';

interface TotvsTabProps {
    settings: AppSettings;
    handleInputChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => void;
    currentUser: User;
    apiFetch: (endpoint: string, options?: RequestInit) => Promise<any>;
    showNotification: (message: string, type?: 'success' | 'error') => void;
    onSaveSettings?: () => void;
}

const TotvsTab: React.FC<TotvsTabProps> = ({
    settings,
    handleInputChange,
    currentUser,
    apiFetch,
    showNotification,
    onSaveSettings
}) => {
    const [isTesting, setIsTesting] = useState(false);
    const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);
    const [isSavingDirectly, setIsSavingDirectly] = useState(false);
    const [isSyncing, setIsSyncing] = useState(false);
    const [syncResult, setSyncResult] = useState<{ 
        addedCount?: number; 
        updatedCount?: number; 
        ignoredCount?: number;
        ignoredDetails?: string[];
        scope?: string;
        scopeDescription?: string;
        message?: string;
    } | null>(null);
    const [isExporting, setIsExporting] = useState(false);

    const isSuperAdmin = !!currentUser?.isSuperAdmin;

    const canManageTotvs = isSuperAdmin; // Apenas SuperAdmin gerencia as credenciais da API e os e-mails de alerta do TOTVS RM

    const canSyncTotvs = isSuperAdmin || (
        currentUser?.permissions && (
            currentUser.permissions.includes('totvs:sync') ||
            currentUser.permissions.includes('totvs:manage')
        )
    );

    const [activeSubTab, setActiveSubTab] = useState<'config' | 'alerts' | 'sync' | 'guide'>(
        () => isSuperAdmin ? 'config' : 'sync'
    );

    useEffect(() => {
        if (!isSuperAdmin && (activeSubTab === 'config' || activeSubTab === 'alerts')) {
            setActiveSubTab('sync');
        }
    }, [isSuperAdmin, activeSubTab]);

    const [liveStatus, setLiveStatus] = useState<TotvsStatusInfo | null>(null);
    const [isCheckingStatus, setIsCheckingStatus] = useState(false);

    // Gestão Interativa de E-mails de Alerta
    const [newEmailInput, setNewEmailInput] = useState('');
    const [isSendingTestEmail, setIsSendingTestEmail] = useState(false);
    const [testEmailFeedback, setTestEmailFeedback] = useState<{ success: boolean; message: string } | null>(null);

    const fetchStatus = async () => {
        setIsCheckingStatus(true);
        try {
            const data = await apiFetch('/totvs/status');
            setLiveStatus(data);
        } catch (e) {
            setLiveStatus({
                totvs_enabled: !!settings.totvs_enabled,
                isOnline: false,
                statusText: 'Off-line',
                statusMessage: 'Não foi possível se comunicar com o servidor de aplicação.'
            });
        } finally {
            setIsCheckingStatus(false);
        }
    };

    useEffect(() => {
        fetchStatus();
    }, [settings.totvs_enabled]);

    // Helpers de Manipulação de Lista de E-mails
    const getEmailList = (): string[] => {
        if (!settings.totvs_alert_emails) return [];
        return settings.totvs_alert_emails
            .split(',')
            .map(e => e.trim())
            .filter(Boolean);
    };

    const updateEmailList = (newList: string[]) => {
        const uniqueList = Array.from(new Set(newList.map(e => e.trim().toLowerCase())));
        const fakeEvent = {
            target: {
                name: 'totvs_alert_emails',
                value: uniqueList.join(', ')
            }
        } as React.ChangeEvent<HTMLInputElement>;
        handleInputChange(fakeEvent);
    };

    const handleAddEmail = () => {
        const emailToPass = newEmailInput.trim();
        if (!emailToPass) return;
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(emailToPass)) {
            showNotification('Por favor, informe um endereço de e-mail válido.', 'error');
            return;
        }

        const currentList = getEmailList();
        if (currentList.some(e => e.toLowerCase() === emailToPass.toLowerCase())) {
            showNotification('Este e-mail já está cadastrado na lista de notificações.', 'error');
            return;
        }

        updateEmailList([...currentList, emailToPass]);
        setNewEmailInput('');
        showNotification(`E-mail ${emailToPass} adicionado com sucesso!`, 'success');
    };

    const handleRemoveEmail = (emailToRemove: string) => {
        const updated = getEmailList().filter(e => e.toLowerCase() !== emailToRemove.toLowerCase());
        updateEmailList(updated);
        showNotification(`E-mail ${emailToRemove} removido da lista.`, 'success');
    };

    const handleAddUserEmail = () => {
        if (!currentUser?.email) return;
        const currentList = getEmailList();
        if (currentList.some(e => e.toLowerCase() === currentUser.email.toLowerCase())) {
            showNotification('Seu e-mail já está presente na lista.', 'error');
            return;
        }
        updateEmailList([...currentList, currentUser.email]);
        showNotification(`Seu e-mail (${currentUser.email}) foi adicionado!`, 'success');
    };

    const [isCheckingPermissions, setIsCheckingPermissions] = useState(false);

    const handleTriggerPermissionsCheck = async () => {
        setIsCheckingPermissions(true);
        try {
            const data = await apiFetch('/totvs/check-permissions', { method: 'POST' });
            showNotification(data.message || 'Verificação de pendências de permissões executada com sucesso!', 'success');
        } catch (error: any) {
            showNotification(error.message || 'Erro ao executar verificação de permissões.', 'error');
        } finally {
            setIsCheckingPermissions(false);
        }
    };

    const handleSendTestAlertEmail = async () => {
        setIsSendingTestEmail(true);
        setTestEmailFeedback(null);
        try {
            const data = await apiFetch('/totvs/test-alert-email', {
                method: 'POST',
                body: JSON.stringify({ recipientEmails: settings.totvs_alert_emails })
            });
            setTestEmailFeedback({ success: true, message: data.message });
            showNotification(data.message, 'success');
        } catch (error: any) {
            const msg = error.message || 'Falha ao enviar e-mail de teste.';
            setTestEmailFeedback({ success: false, message: msg });
            showNotification(msg, 'error');
        } finally {
            setIsSendingTestEmail(false);
        }
    };

    const handleDirectSave = async (sectionName: string = 'Configurações') => {
        setIsSavingDirectly(true);
        try {
            await apiFetch('/settings/save', {
                method: 'POST',
                body: JSON.stringify(settings)
            });
            showNotification(`${sectionName} salvas com sucesso no banco de dados!`, 'success');
            if (onSaveSettings) {
                onSaveSettings();
            }
        } catch (err: any) {
            showNotification(err.message || `Erro ao salvar ${sectionName}.`, 'error');
        } finally {
            setIsSavingDirectly(false);
        }
    };

    const handleTestConnection = async () => {
        setIsTesting(true);
        setTestResult(null);
        try {
            const data = await apiFetch('/totvs/test-connection', {
                method: 'POST',
                body: JSON.stringify({ settings })
            });
            setTestResult({ success: true, message: data.message });
            showNotification(data.message, 'success');
        } catch (error: any) {
            setTestResult({ success: false, message: error.message || 'Falha ao conectar com o TOTVS RM.' });
            showNotification(error.message || 'Falha na conexão.', 'error');
        } finally {
            setIsTesting(false);
        }
    };

    const handleSyncNow = async () => {
        setIsSyncing(true);
        setSyncResult(null);
        try {
            const data = await apiFetch('/totvs/sync', { method: 'POST' });
            setSyncResult(data);
            showNotification(data.message || 'Sincronização com o TOTVS RM concluída com sucesso!', 'success');
        } catch (error: any) {
            showNotification(error.message || 'Erro ao sincronizar colaboradores.', 'error');
        } finally {
            setIsSyncing(false);
        }
    };

    const handleExportLayout = async () => {
        setIsExporting(true);
        try {
            const today = new Date();
            const dayOfWeek = today.getDay();
            const diff = today.getDate() - dayOfWeek + (dayOfWeek === 0 ? -6 : 1);
            const monday = new Date(today.setDate(diff)).toISOString().split('T')[0];

            const data = await apiFetch('/totvs/export-layout', {
                method: 'POST',
                body: JSON.stringify({ weekStartDate: monday, department: 'TODOS' })
            });

            if (data.content) {
                const element = document.createElement("a");
                const file = new Blob([data.content], { type: 'text/plain;charset=utf-8' });
                element.href = URL.createObjectURL(file);
                element.download = data.filename || `Escala_TOTVS_RM_${monday}.txt`;
                document.body.appendChild(element);
                element.click();
                document.body.removeChild(element);

                showNotification('Arquivo de importação TOTVS RM Chronus gerado com sucesso!', 'success');
            }
        } catch (error: any) {
            showNotification(error.message || 'Erro ao exportar arquivo para o TOTVS RM.', 'error');
        } finally {
            setIsExporting(false);
        }
    };

    const emailList = getEmailList();

    return (
        <div className="space-y-6">
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-3 border-b pb-4">
                <div className="flex items-center gap-3">
                    <div className="p-2.5 bg-blue-50 text-[#003366] rounded-xl border border-blue-100">
                        <BuildingOfficeIcon className="w-6 h-6" />
                    </div>
                    <div>
                        <h3 className="text-lg font-bold text-gray-900">Integração ERP TOTVS (Linha RM)</h3>
                        <p className="text-sm text-gray-500">Sincronização de colaboradores (RM Labore) e monitoramento de indisponibilidade</p>
                    </div>
                </div>

                <div className="flex flex-wrap bg-gray-100 p-1 rounded-lg text-xs font-semibold gap-1">
                    {isSuperAdmin && (
                        <>
                            <button
                                type="button"
                                onClick={() => setActiveSubTab('config')}
                                className={`px-3 py-1.5 rounded-md transition ${activeSubTab === 'config' ? 'bg-white text-blue-800 shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}
                            >
                                Conexão & API
                            </button>
                            <button
                                type="button"
                                onClick={() => setActiveSubTab('alerts')}
                                className={`px-3 py-1.5 rounded-md transition flex items-center gap-1.5 ${activeSubTab === 'alerts' ? 'bg-white text-amber-900 shadow-sm font-bold' : 'text-gray-600 hover:text-gray-900'}`}
                            >
                                <MailIcon className="w-3.5 h-3.5 text-amber-600" />
                                <span>E-mails de Alerta</span>
                                {emailList.length > 0 && (
                                    <span className="bg-amber-100 text-amber-800 px-1.5 py-0.2 rounded-full text-[10px] font-bold">
                                        {emailList.length}
                                    </span>
                                )}
                            </button>
                        </>
                    )}
                    <button
                        type="button"
                        onClick={() => setActiveSubTab('sync')}
                        className={`px-3 py-1.5 rounded-md transition ${activeSubTab === 'sync' ? 'bg-white text-blue-800 shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}
                    >
                        Sincronização & Carga
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveSubTab('guide')}
                        className={`px-3 py-1.5 rounded-md transition ${activeSubTab === 'guide' ? 'bg-white text-blue-800 shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}
                    >
                        Guia de Integração
                    </button>
                </div>
            </div>

            {/* Status do Servidor e Integração */}
            <div className={`p-4 rounded-xl border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${
                !settings.totvs_enabled
                    ? 'bg-slate-100 border-slate-200 text-slate-700'
                    : liveStatus?.isOnline
                    ? 'bg-emerald-50/80 border-emerald-200 text-emerald-900'
                    : 'bg-rose-50/90 border-rose-300 text-rose-900 animate-pulse'
            }`}>
                <div className="flex items-center gap-3">
                    <div className={`w-3 h-3 rounded-full flex-shrink-0 ${
                        !settings.totvs_enabled
                            ? 'bg-slate-400'
                            : liveStatus?.isOnline
                            ? 'bg-emerald-500 shadow-sm'
                            : 'bg-rose-600 animate-ping'
                    }`}></div>
                    <div>
                        <div className="flex items-center gap-2">
                            <h4 className="font-bold text-sm">
                                Status da Integração TOTVS RM:{' '}
                                <span className="uppercase tracking-wider">
                                    {!settings.totvs_enabled
                                        ? 'DESATIVADA'
                                        : liveStatus?.isOnline
                                        ? 'ONLINE (OPERACIONAL)'
                                        : 'OFF-LINE (ATENÇÃO)'}
                                </span>
                            </h4>
                        </div>
                        <p className="text-xs opacity-90 mt-0.5">
                            {!settings.totvs_enabled
                                ? 'Marque a opção de ativação para habilitar o conector HTTP com o ERP TOTVS RM.'
                                : liveStatus?.isOnline
                                ? liveStatus?.statusMessage || 'Servidor RM conectado e respondendo via WebServices/REST.'
                                : liveStatus?.alertMessage || liveStatus?.statusMessage || 'Aviso ao Administrador: Servidor TOTVS RM inalcançável ou com erro de autenticação.'}
                        </p>
                    </div>
                </div>

                <button
                    type="button"
                    onClick={fetchStatus}
                    disabled={isCheckingStatus}
                    className="self-end sm:self-auto px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-gray-200 shadow-sm hover:bg-gray-50 transition flex items-center gap-1.5 disabled:opacity-50"
                >
                    {isCheckingStatus ? <SpinnerIcon className="w-3.5 h-3.5" /> : <ShieldCheckIcon className="w-3.5 h-3.5 text-blue-600" />}
                    Verificar Status
                </button>
            </div>

            {/* Sub-tab 1: Config */}
            {activeSubTab === 'config' && canManageTotvs && (
                <div className="space-y-5">
                    <div className="flex items-center justify-between bg-blue-50/60 border border-blue-100 p-4 rounded-xl">
                        <div className="flex items-center gap-3">
                            <input
                                type="checkbox"
                                id="totvs_enabled"
                                name="totvs_enabled"
                                checked={!!settings.totvs_enabled}
                                onChange={handleInputChange}
                                className="w-4 h-4 text-blue-600 rounded border-gray-300 focus:ring-blue-500"
                            />
                            <label htmlFor="totvs_enabled" className="text-sm font-bold text-gray-800 cursor-pointer">
                                Ativar Integração com TOTVS RM (DataServer REST / WebServices)
                            </label>
                        </div>
                        {settings.totvs_last_sync && (
                            <span className="text-xs text-gray-500 bg-white px-2.5 py-1 rounded-md border">
                                Última sync: {new Date(settings.totvs_last_sync).toLocaleString('pt-BR')}
                            </span>
                        )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="md:col-span-2">
                            <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                                Servidor TOTVS RM (URL Base / Host Endpoint)
                            </label>
                            <input
                                type="text"
                                name="totvs_server_url"
                                value={settings.totvs_server_url || 'http://localhost:8051'}
                                onChange={handleInputChange}
                                placeholder="http://192.168.1.100:8051 ou https://rm.empresa.exemplo.br"
                                className="w-full text-sm border-gray-300 rounded-lg focus:border-blue-500 focus:ring-blue-500 p-2.5 border"
                            />
                            <p className="text-xs text-gray-500 mt-1">Endereço HTTP/HTTPS do Host de WebServices do TOTVS RM (Host.exe / IIS / WebAPI).</p>
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                                Usuário RM (WebService User)
                            </label>
                            <input
                                type="text"
                                name="totvs_user"
                                value={settings.totvs_user || 'mestre'}
                                onChange={handleInputChange}
                                placeholder="ex: mestre ou usuario_integracao"
                                className="w-full text-sm border-gray-300 rounded-lg focus:border-blue-500 focus:ring-blue-500 p-2.5 border"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                                Senha do Usuário RM
                            </label>
                            <input
                                type="password"
                                name="totvs_pass"
                                value={settings.totvs_pass || ''}
                                onChange={handleInputChange}
                                placeholder="••••••••"
                                className="w-full text-sm border-gray-300 rounded-lg focus:border-blue-500 focus:ring-blue-500 p-2.5 border"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                                Código da Coligada (CODCOLIGADA)
                            </label>
                            <input
                                type="number"
                                name="totvs_cod_coligada"
                                value={settings.totvs_cod_coligada || 1}
                                onChange={handleInputChange}
                                className="w-full text-sm border-gray-300 rounded-lg focus:border-blue-500 focus:ring-blue-500 p-2.5 border"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                                Código da Filial (CODFILIAL)
                            </label>
                            <input
                                type="number"
                                name="totvs_cod_filial"
                                value={settings.totvs_cod_filial || 1}
                                onChange={handleInputChange}
                                className="w-full text-sm border-gray-300 rounded-lg focus:border-blue-500 focus:ring-blue-500 p-2.5 border"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                                DataServer Funcionários (RM Labore)
                            </label>
                            <input
                                type="text"
                                name="totvs_dataserver_func"
                                value={settings.totvs_dataserver_func || 'FOPFUNCData'}
                                onChange={handleInputChange}
                                className="w-full text-sm border-gray-300 rounded-lg focus:border-blue-500 focus:ring-blue-500 p-2.5 border"
                            />
                            <p className="text-xs text-gray-500 mt-1">Nome padrão: FOPFUNCData</p>
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                                DataServer Seções / Departamentos
                            </label>
                            <input
                                type="text"
                                name="totvs_dataserver_secao"
                                value={settings.totvs_dataserver_secao || 'PSECAOData'}
                                onChange={handleInputChange}
                                className="w-full text-sm border-gray-300 rounded-lg focus:border-blue-500 focus:ring-blue-500 p-2.5 border"
                            />
                            <p className="text-xs text-gray-500 mt-1">Nome padrão: PSECAOData</p>
                        </div>
                    </div>

                    <div className="pt-3 border-t flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                onClick={handleTestConnection}
                                disabled={isTesting}
                                className="px-4 py-2 bg-blue-50 text-[#003366] border border-blue-200 rounded-lg font-semibold text-sm hover:bg-blue-100 transition flex items-center gap-2 disabled:opacity-50"
                            >
                                {isTesting ? <SpinnerIcon className="w-4 h-4" /> : <ShieldCheckIcon className="w-4 h-4" />}
                                Testar Conexão com TOTVS RM
                            </button>

                            <button
                                type="button"
                                onClick={() => handleDirectSave('Configurações de Conexão')}
                                disabled={isSavingDirectly}
                                className="px-4 py-2 bg-[#003366] hover:bg-[#004488] text-white rounded-lg font-bold text-sm transition flex items-center gap-2 shadow-sm disabled:opacity-50"
                            >
                                {isSavingDirectly ? <SpinnerIcon className="w-4 h-4" /> : <span>💾</span>}
                                {isSavingDirectly ? 'Salvando...' : 'Salvar Conexão'}
                            </button>
                        </div>

                        {testResult && (
                            <div className={`text-xs p-2.5 rounded-lg border font-medium ${testResult.success ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-rose-50 text-rose-800 border-rose-200'}`}>
                                {testResult.message}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Sub-tab ALERTS: Nova Interface Dedicada para Gestão de E-mails e Alertas */}
            {activeSubTab === 'alerts' && canManageTotvs && (
                <div className="space-y-6">
                    {/* Card 1A: Toggle Master de Alertas de Indisponibilidade */}
                    <div className="bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200 p-5 rounded-xl space-y-3 shadow-sm">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                                <input
                                    type="checkbox"
                                    id="totvs_send_email_on_error_alerts"
                                    name="totvs_send_email_on_error"
                                    checked={!!settings.totvs_send_email_on_error}
                                    onChange={handleInputChange}
                                    className="w-5 h-5 text-amber-600 rounded border-amber-300 focus:ring-amber-500 cursor-pointer"
                                />
                                <div>
                                    <label htmlFor="totvs_send_email_on_error_alerts" className="text-base font-bold text-amber-950 cursor-pointer">
                                        Enviar E-mails de Alerta em caso de Indisponibilidade do ERP
                                    </label>
                                    <p className="text-xs text-amber-800/90 mt-0.5">
                                        Dispara uma mensagem formatada de diagnóstico quando o conector do TOTVS RM não responder.
                                    </p>
                                </div>
                            </div>
                            <span className={`px-3 py-1 rounded-full text-xs font-extrabold uppercase shrink-0 ${
                                settings.totvs_send_email_on_error
                                    ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                                    : 'bg-rose-100 text-rose-800 border border-rose-200'
                            }`}>
                                {settings.totvs_send_email_on_error ? 'HABILITADO' : 'DESABILITADO'}
                            </span>
                        </div>
                    </div>

                    {/* Card 1B: Toggle de Alertas de Pendências de Permissões TOTVS RM */}
                    <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 p-5 rounded-xl space-y-4 shadow-sm">
                        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                            <div className="flex items-start gap-3">
                                <input
                                    type="checkbox"
                                    id="totvs_permission_alerts_enabled"
                                    name="totvs_permission_alerts_enabled"
                                    checked={!!settings.totvs_permission_alerts_enabled}
                                    onChange={handleInputChange}
                                    className="w-5 h-5 text-blue-600 rounded border-blue-300 focus:ring-blue-500 cursor-pointer mt-0.5"
                                />
                                <div>
                                    <label htmlFor="totvs_permission_alerts_enabled" className="text-base font-bold text-blue-950 cursor-pointer">
                                        Notificações Diárias de Pendências de Permissões (TOTVS RM)
                                    </label>
                                    <p className="text-xs text-blue-800/90 mt-0.5">
                                        Analisa automaticamente divergências (usuários bloqueados com acessos ativos, gestores sem permissão ou colaboradores sem conta vinculada) e envia relatório por e-mail.
                                    </p>
                                </div>
                            </div>
                            
                            <div className="flex items-center gap-2 self-end sm:self-auto">
                                <span className={`px-3 py-1 rounded-full text-xs font-extrabold uppercase shrink-0 ${
                                    settings.totvs_permission_alerts_enabled
                                        ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                                        : 'bg-rose-100 text-rose-800 border border-rose-200'
                                }`}>
                                    {settings.totvs_permission_alerts_enabled ? 'HABILITADO (09:00 AM)' : 'DESABILITADO'}
                                </span>

                                <button
                                    type="button"
                                    onClick={handleTriggerPermissionsCheck}
                                    disabled={isCheckingPermissions}
                                    className="px-3 py-1.5 bg-white text-blue-900 border border-blue-300 hover:bg-blue-100 rounded-lg text-xs font-bold transition shadow-xs flex items-center gap-1.5 disabled:opacity-50"
                                    title="Dispara uma auditoria imediata de permissões e envia relatório se houver pendências"
                                >
                                    {isCheckingPermissions ? <SpinnerIcon className="w-3.5 h-3.5" /> : <ShieldCheckIcon className="w-3.5 h-3.5 text-blue-700" />}
                                    Executar Verificação Agora
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Card 2: Gerenciador Interativo de E-mails Destinatários (Com Chips/Pills) */}
                    <div className="bg-white border border-gray-200 p-5 rounded-xl space-y-4 shadow-sm">
                        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-b pb-3">
                            <div>
                                <h4 className="font-bold text-gray-900 text-sm flex items-center gap-2">
                                    <MailIcon className="w-4 h-4 text-amber-600" />
                                    Lista de Destinatários de Notificação
                                </h4>
                                <p className="text-xs text-gray-500 mt-0.5">
                                    Cadastre os e-mails da equipe técnica e administradores que receberão os avisos de falha.
                                </p>
                            </div>

                            {currentUser?.email && (
                                <button
                                    type="button"
                                    onClick={handleAddUserEmail}
                                    className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-900 border border-blue-200 rounded-lg text-xs font-semibold transition flex items-center gap-1.5"
                                >
                                    + Adicionar Meu E-mail ({currentUser.email})
                                </button>
                            )}
                        </div>

                        {/* Campo de Inclusão Rápida */}
                        <div className="flex items-center gap-2">
                            <div className="relative flex-1">
                                <input
                                    type="email"
                                    value={newEmailInput}
                                    onChange={(e) => setNewEmailInput(e.target.value)}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                            e.preventDefault();
                                            handleAddEmail();
                                        }
                                    }}
                                    placeholder="Digite um e-mail (ex: ti@empresa.exemplo.br) e pressione Enter..."
                                    className="w-full text-sm border-gray-300 rounded-lg focus:border-amber-500 focus:ring-amber-500 p-2.5 pr-10 border bg-white"
                                />
                            </div>

                            <button
                                type="button"
                                onClick={handleAddEmail}
                                className="px-4 py-2.5 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-lg transition shadow-sm flex items-center gap-1"
                            >
                                + Adicionar
                            </button>
                        </div>

                        {/* Visualização de Chips de E-mail Cadastrados */}
                        <div className="space-y-2 pt-2">
                            <label className="block text-xs font-bold text-gray-600 uppercase">
                                E-mails Configurados ({emailList.length}):
                            </label>

                            {emailList.length === 0 ? (
                                <div className="p-4 bg-gray-50 border border-dashed rounded-xl text-center text-xs text-gray-500">
                                    Nenhum e-mail específico cadastrado. Os alertas serão encaminhados automaticamente para o e-mail principal do Administrador.
                                </div>
                            ) : (
                                <div className="flex flex-wrap gap-2 p-3 bg-gray-50 border rounded-xl min-h-[60px] items-center">
                                    {emailList.map((email) => (
                                        <div
                                            key={email}
                                            className="inline-flex items-center gap-2 bg-white text-gray-800 px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-semibold shadow-xs group hover:border-amber-400 transition"
                                        >
                                            <MailIcon className="w-3.5 h-3.5 text-amber-600" />
                                            <span>{email}</span>
                                            <button
                                                type="button"
                                                onClick={() => handleRemoveEmail(email)}
                                                className="text-gray-400 hover:text-rose-600 font-bold ml-1 rounded-full p-0.5 hover:bg-rose-50 transition"
                                                title={`Remover ${email}`}
                                            >
                                                ✕
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        {emailList.length > 0 && (
                            <div className="flex justify-end pt-1">
                                <button
                                    type="button"
                                    onClick={() => updateEmailList([])}
                                    className="text-xs text-rose-600 hover:text-rose-800 hover:underline font-semibold"
                                >
                                    Limpar toda a lista de e-mails
                                </button>
                            </div>
                        )}
                    </div>

                    {/* Card 3: Teste de Disparo de E-mail de Notificação */}
                    <div className="bg-blue-50/70 border border-blue-200 p-5 rounded-xl space-y-3">
                        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                            <div>
                                <h4 className="font-bold text-blue-950 text-sm flex items-center gap-2">
                                    <SendIcon className="w-4 h-4 text-blue-600" />
                                    Testar Envio de Alerta por E-mail
                                </h4>
                                <p className="text-xs text-blue-800/80 mt-0.5">
                                    Dispare uma mensagem de teste para verificar a entrega de e-mails na caixa de entrada configurada.
                                </p>
                            </div>

                            <button
                                type="button"
                                onClick={handleSendTestAlertEmail}
                                disabled={isSendingTestEmail}
                                className="px-4 py-2 bg-[#003366] hover:bg-[#004488] text-white rounded-lg font-bold text-xs transition flex items-center gap-2 shadow-sm disabled:opacity-50"
                            >
                                {isSendingTestEmail ? <SpinnerIcon className="w-4 h-4" /> : <SendIcon className="w-4 h-4" />}
                                Disparar E-mail de Teste Agora
                            </button>
                        </div>

                        {testEmailFeedback && (
                            <div className={`p-3 rounded-lg border text-xs font-semibold ${
                                testEmailFeedback.success
                                    ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                                    : 'bg-rose-100 text-rose-900 border-rose-300'
                            }`}>
                                {testEmailFeedback.message}
                            </div>
                        )}
                    </div>

                    {/* Card 4: Política Anti-Spam e Regras */}
                    <div className="bg-gray-50 border p-4 rounded-xl text-xs text-gray-600 space-y-1">
                        <p className="font-bold text-gray-800">ℹ️ Regras de Notificação de Queda:</p>
                        <p>• <strong>Frequência Máxima:</strong> O sistema possui um bloqueador anti-spam integrado que garante um intervalo mínimo de <strong>30 minutos</strong> entre os disparos de e-mail de alerta, mesmo que o servidor permaneça inalcançável por mais tempo.</p>
                        <p>• <strong>Configuração SMTP:</strong> Os e-mails são enviados através do servidor SMTP configurado na aba <em>"E-mail e PDF"</em>.</p>
                    </div>

                    {/* Card 5: Botão Direto de Gravação no Banco de Dados para Alertas */}
                    <div className="p-4 bg-gradient-to-r from-amber-100 to-orange-100 border border-amber-300 rounded-xl flex flex-col sm:flex-row items-center justify-between gap-3 shadow-xs">
                        <div>
                            <h5 className="text-sm font-bold text-amber-950 flex items-center gap-1.5">
                                <span>💾</span> Salvar Notificações e Alertas
                            </h5>
                            <p className="text-xs text-amber-900 mt-0.5">
                                Grava imediatamente no banco de dados o status do envio de alertas (Habilitado/Desabilitado) e a lista de destinatários.
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={() => handleDirectSave('Configurações de Alertas')}
                            disabled={isSavingDirectly}
                            className="px-5 py-2.5 bg-amber-700 hover:bg-amber-800 text-white rounded-lg font-bold text-xs transition flex items-center gap-2 shadow-sm disabled:opacity-50 shrink-0 w-full sm:w-auto justify-center"
                        >
                            {isSavingDirectly ? <SpinnerIcon className="w-4 h-4" /> : null}
                            {isSavingDirectly ? 'Salvando no Banco...' : 'Salvar Configurações de Alerta'}
                        </button>
                    </div>
                </div>
            )}

            {/* Sub-tab 2: Sync & Export */}
            {activeSubTab === 'sync' && (
                <div className="space-y-6">
                    {/* Card de Configuração das Travas de Segurança */}
                    <div className="bg-gradient-to-r from-slate-50 to-blue-50/50 border border-slate-200 p-5 rounded-xl space-y-4 shadow-xs">
                        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-b border-slate-200 pb-3">
                            <div>
                                <h4 className="font-bold text-gray-900 text-sm flex items-center gap-2">
                                    <ShieldCheckIcon className="w-5 h-5 text-emerald-600" />
                                    Travas de Segurança & Filtros de Sincronização
                                </h4>
                                <p className="text-xs text-gray-600 mt-0.5">
                                    Defina quais colaboradores do TOTVS RM podem entrar na escala e bloqueie automaticamente bolsistas, estagiários e projetos externos.
                                </p>
                            </div>
                            <span className="px-2.5 py-1 bg-emerald-100 text-emerald-900 text-[11px] font-extrabold rounded-full uppercase border border-emerald-300">
                                {settings.totvs_sync_scope === 'ALL' ? '🌐 Modo Livre' : settings.totvs_sync_scope === 'FILTERED' ? '⚙️ Filtros Ativos' : '🔒 Trava Restritiva Ativa'}
                            </span>
                        </div>

                        {/* Seletor de Escopo / Trava */}
                        <div className="space-y-3">
                            <label className="block text-xs font-bold text-gray-700 uppercase">
                                Regra de Inclusão e Proteção da Escala:
                            </label>
                            
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                <label className={`flex flex-col p-3 rounded-lg border cursor-pointer transition ${
                                    (settings.totvs_sync_scope || 'ONLY_REGISTERED') === 'ONLY_REGISTERED'
                                        ? 'bg-blue-50/90 border-blue-400 text-blue-950 shadow-xs'
                                        : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'
                                }`}>
                                    <div className="flex items-center gap-2 mb-1">
                                        <input
                                            type="radio"
                                            name="totvs_sync_scope"
                                            value="ONLY_REGISTERED"
                                            checked={(settings.totvs_sync_scope || 'ONLY_REGISTERED') === 'ONLY_REGISTERED'}
                                            onChange={handleInputChange}
                                            className="text-blue-600 focus:ring-blue-500"
                                        />
                                        <span className="font-bold text-xs">🔒 Apenas Já Cadastrados (Recomendado)</span>
                                    </div>
                                    <p className="text-[11px] text-gray-600 ml-5 leading-tight">
                                        Apenas atualiza dados de quem já está cadastrado na escala. <strong>Bolsistas e projetos externos nunca entram.</strong>
                                    </p>
                                </label>

                                <label className={`flex flex-col p-3 rounded-lg border cursor-pointer transition ${
                                    settings.totvs_sync_scope === 'FILTERED'
                                        ? 'bg-blue-50/90 border-blue-400 text-blue-950 shadow-xs'
                                        : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'
                                }`}>
                                    <div className="flex items-center gap-2 mb-1">
                                        <input
                                            type="radio"
                                            name="totvs_sync_scope"
                                            value="FILTERED"
                                            checked={settings.totvs_sync_scope === 'FILTERED'}
                                            onChange={handleInputChange}
                                            className="text-blue-600 focus:ring-blue-500"
                                        />
                                        <span className="font-bold text-xs">⚙️ Filtrado (Excluir Bolsas/Projetos)</span>
                                    </div>
                                    <p className="text-[11px] text-gray-600 ml-5 leading-tight">
                                        Importa novos colaboradores próprios, bloqueando termos de bolsas, terceiros e convênios.
                                    </p>
                                </label>

                                <label className={`flex flex-col p-3 rounded-lg border cursor-pointer transition ${
                                    settings.totvs_sync_scope === 'ALL'
                                        ? 'bg-blue-50/90 border-blue-400 text-blue-950 shadow-xs'
                                        : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'
                                }`}>
                                    <div className="flex items-center gap-2 mb-1">
                                        <input
                                            type="radio"
                                            name="totvs_sync_scope"
                                            value="ALL"
                                            checked={settings.totvs_sync_scope === 'ALL'}
                                            onChange={handleInputChange}
                                            className="text-blue-600 focus:ring-blue-500"
                                        />
                                        <span className="font-bold text-xs">🌐 Sincronização Completa</span>
                                    </div>
                                    <p className="text-[11px] text-gray-600 ml-5 leading-tight">
                                        Importa todos os cadastros da coligada sem aplicar filtros restritivos.
                                    </p>
                                </label>
                            </div>
                        </div>

                        {/* Campos de Configuração Detalhada dos Filtros */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-200/80">
                            <div>
                                <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                                    Termos e Vínculos Excluídos Automaticamente:
                                </label>
                                <input
                                    type="text"
                                    name="totvs_sync_exclude_keywords"
                                    value={settings.totvs_sync_exclude_keywords || 'BOLSISTA, BOLSA, ESTAGIARIO, ESTAGIO, PROJETO, CONVENIO, AUTONOMO, TERCEIRIZADO, EXTERNO'}
                                    onChange={handleInputChange}
                                    placeholder="Ex: BOLSISTA, ESTAGIARIO, PROJETO, CONVENIO"
                                    className="w-full text-xs border-gray-300 rounded-lg focus:border-blue-500 focus:ring-blue-500 p-2 border bg-white"
                                />
                                <p className="text-[11px] text-gray-500 mt-1">
                                    Registros do RM contendo essas palavras no tipo de funcionário, cargo ou seção serão descartados.
                                </p>
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                                    Departamentos / Seções Permitidas (Opcional):
                                </label>
                                <input
                                    type="text"
                                    name="totvs_sync_allowed_departments"
                                    value={settings.totvs_sync_allowed_departments || ''}
                                    onChange={handleInputChange}
                                    placeholder="Deixe vazio para todos os setores ou liste: RH, TI, FINANCEIRO..."
                                    className="w-full text-xs border-gray-300 rounded-lg focus:border-blue-500 focus:ring-blue-500 p-2 border bg-white"
                                />
                                <p className="text-[11px] text-gray-500 mt-1">
                                    Se preenchido, apenas colaboradores lotados nestas seções serão importados.
                                </p>
                            </div>
                        </div>

                        {canManageTotvs && (
                            <div className="pt-3 border-t border-slate-200 flex justify-end">
                                <button
                                    type="button"
                                    onClick={() => handleDirectSave('Travas de Segurança')}
                                    disabled={isSavingDirectly}
                                    className="px-4 py-2 bg-[#003366] hover:bg-[#004488] text-white rounded-lg font-bold text-xs transition flex items-center gap-2 shadow-xs disabled:opacity-50"
                                >
                                    {isSavingDirectly ? <SpinnerIcon className="w-3.5 h-3.5" /> : <span>💾</span>}
                                    {isSavingDirectly ? 'Salvando...' : 'Salvar Regras & Travas de Sincronização'}
                                </button>
                            </div>
                        )}
                    </div>

                    {/* Card de Disparo da Sincronização */}
                    <div className="bg-gray-50 border p-5 rounded-xl space-y-4">
                        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                            <div>
                                <h4 className="font-bold text-gray-800 text-sm flex items-center gap-2">
                                    <span className="w-2 h-2 rounded-full bg-blue-600"></span>
                                    Importação e Sincronização de Funcionários (RM Labore)
                                </h4>
                                <p className="text-xs text-gray-600 mt-0.5">
                                    Consulta o DataServer <code className="bg-gray-200 px-1 py-0.5 rounded text-blue-900">FOPFUNCData</code> e aplica as travas de segurança ativas.
                                </p>
                            </div>

                            <button
                                type="button"
                                onClick={handleSyncNow}
                                disabled={isSyncing}
                                className="px-5 py-2.5 bg-[#003366] hover:bg-[#004488] text-white rounded-lg font-semibold text-sm transition flex items-center gap-2 shadow-sm disabled:opacity-50"
                            >
                                {isSyncing ? <SpinnerIcon className="w-4 h-4" /> : <BuildingOfficeIcon className="w-4 h-4" />}
                                Executar Sincronização Agora
                            </button>
                        </div>

                        {syncResult && (
                            <div className="p-4 bg-white border border-blue-200 text-blue-950 rounded-xl text-xs space-y-3 shadow-xs">
                                <div className="flex items-center gap-2">
                                    <ShieldCheckIcon className="w-5 h-5 text-emerald-600 shrink-0" />
                                    <div>
                                        <p className="font-bold text-sm text-gray-900">{syncResult.message}</p>
                                        {syncResult.scopeDescription && (
                                            <p className="text-gray-600 text-[11px] mt-0.5">{syncResult.scopeDescription}</p>
                                        )}
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-gray-100">
                                    <div className="p-2.5 bg-blue-50 rounded-lg border border-blue-100 text-center">
                                        <span className="text-[10px] uppercase font-bold text-blue-800 block">Atualizados</span>
                                        <span className="text-base font-extrabold text-blue-950">{syncResult.updatedCount ?? 0}</span>
                                    </div>
                                    <div className="p-2.5 bg-emerald-50 rounded-lg border border-emerald-100 text-center">
                                        <span className="text-[10px] uppercase font-bold text-emerald-800 block">Adicionados</span>
                                        <span className="text-base font-extrabold text-emerald-950">{syncResult.addedCount ?? 0}</span>
                                    </div>
                                    <div className="p-2.5 bg-amber-50 rounded-lg border border-amber-100 text-center">
                                        <span className="text-[10px] uppercase font-bold text-amber-800 block">🛡️ Bloqueados / Travados</span>
                                        <span className="text-base font-extrabold text-amber-950">{syncResult.ignoredCount ?? 0}</span>
                                    </div>
                                </div>

                                {syncResult.ignoredDetails && syncResult.ignoredDetails.length > 0 && (
                                    <div className="p-2.5 bg-amber-50/70 border border-amber-200/80 rounded-lg text-[11px] text-amber-950 space-y-1">
                                        <p className="font-bold">🛡️ Amostra de registros bloqueados pelas travas:</p>
                                        <ul className="list-disc pl-4 space-y-0.5 text-amber-900">
                                            {syncResult.ignoredDetails.map((detail, idx) => (
                                                <li key={idx}>{detail}</li>
                                            ))}
                                        </ul>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Card de Exportação para o RM Chronus */}
                    <div className="bg-gray-50 border p-5 rounded-xl space-y-4">
                        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                            <div>
                                <h4 className="font-bold text-gray-800 text-sm flex items-center gap-2">
                                    <span className="w-2 h-2 rounded-full bg-emerald-600"></span>
                                    Exportação de Escala e Abonos para o TOTVS RM Chronus (Ponto Eletrônico)
                                </h4>
                                <p className="text-xs text-gray-600 mt-0.5">
                                    Gere o arquivo de layout formatado para integração de espelho de ponto e contabilização de dias presenciais vs. trabalho remoto no RM Chronus.
                                </p>
                            </div>

                            <button
                                type="button"
                                onClick={handleExportLayout}
                                disabled={isExporting}
                                className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-semibold text-sm transition flex items-center gap-2 shadow-sm disabled:opacity-50 shrink-0"
                            >
                                {isExporting ? <SpinnerIcon className="w-4 h-4" /> : <ClipboardCopyIcon className="w-4 h-4" />}
                                Baixar Arquivo Layout RM Chronus (.txt)
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Sub-tab 3: Guide */}
            {activeSubTab === 'guide' && canManageTotvs && (
                <div className="bg-slate-900 text-slate-100 p-5 rounded-xl text-xs space-y-4 font-mono leading-relaxed overflow-x-auto">
                    <h4 className="text-sm font-bold text-blue-400 font-sans border-b border-slate-700 pb-2">
                        📘 Especificações de Integração TOTVS RM
                    </h4>

                    <div>
                        <p className="text-amber-300 font-bold mb-1">1. DataServers Utilizados:</p>
                        <ul className="list-disc pl-5 space-y-1 text-slate-300">
                            <li><code className="text-emerald-400">FOPFUNCData</code>: Consulta de Chapa, Nome, CPF, E-mail e Seção do colaborador.</li>
                            <li><code className="text-emerald-400">PSECAOData</code>: Mapeamento da estrutura organizacional e setores de lotação.</li>
                            <li><code className="text-emerald-400">PONTOCROData</code>: Integração de batidas e lançamentos no espelho de ponto RM Chronus.</li>
                        </ul>
                    </div>

                    <div>
                        <p className="text-amber-300 font-bold mb-1">2. Endpoint REST WebAPI:</p>
                        <p className="text-slate-300">
                            GET <code className="text-blue-300">http://{'{servidor}'}:{'{porta}'}/api/framework/v1/FOPFUNCData?codColigada=1</code>
                        </p>
                    </div>

                    <div>
                        <p className="text-amber-300 font-bold mb-1">3. Formato do Arquivo de Layout RM Chronus:</p>
                        <p className="text-slate-400">
                            COLIGADA;MATRICULA_CHAPA;NOME_COLABORADOR;SETOR;DATA_ESCALA;DIA_SEMANA;STATUS_ESCALA;ABONO_HORAS_REMOTO
                        </p>
                    </div>
                </div>
            )}
        </div>
    );
};

export default TotvsTab;
