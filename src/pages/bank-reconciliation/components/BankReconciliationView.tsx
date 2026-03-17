import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { BankReconciliationSteps } from './BankReconciliationSteps';
import { type BankReconciliationState } from '../hooks/useBankReconciliationState';
import Joyride, { type Step } from 'react-joyride';
import { useEffect, useMemo } from 'react';
import { joyrideLocale, joyrideStyles } from '@/components/tour/joyrideDefaults';
import { useGuidedTour } from '@/components/tour/useGuidedTour';
import { TOUR_START_EVENT, type TourStartDetail } from '@/components/tour/tourEvents';

export const BankReconciliationView = ({ state }: { state: BankReconciliationState }) => {
  const steps = useMemo<Step[]>(() => {
    const base: Step[] = [
      {
        target: '[data-tour="recon-step-indicator"]',
        title: 'Dónde estás en el flujo',
        content: 'Este indicador resume las fases de la conciliación.',
        disableBeacon: true,
      },
    ];

    if (state.step === 1) {
      return [
        ...base,
        {
          target: '[data-tour="recon-upload-bank"]',
          title: 'Subí el extracto bancario',
          content: 'Arrastrá o seleccioná el PDF del banco.',
        },
        {
          target: '[data-tour="recon-upload-ledger"]',
          title: 'Subí el libro contable',
          content: 'Puede ser PDF, XLSX/XLS o CSV.',
        },
        {
          target: '[data-tour="recon-continue-step1"]',
          title: 'Avanzá al siguiente paso',
          content: 'Cuando ambos archivos estén cargados, continuá con encabezados.',
        },
      ];
    }

    if (state.step === 2) {
      return [
        ...base,
        {
          target: '[data-tour="recon-bank-detect"]',
          title: 'Detectar encabezados (extracto)',
          content: 'Usá IA para detectar columnas y confirmar el encabezado.',
        },
        {
          target: '[data-tour="recon-bank-config"]',
          title: 'Configurar banco',
          content: 'Elegí la entidad y, si querés, guardá la configuración.',
        },
      ];
    }

    if (state.step === 3) {
      return [
        ...base,
        {
          target: '[data-tour="recon-bank-preview"]',
          title: 'Revisar extracción del extracto',
          content: 'Chequeá la tabla resultante y exportá CSV si hace falta.',
        },
        {
          target: '[data-tour="recon-bank-to-ledger"]',
          title: 'Continuar con el libro',
          content: 'Avanzá cuando la extracción esté completa.',
        },
      ];
    }

    if (state.step === 4) {
      return [
        ...base,
        {
          target: '[data-tour="recon-ledger-headers"]',
          title: 'Encabezados del libro',
          content: 'Detectá o ajustá columnas para que coincidan con tus datos.',
        },
        {
          target: '[data-tour="recon-ledger-confirm"]',
          title: 'Confirmar y analizar',
          content: 'Confirma el encabezado para cargar movimientos del libro.',
        },
      ];
    }

    if (state.step === 5) {
      return [
        ...base,
        {
          target: '[data-tour="recon-ledger-preview"]',
          title: 'Revisar extracción del libro',
          content: 'Validá la tabla del libro antes de configurar la conciliación.',
        },
        {
          target: '[data-tour="recon-ledger-to-config"]',
          title: 'Ir a configuración',
          content: 'Avanzá cuando veas registros cargados.',
        },
      ];
    }

    if (state.step === 6) {
      return [
        ...base,
        {
          target: '[data-tour="recon-tolerances"]',
          title: 'Ajustar tolerancias',
          content: 'Define tolerancia de días, montos y si usás descripción.',
        },
        {
          target: '[data-tour="recon-field-mapping"]',
          title: 'Mapear columnas',
          content: 'Seleccioná qué columnas del extracto y del libro corresponden.',
        },
        {
          target: '[data-tour="recon-execute"]',
          title: 'Ejecutar conciliación',
          content: 'Corre el algoritmo y genera coincidencias y discrepancias.',
        },
      ];
    }

    return [
      ...base,
      {
        target: '[data-tour="recon-results-tabs"]',
        title: 'Explorar resultados',
        content: 'Revisá coincidencias, discrepancias y registros sin emparejar.',
      },
      {
        target: '[data-tour="recon-actions"]',
        title: 'Exportar y reiniciar',
        content: 'Exportá Excel/PDF o reiniciá el proceso si es necesario.',
      },
    ];
  }, [state.step]);

  const tour = useGuidedTour({
    storageKey: 'finanzas360:tour:bank-reconciliation:v1',
    autoStart: true,
    resetKey: state.step,
  });

  useEffect(() => {
    const handler = (event: Event) => {
      const e = event as CustomEvent<TourStartDetail>;
      if (e.detail?.target !== 'reconciliation') return;
      tour.start();
    };
    window.addEventListener(TOUR_START_EVENT, handler);
    return () => window.removeEventListener(TOUR_START_EVENT, handler);
  }, [tour]);

  return (
    <div className="container mx-auto p-4 max-w-6xl">
      <Card className="w-full mb-4">
        <CardHeader>
          <CardTitle className="text-3xl font-bold text-center">Conciliación Bancaria</CardTitle>
          <CardDescription className="text-center">
            Compara extractos bancarios con libros contables para detectar coincidencias y discrepancias.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <BankReconciliationSteps state={state} />
          <Joyride
            steps={steps}
            run={tour.run}
            stepIndex={tour.stepIndex}
            callback={tour.handleCallback}
            continuous
            scrollToFirstStep
            showProgress
            showSkipButton
            locale={joyrideLocale}
            styles={joyrideStyles}
          />
        </CardContent>
      </Card>
    </div>
  );
};
