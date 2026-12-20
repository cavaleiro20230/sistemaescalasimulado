import React from 'react';

interface FooterProps {
  systemName?: string;
  institutionName?: string;
}

const Footer: React.FC<FooterProps> = ({ 
  systemName = 'Sistema Integrado de Escalas Semanais',
  institutionName = 'Empresa Modelo — Simulação'
}) => {
  return (
    <footer className="mt-10 text-center text-slate-400 dark:text-slate-500 text-xs">
      <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl shadow-xs border border-slate-200/80 dark:border-slate-800 mb-4 text-left max-w-4xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 flex items-center justify-center font-bold text-sm border border-blue-100 dark:border-blue-800/60 flex-shrink-0">
            PDF
          </div>
          <div>
            <p className="text-slate-700 dark:text-slate-200 font-semibold text-xs">Exportação e Envio Rápido</p>
            <p className="text-slate-400 dark:text-slate-400 text-[11px]">Ao aprovar ou enviar, o PDF assinado é gerado e o texto formatado é disponibilizado para comunicação.</p>
          </div>
        </div>
        <div className="flex items-center gap-2 self-end sm:self-center">
          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-100 dark:border-emerald-800/60">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mr-1.5"></span>
            Sistema Online
          </span>
        </div>
      </div>
      <div className="flex flex-col sm:flex-row items-center justify-center gap-2 text-[11px] text-slate-400 dark:text-slate-500">
        <span>© {new Date().getFullYear()} {institutionName}</span>
        <span className="hidden sm:inline">•</span>
        <span className="font-medium text-slate-500 dark:text-slate-400">{systemName}</span>
        <span className="hidden sm:inline">•</span>
        <span>Desenvolvido por João Victor</span>
      </div>
    </footer>
  );
};

export default Footer;
