import React, {useEffect, useRef, useState} from 'react';
import {
  Camera,
  Download,
  FileText,
  Film,
  Mic,
  Scale,
  ShieldCheck,
  Square,
  SwitchCamera,
  Upload,
  X,
} from 'lucide-react';
import {AppRole, DictamenData, SERVICE_LABELS, ServiceRequest} from '../types/libra';
import {useLibra} from '../services/LibraContext';
import {uploadEvidenceToStorage} from '../services/supabaseConfig';
import {buildDefaultDictamen, downloadDictamenPDF} from '../utils/pdfDictamen';
import {formatCoords, formatDateTimeMX} from '../utils/geo';

interface EvidenceDictamenPanelProps {
  service: ServiceRequest;
  actorRole: AppRole;
  actorName: string;
  canEditDictamen: boolean;
}

async function compressPhotoToBlob(source: HTMLImageElement | HTMLVideoElement, maxDim = 1280): Promise<Blob> {
  const srcWidth = source instanceof HTMLVideoElement ? source.videoWidth || 960 : source.naturalWidth || 960;
  const srcHeight = source instanceof HTMLVideoElement ? source.videoHeight || 640 : source.naturalHeight || 640;
  const scale = Math.min(1, maxDim / Math.max(srcWidth, srcHeight));
  const width = Math.max(1, Math.round(srcWidth * scale));
  const height = Math.max(1, Math.round(srcHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas no disponible');
  }
  ctx.drawImage(source, 0, 0, width, height);

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('No se pudo comprimir la fotografía'));
      },
      'image/jpeg',
      0.78
    );
  });
}

