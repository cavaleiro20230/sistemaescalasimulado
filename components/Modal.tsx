import React from 'react';
import { CloseIcon } from './Icons';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  size?: 'md' | 'lg' | 'xl';
}

const SIZES = {
    md: 'max-w-md',
    lg: 'max-w-3xl',
    xl: 'max-w-5xl'
}

const Modal: React.FC<ModalProps> = ({ isOpen, onClose, title, children, size = 'lg' }) => {
  if (!isOpen) return null;

  return (
    <div 
        className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm z-50 flex justify-center items-center p-4 animate-fade-in" 
        onClick={onClose}
        aria-modal="true" 
        role="dialog"
    >
      <div 
        className={`bg-white dark:bg-slate-900 rounded-3xl shadow-elevated w-full ${SIZES[size]} max-h-[90vh] flex flex-col border border-slate-100 dark:border-slate-800 overflow-hidden animate-scale-in text-slate-900 dark:text-slate-100`}
        onClick={e => e.stopPropagation()}
      >
        <header className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-850/80">
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white tracking-tight">{title}</h2>
          <button 
            onClick={onClose} 
            className="text-slate-400 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 p-1.5 rounded-xl transition-all"
            aria-label="Fechar"
          >
            <CloseIcon className="w-5 h-5" />
          </button>
        </header>
        {children}
      </div>
    </div>
  );
};

export default Modal;
