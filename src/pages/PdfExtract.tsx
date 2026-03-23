import React, { useEffect, useMemo, useState } from 'react';
import Joyride, { type Step } from 'react-joyride';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import PdfStructuredExtractor from '@/components/PdfStructuredExtractor';
import { joyrideLocale, joyrideStyles } from '@/components/tour/joyrideDefaults';
import { useGuidedTour } from '@/components/tour/useGuidedTour';
import { TOUR_START_EVENT, type TourStartDetail } from '@/components/tour/tourEvents';

const PdfExtract: React.FC = () => {
  const [fileKind, setFileKind] = useState<'pdf' | 'excel' | null>(null);

  const pdfSteps: Step[] = useMemo(
    () => [
      {
        target: '[data-tour="pdfextract-upload"]',
        title: 'Subí tu extracto PDF',
        content: 'Arrastrá el PDF o hacé clic para seleccionarlo.',
        disableBeacon: true,
      },
      {
        target: '[data-tour="pdfextract-checks"]',
        title: 'Checks rápidos',
        content: 'Verificá si el PDF tiene texto y cuántas páginas estimamos.',
      },
      {
        target: '[data-tour="pdfextract-ai-run"]',
        title: 'Detectá y analizá con IA',
        content: 'Primero detecta encabezados; luego analiza y genera la tabla.',
      },
      {
        target: '[data-tour="pdfextract-confirm-header"]',
        title: 'Confirmá el encabezado',
        content: 'Revisá los nombres de columnas y confirmá para que la IA analice los movimientos.',
      },
      {
        target: '[data-tour="pdfextract-open-validator"]',
        title: 'Validá el resultado',
        content: 'Abrí el validador y marcá todas las páginas como revisadas.',
      },
      {
        target: '[data-tour="pdfextract-validation-progress"]',
        title: 'Progreso de validación',
        content: 'Este contador llega a 100% cuando todas las páginas están validadas.',
      },
      {
        target: '[data-tour="pdfextract-results"]',
        title: 'Revisá resultados',
        content: 'Filtrá, corregí celdas y exportá el CSV.',
      },
      {
        target: '[data-tour="pdfextract-go-recon"]',
        title: 'Continuá con conciliación',
        content: 'Si el extracto quedó bien, pasá directo a Conciliación Bancaria.',
      },
    ],
    [],
  );

  const excelSteps: Step[] = useMemo(
    () => [
      {
        target: '[data-tour="pdfextract-upload"]',
        title: 'Subí tu extracto Excel',
        content: 'Arrastrá el Excel o hacé clic para seleccionarlo.',
        disableBeacon: true,
      },
      {
        target: '[data-tour="pdfextract-confirm-header"]',
        title: 'Confirmá el encabezado',
        content: 'Revisá los nombres de columnas y confirmá para generar la tabla.',
      },
      {
        target: '[data-tour="excel-reconfirm-headers"]',
        title: 'Volvé a editar el encabezado',
        content: 'Si ya confirmaste, podés reabrir el editor para ajustar nombres o columnas.',
      },
      {
        target: '[data-tour="pdfextract-results"]',
        title: 'Descargá el CSV',
        content: 'Filtrá si hace falta y exportá el CSV.',
      },
    ],
    [],
  );

  const steps = fileKind === 'excel' ? excelSteps : pdfSteps;

  const tour = useGuidedTour({
    storageKey: 'finanzas360:tour:pdf-extract:v1',
    autoStart: true,
    resetKey: fileKind ?? 'none',
  });

  useEffect(() => {
    const handler = (event: Event) => {
      const e = event as CustomEvent<TourStartDetail>;
      if (e.detail?.target !== 'pdf') return;
      tour.start();
    };
    window.addEventListener(TOUR_START_EVENT, handler);
    return () => window.removeEventListener(TOUR_START_EVENT, handler);
  }, [tour]);

  return (
    <div className="container mx-auto p-4 max-w-6xl">
      <Card className="w-full mb-4">
        <CardHeader>
          <CardTitle className="text-3xl font-bold text-center">Extractor PDF/Excel</CardTitle>
          <CardDescription className="text-center">
            Extrae tablas de extractos bancarios en PDF/Excel usando posiciones del texto.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <PdfStructuredExtractor onFileKindChange={setFileKind} />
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

export default PdfExtract;