async function compressImageFile(file: File): Promise<Blob> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = async () => {
      try {
        const compressed = await compressPhotoToBlob(img, 1280);
        resolve(compressed);
      } catch {
        resolve(file);
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}

export const EvidenceDictamenPanel: React.FC<EvidenceDictamenPanelProps> = ({
  service,
  actorRole,
  actorName,
  canEditDictamen,
}) => {
  const {addEvidence, saveDictamen, pushNotification} = useLibra();

  // Camera live viewfinder state
  const [cameraOpen, setCameraOpen] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [uploadingEvidence, setUploadingEvidence] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Audio recorder state
  const [recordingAudio, setRecordingAudio] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const recordSecondsRef = useRef(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  // Device permissions feedback
  const [permissionNotice, setPermissionNotice] = useState<string | null>(null);

  // Dictamen form state
  const [dictamenForm, setDictamenForm] = useState<DictamenData>(() =>
    buildDefaultDictamen(service)
  );

  useEffect(() => {
    setDictamenForm(buildDefaultDictamen(service));
  }, [service.id, service.dictamen]);

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraOpen(false);
  };

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, []);

  const openLiveCamera = async (mode: 'environment' | 'user' = facingMode) => {
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'Tu navegador no permite vista previa directa de cámara. Usa el botón Subir Foto para abrir la cámara nativa del dispositivo.'
      );
      return;
    }
    try {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {facingMode: mode, width: {ideal: 1280}, height: {ideal: 720}},
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      setPermissionNotice('Permiso de cámara concedido y activo.');
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      setCameraError(
        'No se pudo acceder a la cámara. Verifica los permisos del dispositivo o usa Subir Foto.'
      );
    }
  };

  const persistEvidenceBlob = async (
    blob: Blob,
    kind: 'photo' | 'video' | 'audio',
    title: string,
    mimeType: string,
    extension: string
  ) => {
    setUploadingEvidence(true);
    setCameraError(null);
    try {
      const uploaded = await uploadEvidenceToStorage(service.id, blob, kind, extension);
      if (!uploaded.storedInCloud && blob.size > 3.5 * 1024 * 1024) {
        setCameraError(
          'El archivo supera 3.5 MB y el bucket libra-evidences en Supabase Storage aún no está activo. Ejecuta el SQL de Storage o sube un clip más corto.'
        );
        return;
      }
      addEvidence(service.id, {
        type: kind,
        title,
        dataUrl: uploaded.url,
        mimeType,
        capturedByRole: actorRole,
        capturedByName: actorName,
      });
      if (uploaded.storedInCloud) {
        setPermissionNotice('Evidencia subida y respaldada en Supabase Storage.');
      }
    } catch {
      setCameraError('No se pudo procesar ni guardar la evidencia. Intenta de nuevo.');
    } finally {
      setUploadingEvidence(false);
    }
  };

  const handleCapturePhoto = async () => {
    const video = videoRef.current;
    if (!video) return;
    try {
      const blob = await compressPhotoToBlob(video, 1280);
      stopCamera();
      await persistEvidenceBlob(
        blob,
        'photo',
        `Fotografía del siniestro #${service.evidence.filter((e) => e.type === 'photo').length + 1}`,
        'image/jpeg',
        'jpg'
      );
    } catch {
      setCameraError('No se pudo capturar la fotografía.');
    }
  };

  const handleFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'photo' | 'video' | 'audio'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const extFromName = file.name.includes('.') ? file.name.split('.').pop() || '' : '';
    if (kind === 'photo') {
      const compressed = await compressImageFile(file);
      await persistEvidenceBlob(
        compressed,
        'photo',
        file.name || `Fotografía #${service.evidence.filter((ev) => ev.type === 'photo').length + 1}`,
        'image/jpeg',
        'jpg'
      );
      return;
    }

    const fallbackExt = kind === 'video' ? 'mp4' : 'webm';
    const fallbackMime = kind === 'video' ? 'video/mp4' : 'audio/webm';
    await persistEvidenceBlob(
      file,
      kind,
      file.name || `Evidencia ${kind}`,
      file.type || fallbackMime,
      extFromName || fallbackExt
    );
  };

  const toggleAudioRecording = async () => {
    if (recordingAudio) {
      recorderRef.current?.stop();
      setRecordingAudio(false);
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      pushNotification(
        'Micrófono no disponible',
        'Puedes subir un archivo de audio desde tu dispositivo.',
        'info'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({audio: true});
      setPermissionNotice('Permiso de micrófono concedido.');
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recordSecondsRef.current = 0;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const elapsedSeconds = Math.max(1, recordSecondsRef.current);
        const mimeType = recorder.mimeType || 'audio/webm';
        const ext = mimeType.includes('mp4') ? 'm4a' : mimeType.includes('ogg') ? 'ogg' : 'webm';
        const blob = new Blob(audioChunksRef.current, {type: mimeType});
        recordSecondsRef.current = 0;
        setRecordSeconds(0);
        void persistEvidenceBlob(
          blob,
          'audio',
          `Declaración de voz (${elapsedSeconds}s)`,
          mimeType,
          ext
        );
      };

      recorder.start();
      recorderRef.current = recorder;
      setRecordingAudio(true);
      setRecordSeconds(0);
      timerRef.current = window.setInterval(() => {
        recordSecondsRef.current += 1;
        setRecordSeconds(recordSecondsRef.current);
      }, 1000);
    } catch {
      setCameraError('Permiso de micrófono denegado. Habilítalo en tu navegador para grabar audio.');
    }
  };

  const handleRequestDevicePermissions = async () => {
    setCameraError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({video: true, audio: true});
      stream.getTracks().forEach((t) => t.stop());
      setPermissionNotice('Cámara y micrófono autorizados correctamente en este dispositivo.');
      pushNotification(
        'Permisos autorizados',
        'Cámara fotográfica y micrófono listos para capturar evidencias.',
        'success'
      );
    } catch {
      setCameraError(
        'No se otorgaron permisos de cámara/micrófono. Revisa la configuración de privacidad del navegador.'
      );
    }
  };

  const handleSaveAndDownload = (e: React.FormEvent) => {
    e.preventDefault();
    const updated: DictamenData = {
      ...dictamenForm,
      generatedAt: new Date().toISOString(),
      signedByProvider: dictamenForm.signedByProvider || actorName,
    };
    saveDictamen(service.id, updated);
    downloadDictamenPDF({...service, dictamen: updated});
  };

  return (
    <div className="space-y-6">
      {/* Service Header Strip */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-mono font-semibold text-[#004B9A]">{service.folio}</span>
            <span aria-hidden="true">·</span>
            <span>{SERVICE_LABELS[service.serviceType]}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{formatCoords(service.clientLocation)}</span>
          </div>
          <h3 className="mt-1 text-lg font-bold text-black">{service.incidentAddress}</h3>
          <p className="text-xs text-slate-600 mt-0.5">
            {service.clientName} · {service.vehicleSummary} ({service.vehiclePlate})
          </p>
        </div>

        <button
          type="button"
          onClick={() => downloadDictamenPDF(service)}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl bg-[#004B9A] text-white text-sm font-semibold hover:bg-[#003b7a] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-4 h-4" />
          <span>Descargar Dictamen PDF</span>
        </button>
      </div>

      {/* Evidence Capture Section */}
      <section className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h4 className="text-base font-bold text-black">
              Evidencias del Accidente (Fotos, Video y Audio)
            </h4>
            <p className="text-xs text-slate-600 mt-0.5">
              Captura directamente con la cámara y micrófono del dispositivo móvil o adjunta archivos.
            </p>
          </div>
          <button
            type="button"
            onClick={handleRequestDevicePermissions}
            className="inline-flex items-center justify-center gap-2 min-h-[40px] px-3.5 rounded-xl border border-[#0088DC] text-[#004B9A] text-xs font-semibold hover:bg-[#0088DC]/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Activar Cámara y Micrófono</span>
          </button>
        </div>

        {uploadingEvidence && (
          <p className="text-xs font-semibold text-[#004B9A] bg-[#0088DC]/10 border border-[#0088DC]/30 rounded-xl px-3.5 py-2">
            Comprimiendo y subiendo evidencia al expediente...
          </p>
        )}
        {permissionNotice && (
          <p className="text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2">
            {permissionNotice}
          </p>
        )}
        {cameraError && (
          <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2">
            {cameraError}
          </p>
        )}

        {/* Action Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => openLiveCamera(facingMode)}
            className="min-h-[52px] flex items-center justify-center gap-2 rounded-xl bg-[#004B9A] text-white text-sm font-semibold px-3 hover:bg-[#003b7a] transition-colors cursor-pointer"
          >
            <Camera className="w-4 h-4 shrink-0" />
            <span>Tomar Foto</span>
          </button>

          <label className="min-h-[52px] flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white text-black text-sm font-semibold px-3 hover:bg-slate-50 transition-colors cursor-pointer">
            <Upload className="w-4 h-4 shrink-0 text-[#0088DC]" />
            <span>Subir Foto</span>
            <input
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => handleFileUpload(e, 'photo')}
              className="hidden"
            />
          </label>

          <label className="min-h-[52px] flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white text-black text-sm font-semibold px-3 hover:bg-slate-50 transition-colors cursor-pointer">
            <Film className="w-4 h-4 shrink-0 text-[#0088DC]" />
            <span>Grabar / Subir Video</span>
            <input
              type="file"
              accept="video/*"
              capture="environment"
              onChange={(e) => handleFileUpload(e, 'video')}
              className="hidden"
            />
          </label>

          <button
            type="button"
            onClick={toggleAudioRecording}
            className={`min-h-[52px] flex items-center justify-center gap-2 rounded-xl text-sm font-semibold px-3 transition-colors cursor-pointer ${
              recordingAudio
                ? 'bg-red-600 text-white hover:bg-red-700'
                : 'border border-slate-300 bg-white text-black hover:bg-slate-50'
            }`}
          >
            {recordingAudio ? (
              <>
                <Square className="w-4 h-4 shrink-0" />
                <span className="font-mono tabular-nums">Detener ({recordSeconds}s)</span>
              </>
            ) : (
              <>
                <Mic className="w-4 h-4 shrink-0 text-[#004B9A]" />
                <span>Grabar Audio</span>
              </>
            )}
          </button>
        </div>

        {/* Live Camera Modal/Viewfinder */}
        {cameraOpen && (
          <div className="rounded-2xl overflow-hidden bg-black border border-slate-800">
            <div className="relative aspect-video max-h-[380px] w-full bg-black flex items-center justify-center">
              <video
                ref={videoRef}
                playsInline
                autoPlay
                muted
                className="w-full h-full object-cover"
              />
              <button
                type="button"
                onClick={stopCamera}
                className="absolute top-3 right-3 min-h-[40px] min-w-[40px] rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-black/80 cursor-pointer"
                aria-label="Cerrar cámara"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-3 bg-slate-950 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  const next = facingMode === 'environment' ? 'user' : 'environment';
                  setFacingMode(next);
                  openLiveCamera(next);
                }}
                className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-white/10 text-white text-xs font-semibold hover:bg-white/20 cursor-pointer"
              >
                <SwitchCamera className="w-4 h-4" />
                <span>Cambiar cámara</span>
              </button>
              <button
                type="button"
                onClick={handleCapturePhoto}
                className="inline-flex items-center gap-2 min-h-[44px] px-6 rounded-xl bg-[#0088DC] text-white text-sm font-bold hover:bg-[#0073ba] cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                <span>Capturar Fotografía</span>
              </button>
            </div>
          </div>
        )}

        {/* Evidence Gallery */}
        {service.evidence.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
            <p className="text-sm font-semibold text-slate-700">
              Aún no hay evidencias adjuntas en este expediente
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Toma fotografías de los daños, posición de vehículos, video panorámico o declaración de voz.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {service.evidence.map((ev) => (
              <div
                key={ev.id}
                className="rounded-xl border border-slate-200 bg-slate-50 overflow-hidden flex flex-col"
              >
                {ev.type === 'photo' && (
                  <img
                    src={ev.dataUrl}
                    alt={ev.title}
                    className="w-full h-44 object-cover bg-slate-200"
                  />
                )}
                {ev.type === 'video' && (
                  <video src={ev.dataUrl} controls className="w-full h-44 bg-black" />
                )}
                {ev.type === 'audio' && (
                  <div className="p-4 bg-white flex flex-col justify-center h-28">
                    <audio src={ev.dataUrl} controls className="w-full" />
                  </div>
                )}
                <div className="p-3 bg-white border-t border-slate-100">
                  <p className="text-xs font-bold text-black truncate">{ev.title}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {ev.capturedByName} · {formatDateTimeMX(ev.createdAt)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Automatic Traffic Dictamen & Deslinde Form */}
      <section className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-6">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <FileText className="w-5 h-5 text-[#004B9A]" />
            <div>
              <h4 className="text-base font-bold text-black">
                Dictamen de Tránsito y Deslinde Automático (PDF)
              </h4>
              <p className="text-xs text-slate-600">
                {canEditDictamen
                  ? 'Completa los datos periciales para emitir el documento oficial y habilitar asesoría legal.'
                  : 'Consulta la valoración técnica del siniestro y descarga tu dictamen oficial en PDF.'}
              </p>
            </div>
          </div>
          <span className="font-mono text-xs font-semibold text-[#004B9A]">
            {dictamenForm.folio}
          </span>
        </div>

        <form onSubmit={handleSaveAndDownload} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tipo de siniestro
              </label>
              <input
                type="text"
                disabled={!canEditDictamen}
                value={dictamenForm.incidentType}
                onChange={(e) => setDictamenForm({...dictamenForm, incidentType: e.target.value})}
                className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white disabled:bg-slate-50 px-3 text-sm text-black focus:border-[#0088DC] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Responsabilidad preliminar
              </label>
              <input
                type="text"
                disabled={!canEditDictamen}
                value={dictamenForm.preliminaryResponsibility}
                onChange={(e) =>
                  setDictamenForm({...dictamenForm, preliminaryResponsibility: e.target.value})
                }
                className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white disabled:bg-slate-50 px-3 text-sm text-black focus:border-[#0088DC] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Vehículo tercero involucrado
              </label>
              <input
                type="text"
                disabled={!canEditDictamen}
                value={dictamenForm.thirdPartyVehicle}
                onChange={(e) =>
                  setDictamenForm({...dictamenForm, thirdPartyVehicle: e.target.value})
                }
                className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white disabled:bg-slate-50 px-3 text-sm text-black focus:border-[#0088DC] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Placas tercero involucrado
              </label>
              <input
                type="text"
                disabled={!canEditDictamen}
                value={dictamenForm.thirdPartyPlate}
                onChange={(e) =>
                  setDictamenForm({...dictamenForm, thirdPartyPlate: e.target.value})
                }
                className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white disabled:bg-slate-50 px-3 text-sm text-black font-mono focus:border-[#0088DC] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Daños visibles y posición de unidades
            </label>
            <textarea
              rows={2}
              disabled={!canEditDictamen}
              value={dictamenForm.visibleDamages}
              onChange={(e) => setDictamenForm({...dictamenForm, visibleDamages: e.target.value})}
              className="w-full rounded-xl border border-slate-300 bg-white disabled:bg-slate-50 p-3 text-sm text-black focus:border-[#0088DC] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Narrativa técnica y conclusiones de deslinde
            </label>
            <textarea
              rows={3}
              disabled={!canEditDictamen}
              value={dictamenForm.technicalNarrative}
              onChange={(e) =>
                setDictamenForm({...dictamenForm, technicalNarrative: e.target.value})
              }
              className="w-full rounded-xl border border-slate-300 bg-white disabled:bg-slate-50 p-3 text-sm text-black focus:border-[#0088DC] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Notas para expediente jurídico / asesoría legal
            </label>
            <textarea
              rows={2}
              disabled={!canEditDictamen}
              value={dictamenForm.legalNotes}
              onChange={(e) => setDictamenForm({...dictamenForm, legalNotes: e.target.value})}
              className="w-full rounded-xl border border-slate-300 bg-white disabled:bg-slate-50 p-3 text-sm text-black focus:border-[#0088DC] focus:outline-none"
            />
          </div>

          {canEditDictamen && (
            <label className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 cursor-pointer">
              <input
                type="checkbox"
                checked={dictamenForm.legalAdviceEnabled}
                onChange={(e) =>
                  setDictamenForm({...dictamenForm, legalAdviceEnabled: e.target.checked})
                }
                className="w-4 h-4 accent-[#004B9A]"
              />
              <div className="flex items-center gap-2">
                <Scale className="w-4 h-4 text-[#004B9A]" />
                <span className="text-sm font-semibold text-black">
                  Habilitar expediente automáticamente en el módulo de Abogado Vial
                </span>
              </div>
            </label>
          )}

          <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
            {canEditDictamen ? (
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 rounded-xl bg-[#004B9A] text-white text-sm font-bold hover:bg-[#003b7a] transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Guardar y Generar Dictamen PDF</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => downloadDictamenPDF(service)}
                className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 rounded-xl bg-[#004B9A] text-white text-sm font-bold hover:bg-[#003b7a] transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Descargar Dictamen Automático en PDF</span>
              </button>
            )}
          </div>
        </form>
      </section>
    </div>
  );
};
