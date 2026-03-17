import { Badge } from '@/components/ui/badge';

const PHASES = [
  { id: 1, label: 'Archivos' },
  { id: 2, label: 'Encabezados banco' },
  { id: 3, label: 'Encabezados libro' },
  { id: 4, label: 'Ejecutar conciliación' },
  { id: 5, label: 'Resultados' },
];

export function StepIndicator({ step }: { step: number }) {
  const phase = step === 1 ? 1 : step === 2 || step === 3 ? 2 : step === 4 || step === 5 ? 3 : step === 6 ? 4 : 5;
  return (
    <div className="flex flex-wrap items-center gap-3">
      {PHASES.map(({ id, label }) => (
        <div key={id} className="flex items-center gap-2">
          <Badge variant={phase === id ? 'default' : phase > id ? 'secondary' : 'outline'}>Paso {id}</Badge>
          <span className="text-sm text-muted-foreground">{label}</span>
        </div>
      ))}
    </div>
  );
}
