import React from 'react';
import { Badge } from '@/components/ui/badge';

const STEPS = [
  { id: 1, label: 'Subir' },
  { id: 2, label: 'Detectar encabezados' },
  { id: 3, label: 'Confirmar encabezados' },
  { id: 4, label: 'Validar' },
  { id: 5, label: 'Descargar' },
];

export const ExtractorStepIndicator = ({
  step,
  steps,
}: {
  step: number;
  steps?: { id: number; label: string }[];
}) => {
  const items = steps && steps.length > 0 ? steps : STEPS;
  return (
    <div className="flex flex-wrap items-center gap-3">
      {items.map((s) => (
        <div key={s.id} className="flex items-center gap-2">
          <Badge variant={step === s.id ? 'default' : step > s.id ? 'secondary' : 'outline'}>Paso {s.id}</Badge>
          <span className="text-sm text-muted-foreground">{s.label}</span>
        </div>
      ))}
    </div>
  );
};

