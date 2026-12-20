import React, { useState } from 'react';
import { ShieldCheckIcon, SpinnerIcon, PhotoIcon } from '../Icons';
import { AppSettings } from '../../types';

interface SecurityTabProps {
  onChangePassword: (passwords: object) => Promise<boolean>;
  isLoading: string | null;
  isSuperAdmin?: boolean;
  settings?: AppSettings;
  handleInputChange?: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => void;
}

const SecurityTab: React.FC<SecurityTabProps> = ({ onChangePassword, isLoading, isSuperAdmin, settings, handleInputChange }) => {
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [error, setError] = useState('');

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');

        if (!currentPassword || !newPassword || !confirmPassword) {
            setError('Todos os campos são obrigatórios.');
            return;
        }
        if (newPassword !== confirmPassword) {
            setError('A nova senha e a confirmação não correspondem.');
            return;
        }
        if (newPassword.length < 6) {
            setError('A nova senha deve ter pelo menos 6 caracteres.');
            return;
        }

        const success = await onChangePassword({ currentPassword, newPassword, confirmPassword });
        if (success) {
            setCurrentPassword('');
            setNewPassword('');
            setConfirmPassword('');
        }
    };
    
    const baseInputClasses = "mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm bg-blue-100 text-gray-900";

    const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>, fieldName: 'login_logo_url' | 'login_background_url') => {
        const file = e.target.files?.[0];
        if (file) {
            // Check file size (limit to 5MB before compression)
            if (file.size > 5 * 1024 * 1024) {
                alert('A imagem é muito grande. O tamanho máximo é 5MB.');
                return;
            }

            const reader = new FileReader();
            reader.onloadend = () => {
                const img = new Image();
                img.onload = () => {
                    const canvas = document.createElement('canvas');
                    let width = img.width;
                    let height = img.height;

                    // Max dimensions
                    const MAX_WIDTH = fieldName === 'login_logo_url' ? 800 : 1920;
                    const MAX_HEIGHT = fieldName === 'login_logo_url' ? 800 : 1080;

                    if (width > height) {
                        if (width > MAX_WIDTH) {
                            height *= MAX_WIDTH / width;
                            width = MAX_WIDTH;
                        }
                    } else {
                        if (height > MAX_HEIGHT) {
                            width *= MAX_HEIGHT / height;
                            height = MAX_HEIGHT;
                        }
                    }

                    canvas.width = width;
                    canvas.height = height;
                    const ctx = canvas.getContext('2d');
                    ctx?.drawImage(img, 0, 0, width, height);

                    const mimeType = fieldName === 'login_logo_url' ? 'image/png' : 'image/jpeg';
                    const quality = fieldName === 'login_logo_url' ? undefined : 0.8;
                    const dataUrl = canvas.toDataURL(mimeType, quality);

                    if (handleInputChange) {
                        const event = {
                            target: {
                                name: fieldName,
                                value: dataUrl,
                                type: 'text'
                            }
                        } as React.ChangeEvent<HTMLInputElement>;
                        handleInputChange(event);
                    }
                };
                img.src = reader.result as string;
            };
            reader.readAsDataURL(file);
        }
    };

    return (
        <div className="space-y-6">
            <h3 className="text-lg font-semibold text-gray-800">Alterar Senha</h3>
            <form onSubmit={handleSubmit} className="p-4 border rounded-md space-y-4 max-w-lg">
                <div>
                    <label className="block text-sm font-medium text-gray-700">Senha Atual</label>
                    <input type="password" value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} className={baseInputClasses} required />
                </div>
                <div>
                    <label className="block text-sm font-medium text-gray-700">Nova Senha</label>
                    <input type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} className={baseInputClasses} required />
                </div>
                <div>
                    <label className="block text-sm font-medium text-gray-700">Confirmar Nova Senha</label>
                    <input type="password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} className={baseInputClasses} required />
                </div>
                {error && <p className="text-sm text-red-600">{error}</p>}
                <div className="flex justify-end">
                    <button type="submit" disabled={isLoading === 'password-change'} className="flex items-center justify-center gap-2 px-4 py-2 text-sm bg-[#003366] hover:bg-[#004488] text-white font-semibold rounded-md transition disabled:opacity-50">
                        {isLoading === 'password-change' ? <SpinnerIcon /> : <ShieldCheckIcon />}
                        {isLoading === 'password-change' ? 'Alterando...' : 'Alterar Senha'}
                    </button>
                </div>
            </form>

            {isSuperAdmin && settings && handleInputChange && (
                <div className="mt-10 space-y-6 border-t pt-8">
                    <div className="flex items-center gap-2 mb-4">
                        <PhotoIcon className="w-6 h-6 text-blue-600" />
                        <h3 className="text-lg font-semibold text-gray-800">Identidade e Aparência do Sistema</h3>
                    </div>
                    <div className="bg-gray-50 p-4 rounded-lg border border-gray-200 space-y-4 max-w-lg">
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                                Nome do Sistema (Título Principal)
                            </label>
                            <input
                                type="text"
                                name="system_name"
                                value={settings.system_name !== undefined ? (settings.system_name || '') : 'Sistema de Escala'}
                                onChange={handleInputChange}
                                placeholder="Ex: Sistema de Escala Empresa"
                                className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm font-semibold"
                            />
                            <p className="mt-1 text-xs text-gray-500">
                                Nome exibido no topo da barra de navegação, na tela de login e nos relatórios. (Padrão: <em>Sistema de Escala</em>)
                            </p>
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                                Nome da Instituição / Empresa (Subtítulo)
                            </label>
                            <input
                                type="text"
                                name="institution_name"
                                value={settings.institution_name !== undefined ? (settings.institution_name || '') : 'Empresa Modelo'}
                                onChange={handleInputChange}
                                placeholder="Ex: Nome da sua Empresa ou Organização"
                                className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
                            />
                            <p className="mt-1 text-xs text-gray-500">
                                Nome da organização/empresa exibido no rodapé, login e relatórios emitidos.
                            </p>
                        </div>

                        <div className="border-t pt-4">
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                                URL ou Arquivo do Logo
                            </label>
                            <div className="flex gap-2 items-center">
                                <input
                                    type="text"
                                    name="login_logo_url"
                                    value={settings.login_logo_url || ''}
                                    onChange={handleInputChange}
                                    placeholder="Ex: https://exemplo.com/logo.png"
                                    className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
                                />
                                <label className="cursor-pointer bg-gray-200 hover:bg-gray-300 text-gray-800 px-3 py-2 rounded-md text-sm whitespace-nowrap">
                                    Upload
                                    <input type="file" accept="image/*" className="hidden" onChange={(e) => handleImageUpload(e, 'login_logo_url')} />
                                </label>
                            </div>
                            <p className="mt-1 text-xs text-gray-500">
                                Deixe em branco para usar o ícone padrão do sistema.
                            </p>
                            
                            <div className="mt-4">
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Tamanho do Logo (Largura em pixels)
                                </label>
                                <div className="flex items-center gap-4">
                                    <input
                                        type="range"
                                        name="login_logo_size"
                                        min="20"
                                        max="600"
                                        step="10"
                                        value={settings.login_logo_size || 192}
                                        onChange={handleInputChange}
                                        className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
                                    />
                                    <span className="text-sm font-medium text-gray-700 w-12 text-right">
                                        {settings.login_logo_size || 192}px
                                    </span>
                                </div>
                            </div>

                            <div className="mt-4 p-4 bg-gray-100 rounded border flex justify-center items-center overflow-hidden">
                                {settings.login_logo_url ? (
                                    <img 
                                        src={settings.login_logo_url} 
                                        alt="Logo Preview" 
                                        className="object-contain"
                                        style={{ width: settings.login_logo_size ? `${settings.login_logo_size}px` : '192px' }}
                                    />
                                ) : (
                                    <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-blue-700 to-cyan-500 flex items-center justify-center shadow-md shadow-blue-500/20" title="Ícone padrão do sistema">
                                        <svg className="w-9 h-9 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                            <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                                            <line x1="16" y1="2" x2="16" y2="6"></line>
                                            <line x1="8" y1="2" x2="8" y2="6"></line>
                                            <line x1="3" y1="10" x2="21" y2="10"></line>
                                            <path d="M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01"></path>
                                        </svg>
                                    </div>
                                )}
                            </div>
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                                URL ou Arquivo da Imagem de Fundo
                            </label>
                            <div className="flex gap-2 items-center">
                                <input
                                    type="text"
                                    name="login_background_url"
                                    value={settings.login_background_url || ''}
                                    onChange={handleInputChange}
                                    placeholder="Ex: https://exemplo.com/fundo.jpg"
                                    className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
                                />
                                <label className="cursor-pointer bg-gray-200 hover:bg-gray-300 text-gray-800 px-3 py-2 rounded-md text-sm whitespace-nowrap">
                                    Upload
                                    <input type="file" accept="image/*" className="hidden" onChange={(e) => handleImageUpload(e, 'login_background_url')} />
                                </label>
                            </div>
                            <p className="mt-1 text-xs text-gray-500">
                                Deixe em branco para usar o fundo padrão (navio).
                            </p>
                            {settings.login_background_url && (
                                <div className="mt-2">
                                    <img src={settings.login_background_url} alt="Background Preview" className="h-20 object-cover border rounded" />
                                </div>
                            )}
                        </div>

                        <div className="border-t pt-4">
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                                Endereço da Intranet Institucional (URL)
                            </label>
                            <div className="flex gap-2 items-center">
                                <input
                                    type="text"
                                    name="intranet_url"
                                    value={settings.intranet_url !== undefined ? (settings.intranet_url || '') : 'https://intranet.empresa.exemplo.br'}
                                    onChange={handleInputChange}
                                    placeholder="https://intranet.empresa.exemplo.br"
                                    className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm font-mono text-xs"
                                />
                                {Boolean(settings.intranet_url || 'https://intranet.empresa.exemplo.br') && (
                                    <a
                                        href={settings.intranet_url || 'https://intranet.empresa.exemplo.br'}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 px-3 py-2 rounded-md text-xs font-semibold whitespace-nowrap transition"
                                        title="Abrir e testar endereço em nova aba"
                                    >
                                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                                        </svg>
                                        Testar Link
                                    </a>
                                )}
                            </div>
                            <p className="mt-1 text-xs text-gray-500">
                                Endereço web do botão "Acessar Intranet Corporativa" exibido na tela de login e consulta pública.
                            </p>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default SecurityTab;
