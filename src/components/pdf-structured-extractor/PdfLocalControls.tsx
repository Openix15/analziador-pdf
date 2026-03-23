import React from 'react';
import { useDropzone } from 'react-dropzone';
import { FileText, UploadCloud } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { LocalProgress } from '@/hooks/useLocalPdfAnalysis';
import { Badge } from '@/components/ui/badge';

type Props = {
  localProgress: LocalProgress | null;
  localAnalysisState: 'idle' | 'running' | 'paused' | 'stopped' | 'failed' | 'completed';
  isProcessing: boolean;
  selectedFile: File | null;
  pdfMeta?: { pages: number | null; hasText: boolean | null; isChecking?: boolean } | null;
  canDownloadCsv: boolean;
  onSelectFile: (file: File) => void;
  onClearFile?: () => void;
  onUseAi?: () => void;
  onShowHistoryIa: () => void;
  showHistoryIa?: boolean;
  onPause: () => void;
  onStop: () => void;
  onResume: () => void;
  onRestart: () => void;
  onDownloadCsv: () => void;
};

const formatDuration = (ms: number) => {
  const totalSeconds = Math.max(0, Math.round(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes <= 0) return `${seconds}s`;
  return `${minutes}m ${seconds}s`;
};

const detectFileKind = (file: File | null): 'pdf' | 'excel' | null => {
  if (!file) return null;
  const name = file.name.toLowerCase();
  if (name.endsWith('.pdf') || file.type === 'application/pdf') return 'pdf';
  if (
    name.endsWith('.xlsx') ||
    name.endsWith('.xls') ||
    file.type === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
    file.type === 'application/vnd.ms-excel'
  ) {
    return 'excel';
  }
  return null;
};

export const PdfLocalControls: React.FC<Props> = ({
  localProgress,
  localAnalysisState,
  isProcessing,
  selectedFile,
  pdfMeta,
  canDownloadCsv,
  onSelectFile,
  onClearFile,
  onUseAi,
  onShowHistoryIa,
  showHistoryIa = true,
  onPause,
  onStop,
  onResume,
  onRestart,
  onDownloadCsv,
}) => {
  const showPauseStop =
    !!selectedFile &&
    (localAnalysisState === 'running' ||
      (isProcessing &&
        localAnalysisState !== 'paused' &&
        localAnalysisState !== 'stopped' &&
        localAnalysisState !== 'failed' &&
        localAnalysisState !== 'completed'));

  const showResume = localAnalysisState === 'paused' || localAnalysisState === 'stopped' || localAnalysisState === 'failed';

  const showRestart =
    !!selectedFile &&
    (localAnalysisState === 'paused' ||
      localAnalysisState === 'stopped' ||
      localAnalysisState === 'failed' ||
      localAnalysisState === 'completed');

  const fileKind = detectFileKind(selectedFile);

  const dropzone = useDropzone({
    accept: {
      'application/pdf': ['.pdf'],
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
      'application/vnd.ms-excel': ['.xls'],
    },
    multiple: false,
    disabled: isProcessing,
    onDrop: (files) => {
      const f = files[0];
      if (f) onSelectFile(f);
    },
  });

  const hasTextLabel =
    pdfMeta?.isChecking
      ? 'Analizando...'
      : pdfMeta?.hasText === true
        ? 'Sí'
        : pdfMeta?.hasText === false
          ? 'No'
          : '—';

  const pagesLabel =
    typeof pdfMeta?.pages === 'number' && pdfMeta.pages > 0 ? String(pdfMeta.pages) : pdfMeta?.isChecking ? '...' : '—';

  return (
    <div className="border rounded-md p-3 grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-4">
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="font-medium">1. Subir archivo</div>
          {/* {selectedFile ? (
            <Badge variant="secondary" className="rounded-full">
              {selectedFile.name}
            </Badge>
          ) : null} */}
        </div>

        <div
          {...dropzone.getRootProps()}
          data-tour="pdfextract-upload"
          className={`w-full p-6 text-center border-2 border-dashed rounded-lg cursor-pointer transition-colors ${
            dropzone.isDragActive ? 'border-primary bg-primary/10' : 'border-muted-foreground/20 hover:border-primary/50'
          } ${isProcessing ? 'opacity-60 cursor-not-allowed' : ''}`}
        >
          <input {...dropzone.getInputProps()} />
          <UploadCloud className="mx-auto h-10 w-10 text-muted-foreground mb-2" />
          <div className="text-sm text-muted-foreground">
            {dropzone.isDragActive ? 'Suelta el archivo aquí...' : 'Suelta tu PDF o Excel o haz clic para seleccionar'}
          </div>
          <div className="text-xs text-muted-foreground mt-1">Formatos soportados: PDF, XLSX, XLS.</div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* <Label htmlFor="pdf-file" className="sr-only">
            Seleccionar PDF
          </Label> */}
          {/* <Input
            id="pdf-file"
            type="file"
            accept=".pdf,application/pdf"
            disabled={isProcessing}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onSelectFile(f);
            }}
            className="max-w-sm"
          /> */}
          {selectedFile ? (
            <Badge variant="secondary" className="rounded-full">
              {selectedFile.name}
            </Badge>
          ) : null}
          {selectedFile && onClearFile ? (
            <Button type="button" size="xs" variant="ghost" onClick={onClearFile} disabled={isProcessing}>
              Quitar
            </Button>
          ) : null}
        </div>

        {localProgress ? (
          <div className="text-xs text-muted-foreground flex items-center gap-2">
            <FileText className="h-4 w-4" />
            <span className="truncate">
              {localProgress.stageLabel} · {formatDuration(Date.now() - localProgress.startedAt)}
              {typeof localProgress.etaMs === 'number' ? ` · ETA ${formatDuration(localProgress.etaMs)}` : ''}
            </span>
          </div>
        ) : null}
      </div>

      <div className="border rounded-lg p-4 space-y-3" data-tour="pdfextract-checks">
        <div className="font-semibold">Checks</div>
        <div className="space-y-2 text-sm">
          {fileKind === 'pdf' && (
            <>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">PDF con texto</span>
                <Badge variant={pdfMeta?.hasText === false ? 'destructive' : 'secondary'} className="rounded-full">
                  {hasTextLabel}
                </Badge>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Páginas estimadas</span>
                <Badge variant="secondary" className="rounded-full">
                  {pagesLabel}
                </Badge>
              </div>
            </>
          )}
          {fileKind === 'excel' && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">Tipo</span>
              <Badge variant="secondary" className="rounded-full">
                Excel
              </Badge>
            </div>
          )}
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">Tamaño</span>
            <Badge variant="secondary" className="rounded-full">
              {selectedFile ? `${Math.max(1, Math.round(selectedFile.size / 1024))} KB` : '—'}
            </Badge>
          </div>
        </div>

        {fileKind === 'pdf' && pdfMeta?.hasText === false && onUseAi ? (
          <div className="border rounded-md p-3 bg-muted/20 space-y-2">
            <div className="text-sm font-medium">Parece un PDF escaneado</div>
            <div className="text-xs text-muted-foreground">
              La extracción local puede fallar. Usa IA para mayor robustez.
            </div>
            <Button type="button" size="xs" variant="secondary" onClick={onUseAi}>
              Usar IA (más robusto)
            </Button>
          </div>
        ) : null}

        {showHistoryIa && (
          <div className="flex flex-wrap gap-2 justify-end">
            <Button variant="outline" size="xs" onClick={onShowHistoryIa}>
              Ver historial IA
            </Button>
          </div>
        )}
      </div>
    </div>
  );
};
