import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Loader2 } from 'lucide-react';
import * as XLSX from 'xlsx';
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
import { useSimpleTable } from '@/pages/bank-reconciliation/hooks/useSimpleTable';
import { dismissToast, showError, showLoading, showSuccess } from '@/utils/toast';

const ADVANCED_AI_SETTINGS_STORAGE_KEY = 'pdf-structured-extractor:advanced-ai-settings:v1';
const EXCEL_STEPS = [
  { id: 1, label: 'Subir' },
  { id: 2, label: 'Confirmar encabezados' },
  { id: 3, label: 'Descargar' },
];

const PdfStructuredExtractor: React.FC<{
  onFileKindChange?: (kind: 'pdf' | 'excel' | null) => void;
}> = ({ onFileKindChange }) => {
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
  const [fileKind, setFileKind] = useState<'pdf' | 'excel' | null>(null);
  const [isExcelParsing, setIsExcelParsing] = useState<boolean>(false);
  const [excelHeaderCandidate, setExcelHeaderCandidate] = useState<string[] | null>(null);
  const [excelHeaderDraft, setExcelHeaderDraft] = useState<string[] | null>(null);
  const [excelDataRows, setExcelDataRows] = useState<string[][]>([]);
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

    let hasSeen = false;
    try {
      const raw = localStorage.getItem('pdf-structured-extractor:completion-seen:v1') || '[]';
      const set = JSON.parse(raw) as unknown;
      if (Array.isArray(set)) {
        hasSeen = set.includes(completionKey);
      }
    } catch {
      hasSeen = false;
    }
    if (hasSeen) {
      lastCompletionKeyRef.current = completionKey;
      return;
    }

    lastCompletionKeyRef.current = completionKey;
    setShowCompletionModal(true);
    try {
      const raw = localStorage.getItem('pdf-structured-extractor:completion-seen:v1') || '[]';
      const set = JSON.parse(raw) as unknown;
      const arr = Array.isArray(set) ? set : [];
      arr.push(completionKey);
      localStorage.setItem('pdf-structured-extractor:completion-seen:v1', JSON.stringify(arr.slice(-50)));
    } catch {
      // ignore
    }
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

  const detectKind = (file: File): 'pdf' | 'excel' | 'unknown' => {
    const lower = file.name.toLowerCase();
    if (lower.endsWith('.pdf') || file.type === 'application/pdf') return 'pdf';
    if (
      lower.endsWith('.xlsx') ||
      lower.endsWith('.xls') ||
      file.type === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
      file.type === 'application/vnd.ms-excel'
    ) {
      return 'excel';
    }
    return 'unknown';
  };

  const parseExcelForTable = async (file: File): Promise<{ header: string[]; rows: string[][] }> => {
    const data = await file.arrayBuffer();
    const workbook = XLSX.read(data, { type: 'array', cellDates: true });
    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) throw new Error('El Excel no tiene hojas');
    const worksheet = workbook.Sheets[firstSheetName];
    const rawRows = XLSX.utils.sheet_to_json(worksheet, { header: 1, raw: false, defval: '' }) as unknown[][];
    const rows = rawRows.map(r => (Array.isArray(r) ? r.map(cell => String(cell ?? '').trim()) : []));
    const trimmedRows = rows.filter(r => r.some(cell => (cell || '').trim() !== ''));
    if (trimmedRows.length === 0) throw new Error('El Excel está vacío');

    const keywords = ['fecha', 'date', 'concepto', 'descripcion', 'descripción', 'monto', 'amount', 'credito', 'crédito', 'debito', 'débito', 'saldo', 'balance'];
    const maxScan = Math.min(trimmedRows.length, 25);
    let headerIndex = -1;
    for (let i = 0; i < maxScan; i++) {
      const line = (trimmedRows[i] || []).join(' ').toLowerCase();
      const matches = keywords.filter(k => line.includes(k)).length;
      if (matches >= 2) {
        headerIndex = i;
        break;
      }
    }
    if (headerIndex < 0) {
      headerIndex = trimmedRows.findIndex(r => r.filter(c => (c || '').trim() !== '').length >= 2);
    }
    if (headerIndex < 0) throw new Error('No se pudo detectar el encabezado en el Excel');

    const baseHeaderRow = trimmedRows[headerIndex] || [];
    const header = baseHeaderRow.map((cell, idx) => (cell || '').trim() || `Columna ${idx + 1}`);
    const dataRows = trimmedRows
      .slice(headerIndex + 1)
      .filter(r => r.some(cell => (cell || '').trim() !== ''))
      .map(r => {
        const next = header.map((_, idx) => String(r[idx] ?? '').trim());
        return next;
      });

    if (header.length === 0) throw new Error('No se encontraron columnas en el encabezado del Excel');
    return { header, rows: dataRows };
  };

  const updateExcelHeaderField = (index: number, value: string) => {
    setExcelHeaderDraft(prev => {
      if (!prev) return prev;
      const next = [...prev];
      next[index] = value;
      return next;
    });
  };

  const deleteExcelHeaderField = (index: number) => {
    setExcelHeaderDraft(prev => {
      if (!prev) return prev;
      return prev.filter((_, i) => i !== index);
    });
    setExcelDataRows(prev => prev.map(row => row.filter((_, i) => i !== index)));
  };

  const addExcelHeaderField = () => {
    setExcelHeaderDraft(prev => {
      const base = prev || [];
      return [...base, `Columna ${base.length + 1}`];
    });
    setExcelDataRows(prev => prev.map(row => [...row, '']));
  };

  const confirmExcelHeaders = async () => {
    const draft = excelHeaderDraft || excelHeaderCandidate;
    if (!draft || draft.length === 0) {
      showError('No hay encabezados para confirmar');
      return;
    }
    setHeaders(draft);
    setRows(excelDataRows.map(r => draft.map((_, idx) => String(r[idx] ?? '').trim())));
    setExcelHeaderCandidate(null);
    setExcelHeaderDraft(null);
    showSuccess('Encabezados confirmados');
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
      setExcelHeaderCandidate(null);
      setExcelHeaderDraft(null);
      setExcelDataRows([]);
      setIsExcelParsing(false);

      const kind = detectKind(file);
      const nextKind = kind === 'unknown' ? null : kind;
      setFileKind(nextKind);
      onFileKindChange?.(nextKind);

      if (kind === 'pdf') {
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
        return;
      }

      setPdfUrl(null);
      setPdfMeta(null);
      stopLocalAnalysis();
      ai.handleDiscardSavedAiAnalysis();

      if (kind === 'excel') {
        setIsExcelParsing(true);
        try {
          const parsed = await parseExcelForTable(file);
          setExcelHeaderCandidate(parsed.header);
          setExcelHeaderDraft(parsed.header);
          setExcelDataRows(parsed.rows);
          showSuccess(`Excel cargado: ${parsed.rows.length} filas, ${parsed.header.length} columnas`);
        } finally {
          setIsExcelParsing(false);
        }
        return;
      }

      showError('Formato no soportado. Usa PDF o Excel.');
      onFileKindChange?.(null);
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
    setFileKind(null);
    onFileKindChange?.(null);
    setIsExcelParsing(false);
    setExcelHeaderCandidate(null);
    setExcelHeaderDraft(null);
    setExcelDataRows([]);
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
    : fileKind === 'excel'
      ? headers.length === 0
        ? 2
        : 3
      : !hasDetectedHeaders && !hasConfirmedHeaders && !hasAiAnalysisStarted && ai.aiHeaders.length === 0
        ? 2
        : !hasConfirmedHeaders
          ? 3
          : !isValidationDone
            ? 4
            : 5;

  const excelTable = useSimpleTable({
    headers,
    rows,
    setHeaders,
    setRows,
    fileName,
    pageSize: 25,
    showFilters: true,
  });

  return (
    <Card className="w-full">
      <CardHeader>
        <ExtractorStepIndicator step={extractorStep} steps={fileKind === 'excel' ? EXCEL_STEPS : undefined} />
        <CardTitle className="text-2xl font-bold">Extractor PDF/Excel Estructurado</CardTitle>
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
            showHistoryIa={fileKind !== 'excel'}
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

          {fileKind === 'excel' && selectedFile && (
            <div className="border rounded-md p-3 space-y-3">
              <div className="font-medium">2. Confirmar encabezados</div>
              {isExcelParsing && (
                <div className="flex items-center justify-center border rounded-md py-10">
                  <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                </div>
              )}
              {!isExcelParsing && excelHeaderDraft && (
                <AiHeaderCandidateEditor
                  headerCandidate={excelHeaderDraft}
                  headerDraft={excelHeaderDraft}
                  isAnalyzing={isExcelParsing}
                  selectedFile={selectedFile}
                  onUpdateHeaderField={updateExcelHeaderField}
                  onDeleteHeaderField={deleteExcelHeaderField}
                  onAddHeaderField={addExcelHeaderField}
                  onConfirm={confirmExcelHeaders}
                  helperText="Encabezado detectado en el Excel. Revísalo y confirma para continuar."
                  confirmLabel="Confirmar encabezado"
                />
              )}
              {!isExcelParsing && !excelHeaderDraft && excelHeaderCandidate && headers.length === 0 && (
                <AiHeaderCandidateEditor
                  headerCandidate={excelHeaderCandidate}
                  headerDraft={excelHeaderDraft}
                  isAnalyzing={isExcelParsing}
                  selectedFile={selectedFile}
                  onUpdateHeaderField={updateExcelHeaderField}
                  onDeleteHeaderField={deleteExcelHeaderField}
                  onAddHeaderField={addExcelHeaderField}
                  onConfirm={confirmExcelHeaders}
                  helperText="Encabezado detectado en el Excel. Revísalo y confirma para continuar."
                  confirmLabel="Confirmar encabezado"
                />
              )}
              {!isExcelParsing && headers.length > 0 && !excelHeaderDraft && (
                <div className="flex items-center justify-start">
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    data-tour="excel-reconfirm-headers"
                    onClick={() => {
                      setExcelHeaderCandidate(headers);
                      setExcelHeaderDraft(headers);
                    }}
                  >
                    Volver a Confirmar encabezados
                  </Button>
                </div>
              )}
            </div>
          )}

          {fileKind === 'excel' && headers.length > 0 && rows.length > 0 && (
            <div className="space-y-3" data-tour="pdfextract-results">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="secondary" className="rounded-full">
                    Filas: {rows.length}
                  </Badge>
                  <Badge variant="secondary" className="rounded-full">
                    Columnas: {headers.length}
                  </Badge>
                </div>
              </div>
              <AiResultsTable
                aiHeaders={excelTable.aiHeaders}
                aiRows={excelTable.aiRows}
                hasActiveFilters={excelTable.hasActiveFilters}
                isFilterPending={excelTable.isFilterPending}
                visibleRowIndices={excelTable.visibleRowIndices}
                descriptionFilter={excelTable.descriptionFilter}
                descriptionColIndex={excelTable.descriptionColIndex}
                onChangeDescriptionFilter={excelTable.onChangeDescriptionFilter}
                onClearFilters={excelTable.onClearFilters}
                dateColIndex={excelTable.dateColIndex}
                dateOptions={excelTable.dateOptions}
                selectedDatesSet={excelTable.selectedDatesSet}
                normalizedQuery={excelTable.normalizedQuery}
                onToggleDateSelection={excelTable.onToggleDateSelection}
                missingSelectedDatesCount={excelTable.missingSelectedDatesCount}
                invalidRows={excelTable.invalidRows}
                safeCurrentPage={excelTable.safeCurrentPage}
                totalPages={excelTable.totalPages}
                onPrevPage={excelTable.onPrevPage}
                onNextPage={excelTable.onNextPage}
                dateFilterPresentation="popover"
                onDownloadCsv={() => {
                  setHasDownloaded(true);
                  excelTable.onDownloadCsv();
                }}
                onRequestDeleteColumn={excelTable.onRequestDeleteColumn}
                onAddRowAfter={excelTable.onAddRowAfter}
                onDeleteRow={excelTable.onDeleteRow}
                editingCell={excelTable.editingCell}
                onChangeEditingValue={excelTable.onChangeEditingValue}
                onSaveEditCell={excelTable.onSaveEditCell}
                onCancelEditCell={excelTable.onCancelEditCell}
                onStartEditCell={excelTable.onStartEditCell}
                csvExportLabel="Exportar CSV"
              />
            </div>
          )}

          {fileKind !== 'excel' && (
            <>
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
            </>
          )}
        </div>
      </CardContent>
    </Card>
  );
};

export default PdfStructuredExtractor;
