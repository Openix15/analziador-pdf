import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileText, Scale, Sparkles, Table } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { showError, showSuccess } from '@/utils/toast';
import {
  clearActiveSessionId,
  loadActiveSessionHydrated,
  removeSessionMeta,
  removeSessionPart,
} from '@/lib/ai-analysis-persistence/storage';

const Home: React.FC = () => {
  const navigate = useNavigate();
  const [discarding, setDiscarding] = useState(false);

  const activeAiSession = useMemo(() => loadActiveSessionHydrated(), []);
  const hasResumable =
    !!activeAiSession && (activeAiSession.meta.status === 'running' || activeAiSession.meta.status === 'stopped' || activeAiSession.meta.status === 'failed');

  const discard = () => {
    if (!activeAiSession) return;
    setDiscarding(true);
    try {
      for (const idx of activeAiSession.meta.savedPartIndices) {
        removeSessionPart(activeAiSession.meta.sessionId, idx);
      }
      removeSessionMeta(activeAiSession.meta.sessionId);
      clearActiveSessionId();
      showSuccess('Análisis guardado descartado');
      navigate('/pdf-extract');
    } catch {
      showError('No se pudo descartar el análisis guardado');
    } finally {
      setDiscarding(false);
    }
  };

  return (
    <div className="container mx-auto p-4 max-w-6xl space-y-6">
      <div className="text-center space-y-2">
        <div className="text-3xl md:text-4xl font-bold">Finanzas 360</div>
        <div className="text-muted-foreground">
          Procesa extractos bancarios y concilia con tu libro contable.
        </div>
      </div>

      {hasResumable && activeAiSession ? (
        <div className="border rounded-md p-4 bg-muted/20 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div className="min-w-0">
            <div className="font-medium">Tienes un análisis en progreso</div>
            <div className="text-sm text-muted-foreground truncate">
              Archivo: {activeAiSession.meta.file.name} · Estado: {activeAiSession.meta.status}
            </div>
          </div>
          <div className="flex items-center gap-2 justify-end">
            <Button type="button" variant="secondary" onClick={() => navigate('/pdf-extract')}>
              Reanudar
            </Button>
            <Button type="button" variant="destructive" onClick={discard} disabled={discarding}>
              Descartar
            </Button>
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="h-full">
          <CardHeader>
            <div className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-primary" />
              <CardTitle>Extraer tabla desde PDF</CardTitle>
            </div>
            <CardDescription>
              Extrae movimientos desde un extracto bancario en PDF usando posiciones del texto.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Badge variant="secondary" className="rounded-full">
                PDF
              </Badge>
              <Badge variant="secondary" className="rounded-full">
                <Table className="h-3 w-3 mr-1" />
                Extracción local
              </Badge>
              <Badge variant="secondary" className="rounded-full">
                <Sparkles className="h-3 w-3 mr-1" />
                Analisis con IA
              </Badge>
            </div>
            <Button type="button" className="w-full" onClick={() => navigate('/pdf-extract')}>
              Iniciar extracción
            </Button>
          </CardContent>
        </Card>

        <Card className="h-full">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Scale className="h-5 w-5 text-primary" />
              <CardTitle>Conciliación bancaria</CardTitle>
            </div>
            <CardDescription>
              Compara extracto vs libro contable y detecta coincidencias y discrepancias.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Badge variant="secondary" className="rounded-full">
                PDF + CSV/XLSX
              </Badge>
              <Badge variant="secondary" className="rounded-full">
                <Sparkles className="h-3 w-3 mr-1" />
                IA para encabezados
              </Badge>
              <Badge variant="secondary" className="rounded-full">
                Reporte
              </Badge>
            </div>
            <Button type="button" className="w-full" onClick={() => navigate('/conciliacion-bancaria')}>
              Iniciar conciliación
            </Button>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Cómo funciona</CardTitle>
          <CardDescription>Un flujo simple para obtener resultados confiables.</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="border rounded-md p-4 space-y-1">
            <div className="font-semibold">1) Subís</div>
            <div className="text-sm text-muted-foreground">Seleccionás PDF y/o libro contable.</div>
          </div>
          <div className="border rounded-md p-4 space-y-1">
            <div className="font-semibold">2) Revisás encabezados</div>
            <div className="text-sm text-muted-foreground">Confirmás columnas para evitar errores.</div>
          </div>
          <div className="border rounded-md p-4 space-y-1">
            <div className="font-semibold">3) Descargás / Conciliás</div>
            <div className="text-sm text-muted-foreground">Exportás la tabla o generás el reporte.</div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default Home;

