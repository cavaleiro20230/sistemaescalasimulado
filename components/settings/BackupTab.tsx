import React, { useState, useRef } from 'react';
import { AppSettings, ServerBackupFile } from '../../types';
import { SpinnerIcon, ArchiveBoxIcon, UploadIcon, DownloadIcon, CloseIcon, MailIcon } from '../Icons';

interface BackupTabProps {
    settings: AppSettings;
    handleInputChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => void;
    canManageBackups: boolean;
    isBackingUp: boolean;
    onCreateBackup: () => void;
    canRestoreBackups: boolean;
    isRestoring: boolean;
    onRestoreBackup: (file: File) => void;
    serverBackups: ServerBackupFile[];
    onFetchServerBackups: () => void;
    onDownloadServerBackup: (filename: string) => void;
    onDeleteServerBackup: (filename: string) => void;
    onRestoreServerBackup: (filename: string) => void;
    isLoading: string | null;
    onRunServerBackup?: () => void;
    apiFetch: (endpoint: string, options?: RequestInit) => Promise<any>;
    showNotification: (message: string, type?: 'success' | 'error') => void;
}

const BackupTab: React.FC<BackupTabProps> = ({ settings, handleInputChange, canManageBackups, isBackingUp, onCreateBackup, canRestoreBackups, isRestoring, onRestoreBackup, serverBackups, onFetchServerBackups, onDownloadServerBackup, onDeleteServerBackup, onRestoreServerBackup, isLoading, onRunServerBackup, apiFetch, showNotification }) => {
    const restoreFileInputRef = useRef<HTMLInputElement>(null);
    const [dragActive, setDragActive] = useState(false);
    const baseInputClasses = "mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm bg-blue-100 text-gray-900 disabled:bg-gray-200 disabled:cursor-not-allowed";

    const handleFileChange = (file: File | null) => {
        if (file) {
            const allowedZipTypes = ['application/zip', 'application/x-zip-compressed'];
            const isZipFile = allowedZipTypes.includes(file.type) || file.name.toLowerCase().endsWith('.zip');
            
            if (!isZipFile) {
                alert('Por favor, envie apenas arquivos .zip');
                return;
            }
            
            const confirmation = window.confirm(
                'ATENÇÃO: A restauração de um backup substituirá TODOS os dados atuais do sistema.\n\nEsta ação é irreversível. Deseja continuar?'
            );
            if (confirmation) {
                onRestoreBackup(file);
            }
        }
    };
    
    const handleDrag = (e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        if (isRestoring || isBackingUp) return;
        if (e.type === 'dragenter' || e.type === 'dragover') {
            setDragActive(true);
        } else if (e.type === 'dragleave') {
            setDragActive(false);
        }
    };

    const handleDrop = (e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        if (isRestoring || isBackingUp) return;
        setDragActive(false);
        if (e.dataTransfer.files && e.dataTransfer.files[0]) {
            handleFileChange(e.dataTransfer.files[0]);
        }
    };
    
    const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            handleFileChange(e.target.files[0]);
        }
        if (e.target) { e.target.value = ''; }
    };

    return (
        <div className="space-y-6">
            <div>
                <h3 className="text-lg font-semibold text-gray-800">Backup e Restauração</h3>
                <p className="text-sm text-gray-500 mb-4">Gerencie backups manuais, automáticos e restaure o sistema a partir de um arquivo.</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {canManageBackups && (
                        <div className="p-4 border rounded-md bg-gray-50 flex flex-col justify-between">
                            <div>
                                <h4 className="font-medium text-gray-800">Backup Local (Download)</h4>
                                <p className="text-sm text-gray-600 mt-1">Cria um arquivo .zip e inicia o download no seu navegador.</p>
                            </div>
                            <button onClick={onCreateBackup} disabled={isBackingUp || isRestoring} className="mt-4 flex items-center justify-center gap-2 px-4 py-2 text-sm bg-[#003366] hover:bg-[#004488] text-white font-semibold rounded-md transition disabled:opacity-50">
                                {isBackingUp ? <SpinnerIcon /> : <ArchiveBoxIcon />}
                                {isBackingUp ? 'Gerando...' : 'Gerar e Baixar Backup'}
                            </button>
                        </div>
                    )}
                    {canRestoreBackups && (
                        <div className="p-4 border border-red-200 rounded-md bg-red-50 flex flex-col justify-between">
                             <h4 className="font-medium text-red-800">Restaurar de Arquivo</h4>
                             <p className="text-sm text-red-700 mt-1"><strong>Atenção:</strong> Substituirá TODOS os dados atuais.</p>
                             <input type="file" ref={restoreFileInputRef} onChange={handleFileInput} accept=".zip" className="hidden" />
                             <div 
                                onDragEnter={handleDrag} onDragLeave={handleDrag} onDragOver={handleDrag} onDrop={handleDrop}
                                onClick={() => restoreFileInputRef.current?.click()}
                                className={`mt-4 border-2 border-dashed rounded-lg p-6 text-center transition-colors cursor-pointer ${isRestoring ? 'cursor-wait bg-red-100' : (dragActive ? 'border-red-500 bg-red-100' : 'border-red-300 bg-red-50 hover:bg-red-100')}`}
                             >
                                {isRestoring ? (
                                    <>
                                        <SpinnerIcon className="w-8 h-8 mx-auto text-red-600"/>
                                        <p className="mt-2 text-sm font-semibold text-red-700">Restaurando...</p>
                                    </>
                                ) : (
                                    <>
                                        <UploadIcon className="w-8 h-8 mx-auto text-red-400"/>
                                        <p className="mt-2 text-sm font-semibold text-red-700">Upload de .zip</p>
                                    </>
                                )}
                            </div>
                        </div>
                    )}
                </div>
            </div>
            {canManageBackups && (
                 <div>
                    <h3 className="text-lg font-semibold text-gray-800">Agendamento e Backups no Servidor</h3>
                    <p className="text-sm text-gray-500 mb-4">Arquivos salvos automaticamente no servidor de acordo com o cronograma.</p>
                    <div className="p-4 border rounded-md space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                            <div className="space-y-4">
                                <div>
                                    <label className="block text-sm font-medium text-gray-700">Modo de Backup</label>
                                    <div className="mt-2 flex gap-4">
                                        <label className="flex items-center"><input type="radio" name="backup_mode" value="manual" checked={settings.backup_mode === 'manual'} onChange={handleInputChange} className="h-4 w-4" /> <span className="ml-2">Manual</span></label>
                                        <label className="flex items-center"><input type="radio" name="backup_mode" value="automatic" checked={settings.backup_mode === 'automatic'} onChange={handleInputChange} className="h-4 w-4" /> <span className="ml-2">Automático</span></label>
                                    </div>
                                </div>
                                <div className={`space-y-4 transition-opacity duration-300 ${settings.backup_mode === 'automatic' ? 'opacity-100' : 'opacity-50'}`}>
                                    <div className="grid grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-sm font-medium text-gray-700">Frequência</label>
                                            <select name="backup_frequency" value={settings.backup_frequency || 'daily'} onChange={handleInputChange} className={baseInputClasses} disabled={settings.backup_mode !== 'automatic'}>
                                                <option value="daily">Diário</option>
                                                <option value="weekly">Semanal</option>
                                            </select>
                                        </div>
                                        <div>
                                            <label className="block text-sm font-medium text-gray-700">Horário</label>
                                            <input type="time" name="backup_time" value={settings.backup_time || '02:00'} onChange={handleInputChange} className={baseInputClasses} disabled={settings.backup_mode !== 'automatic'} />
                                        </div>
                                    </div>
                                    {settings.backup_frequency === 'weekly' && (
                                        <div>
                                            <label className="block text-sm font-medium text-gray-700">Dia da Semana</label>
                                            <select name="backup_day_of_week" value={settings.backup_day_of_week || 6} onChange={handleInputChange} className={baseInputClasses} disabled={settings.backup_mode !== 'automatic'}>
                                                <option value={0}>Domingo</option><option value={1}>Segunda</option><option value={2}>Terça</option><option value={3}>Quarta</option><option value={4}>Quinta</option><option value={5}>Sexta</option><option value={6}>Sábado</option>
                                            </select>
                                        </div>
                                    )}
                                </div>
                                <button onClick={onRunServerBackup} disabled={isLoading === 'backup-server-run'} className="w-full px-4 py-2 text-xs bg-gray-600 hover:bg-gray-700 text-white rounded-md transition flex items-center justify-center gap-2">
                                    {isLoading === 'backup-server-run' ? <SpinnerIcon /> : <ArchiveBoxIcon className="w-4 h-4" />}
                                    Criar Backup no Servidor Agora
                                </button>
                            </div>
                            <div className="space-y-4">
                                <div className="p-4 border border-blue-100 bg-blue-50 rounded-md">
                                    <h4 className="font-medium text-blue-800 flex items-center gap-2">
                                        <MailIcon className="w-4 h-4" />
                                        Relatórios Automáticos por E-mail
                                    </h4>
                                    <p className="text-xs text-blue-600 mt-1 mb-3">Envia um resumo semanal das escalas para o administrador.</p>
                                    
                                    <div className="space-y-3">
                                        <div>
                                            <label className="block text-xs font-medium text-gray-700">Fuso Horário do Sistema</label>
                                            <select 
                                                name="timezone" 
                                                value={settings.timezone || 'America/Sao_Paulo'} 
                                                onChange={handleInputChange} 
                                                className={`${baseInputClasses} mt-1`}
                                            >
                                                <option value="America/Sao_Paulo">Brasília (GMT-3)</option>
                                                <option value="America/Manaus">Manaus (GMT-4)</option>
                                                <option value="America/Belem">Belém (GMT-3)</option>
                                                <option value="America/Fortaleza">Fortaleza (GMT-3)</option>
                                                <option value="America/Recife">Recife (GMT-3)</option>
                                                <option value="America/Cuiaba">Cuiabá (GMT-4)</option>
                                                <option value="America/Campo_Grande">Campo Grande (GMT-4)</option>
                                                <option value="America/Porto_Velho">Porto Velho (GMT-4)</option>
                                                <option value="America/Rio_Branco">Rio Branco (GMT-5)</option>
                                                <option value="UTC">UTC (Tempo Universal)</option>
                                            </select>
                                            <p className="text-[10px] text-blue-500 mt-1">Define o horário base para todos os agendamentos automáticos.</p>
                                        </div>

                                        <label className="flex items-center cursor-pointer">
                                            <input 
                                                type="checkbox" 
                                                name="email_report_enabled" 
                                                checked={settings.email_report_enabled} 
                                                onChange={handleInputChange} 
                                                className="h-4 w-4 text-blue-600 rounded border-gray-300 focus:ring-blue-500" 
                                            />
                                            <span className="ml-2 text-sm font-medium text-gray-700">Ativar envio semanal (Super Admin)</span>
                                        </label>
                                        
                                        <div className={`transition-opacity duration-300 ${settings.email_report_enabled ? 'opacity-100' : 'opacity-50'}`}>
                                            <label className="block text-xs font-medium text-gray-700">Horário de Envio</label>
                                            <input 
                                                type="time" 
                                                name="email_report_time" 
                                                value={settings.email_report_time || '08:00'} 
                                                onChange={handleInputChange} 
                                                className={`${baseInputClasses} mt-1`} 
                                                disabled={!settings.email_report_enabled} 
                                            />
                                        </div>

                                        <div className="pt-2 border-t border-blue-100">
                                            <label className="flex items-center cursor-pointer">
                                                <input 
                                                    type="checkbox" 
                                                    name="hr_monthly_report_enabled" 
                                                    checked={settings.hr_monthly_report_enabled} 
                                                    onChange={handleInputChange} 
                                                    className="h-4 w-4 text-blue-600 rounded border-gray-300 focus:ring-blue-500" 
                                                />
                                                <span className="ml-2 text-sm font-medium text-gray-700">Ativar envio mensal (RH)</span>
                                            </label>
                                            
                                            <div className={`mt-2 space-y-3 transition-opacity duration-300 ${settings.hr_monthly_report_enabled ? 'opacity-100' : 'opacity-50'}`}>
                                                <div className="grid grid-cols-2 gap-2">
                                                    <div>
                                                        <label className="block text-xs font-medium text-gray-700">Dia do Envio</label>
                                                        <input 
                                                            type="number" 
                                                            name="hr_monthly_report_day" 
                                                            min="1" 
                                                            max="31"
                                                            value={settings.hr_monthly_report_day || 1} 
                                                            onChange={handleInputChange} 
                                                            className={`${baseInputClasses} mt-1`} 
                                                            disabled={!settings.hr_monthly_report_enabled} 
                                                        />
                                                    </div>
                                                    <div>
                                                        <label className="block text-xs font-medium text-gray-700">Horário</label>
                                                        <input 
                                                            type="time" 
                                                            name="hr_monthly_report_time" 
                                                            value={settings.hr_monthly_report_time || '09:00'} 
                                                            onChange={handleInputChange} 
                                                            className={`${baseInputClasses} mt-1`} 
                                                            disabled={!settings.hr_monthly_report_enabled} 
                                                        />
                                                    </div>
                                                </div>
                                                
                                                <div className="p-2 bg-white/50 rounded border border-blue-100">
                                                    <p className="text-[10px] font-bold text-blue-800 uppercase mb-2">Período do Relatório (Fechamento)</p>
                                                    
                                                    <div className="flex gap-4 mb-3">
                                                        <label className="flex items-center text-[10px] text-gray-700">
                                                            <input 
                                                                type="radio" 
                                                                name="hr_report_period_type" 
                                                                value="same_month" 
                                                                checked={settings.hr_report_period_type === 'same_month'} 
                                                                onChange={handleInputChange} 
                                                                className="h-3 w-3 mr-1" 
                                                                disabled={!settings.hr_monthly_report_enabled} 
                                                            /> 
                                                            Mês Completo (1 a 30/31)
                                                        </label>
                                                        <label className="flex items-center text-[10px] text-gray-700">
                                                            <input 
                                                                type="radio" 
                                                                name="hr_report_period_type" 
                                                                value="custom_days" 
                                                                checked={settings.hr_report_period_type === 'custom_days' || !settings.hr_report_period_type} 
                                                                onChange={handleInputChange} 
                                                                className="h-3 w-3 mr-1" 
                                                                disabled={!settings.hr_monthly_report_enabled} 
                                                            /> 
                                                            Dias Específicos
                                                        </label>
                                                    </div>

                                                    <div className={`grid grid-cols-2 gap-2 transition-opacity duration-300 ${settings.hr_report_period_type === 'same_month' ? 'opacity-50 pointer-events-none' : 'opacity-100'}`}>
                                                        <div>
                                                            <label className="block text-[10px] font-medium text-gray-600">Dia Início</label>
                                                            <input 
                                                                type="number" 
                                                                name="hr_report_period_start_day" 
                                                                min="1" 
                                                                max="31"
                                                                value={settings.hr_report_period_start_day || 21} 
                                                                onChange={handleInputChange} 
                                                                className={`${baseInputClasses} mt-0.5 py-1 text-xs`} 
                                                                disabled={!settings.hr_monthly_report_enabled || settings.hr_report_period_type === 'same_month'} 
                                                            />
                                                        </div>
                                                        <div>
                                                            <label className="block text-[10px] font-medium text-gray-600">Dia Fim</label>
                                                            <input 
                                                                type="number" 
                                                                name="hr_report_period_end_day" 
                                                                min="1" 
                                                                max="31"
                                                                value={settings.hr_report_period_end_day || 20} 
                                                                onChange={handleInputChange} 
                                                                className={`${baseInputClasses} mt-0.5 py-1 text-xs`} 
                                                                disabled={!settings.hr_monthly_report_enabled || settings.hr_report_period_type === 'same_month'} 
                                                            />
                                                        </div>
                                                    </div>
                                                    {(!settings.hr_report_period_type || settings.hr_report_period_type === 'custom_days') && (
                                                        <p className="text-[9px] text-blue-500 mt-1 italic">Ex: De 21 do mês anterior até 20 do mês atual.</p>
                                                    )}
                                                    {settings.hr_report_period_type === 'same_month' && (
                                                        <p className="text-[9px] text-blue-500 mt-1 italic">O relatório incluirá do 1º ao último dia do mês de referência.</p>
                                                    )}
                                                    
                                                    <button 
                                                        onClick={async () => {
                                                            if (!window.confirm('ATENÇÃO: Certifique-se de ter clicado em "Salvar Alterações" no final da página antes de testar.\n\nDeseja enviar o relatório mensal para o RH agora?')) return;
                                                            try {
                                                                const response = await apiFetch('/backup/run-hr-monthly', { method: 'POST' });
                                                                if (response.success) {
                                                                    showNotification('Relatório mensal enviado com sucesso!', 'success');
                                                                } else {
                                                                    showNotification('Erro ao enviar relatório: ' + (response.message || 'Erro desconhecido'), 'error');
                                                                }
                                                            } catch (err: any) {
                                                                showNotification('Erro na requisição: ' + err.message, 'error');
                                                            }
                                                        }}
                                                        className="mt-3 w-full px-3 py-2 text-[10px] bg-blue-600 hover:bg-blue-700 text-white rounded transition flex items-center justify-center gap-2"
                                                        disabled={!settings.hr_monthly_report_enabled}
                                                    >
                                                        <MailIcon className="w-3 h-3" />
                                                        Enviar Relatório Mensal Agora
                                                    </button>
                                                    <p className="text-[9px] text-center text-gray-500 mt-1">Salve as alterações antes de testar o envio.</p>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                                <div className="space-y-2">
                                <div className="flex justify-between items-center"><h4 className="font-medium text-gray-700">Arquivos no Servidor</h4><button onClick={onFetchServerBackups} className="text-xs font-semibold text-blue-600 hover:underline">Atualizar Lista</button></div>
                                <div className="border rounded-md max-h-64 overflow-y-auto bg-white">
                                    {isLoading === 'fetch-backups' ? <div className="p-4 text-center"><SpinnerIcon /></div> : (
                                    <ul className="divide-y divide-gray-200">
                                        {serverBackups.length > 0 ? serverBackups.map(backup => (
                                            <li key={backup.filename} className="p-3 flex justify-between items-center text-sm">
                                                <div className="truncate pr-2"><p className="font-medium text-gray-800 truncate">{backup.filename}</p><p className="text-xs text-gray-500">{new Date(backup.createdAt).toLocaleString('pt-BR')} - {backup.size}</p></div>
                                                <div className="flex items-center gap-2 flex-shrink-0">
                                                    {canRestoreBackups && (
                                                        <button onClick={() => onRestoreServerBackup(backup.filename)} title="Restaurar este backup" className="text-xs font-bold text-red-600 hover:underline">Restaurar</button>
                                                    )}
                                                    <button onClick={() => onDownloadServerBackup(backup.filename)} title="Baixar"><DownloadIcon className="w-5 h-5 text-blue-600 hover:text-blue-800" /></button>
                                                    <button onClick={() => onDeleteServerBackup(backup.filename)} title="Excluir"><CloseIcon className="w-5 h-5 text-red-500 hover:text-red-700" /></button>
                                                </div>
                                            </li>
                                        )) : <li className="p-4 text-center text-gray-500">Nenhum backup encontrado.</li>}
                                    </ul>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                 </div>
            </div>
            )}
        </div>
    );
};

export default BackupTab;