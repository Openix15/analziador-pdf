import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Loader2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { AiLogsDialog } from '@/components/pdf-structured-extractor/AiLogsDialog';
import { PdfValidatorDialog } from '@/components/pdf-structured-extractor/ComparePdfAiDialog';
import { AiAnalysisResumeBanner } from '@/components/pdf-structured-extractor/AiAnalysisResumeBanner';
import { AiHeaderCandidateEditor } from '@/components/pdf-structured-extractor/AiHeaderCandidateEditor';
import { AiProgressControls } from '@/components/pdf-structured-extractor/AiProgressControls';
import { AiResultsTable } from '@/components/pdf-structured-extractor/AiResultsTable';
import { ExtractorStepIndicator } from '@/components/pdf-structured-extractor/ExtractorStepIndicator';
import {
  AdvancedAiSettingsDialog,
  AiVerificationHeaderBar,
} from '@/components/pdf-structured-extractor/AdvancedAiSettingsDialog';
import { PdfLocalControls } from '@/components/pdf-structured-extractor/PdfLocalControls';
import { useAiPdfVerification } from '@/hooks/useAiPdfVerification';
import { useLocalPdfAnalysis } from '@/hooks/useLocalPdfAnalysis';
import { loadPdfJs } from '@/lib/pdfStructuredExtractorUtils';
import { getFileFingerprint, loadValidatorState, normalizeValidatorState, removeValidatorState } from '@/lib/ai-analysis-persistence/storage';
import { dismissToast, showError, showLoading, showSuccess } from '@/utils/toast';

const ADVANCED_AI_SETTINGS_STORAGE_KEY = 'pdf-structured-extractor:advanced-ai-settings:v1';

