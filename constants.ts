import { DayOfWeek } from './types';

export const WEEKDAYS: { key: DayOfWeek; label: string; abbr: string; }[] = [
  { key: 'seg', label: 'Segunda-feira', abbr: 'SEG' },
  { key: 'ter', label: 'Terça-feira', abbr: 'TER' },
  { key: 'qua', label: 'Quarta-feira', abbr: 'QUA' },
  { key: 'qui', label: 'Quinta-feira', abbr: 'QUI' },
  { key: 'sex', label: 'Sexta-feira', abbr: 'SEX' },
  { key: 'sab', label: 'Sábado', abbr: 'SAB' },
  { key: 'dom', label: 'Domingo', abbr: 'DOM' },
];
