import React, { useMemo, useState } from 'react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import PdfStructuredExtractor from '@/components/PdfStructuredExtractor';
import Joyride, { STATUS, type CallBackProps, type Step } from 'react-joyride';
import { Button } from '@/components/ui/button';

const PdfExtract: React.FC = () => {
  const [runTour, setRunTour] = useState(false);

  const steps = useMemo<Step[]>(
    () => [
      {
        target: '[data-tour="pdf-select-file"]',
        title: 'Seleccionar PDF',
        content: 'Cargá el extracto bancario en PDF para iniciar la extracción.',
        placement: 'bottom',
      },
      {
        target: '[data-tour="pdf-analyze-ai"]',
        title: 'Detección y análisis',
        content: 'Usá IA para detectar encabezados y extraer movimientos. Podés pausar/reanudar si hace falta.',
        placement: 'bottom',
      },
      {
        target: '[data-tour="pdf-results-table"]',
        title: 'Resultados',
        content: 'Revisá la tabla, aplicá filtros y editá celdas si necesitás ajustar datos.',
        placement: 'top',
      },
      {
        target: '[data-tour="pdf-export-csv"]',
        title: 'Exportar',
        content: 'Exportá la tabla a CSV para usarla en Excel u otro sistema.',
        placement: 'bottom',
      },
    ],
    [],
  );

  const handleJoyrideCallback = (data: CallBackProps) => {
    if (data.status === STATUS.FINISHED || data.status === STATUS.SKIPPED) {
      setRunTour(false);
    }
  };

  return (
    <div className="container mx-auto p-4 max-w-6xl">
      <Joyride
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
          skip: 'Omitir',
        }}
      />
      <Card className="w-full mb-4">
        <CardHeader>
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1">
              <CardTitle className="text-3xl font-bold text-center">Extractor PDF</CardTitle>
              <CardDescription className="text-center">
                Extrae tablas de extractos bancarios en PDF usando posiciones del texto.
              </CardDescription>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={() => setRunTour(true)}>
              Guía paso a paso
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <PdfStructuredExtractor />
        </CardContent>
      </Card>
    </div>
  );
};

export default PdfExtract;
