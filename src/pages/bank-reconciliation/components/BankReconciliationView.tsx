import { useMemo, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { BankReconciliationSteps } from './BankReconciliationSteps';
import { type BankReconciliationState } from '../hooks/useBankReconciliationState';
import Joyride, { STATUS, type CallBackProps, type Step } from 'react-joyride';
import { Button } from '@/components/ui/button';

export const BankReconciliationView = ({ state }: { state: BankReconciliationState }) => {
  const [runTour, setRunTour] = useState(false);

  const steps = useMemo<Step[]>(() => {
    const base: Step[] = [
      {
        target: '[data-tour="bankrecon-header"]',
        title: 'Conciliación Bancaria',
        content: 'Seguí estos pasos para comparar extracto bancario vs libro contable y obtener un reporte.',
        placement: 'bottom',
      },
    ];

    if (state.step === 1) {
      return base.concat([
        {
          target: '[data-tour="bankrecon-bank-dropzone"]',
          title: 'Cargar extracto',
          content: 'Subí el PDF del extracto bancario.',
          placement: 'bottom',
        },
        {
          target: '[data-tour="bankrecon-ledger-dropzone"]',
          title: 'Cargar libro contable',
          content: 'Subí el libro contable (PDF, Excel o CSV).',
          placement: 'bottom',
        },
        {
          target: '[data-tour="bankrecon-continue-headers"]',
          title: 'Continuar',
          content: 'Avanzá al paso de detección/confirmación de encabezados.',
          placement: 'top',
        },
      ]);
    }

    if (state.step === 2) {
      return base.concat([
        {
          target: '[data-tour="bankrecon-select-bank"]',
          title: 'Seleccionar banco',
          content: 'Elegí la entidad bancaria para aplicar reglas/configuración guardada.',
          placement: 'bottom',
        },
        {
          target: '[data-tour="bankrecon-detect-bank-headers"]',
          title: 'Detectar encabezados',
          content: 'Detectá el encabezado y confirmalo para iniciar el análisis de movimientos.',
          placement: 'bottom',
        },
      ]);
    }

    if (state.step === 3) {
      return base.concat([
        {
          target: '[data-tour="bankrecon-bank-preview"]',
          title: 'Vista previa',
          content: 'Revisá la extracción del extracto bancario antes de continuar.',
          placement: 'top',
        },
        {
          target: '[data-tour="bankrecon-continue-ledger"]',
          title: 'Continuar',
          content: 'Avanzá al libro contable.',
          placement: 'top',
        },
      ]);
    }

    if (state.step === 4) {
      return base.concat([
        {
          target: '[data-tour="bankrecon-detect-ledger-headers"]',
          title: 'Encabezados del libro',
          content: 'Detectá (o ajustá) el encabezado del libro contable.',
          placement: 'bottom',
        },
        {
          target: '[data-tour="bankrecon-confirm-ledger-headers"]',
          title: 'Confirmar',
          content: 'Confirmá el encabezado para empezar la extracción del libro.',
          placement: 'top',
        },
      ]);
    }

    if (state.step === 5) {
      return base.concat([
        {
          target: '[data-tour="bankrecon-ledger-preview"]',
          title: 'Vista previa',
          content: 'Revisá los registros del libro contable.',
          placement: 'top',
        },
        {
          target: '[data-tour="bankrecon-continue-config"]',
          title: 'Continuar',
          content: 'Avanzá a la configuración de conciliación.',
          placement: 'top',
        },
      ]);
    }

    if (state.step === 6) {
      return base.concat([
        {
          target: '[data-tour="bankrecon-execute"]',
          title: 'Ejecutar conciliación',
          content: 'Ajustá tolerancias/mapeo y ejecutá la conciliación.',
          placement: 'top',
        },
      ]);
    }

    if (state.step === 7) {
      return base.concat([
        {
          target: '[data-tour="bankrecon-results-tabs"]',
          title: 'Resultados',
          content: 'Explorá coincidencias, discrepancias y pendientes.',
          placement: 'top',
        },
        {
          target: '[data-tour="bankrecon-export-excel"]',
          title: 'Exportar',
          content: 'Exportá el reporte en Excel o PDF.',
          placement: 'top',
        },
        {
          target: '[data-tour="bankrecon-reset"]',
          title: 'Reiniciar',
          content: 'Reiniciá el proceso para empezar una nueva conciliación.',
          placement: 'top',
        },
      ]);
    }

    return base;
  }, [state.step]);

  const handleJoyrideCallback = (data: CallBackProps) => {
    if (data.status === STATUS.FINISHED || data.status === STATUS.SKIPPED) {
      setRunTour(false);
    }
  };

  return (
    <div className="container mx-auto p-4 max-w-6xl">
      <Joyride
        key={`bankrecon-tour-${state.step}`}
        run={runTour}
        steps={steps}
        continuous
        showProgress
        showSkipButton
        scrollToFirstStep
        spotlightClicks
        disableOverlayClose
        callback={handleJoyrideCallback}
        styles={{
          options: {
            zIndex: 10000,
          },
        }}
        locale={{
          back: 'Atrás',
          close: 'Cerrar',
          last: 'Finalizar',
          next: 'Siguiente',
          nextLabelWithProgress: 'Siguiente (Paso {step} de {steps})',
          skip: 'Saltar',
        }}
      />
      <Card className="w-full mb-4">
        <CardHeader data-tour="bankrecon-header">
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1">
              <CardTitle className="text-3xl font-bold text-center">Conciliación Bancaria</CardTitle>
              <CardDescription className="text-center">
                Compara extractos bancarios con libros contables para detectar coincidencias y discrepancias.
              </CardDescription>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={() => setRunTour(true)}>
              Guía paso a paso
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          <BankReconciliationSteps state={state} />
        </CardContent>
      </Card>
    </div>
  );
};
