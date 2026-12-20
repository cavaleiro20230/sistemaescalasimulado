import React, { useState, useEffect } from 'react';
import { EyeIcon, EyeOffIcon, ShieldCheckIcon } from './Icons';
import { AppSettings } from '../types';
import { downloadPresentation, PresentationFormat } from '../utils/downloadPresentation';

const API_BASE_URL = '/api';

interface LoginProps {
  onLoginSuccess: () => void;
  onPublicAccess: () => void;
}

type ViewState = 'login' | 'forgot' | 'force-change';

const Login: React.FC<LoginProps> = ({ onLoginSuccess, onPublicAccess }) => {
  const [view, setView] = useState<ViewState>('login');
  const [username, setUsername] = useState('admin.user');
  const [password, setPassword] = useState('password');
  const [forgotEmail, setForgotEmail] = useState('');
  const [settings, setSettings] = useState<AppSettings | null>(null);
  
  // For force change
  const [tempToken, setTempToken] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [downloadingFormat, setDownloadingFormat] = useState<PresentationFormat | null>(null);

  const handleDownloadPresentation = async (format: PresentationFormat) => {
    if (downloadingFormat) return;
    setError('');
    setDownloadingFormat(format);
    try {
      await downloadPresentation(format);
    } catch (err: any) {
      setError(err?.message || 'Erro ao baixar a apresentação.');
    } finally {
      setDownloadingFormat(null);
    }
  };

  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/settings/public?t=${new Date().getTime()}`, {
            headers: {
                'Cache-Control': 'no-cache',
                'Pragma': 'no-cache'
            }
        });
        if (response.ok) {
          const data = await response.json();
          setSettings(data);
        }
      } catch (error) {
        console.error("Failed to fetch settings for login screen:", error);
      }
    };
    fetchSettings();
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      const response = await fetch(`${API_BASE_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });

      if (!response.ok) {
        const contentType = response.headers.get("content-type");
        if (contentType && contentType.indexOf("application/json") !== -1) {
            const errorData = await response.json();
            throw new Error(errorData.message || 'Ocorreu um erro no servidor.');
        } else {
             const errorText = await response.text();
             console.error(`Server returned non-JSON error (Status ${response.status}):`, errorText.substring(0, 500));
             
             if (response.status === 404) {
                 throw new Error('Erro 404: A rota da API não foi encontrada. Verifique se o servidor backend está rodando corretamente.');
             } else if (response.status === 502 || response.status === 504) {
                 throw new Error(`Erro ${response.status}: O servidor (Nginx/Proxy) não conseguiu se comunicar com o backend.`);
             }
             
             throw new Error(`Erro inesperado (${response.status}). Verifique o console do navegador e do backend para detalhes.`);
        }
      }

      const data = await response.json();
      
      // Check if forced password change is required
      if (data.user.mustChangePassword) {
          setTempToken(data.token);
          setView('force-change');
          setIsLoading(false);
          return;
      }
      
      localStorage.setItem('authToken', data.token);
      onLoginSuccess();

    } catch (err: any) {
      setError(err.message);
    } finally {
      if (view !== 'force-change') {
          setIsLoading(false);
      }
    }
  };

  const handleForceChangePassword = async (e: React.FormEvent) => {
      e.preventDefault();
      setError('');
      
      if (!newPassword || !confirmPassword) {
          setError('Preencha todos os campos.');
          return;
      }
      if (newPassword !== confirmPassword) {
          setError('A nova senha e a confirmação não coincidem.');
          return;
      }
      if (newPassword.length < 6) {
          setError('A senha deve ter pelo menos 6 caracteres.');
          return;
      }

      setIsLoading(true);

      try {
          const response = await fetch(`${API_BASE_URL}/auth/change-password`, {
              method: 'POST',
              headers: { 
                  'Content-Type': 'application/json',
                  'Authorization': `Bearer ${tempToken}` 
              },
              body: JSON.stringify({ 
                  currentPassword: password,
                  newPassword, 
                  confirmPassword 
              }),
          });

          if (!response.ok) {
              const data = await response.json();
              throw new Error(data.message || 'Erro ao alterar senha.');
          }

          localStorage.setItem('authToken', tempToken!);
          onLoginSuccess();

      } catch (err: any) {
          setError(err.message);
          setIsLoading(false);
      }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMessage('');
    setIsLoading(true);

    try {
        const response = await fetch(`${API_BASE_URL}/auth/forgot-password`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: forgotEmail }),
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message || 'Erro ao solicitar recuperação.');
        }

        setSuccessMessage(data.message);
        setForgotEmail('');
    } catch (err: any) {
        setError(err.message);
    } finally {
        setIsLoading(false);
    }
  };

  const inputClasses = "w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all font-medium";

  return (
    <div className="min-h-screen flex flex-col justify-center items-center p-4 relative overflow-hidden bg-slate-950">
      {/* Background with blur and overlay */}
      <div
        className="absolute inset-0 z-0 bg-cover bg-center scale-105 filter blur-xs brightness-40"
        style={{
          backgroundImage: `url('${settings?.login_background_url || 'https://images.unsplash.com/photo-1497215728101-856f4ea42174?q=80&w=2070&auto=format&fit=crop'}')`,
        }}
      />
      <div className="absolute inset-0 z-10 bg-gradient-to-t from-slate-950 via-slate-900/60 to-slate-950/80" />

      {/* Main card */}
      <div className="relative z-20 max-w-md w-full mx-auto bg-white/95 backdrop-blur-xl shadow-elevated rounded-3xl p-8 border border-white/40 transition-all duration-300 animate-scale-in">
        <div className="flex flex-col items-center mb-6">
          <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100 mb-4 shadow-2xs flex items-center justify-center">
            {settings?.login_logo_url ? (
              <img 
                src={settings.login_logo_url} 
                alt={settings?.institution_name || 'Empresa Modelo'} 
                className="object-contain max-w-full max-h-48"
                style={{ width: settings?.login_logo_size ? `${settings.login_logo_size}px` : '160px' }}
              />
            ) : (
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-blue-700 to-cyan-500 flex items-center justify-center shadow-md shadow-blue-500/20">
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
          <h1 className="text-xl font-extrabold text-slate-900 tracking-tight text-center">
              {view === 'login' ? (settings?.system_name || 'Acesso ao Sistema') : view === 'forgot' ? 'Recuperação de Senha' : 'Troca de Senha'}
          </h1>
          <p className="text-xs text-slate-500 text-center mt-1">
              {view === 'login' ? (settings?.institution_name ? `Gestão e Controle — ${settings.institution_name}` : 'Gestão e Controle de Escalas Semanais') : view === 'forgot' ? 'Informe seu e-mail institucional para redefinir' : 'Por segurança, defina uma nova senha pessoal.'}
          </p>
        </div>
        
        {view === 'login' && (
            <div className="space-y-5">
                <form onSubmit={handleLogin} className="space-y-4 animate-fade-in">
                <div>
                    <label htmlFor="username" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Usuário
                    </label>
                    <input
                        id="username"
                        name="username"
                        type="text"
                        autoComplete="username"
                        required
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        className={inputClasses}
                        placeholder="nome.sobrenome"
                    />
                </div>

                <div>
                    <div className="flex justify-between items-center mb-1.5">
                      <label htmlFor="password" className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                      Senha
                      </label>
                      <button 
                          type="button" 
                          onClick={() => { setView('forgot'); setError(''); setSuccessMessage(''); }} 
                          className="text-[11px] font-semibold text-blue-600 hover:text-blue-700 hover:underline"
                      >
                          Esqueceu a senha?
                      </button>
                    </div>
                    <div className="relative">
                      <input
                          id="password"
                          name="password"
                          type={isPasswordVisible ? 'text' : 'password'}
                          autoComplete="current-password"
                          required
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          className={`${inputClasses} pr-10`}
                          placeholder="••••••••"
                      />
                      <button
                          type="button"
                          className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600"
                          onClick={() => setIsPasswordVisible(prev => !prev)}
                          aria-label={isPasswordVisible ? "Ocultar senha" : "Mostrar senha"}
                      >
                          {isPasswordVisible ? <EyeOffIcon className="h-4 w-4" /> : <EyeIcon className="h-4 w-4" />}
                      </button>
                    </div>
                </div>

                {error && <div className="text-xs text-rose-600 font-medium text-center bg-rose-50 p-2.5 rounded-xl border border-rose-200">{error}</div>}

                <div>
                    <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full flex justify-center py-2.5 px-4 rounded-xl shadow-md text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500/50 disabled:opacity-50 transition duration-150"
                    >
                    {isLoading ? 'Autenticando...' : 'Entrar no Sistema'}
                    </button>
                </div>

                {(settings as any)?.simulationMode && (
                  <div className="pt-2 border-t border-slate-100">
                    <p className="text-[11px] font-bold text-amber-700 uppercase tracking-wider mb-1.5 text-center">
                      Modo Simulação — Contas de Teste
                    </p>
                    <div className="grid grid-cols-2 gap-1.5">
                      {[
                        { u: 'super.admin', label: 'Super Admin' },
                        { u: 'admin.user', label: 'Administrador' },
                        { u: 'gestor.ti', label: 'Gestor TI' },
                        { u: 'gestor.rh', label: 'Gestor RH' },
                        { u: 'consulta.dir', label: 'Somente Leitura' },
                      ].map((acc) => (
                        <button
                          key={acc.u}
                          type="button"
                          onClick={() => { setUsername(acc.u); setPassword('password'); setError(''); }}
                          className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold border transition ${
                            username === acc.u
                              ? 'bg-amber-50 border-amber-400 text-amber-900'
                              : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          {acc.label}
                        </button>
                      ))}
                    </div>
                    <p className="text-[10px] text-slate-400 text-center mt-1.5">
                      Qualquer senha funciona. Os dados são temporários em memória.
                    </p>
                  </div>
                )}
                </form>

                <div className="relative my-4">
                    <div className="absolute inset-0 flex items-center" aria-hidden="true">
                        <div className="w-full border-t border-slate-200"></div>
                    </div>
                    <div className="relative flex justify-center text-xs">
                        <span className="px-3 bg-white text-slate-400 uppercase tracking-widest font-semibold text-[10px]">ou</span>
                    </div>
                </div>

                <div className="text-center space-y-2">
                    <button 
                        type="button"
                        onClick={() => onPublicAccess()}
                        className="w-full py-2.5 px-4 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 transition duration-150"
                    >
                        Visualizar Escalas Públicas
                    </button>
                    
                    <a 
                        href={settings?.intranet_url || "https://intranet.empresa.exemplo.br"} 
                        target="_blank" 
                        rel="noopener noreferrer"
                        className="w-full inline-flex items-center justify-center gap-2 py-2 px-4 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200/80 text-xs font-bold text-slate-700 hover:text-blue-700 transition duration-150"
                    >
                        <svg className="w-3.5 h-3.5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                        </svg>
                        Acessar Intranet Corporativa
                    </a>

                    <div className="grid grid-cols-2 gap-2">
                        <button
                            type="button"
                            onClick={() => handleDownloadPresentation('pptx')}
                            disabled={downloadingFormat !== null}
                            className="inline-flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl bg-blue-50 hover:bg-blue-100 disabled:opacity-60 border border-blue-200/80 text-[11px] font-bold text-blue-800 transition duration-150 cursor-pointer"
                        >
                            <svg className="w-3.5 h-3.5 text-blue-700 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                            </svg>
                            {downloadingFormat === 'pptx' ? 'Baixando...' : 'Slides (.pptx)'}
                        </button>
                        <button
                            type="button"
                            onClick={() => handleDownloadPresentation('pdf')}
                            disabled={downloadingFormat !== null}
                            className="inline-flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 disabled:opacity-60 border border-rose-200/80 text-[11px] font-bold text-rose-800 transition duration-150 cursor-pointer"
                        >
                            <svg className="w-3.5 h-3.5 text-rose-700 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                            </svg>
                            {downloadingFormat === 'pdf' ? 'Baixando...' : 'Slides (.pdf)'}
                        </button>
                    </div>
                    
                    <p className="text-[11px] text-slate-400">Acesso de consulta e serviços institucionais</p>
                </div>
            </div>
        )}

        {view === 'forgot' && (
            <form onSubmit={handleForgotPassword} className="space-y-4 animate-fade-in">
                <div>
                    <label htmlFor="forgotEmail" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                        E-mail Cadastrado
                    </label>
                    <input
                        id="forgotEmail"
                        name="email"
                        type="email"
                        autoComplete="email"
                        required
                        value={forgotEmail}
                        onChange={(e) => setForgotEmail(e.target.value)}
                        className={inputClasses}
                        placeholder="exemplo@empresa.exemplo.br"
                    />
                </div>

                {error && <div className="text-xs text-rose-600 font-medium text-center bg-rose-50 p-2.5 rounded-xl border border-rose-200">{error}</div>}
                {successMessage && (
                    <div className="text-xs text-emerald-700 text-center bg-emerald-50 p-3 rounded-xl border border-emerald-200 font-medium">
                        <p>{successMessage}</p>
                        <p className="text-[11px] text-emerald-600 mt-0.5">Verifique sua caixa de entrada.</p>
                    </div>
                )}

                <div className="space-y-2 pt-2">
                    <button
                        type="submit"
                        disabled={isLoading}
                        className="w-full flex justify-center py-2.5 px-4 rounded-xl shadow-md text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 focus:outline-none disabled:opacity-50 transition"
                    >
                        {isLoading ? 'Enviando...' : 'Enviar Link de Recuperação'}
                    </button>
                    <button
                        type="button"
                        onClick={() => { setView('login'); setError(''); setSuccessMessage(''); }}
                        className="w-full flex justify-center py-2.5 px-4 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
                    >
                        Voltar para o Login
                    </button>
                </div>
            </form>
        )}

        {view === 'force-change' && (
             <form onSubmit={handleForceChangePassword} className="space-y-4 animate-fade-in">
                <div className="bg-amber-50 border border-amber-200/80 rounded-xl p-3 mb-3 flex items-start gap-2.5">
                    <ShieldCheckIcon className="h-5 w-5 text-amber-600 flex-shrink-0 mt-0.5" />
                    <p className="text-xs text-amber-800 font-medium">
                        Sua senha expirou ou é temporária. Por favor, cadastre uma nova senha pessoal.
                    </p>
                </div>

                <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">Nova Senha</label>
                    <input
                        type="password"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        className={inputClasses}
                        required
                        autoFocus
                        minLength={6}
                        placeholder="Mínimo 6 caracteres"
                    />
                </div>

                <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">Confirmar Nova Senha</label>
                    <input
                        type="password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        className={inputClasses}
                        required
                        placeholder="Repita a nova senha"
                    />
                </div>

                {error && <div className="text-xs text-rose-600 font-medium text-center bg-rose-50 p-2.5 rounded-xl border border-rose-200">{error}</div>}

                <div className="space-y-2 pt-2">
                    <button
                        type="submit"
                        disabled={isLoading}
                        className="w-full flex justify-center py-2.5 px-4 rounded-xl shadow-md text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 focus:outline-none disabled:opacity-50 transition"
                    >
                        {isLoading ? 'Salvando...' : 'Salvar Nova Senha'}
                    </button>
                     <button
                        type="button"
                        onClick={() => { setView('login'); setError(''); setPassword(''); }}
                        className="w-full flex justify-center py-2.5 px-4 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
                    >
                        Cancelar
                    </button>
                </div>
            </form>
        )}
      </div>
      
      <div className="relative z-20 mt-6 text-center space-y-1">
        <p className="text-slate-400 text-xs">
          {settings?.institution_name || 'Empresa Modelo — Simulação'}
        </p>
        <p className="text-slate-400/80 text-[11px] font-medium">
          Desenvolvido por João Victor
        </p>
      </div>
    </div>
  );
};

export default Login;
