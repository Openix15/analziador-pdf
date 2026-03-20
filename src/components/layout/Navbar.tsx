import React, { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { LocalStorageMonitor } from '@/components/pdf-structured-extractor/LocalStorageMonitor';
import GeminiApiKeyConfig from '@/components/GeminiApiKeyConfig';
import { settingsDb, type AiProviderId } from '@/lib/localDb';
import { showSuccess } from '@/utils/toast';
import { CircleHelp, LogOut, Settings } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { dispatchTourStart } from '@/components/tour/tourEvents';
import { useAuth } from '@/auth/AuthContext';

const AI_PREFS_STORAGE_KEY = 'pdf-structured-extractor:ai-preferences:v1';
const AI_PREFS_CHANGED_EVENT = 'pdf-structured-extractor:ai-preferences:changed';
const CREDIT_LIMIT = 100;
const AI_PROCESSED_PARTS_STORAGE_KEY = 'finanzas360:ai-processed-parts:v1';
const AI_PROCESSED_PARTS_CHANGED_EVENT = 'finanzas360:ai-processed-parts-changed';
const GEMINI_QUOTA_CONSUMED_EVENT = 'finanzas360:gemini-quota-consumed';

type AiPrefs = {
  provider: AiProviderId;
  modelId: string;
  customModel: string;
};

function readAiPrefs(): AiPrefs | null {
  const raw = localStorage.getItem(AI_PREFS_STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const p = parsed as { provider?: unknown; modelId?: unknown; customModel?: unknown };
    if (p.provider !== 'gemini' && p.provider !== 'kimi') return null;
    return {
      provider: p.provider,
      modelId: typeof p.modelId === 'string' ? 'gemini-2.5-flash' : '',
      customModel: typeof p.customModel === 'string' ? p.customModel : '',
    };
  } catch {
    return null;
  }
}

function resolveDefaultModelId(models: Array<{ id: string; provider: AiProviderId }>, provider: AiProviderId) {
  if (models.length === 0) return '';
  if (provider === 'gemini') {
    const preferred = models.find((m) => m.provider === 'gemini' && m.id === 'gemini-2.5-pro');
    if (preferred) return preferred.id;
  }
  const firstForProvider = models.find((m) => m.provider === provider);
  if (firstForProvider) return firstForProvider.id;
  return models[0]?.id ?? '';
}

const Navbar: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, profile, signOut } = useAuth();
  const email = profile?.email || user?.email || null;
  const [openSettings, setOpenSettings] = useState(false);
  const [openQuotaDialog, setOpenQuotaDialog] = useState(false);
  const [quotaMessage, setQuotaMessage] = useState('La cuota por hoy se ha consumido.');
  const [aiProcessedParts, setAiProcessedParts] = useState<number>(() => {
    try {
      const raw = localStorage.getItem(AI_PROCESSED_PARTS_STORAGE_KEY);
      const n = raw ? Number(raw) : 0;
      return Number.isFinite(n) ? n : 0;
    } catch {
      return 0;
    }
  });

  const models = useMemo(() => settingsDb.getAiModels(), []);
  const aiLogs = settingsDb.getAiLogs();
  const safeAiLogs = useMemo(() => (Array.isArray(aiLogs) ? aiLogs : []), [aiLogs]);
  const creditAvaiable = useMemo(
    () => `Crédito disponible ${profile?.available_credit ?? 0}/${CREDIT_LIMIT}`,
    [profile?.available_credit],
  );
  const [provider, setProvider] = useState<AiProviderId>('gemini');
  const [modelId, setModelId] = useState<string>('');
  const [customModel, setCustomModel] = useState<string>('');

  const saveAiPrefs = (next: { provider: AiProviderId; modelId: string; customModel: string }) => {
    try {
      localStorage.setItem(AI_PREFS_STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event(AI_PREFS_CHANGED_EVENT));
    } catch {
      return;
    }
  };

  useEffect(() => {
    const prefs = readAiPrefs();
    const initialProvider = prefs?.provider ?? 'gemini';
    const initialModelId = prefs?.modelId ?? '';
    const resolvedModelId =
      models.some((m) => m.provider === initialProvider && m.id === initialModelId)
        ? initialModelId
        : resolveDefaultModelId(models, initialProvider);
    const nextCustomModel = prefs?.customModel ?? '';

    if (!prefs) {
      saveAiPrefs({ provider: initialProvider, modelId: resolvedModelId, customModel: nextCustomModel });
    }

    setProvider(initialProvider);
    setModelId(resolvedModelId);
    setCustomModel(nextCustomModel);
  }, [models]);

  useEffect(() => {
    if (!openSettings) return;
    const prefs = readAiPrefs();
    if (!prefs) return;
    const resolvedModelId =
      models.some((m) => m.provider === prefs.provider && m.id === prefs.modelId)
        ? prefs.modelId
        : resolveDefaultModelId(models, prefs.provider);
    setProvider(prefs.provider);
    setModelId(resolvedModelId);
    setCustomModel(prefs.customModel ?? '');
  }, [openSettings, models]);

  useEffect(() => {
    if (models.length === 0) return;
    const available = models.filter((m) => m.provider === provider);
    if (available.length === 0) return;
    const exists = available.some((m) => m.id === modelId);
    if (!exists) setModelId(resolveDefaultModelId(models, provider));
  }, [models, modelId, provider]);

  useEffect(() => {
    const refresh = () => {
      try {
        const raw = localStorage.getItem(AI_PROCESSED_PARTS_STORAGE_KEY);
        const n = raw ? Number(raw) : 0;
        setAiProcessedParts(Number.isFinite(n) ? n : 0);
      } catch {
        setAiProcessedParts(0);
      }
    };
    window.addEventListener(AI_PROCESSED_PARTS_CHANGED_EVENT, refresh);
    return () => window.removeEventListener(AI_PROCESSED_PARTS_CHANGED_EVENT, refresh);
  }, []);

  useEffect(() => {
    const handler = (event: Event) => {
      const e = event as CustomEvent<{ message?: unknown }>;
      const message = typeof e.detail?.message === 'string' ? e.detail.message : 'La cuota por hoy se ha consumido.';
      setQuotaMessage(message);
      setOpenQuotaDialog(true);
    };
    window.addEventListener(GEMINI_QUOTA_CONSUMED_EVENT, handler as EventListener);
    return () => window.removeEventListener(GEMINI_QUOTA_CONSUMED_EVENT, handler as EventListener);
  }, []);

  const handleLogout = () => {
    signOut().finally(() => {
      navigate("/login", { replace: true });
    });
  };

  const tabsValue = location.pathname === '/' ? 'home' : location.pathname.startsWith('/conciliacion-bancaria') ? 'reconciliation' : 'pdf';
  const canShowTour = location.pathname.startsWith('/pdf-extract') || location.pathname.startsWith('/conciliacion-bancaria');

  return (
    <nav className="sticky top-0 z-50 bg-primary text-primary-foreground p-4 shadow-md">
      <div className="container mx-auto flex justify-between items-center gap-4">
        <button type="button" className="text-2xl font-bold" onClick={() => navigate('/')}>
          Finanzas 360
        </button>
        <div className="flex items-center gap-3">
          {email ? <div className="text-sm text-primary-foreground/90">{email}</div> : null}
          {/* {profile ? (
            <div className="text-sm text-primary-foreground/90">Crédito: {profile.available_credit}</div>
          ) : null} */}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="secondary"
                size="icon"
                onClick={() => setOpenSettings(true)}
                aria-label="Configuración"
              >
                <Settings className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Configuración</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="secondary"
                size="icon"
                disabled={!canShowTour}
                onClick={() => {
                  if (location.pathname.startsWith('/pdf-extract')) dispatchTourStart('pdf');
                  if (location.pathname.startsWith('/conciliacion-bancaria')) dispatchTourStart('reconciliation');
                }}
                aria-label="Ver guía"
              >
                <CircleHelp className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>{canShowTour ? 'Ver guía' : 'Guía no disponible en esta pantalla'}</TooltipContent>
          </Tooltip>
          <Button type="button" variant="secondary" size="sm" onClick={handleLogout}>
            <LogOut className="mr-2 h-4 w-4" />
            Logout
          </Button>
          {creditAvaiable ? <div className="text-sm text-primary-foreground/90">{creditAvaiable}</div> : null}
        </div>
      </div>
      <div className="container mx-auto mt-3 flex justify-center">
        <Tabs
          value={tabsValue}
          onValueChange={(value) => {
            navigate(value === 'home' ? '/' : value === 'pdf' ? '/pdf-extract' : '/conciliacion-bancaria');
          }}
        >
          <TabsList className="bg-primary-foreground/10 text-primary-foreground">
            <TabsTrigger
              value="home"
              className="data-[state=active]:bg-primary-foreground data-[state=active]:text-primary"
            >
              Inicio
            </TabsTrigger>
            <TabsTrigger
              value="pdf"
              className="data-[state=active]:bg-primary-foreground data-[state=active]:text-primary"
            >
              PDF Extractor
            </TabsTrigger>
            <TabsTrigger
              value="reconciliation"
              className="data-[state=active]:bg-primary-foreground data-[state=active]:text-primary"
            >
              Conciliación Bancaria
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>
      <Dialog open={openSettings} onOpenChange={setOpenSettings}>
        <DialogContent className="max-w-2xl w-[calc(100%-2rem)] max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Configuración</DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            <LocalStorageMonitor defaultOpen />
            {/* <GeminiApiKeyConfig /> */}

            <div className="border rounded-md p-3 space-y-3">
              <div className="font-semibold">Verificación con IA</div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <Label>Proveedor</Label>
                  <Select
                    disabled={true}
                    value={provider}
                    onValueChange={(val) => {
                      const nextProvider = val as AiProviderId;
                      const nextModelId = resolveDefaultModelId(models, nextProvider);
                      setProvider(nextProvider);
                      setCustomModel('');
                      setModelId(nextModelId);
                    }}
                  >
                    <SelectTrigger className="mt-1">
                      <SelectValue placeholder="Selecciona proveedor" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="gemini">Gemini</SelectItem>
                      <SelectItem value="kimi">Kimi</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Modelo</Label>
                  <Select
                    disabled={true}
                    value={modelId || undefined}
                    onValueChange={(val) => {
                      setModelId(val);
                      setCustomModel('');
                    }}
                  >
                    <SelectTrigger className="mt-1">
                      <SelectValue placeholder="Selecciona modelo" />
                    </SelectTrigger>
                    <SelectContent>
                      {models
                        .filter((m) => m.provider === provider)
                        .map((m) => (
                          <SelectItem key={m.id} value={m.id}>
                            {m.label} ({m.model})
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div>
                <Label htmlFor="custom-model-navbar">Modelo personalizado</Label>
                <Input
                  disabled={true}
                  id="custom-model-navbar"
                  type="text"
                  value={customModel}
                  onChange={(e) => setCustomModel(e.target.value)}
                  placeholder={provider === 'gemini' ? 'gemini-2.5-flash' : 'kimi-k2-turbo-preview'}
                />
              </div>
              <div className="flex justify-end">
                <Button
                  type="button"
                  variant="default"
                  onClick={() => {
                    saveAiPrefs({ provider, modelId, customModel });
                    showSuccess('Preferencias de IA guardadas');
                  }}
                >
                  Guardar
                </Button>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={openQuotaDialog} onOpenChange={setOpenQuotaDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cuota consumida</AlertDialogTitle>
            <AlertDialogDescription>{quotaMessage}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction
              onClick={() => {
                setOpenQuotaDialog(false);
              }}
            >
              OK
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </nav>
  );
};

export default Navbar;