const PdfStructuredExtractor: React.FC = () => {
  const navigate = useNavigate();
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<string[][]>([]);
  const [fileName, setFileName] = useState<string>('');
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [showAdvancedSettings, setShowAdvancedSettings] = useState<boolean>(false);
  const [showValidatorModal, setShowValidatorModal] = useState<boolean>(false);
  const [showCompletionModal, setShowCompletionModal] = useState<boolean>(false);
  const [validatorProgress, setValidatorProgress] = useState<{ validated: number; total: number } | null>(null);
  const [pdfMeta, setPdfMeta] = useState<{ pages: number | null; hasText: boolean | null; isChecking?: boolean } | null>(null);
  const [hasDownloaded, setHasDownloaded] = useState(false);
  const localToastIdRef = useRef<string | number | null>(null);
  const aiToastIdRef = useRef<string | number | null>(null);
  const prevAiAnalysisStateRef = useRef<typeof ai.aiAnalysisState>('idle');
  const lastCompletionKeyRef = useRef<string | null>(null);

  const pdfScrollRef = useRef<HTMLDivElement | null>(null);
  const aiScrollRef = useRef<HTMLDivElement | null>(null);

  const ai = useAiPdfVerification({
    selectedFile,
    localHeaders: headers,
    localRows: rows,
  });

  const {
    analysisRuns,
    localAnalysisState,
    localProgress,
    pauseLocalAnalysis,
    stopLocalAnalysis,
    resumeOrContinueLocalAnalysis,
    startLocalAnalysis,
    currentRunId,
  } = useLocalPdfAnalysis({
    setIsProcessing,
    onResult: (nextHeaders, nextRows) => {
      setHeaders(nextHeaders);
      setRows(nextRows);
    },
    onError: (message) => {
      ai.setVerifyError(message);
    },
  });

  useEffect(() => {
    return () => {
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    };
  }, [pdfUrl]);

  useEffect(() => {
    if (isProcessing) {
      if (!localToastIdRef.current) {
        localToastIdRef.current = showLoading('Procesando PDF (extracción local)...');
      }
      return;
    }
    if (localToastIdRef.current) {
      dismissToast(localToastIdRef.current);
      localToastIdRef.current = null;
    }
  }, [isProcessing]);

  useEffect(() => {
    if (ai.isAnalyzing) {
      if (!aiToastIdRef.current) {
        aiToastIdRef.current = showLoading('Procesando con IA...');
      }
      return;
    }
    if (aiToastIdRef.current) {
      dismissToast(aiToastIdRef.current);
      aiToastIdRef.current = null;
    }
  }, [ai.isAnalyzing]);

  useEffect(() => {
    const prev = prevAiAnalysisStateRef.current;
    prevAiAnalysisStateRef.current = ai.aiAnalysisState;
    if (ai.aiAnalysisState !== 'completed') return;
    if (prev === 'completed') return;
    if (ai.aiRows.length === 0 || ai.aiHeaders.length === 0) return;
    const completionKey =
      (typeof ai.currentAiLogId === 'string' && ai.currentAiLogId.trim().length > 0 ? ai.currentAiLogId : null) ||
      (selectedFile ? `${selectedFile.name}-${selectedFile.size}-${selectedFile.lastModified}` : null) ||
      null;
    if (!completionKey) return;
    if (lastCompletionKeyRef.current === completionKey) return;
    lastCompletionKeyRef.current = completionKey;
    setShowCompletionModal(true);
  }, [ai.aiAnalysisState, ai.aiHeaders.length, ai.aiRows.length, ai.currentAiLogId, selectedFile]);

  const syncScroll = () => {
    const source = pdfScrollRef.current;
    const target = aiScrollRef.current;
    if (!source || !target) return;
    const sourceMax = source.scrollHeight - source.clientHeight || 1;
    const targetMax = target.scrollHeight - target.clientHeight;
    const ratio = sourceMax > 0 ? source.scrollTop / sourceMax : 0;
    target.scrollTop = ratio * targetMax;
  };

  const handleFile = async (file: File) => {
    try {
      if (selectedFile) {
        const prevFingerprint = getFileFingerprint(selectedFile);
        const nextFingerprint = getFileFingerprint(file);
        if (
          prevFingerprint.name !== nextFingerprint.name ||
          prevFingerprint.size !== nextFingerprint.size ||
          prevFingerprint.lastModified !== nextFingerprint.lastModified ||
          prevFingerprint.type !== nextFingerprint.type
        ) {
          removeValidatorState(prevFingerprint);
        }
      }
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);

      setHeaders([]);
      setRows([]);
      setHasDownloaded(false);
      setFileName(file.name);
      setSelectedFile(file);
      setPdfMeta({ pages: null, hasText: null, isChecking: true });

      const url = URL.createObjectURL(file);
      setPdfUrl(url);

      try {
        const pdfjsLib = await loadPdfJs();
        const data = await file.arrayBuffer();
        const loadingTask = pdfjsLib.getDocument({ data });
        const pdf = await loadingTask.promise;
        const pages = typeof pdf?.numPages === 'number' ? pdf.numPages : null;
        const page = await pdf.getPage(1);
        const content = await page.getTextContent();
        const items = Array.isArray((content as { items?: unknown }).items) ? ((content as { items: unknown[] }).items as unknown[]) : [];
        const sampleText = items
          .map((it) => (typeof it === 'object' && it && 'str' in it ? String((it as { str?: unknown }).str ?? '') : ''))
          .join(' ')
          .trim();
        const hasText = sampleText.length >= 20;
        setPdfMeta({ pages, hasText });
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : 'Error al leer el PDF';
        setPdfMeta({ pages: null, hasText: null });
        if (/password|encrypted|protected/i.test(msg)) {
          showError('PDF protegido. Intenta con otro archivo.');
        }
      }

      await ai.handleFileSelected(file);
      await startLocalAnalysis(file);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Error desconocido';
      ai.setVerifyError(msg);
      showError(msg);
    }
  };

  const handleDownloadCSV = () => {
    setHasDownloaded(true);
    const lines = [];
    lines.push(headers.map(h => `"${h.replace(/"/g, '""')}"`).join(','));
    for (const r of rows) {
      lines.push(r.map(c => `"${c.replace(/"/g, '""')}"`).join(','));
    }
    const csv = lines.join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = (fileName ? fileName.replace(/\.pdf$/i, '') : 'tabla') + '.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleClearFile = () => {
    if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    setPdfUrl(null);
    setSelectedFile(null);
    setFileName('');
    setHeaders([]);
    setRows([]);
    setPdfMeta(null);
    setHasDownloaded(false);
  };

  const aiResultsTableProps = {
    aiHeaders: ai.aiHeaders,
    aiRows: ai.aiRows,
    hasActiveFilters: ai.hasActiveFilters,
    isFilterPending: ai.isFilterPending,
    visibleRowIndices: ai.visibleRowIndices,
    descriptionFilter: ai.descriptionFilter,
    descriptionColIndex: ai.descriptionColIndex,
    onChangeDescriptionFilter: ai.handleDescriptionFilterChange,
    onClearFilters: ai.clearFilters,
    dateColIndex: ai.dateColIndex ?? null,
    dateOptions: ai.dateOptions,
    selectedDatesSet: ai.selectedDatesSet,
    normalizedQuery: ai.normalizedQuery,
    onToggleDateSelection: ai.toggleDateSelection,
    missingSelectedDatesCount: ai.missingSelectedDatesCount,
    invalidRows: ai.invalidRows,
    safeCurrentPage: ai.safeCurrentPage,
    totalPages: ai.totalPages,
    onPrevPage: () => ai.setCurrentPage(ai.safeCurrentPage - 1),
    onNextPage: () => ai.setCurrentPage(ai.safeCurrentPage + 1),
    dateFilterPresentation: 'popover' as const,
    onDownloadCsv: () => {
      setHasDownloaded(true);
      ai.handleDownloadAiCSV();
    },
    onRequestDeleteColumn: ai.requestDeleteColumn,
    onAddRowAfter: ai.addRowAfter,
    onDeleteRow: ai.deleteRow,
    editingCell: ai.editingCell,
    onChangeEditingValue: ai.handleChangeEditingValue,
    onSaveEditCell: ai.saveEditCell,
    onCancelEditCell: ai.cancelEditCell,
    onStartEditCell: ai.startEditCell,
  };

  const validatorAiResultsTableProps = {
    ...aiResultsTableProps,
    showCsvExport: false,
    showDescriptionFilter: false,
    dateFilterPresentation: 'popover' as const,
    showPagination: false,
  };

  const selectedFileFingerprint = React.useMemo(() => (selectedFile ? getFileFingerprint(selectedFile) : null), [selectedFile]);
  const validatorFingerprint = React.useMemo(
    () => selectedFileFingerprint ?? ai.hydratedAiSession?.meta.file ?? null,
    [ai.hydratedAiSession?.meta.file, selectedFileFingerprint]
  );

  const validatorTotalPages = Math.max(0, Math.floor(ai.totalPages));
  const showAiSpinnerCentered = ai.isAnalyzing && ai.aiRows.length === 0;

  useEffect(() => {
    if (!validatorFingerprint || validatorTotalPages <= 0) {
      setValidatorProgress(null);
      return;
    }

    const compute = () => {
      const stored = loadValidatorState(validatorFingerprint);
      if (!stored) {
        setValidatorProgress({ validated: 0, total: validatorTotalPages });
        return;
      }
      const normalized = normalizeValidatorState(stored, validatorTotalPages);
      const validated = normalized.validatedPages.reduce((acc, v) => acc + (v ? 1 : 0), 0);
      setValidatorProgress({ validated, total: normalized.totalPages });
    };

    compute();

    if (!showValidatorModal) return;

    const intervalId = window.setInterval(compute, 500);
    return () => window.clearInterval(intervalId);
  }, [showValidatorModal, validatorFingerprint, validatorTotalPages]);

  const selectedMatchesStored =
    !!selectedFile && !!ai.hydratedAiSession && ai.matchesActiveFile(selectedFile);

  const storedHasProgress =
    selectedMatchesStored &&
    ai.hydratedAiSession?.meta.status !== 'completed' &&
    ((ai.hydratedAiSession?.meta.processedParts ?? 0) > 0 ||
      (ai.hydratedAiSession?.meta.savedPartIndices?.length ?? 0) > 0);

  const shouldShowProgressControls = ai.isAnalyzing || (!!selectedFile && (ai.aiAnalysisState !== 'idle' || storedHasProgress));

  const displayTotalParts =
    typeof ai.totalParts === 'number' && ai.totalParts > 0
      ? ai.totalParts
      : selectedMatchesStored
        ? ai.hydratedAiSession?.meta.totalParts ?? null
        : null;

  const displayProcessedParts =
    (ai.processedParts ?? 0) > 0 ? ai.processedParts : selectedMatchesStored ? ai.hydratedAiSession?.meta.processedParts ?? 0 : 0;

  const hasTotalParts = typeof displayTotalParts === 'number' && displayTotalParts > 0;

  const canRestart =
    !!selectedFile &&
    ((ai.confirmedHeaders && ai.confirmedHeaders.length > 0) ||
      (selectedMatchesStored && (ai.hydratedAiSession?.meta.confirmedHeaders?.length ?? 0) > 0));

  const isValidationComplete = !!validatorProgress && validatorProgress.total > 0 && validatorProgress.validated >= validatorProgress.total;
  const hasDetectedRecords = ai.aiRows.length > 0;

  const hasDetectedHeaders = !!ai.headerCandidate;
  const hasConfirmedHeaders = (ai.confirmedHeaders?.length ?? 0) > 0;
  const hasAiAnalysisStarted = ai.aiAnalysisState !== 'idle' || ai.isAnalyzing;
  const isAiAnalysisCompleted = ai.aiAnalysisState === 'completed' && ai.aiHeaders.length > 0 && ai.aiRows.length > 0;
  const isValidationDone = isAiAnalysisCompleted && isValidationComplete;

  const extractorStep = !selectedFile
    ? 1
    : !hasDetectedHeaders && !hasConfirmedHeaders && !hasAiAnalysisStarted && ai.aiHeaders.length === 0
      ? 2
      : !hasConfirmedHeaders
        ? 3
        : !isValidationDone
          ? 4
          : 5;

  return (
    <Card className="w-full">
      <CardHeader>
        <ExtractorStepIndicator step={extractorStep} />
        <CardTitle className="text-2xl font-bold">Extractor PDF Estructurado</CardTitle>
        <CardDescription>Detecta columnas y filas usando posiciones del texto.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          <PdfLocalControls
            localProgress={localProgress}
            localAnalysisState={localAnalysisState}
            isProcessing={isProcessing}
            selectedFile={selectedFile}
            pdfMeta={pdfMeta}
            canDownloadCsv={headers.length > 0 && rows.length > 0}
            onSelectFile={(file) => {
              void handleFile(file);
            }}
            onClearFile={handleClearFile}
            onUseAi={() => {
              if (!selectedFile) return;
              void ai.handleAnalyzeWithAI();
            }}
            onShowHistoryIa={() => ai.setShowHistoryIa(true)}
            onPause={pauseLocalAnalysis}
            onStop={stopLocalAnalysis}
            onResume={resumeOrContinueLocalAnalysis}
            onRestart={() => {
              if (selectedFile) void handleFile(selectedFile);
            }}
            onDownloadCsv={handleDownloadCSV}
          />

          {ai.hydratedAiSession &&
            !ai.isAnalyzing &&
            (ai.hydratedAiSession.meta.status === 'stopped' || ai.hydratedAiSession.meta.status === 'failed') && (
              <AiAnalysisResumeBanner
                meta={ai.hydratedAiSession.meta}
                selectedFileMatches={!!selectedFile && ai.matchesActiveFile(selectedFile)}
                onResume={() => {
                  void ai.handleResumeAiAnalysis();
                }}
                onDiscard={ai.handleDiscardSavedAiAnalysis}
              />
            )}

          {ai.hydratedAiSession && !ai.isAnalyzing && ai.hydratedAiSession.meta.status === 'completed' && (
            <div className="border rounded-md p-3 bg-muted/20 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-medium truncate">Análisis guardado</div>
                  <div className="text-xs text-muted-foreground truncate">Archivo: {ai.hydratedAiSession.meta.file.name}</div>
                </div>
                <Badge variant="secondary" className="shrink-0">
                  Completado
                </Badge>
              </div>
              <div className="flex items-center justify-end gap-2">
                <Button
                  size="xs"
                  variant="destructive"
                  onClick={() => {
                    ai.handleDiscardSavedAiAnalysis();
                    if (validatorFingerprint) {
                      removeValidatorState(validatorFingerprint);
                      setValidatorProgress(validatorTotalPages > 0 ? { validated: 0, total: validatorTotalPages } : null);
                    }
                  }}
                >
                  Descartar análisis guardado
                </Button>
              </div>
            </div>
          )}

          <div className="border rounded-md p-3 space-y-3">
            <AiVerificationHeaderBar
              onOpenAdvancedSettings={() => setShowAdvancedSettings(true)}
              showTitle={!ai.confirmedHeaders}
            />
            {/* <div className="text-xs text-muted-foreground">
              Proveedor: {ai.selectedProvider === 'gemini' ? 'Gemini' : 'Kimi'} · Modelo: {ai.effectiveModelName}
            </div> */}
            <AdvancedAiSettingsDialog
              open={showAdvancedSettings}
              onOpenChange={setShowAdvancedSettings}
              settings={{
                temperature: ai.temperature,
                topP: typeof ai.topP === 'number' ? ai.topP : 1,
                stream: ai.stream,
              }}
              onSave={(next) => {
                try {
                  localStorage.setItem(ADVANCED_AI_SETTINGS_STORAGE_KEY, JSON.stringify(next));
                } catch {
                  return;
                }
                ai.setTemperature(next.temperature);
                ai.setTopP(next.topP);
                ai.setStream(next.stream);
                showSuccess('Configuración avanzada guardada');
              }}
            />
              <div className="mt-4 flex flex-col gap-2">
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="xs"
                  onClick={ai.handleAnalyzeWithAI}
                  disabled={!selectedFile || ai.isAnalyzing}
                  data-tour="pdfextract-ai-run"
                >
                  {ai.isAnalyzing
                    ? 'Analizando...'
                  : ai.confirmedHeaders
                    ? 'Analizar movimientos con IA'
                    : 'Detectar encabezado con IA'}
                </Button>
                {hasDetectedRecords && (
                  <Button
                    variant="outline"
                    size="xs"
                    onClick={() => setShowValidatorModal(true)}
                    disabled={ai.aiHeaders.length === 0}
                    data-tour="pdfextract-open-validator"
                  >
                    Validador
                  </Button>
                )}
                {hasDetectedRecords && validatorProgress && ai.aiHeaders.length > 0 && (
                  <Badge
                    variant={isValidationComplete ? 'secondary' : 'outline'}
                    className="text-xs font-medium px-2.5 py-1 rounded-full flex items-center gap-2"
                    data-tour="pdfextract-validation-progress"
                  >
                    <span className={`h-2 w-2 rounded-full ${isValidationComplete ? 'bg-green-500' : 'bg-amber-500'}`} />
                    <span>
                      Validación: {validatorProgress.validated}/{validatorProgress.total || 1}
                    </span>
                  </Badge>
                )}
              </div>

              {ai.headerCandidate && !ai.confirmedHeaders && (
                <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
                  <div className="border rounded-md p-3">
                    <div className="font-medium">3. Confirmar encabezados</div>
                    {/* <div className="font-semibold mb-2">Encabezados detectados</div> */}
                    <AiHeaderCandidateEditor
                      headerCandidate={ai.headerCandidate}
                      headerDraft={ai.headerDraft}
                      isAnalyzing={ai.isAnalyzing}
                      selectedFile={selectedFile}
                      onUpdateHeaderField={ai.updateHeaderField}
                      onDeleteHeaderField={ai.deleteHeaderField}
                      onAddHeaderField={ai.addHeaderField}
                      onConfirm={ai.confirmHeaderDraftAndAnalyze}
                    />
                  </div>
                  <div className="border rounded-md p-3 bg-muted/20 space-y-2">
                    <div className="font-semibold">Sugerencias</div>
                    <div className="text-sm text-muted-foreground">
                      Detectamos {ai.headerDraft?.length ?? ai.headerCandidate.length} columnas.
                    </div>
                    <div className="text-sm">
                      Recomendación: <span className="font-medium">Fecha</span> ·{' '}
                      <span className="font-medium">Descripción</span> · <span className="font-medium">Débito</span> ·{' '}
                      <span className="font-medium">Crédito</span> · <span className="font-medium">Saldo</span>
                    </div>
                  </div>
                </div>
              )}

              {shouldShowProgressControls && (
                <div className="sticky top-3 z-10 bg-background/80 backdrop-blur border rounded-md p-3">
                  <AiProgressControls
                    hasTotalParts={hasTotalParts}
                    displayProcessedParts={displayProcessedParts}
                    displayTotalParts={
                      typeof displayTotalParts === 'number' && displayTotalParts > 0
                        ? displayTotalParts
                        : Math.max(displayProcessedParts, 1)
                    }
                    isAnalyzing={ai.isAnalyzing}
                    aiAnalysisState={ai.aiAnalysisState}
                    canRestart={canRestart}
                    canViewDetail={!!ai.currentAiLogId}
                    onStop={ai.handleStopAiAnalysis}
                    onResume={ai.handleResumeAiAnalysis}
                    onRestart={ai.handleRestartAiAnalysis}
                    onCancel={ai.handleCancelAiAnalysis}
                    onViewDetail={ai.handleViewCurrentAiLogDetail}
                  />
                </div>
              )}
            </div>

            {ai.verifyMessage && <div className="text-sm text-green-600">{ai.verifyMessage}</div>}
            {ai.verifyError && <div className="text-sm text-destructive">{ai.verifyError}</div>}
            {ai.verifyDebugLog && (
              <div className="mt-2 text-xs bg-muted font-mono p-2 rounded max-h-40 overflow-auto whitespace-pre-wrap">
                {ai.verifyDebugLog}
              </div>
            )}

            <AiLogsDialog
              open={ai.showHistoryIa}
              onOpenChange={ai.setShowHistoryIa}
              aiLogs={ai.aiLogs}
              analysisRuns={analysisRuns}
              currentRunId={currentRunId}
              focusAiLogId={ai.focusAiLogId}
            />

            <PdfValidatorDialog
              open={showValidatorModal}
              onOpenChange={setShowValidatorModal}
              pdfUrl={pdfUrl}
              fileFingerprint={validatorFingerprint}
              aiTableProps={validatorAiResultsTableProps}
              onSetCurrentPage={ai.setCurrentPage}
              pdfScrollRef={pdfScrollRef}
              aiScrollRef={aiScrollRef}
              onPdfScroll={syncScroll}
            />

            <Dialog open={showCompletionModal} onOpenChange={setShowCompletionModal}>
              <DialogContent className="max-w-lg">
                <DialogHeader>
                  <DialogTitle>Proceso completado</DialogTitle>
                  <DialogDescription>
                    Se generó la tabla con IA. Puedes validar el resultado o exportarlo.
                  </DialogDescription>
                </DialogHeader>
                <div className="grid grid-cols-2 gap-3">
                  <div className="border rounded-md p-3">
                    <div className="text-xs text-muted-foreground">Archivo</div>
                    <div className="text-sm font-medium truncate">{selectedFile?.name || fileName || '—'}</div>
                  </div>
                  <div className="border rounded-md p-3">
                    <div className="text-xs text-muted-foreground">Modelo</div>
                    <div className="text-sm font-medium truncate">gemini-2.5-flash</div>
                  </div>
                  <div className="border rounded-md p-3">
                    <div className="text-xs text-muted-foreground">Filas</div>
                    <div className="text-sm font-medium">{ai.aiRows.length}</div>
                  </div>
                  <div className="border rounded-md p-3">
                    <div className="text-xs text-muted-foreground">Columnas</div>
                    <div className="text-sm font-medium">{ai.aiHeaders.length}</div>
                  </div>
                  <div className="border rounded-md p-3 col-span-2">
                    <div className="text-xs text-muted-foreground">Montos inválidos</div>
                    <div className="text-sm font-medium">{ai.invalidRows.length}</div>
                  </div>
                </div>
                <DialogFooter>
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() => {
                      setShowCompletionModal(false);
                      setShowValidatorModal(true);
                    }}
                    disabled={ai.aiHeaders.length === 0}
                  >
                    Ir al Validador
                  </Button>
                  <Button
                    type="button"
                    size="xs"
                    onClick={() => {
                      setHasDownloaded(true);
                      ai.handleDownloadAiCSV();
                    }}
                    disabled={ai.aiHeaders.length === 0 || ai.aiRows.length === 0}
                  >
                    Exportar CSV IA
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>

            {showAiSpinnerCentered && (
              <div className="flex items-center justify-center border rounded-md py-14">
                <Loader2 className="h-10 w-10 animate-spin text-muted-foreground" />
              </div>
            )}
            
            {!showAiSpinnerCentered && ai.aiHeaders.length > 0 && (
              <div className="space-y-3" data-tour="pdfextract-results">
                <div className="font-medium"></div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="secondary" className="rounded-full">
                      Filas: {ai.aiRows.length}
                    </Badge>
                    <Badge variant={ai.invalidRows.length > 0 ? 'destructive' : 'secondary'} className="rounded-full">
                      Montos inválidos: {ai.invalidRows.length}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      onClick={() => navigate('/conciliacion-bancaria')}
                      data-tour="pdfextract-go-recon"
                      disabled={ai.aiAnalysisState !== 'completed' || ai.aiRows.length === 0}
                    >
                      Ir a conciliación
                    </Button>
                  </div>
                </div>
                <AiResultsTable {...aiResultsTableProps} />
              </div>
            )}

            <AlertDialog
              open={ai.showDeleteColumnModal}
              onOpenChange={(open) => {
                if (!open) ai.cancelDeleteColumn();
              }}
            >
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Eliminar columna</AlertDialogTitle>
                  <AlertDialogDescription>
                    Esta acción eliminará la columna seleccionada y todos sus valores de la tabla de IA.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel onClick={ai.cancelDeleteColumn}>Cancelar</AlertDialogCancel>
                  <AlertDialogAction className="bg-red-600 hover:bg-red-700" onClick={ai.confirmDeleteColumn}>
                    Eliminar
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default PdfStructuredExtractor;
