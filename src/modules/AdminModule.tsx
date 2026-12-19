import React, {useMemo, useState} from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Download,
  FileText,
  Map as MapIcon,
  Plus,
  Search,
  Settings2,
  UserCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  ProviderType,
  ROLE_LABELS,
  SERVICE_LABELS,
  ServiceRequest,
  ServiceStatus,
  STATUS_LABELS,
  TariffRule,
  VEHICLE_LABELS,
  VehicleType,
} from '../types/libra';
import {useLibra} from '../services/LibraContext';
import {LibraMap, MapMarkerItem} from '../components/LibraMap';
import {EvidenceDictamenPanel} from '../components/EvidenceDictamenPanel';
import {formatCoords, formatCurrencyMXN, formatDateTimeMX} from '../utils/geo';
import {downloadDictamenPDF} from '../utils/pdfDictamen';

interface AdminModuleProps {
  activeTab: string;
}

export const AdminModule: React.FC<AdminModuleProps> = ({activeTab}) => {
  const {
    users,
    tariffs,
    services,
    manualAssignService,
    updateServiceStatus,
    addUser,
    toggleUserActive,
    updateDocumentStatus,
    updateTariff,
  } = useLibra();

  // Live map selection
  const [selectedLiveServiceId, setSelectedLiveServiceId] = useState<string>('');

  // Services filter & search
  const [statusFilter, setStatusFilter] = useState<'todos' | ServiceStatus>('todos');
  const [serviceQuery, setServiceQuery] = useState('');
  const [inspectService, setInspectService] = useState<ServiceRequest | null>(null);

  // Users management state
  const [userFilter, setUserFilter] = useState<'todos' | 'client' | ProviderType>('todos');
  const [userQuery, setUserQuery] = useState('');
  const [showNewUserModal, setShowNewUserModal] = useState(false);
  const [newUserForm, setNewUserForm] = useState({
    name: '',
    email: '',
    phone: '',
    role: 'librador' as 'client' | ProviderType,
    unitName: '',
    vehicleModel: '',
    vehiclePlate: '',
  });

  // Tariffs editing drafts
  const [editingTariffs, setEditingTariffs] = useState<Record<string, TariffRule>>({});

  const providers = useMemo(() => users.filter((u) => u.role !== 'client'), [users]);
  const onlineProviders = useMemo(
    () => providers.filter((p) => p.active && p.online),
    [providers]
  );
  const activeServices = useMemo(
    () =>
      services.filter(
        (s) =>
          s.status === 'pendiente' ||
          s.status === 'en_camino' ||
          s.status === 'en_sitio' ||
          s.status === 'en_atencion'
      ),
    [services]
  );

  const selectedLiveService = useMemo(() => {
    if (selectedLiveServiceId) {
      const found = activeServices.find((s) => s.id === selectedLiveServiceId);
      if (found) return found;
    }
    return activeServices[0];
  }, [activeServices, selectedLiveServiceId]);

  const completedRevenue = useMemo(
    () =>
      services
        .filter((s) => s.status === 'finalizado')
        .reduce((acc, s) => acc + s.quotedPrice, 0),
    [services]
  );
  const inProgressRevenue = useMemo(
    () =>
      services
        .filter((s) => s.status !== 'finalizado' && s.status !== 'cancelado')
        .reduce((acc, s) => acc + s.quotedPrice, 0),
    [services]
  );
  const completedCommissions = useMemo(
    () =>
      services
        .filter((s) => s.status === 'finalizado')
        .reduce((acc, s) => acc + s.commissionAmount, 0),
    [services]
  );
  const inProgressCommissions = useMemo(
    () =>
      services
        .filter((s) => s.status !== 'finalizado' && s.status !== 'cancelado')
        .reduce((acc, s) => acc + s.commissionAmount, 0),
    [services]
  );

  const liveMarkers: MapMarkerItem[] = useMemo(() => {
    const providerPins: MapMarkerItem[] = onlineProviders.map((p) => ({
      id: p.id,
      position: p.location,
      title: p.unitName || p.name,
      subtitle: `${p.name} · ${SERVICE_LABELS[p.role as ProviderType]}`,
      meta: `${p.vehiclePlate || ''} · GPS activo`,
      kind: p.role as ProviderType,
    }));

    const incidentPins: MapMarkerItem[] = activeServices.map((s) => ({
      id: s.id,
      position: s.clientLocation,
      title: `${s.folio} · ${s.clientName}`,
      subtitle: `${SERVICE_LABELS[s.serviceType]} (${STATUS_LABELS[s.status]})`,
      meta: `${s.incidentAddress}`,
      kind: 'client',
    }));

    return [...providerPins, ...incidentPins];
  }, [activeServices, onlineProviders]);

  // TAB 1: MAPA EN VIVO (MONITOREO TIPO DIDI)
  if (activeTab === 'mapa') {
    return (
      <div className="space-y-5">
        {/* Top Metrics Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 tabular-nums">
          <div className="rounded-2xl bg-white border border-slate-200 p-4">
            <p className="text-xs font-semibold text-slate-500">Proveedores conectados</p>
            <p className="mt-1 text-2xl font-extrabold font-mono text-[#004B9A]">
              {onlineProviders.length}
              <span className="text-sm font-normal text-slate-400"> / {providers.length}</span>
            </p>
          </div>
          <div className="rounded-2xl bg-white border border-slate-200 p-4">
            <p className="text-xs font-semibold text-slate-500">Servicios activos</p>
            <p className="mt-1 text-2xl font-extrabold font-mono text-[#0088DC]">
              {activeServices.length}
            </p>
          </div>
          <div className="rounded-2xl bg-white border border-slate-200 p-4">
            <p className="text-xs font-semibold text-slate-500">Ingresos cobrados</p>
            <p className="mt-1 text-2xl font-extrabold font-mono text-black">
              {formatCurrencyMXN(completedRevenue)}
            </p>
            <p className="text-[11px] font-mono text-slate-500 mt-0.5">
              En curso: {formatCurrencyMXN(inProgressRevenue)}
            </p>
          </div>
          <div className="rounded-2xl bg-white border border-slate-200 p-4">
            <p className="text-xs font-semibold text-slate-500">Comisiones cobradas</p>
            <p className="mt-1 text-2xl font-extrabold font-mono text-emerald-700">
              {formatCurrencyMXN(completedCommissions)}
            </p>
            <p className="text-[11px] font-mono text-slate-500 mt-0.5">
              Proyectado: {formatCurrencyMXN(inProgressCommissions)}
            </p>
          </div>
        </div>

        {/* Live Map + Active Fleet Roster */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
          <div className="xl:col-span-8 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h1 className="text-lg sm:text-xl font-bold text-black">
                  Monitoreo GPS en Tiempo Real
                </h1>
                <p className="text-xs text-slate-600">
                  Visualización en vivo de libradores, grúas, ambulancias, abogados y siniestros activos.
                </p>
              </div>
              {activeServices.length > 0 && (
                <select
                  value={selectedLiveService?.id || ''}
                  onChange={(e) => setSelectedLiveServiceId(e.target.value)}
                  className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-[#004B9A]"
                >
                  {activeServices.map((s) => (
                    <option key={s.id} value={s.id}>
                      Ruta: {s.folio} · {SERVICE_LABELS[s.serviceType]}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <LibraMap
              center={selectedLiveService?.clientLocation}
              recenterKey={selectedLiveService?.id}
              zoom={13}
              markers={liveMarkers}
              routeOrigin={selectedLiveService?.providerLocation}
              routeDestination={selectedLiveService?.clientLocation}
              heightClass="h-[380px] sm:h-[460px] lg:h-[540px]"
            />
          </div>

          <div className="xl:col-span-4 rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 flex flex-col gap-4 max-h-[590px] overflow-y-auto">
            <div>
              <h2 className="text-sm font-bold text-black">Unidades Conectadas en Campo</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Rastreo en segundo plano sincronizado
              </p>
            </div>

            <div className="divide-y divide-slate-100">
              {providers.map((p) => (
                <div key={p.id} className="py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-black truncate">
                      {p.unitName || p.name}
                    </p>
                    <p className="text-xs text-slate-600 truncate">
                      {p.name} · {SERVICE_LABELS[p.role as ProviderType]}
                    </p>
                    <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                      {formatCoords(p.location)}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span
                      className={`text-xs font-bold ${
                        !p.active
                          ? 'text-red-600'
                          : p.online
                            ? 'text-emerald-700'
                            : 'text-slate-400'
                      }`}
                    >
                      {!p.active ? 'Suspendido' : p.online ? 'En línea' : 'Desconectado'}
                    </span>
                    <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                      {p.vehiclePlate}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // TAB 2: CONTROL DE SERVICIOS, ASIGNACIÓN MANUAL Y DICTÁMENES
  if (activeTab === 'servicios') {
    const filteredServices = services.filter((s) => {
      const matchesStatus = statusFilter === 'todos' || s.status === statusFilter;
      const q = serviceQuery.trim().toLowerCase();
      const matchesQuery =
        !q ||
        s.folio.toLowerCase().includes(q) ||
        s.clientName.toLowerCase().includes(q) ||
        s.incidentAddress.toLowerCase().includes(q) ||
        (s.providerName || '').toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });

    return (
      <div className="space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-black">
              Control de Servicios y Dictámenes
            </h1>
            <p className="text-xs text-slate-600">
              Historial completo, asignación manual de unidades, comisiones y descarga de dictámenes PDF.
            </p>
          </div>
          <div className="relative w-full lg:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={serviceQuery}
              onChange={(e) => setServiceQuery(e.target.value)}
              placeholder="Buscar folio, cliente o dirección..."
              className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-sm text-black focus:border-[#0088DC] focus:outline-none"
            />
          </div>
        </div>

        {/* Interactive Status Filter Controls */}
        <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl w-fit">
          {(
            ['todos', 'pendiente', 'en_camino', 'en_sitio', 'en_atencion', 'finalizado', 'cancelado'] as const
          ).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                statusFilter === st
                  ? 'bg-white text-[#004B9A] shadow-sm'
                  : 'text-slate-600 hover:text-black'
              }`}
            >
              {st === 'todos' ? 'Todos' : STATUS_LABELS[st]}
            </button>
          ))}
        </div>

        {/* Services Table */}
        <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-600">
                  <th className="py-3 px-4">Folio / Servicio</th>
                  <th className="py-3 px-4">Cliente / Incidente</th>
                  <th className="py-3 px-4">Asignación de Unidad</th>
                  <th className="py-3 px-4">Estatus</th>
                  <th className="py-3 px-4 text-right">Cobro / Comisión</th>
                  <th className="py-3 px-4 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredServices.map((srv) => {
                  const compatibleProviders = providers.filter(
                    (p) => p.role === srv.serviceType && p.active
                  );
                  return (
                    <tr key={srv.id} className="hover:bg-slate-50">
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <p className="font-mono text-xs font-bold text-[#004B9A]">{srv.folio}</p>
                        <p className="text-xs font-semibold text-black mt-0.5">
                          {SERVICE_LABELS[srv.serviceType]}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {formatDateTimeMX(srv.createdAt)}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 min-w-[220px]">
                        <p className="font-bold text-black">{srv.clientName}</p>
                        <p className="text-xs text-slate-600 line-clamp-1">
                          {srv.incidentAddress}
                        </p>
                        <p className="text-[11px] font-mono text-slate-500">
                          {srv.vehicleSummary} · {srv.vehiclePlate}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 min-w-[220px]">
                        <select
                          value={srv.providerId || ''}
                          disabled={srv.status === 'finalizado' || srv.status === 'cancelado'}
                          onChange={(e) => manualAssignService(srv.id, e.target.value)}
                          className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white disabled:bg-slate-50 px-2.5 text-xs font-semibold text-black"
                        >
                          <option value="">-- Sin asignar (Pendiente) --</option>
                          {compatibleProviders.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} ({p.unitName || p.vehiclePlate}){' '}
                              {p.online ? '· En línea' : '· Offline'}
                            </option>
                          ))}
                        </select>
                        {srv.status === 'pendiente' && srv.rejectedProviderIds.length > 0 && (
                          <p className="mt-1 text-[11px] font-bold text-red-600">
                            Rechazado por {srv.rejectedProviderIds.length} unidad(es) — asignar manual
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <select
                          value={srv.status}
                          onChange={(e) =>
                            updateServiceStatus(srv.id, e.target.value as ServiceStatus)
                          }
                          className="min-h-[38px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-bold text-black"
                        >
                          {(Object.keys(STATUS_LABELS) as ServiceStatus[]).map((st) => (
                            <option key={st} value={st}>
                              {STATUS_LABELS[st]}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                        <p className="font-bold text-black">{formatCurrencyMXN(srv.quotedPrice)}</p>
                        <p className="text-[11px] text-emerald-700">
                          Comisión: {formatCurrencyMXN(srv.commissionAmount)}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setInspectService(srv)}
                            className="min-h-[36px] px-2.5 rounded-lg border border-slate-300 text-xs font-bold text-black hover:bg-slate-100 cursor-pointer"
                          >
                            Expediente
                          </button>
                          <button
                            type="button"
                            onClick={() => downloadDictamenPDF(srv)}
                            className="inline-flex items-center gap-1 min-h-[36px] px-2.5 rounded-lg bg-[#004B9A] text-white text-xs font-bold hover:bg-[#003b7a] cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>PDF</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Inspect Expediente / Dictamen Modal */}
        {inspectService && (
          <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3 sm:p-6">
            <div className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[#F8FAFC] p-4 sm:p-6 shadow-2xl border border-slate-200">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-bold text-black">
                  Expediente Completo · {inspectService.folio}
                </h2>
                <button
                  type="button"
                  onClick={() => setInspectService(null)}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-black cursor-pointer"
                  aria-label="Cerrar expediente"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <EvidenceDictamenPanel
                service={services.find((s) => s.id === inspectService.id) || inspectService}
                actorRole="admin"
                actorName="Administrador Libra"
                canEditDictamen={true}
              />
            </div>
          </div>
        )}
      </div>
    );
  }

  // TAB 3: GESTIÓN DE USUARIOS Y VALIDACIÓN DOCUMENTAL
  if (activeTab === 'usuarios') {
    const filteredUsers = users.filter((u) => {
      const matchesRole = userFilter === 'todos' || u.role === userFilter;
      const q = userQuery.trim().toLowerCase();
      const matchesQuery =
        !q ||
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.vehiclePlate || '').toLowerCase().includes(q);
      return matchesRole && matchesQuery;
    });

    const handleCreateUser = (e: React.FormEvent) => {
      e.preventDefault();
      addUser(newUserForm);
      setNewUserForm({
        name: '',
        email: '',
        phone: '',
        role: 'librador',
        unitName: '',
        vehicleModel: '',
        vehiclePlate: '',
      });
      setShowNewUserModal(false);
    };

    return (
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-black">
              Gestión de Clientes y Proveedores
            </h1>
            <p className="text-xs text-slate-600">
              Alta de cuentas, validación de documentos oficiales y activación o suspensión inmediata.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowNewUserModal(true)}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl bg-[#004B9A] text-white text-sm font-bold hover:bg-[#003b7a] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Alta de Usuario / Proveedor</span>
          </button>
        </div>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl w-fit">
            {(['todos', 'client', 'librador', 'grua', 'ambulancia', 'abogado'] as const).map(
              (rf) => (
                <button
                  key={rf}
                  type="button"
                  onClick={() => setUserFilter(rf)}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                    userFilter === rf
                      ? 'bg-white text-[#004B9A] shadow-sm'
                      : 'text-slate-600 hover:text-black'
                  }`}
                >
                  {rf === 'todos' ? 'Todos' : ROLE_LABELS[rf]}
                </button>
              )
            )}
          </div>
          <div className="relative w-full md:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={userQuery}
              onChange={(e) => setUserQuery(e.target.value)}
              placeholder="Buscar nombre, correo o placa..."
              className="w-full min-h-[40px] rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-sm text-black focus:border-[#0088DC] focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredUsers.map((u) => (
            <div
              key={u.id}
              className="rounded-2xl bg-white border border-slate-200 p-5 flex flex-col justify-between gap-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span className="font-bold text-[#004B9A]">{ROLE_LABELS[u.role]}</span>
                    <span aria-hidden="true">·</span>
                    <span>{u.active ? 'Activo' : 'Suspendido'}</span>
                    <span aria-hidden="true">·</span>
                    <span className={u.verified ? 'text-emerald-700 font-semibold' : 'text-amber-600 font-semibold'}>
                      {u.verified ? 'Docs validados' : 'Validación pendiente'}
                    </span>
                  </div>
                  <h3 className="mt-1 text-base font-bold text-black truncate">{u.name}</h3>
                  <p className="text-xs text-slate-600">
                    {u.email} · <span className="font-mono">{u.phone}</span>
                  </p>
                  {(u.unitName || u.vehicleModel) && (
                    <p className="text-xs text-slate-600 mt-1">
                      {u.unitName ? `${u.unitName} · ` : ''}
                      {u.vehicleModel} ({' '}
                      <span className="font-mono font-semibold text-black">{u.vehiclePlate}</span> )
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => toggleUserActive(u.id)}
                  className={`min-h-[38px] px-3.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    u.active
                      ? 'border border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                      : 'bg-emerald-600 text-white hover:bg-emerald-700'
                  }`}
                >
                  {u.active ? 'Suspender' : 'Activar'}
                </button>
              </div>

              {/* Document Validation List */}
              <div className="border-t border-slate-100 pt-3 space-y-2">
                <p className="text-xs font-bold text-slate-500">Validación de documentos</p>
                {u.documents.map((doc) => (
                  <div
                    key={doc.id}
                    className="flex flex-wrap items-center justify-between gap-2 text-xs py-1"
                  >
                    <span className="text-black font-medium">{doc.name}</span>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`font-bold mr-1 ${
                          doc.status === 'validado'
                            ? 'text-emerald-700'
                            : doc.status === 'rechazado'
                              ? 'text-red-600'
                              : 'text-amber-600'
                        }`}
                      >
                        {doc.status === 'validado'
                          ? 'Validado'
                          : doc.status === 'rechazado'
                            ? 'Rechazado'
                            : 'Pendiente'}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateDocumentStatus(u.id, doc.id, 'validado')}
                        className="min-h-[30px] px-2 rounded-lg border border-slate-200 hover:border-emerald-500 hover:text-emerald-700 text-slate-600 inline-flex items-center gap-1 cursor-pointer"
                        title="Validar documento"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Validar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => updateDocumentStatus(u.id, doc.id, 'rechazado')}
                        className="min-h-[30px] px-2 rounded-lg border border-slate-200 hover:border-red-500 hover:text-red-600 text-slate-600 inline-flex items-center gap-1 cursor-pointer"
                        title="Rechazar documento"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* New User Modal */}
        {showNewUserModal && (
          <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
            <form
              onSubmit={handleCreateUser}
              className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl border border-slate-200 space-y-4 animate-slide-up"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-black">Alta de Usuario o Proveedor</h2>
                <button
                  type="button"
                  onClick={() => setShowNewUserModal(false)}
                  className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Rol en el sistema
                  </label>
                  <select
                    value={newUserForm.role}
                    onChange={(e) =>
                      setNewUserForm({
                        ...newUserForm,
                        role: e.target.value as 'client' | ProviderType,
                      })
                    }
                    className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-black"
                  >
                    <option value="client">Cliente</option>
                    <option value="librador">Proveedor — Librador Vial</option>
                    <option value="grua">Proveedor — Grúa</option>
                    <option value="ambulancia">Proveedor — Ambulancia</option>
                    <option value="abogado">Proveedor — Abogado Vial</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nombre completo
                  </label>
                  <input
                    type="text"
                    required
                    value={newUserForm.name}
                    onChange={(e) => setNewUserForm({...newUserForm, name: e.target.value})}
                    className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm text-black"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Correo</label>
                  <input
                    type="email"
                    required
                    value={newUserForm.email}
                    onChange={(e) => setNewUserForm({...newUserForm, email: e.target.value})}
                    className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm text-black"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Teléfono</label>
                  <input
                    type="tel"
                    required
                    value={newUserForm.phone}
                    onChange={(e) => setNewUserForm({...newUserForm, phone: e.target.value})}
                    className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm font-mono text-black"
                  />
                </div>

                {newUserForm.role !== 'client' && (
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Nombre / Clave de Unidad
                    </label>
                    <input
                      type="text"
                      value={newUserForm.unitName}
                      onChange={(e) =>
                        setNewUserForm({...newUserForm, unitName: e.target.value})
                      }
                      placeholder="Ej. Grúa Plataforma G-15 / Unidad Librador L-08"
                      className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm text-black"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Modelo de Vehículo
                  </label>
                  <input
                    type="text"
                    value={newUserForm.vehicleModel}
                    onChange={(e) =>
                      setNewUserForm({...newUserForm, vehicleModel: e.target.value})
                    }
                    placeholder="Ej. Isuzu ELF 600 2024"
                    className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm text-black"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Placas</label>
                  <input
                    type="text"
                    value={newUserForm.vehiclePlate}
                    onChange={(e) =>
                      setNewUserForm({
                        ...newUserForm,
                        vehiclePlate: e.target.value.toUpperCase(),
                      })
                    }
                    placeholder="Ej. LBR-901-MX"
                    className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm font-mono text-black"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewUserModal(false)}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-300 text-sm font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 rounded-xl bg-[#004B9A] text-white text-sm font-bold hover:bg-[#003b7a] cursor-pointer"
                >
                  Registrar Cuenta
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  // TAB 4: CONFIGURACIÓN DE TARIFAS
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-black">
          Configuración de Tarifas y Comisiones
        </h1>
        <p className="text-xs text-slate-600">
          Define reglas de cobro por servicio, kilómetro y multiplicadores por tipo de vehículo. Los
          cambios actualizan de inmediato las cotizaciones automáticas del cliente.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {tariffs.map((rule) => {
          const hasDraft = Boolean(editingTariffs[rule.serviceType]);
          const draft = editingTariffs[rule.serviceType] || rule;
          const setDraft = (next: TariffRule) =>
            setEditingTariffs((prev) => ({...prev, [rule.serviceType]: next}));
          const clearDraft = () =>
            setEditingTariffs((prev) => {
              const next = {...prev};
              delete next[rule.serviceType];
              return next;
            });

          return (
            <div
              key={rule.serviceType}
              className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-[#004B9A]">{rule.label}</h2>
                <span className="font-mono text-xs text-slate-500">
                  {hasDraft ? 'Editando · ' : ''}Comisión {draft.commissionPercent}%
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Tarifa base (MXN)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={draft.baseFare}
                    onChange={(e) => setDraft({...draft, baseFare: Number(e.target.value)})}
                    className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm font-mono font-bold text-black"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Costo / km (MXN)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={draft.perKmRate}
                    onChange={(e) => setDraft({...draft, perKmRate: Number(e.target.value)})}
                    className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm font-mono font-bold text-black"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Comisión (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={draft.commissionPercent}
                    onChange={(e) =>
                      setDraft({...draft, commissionPercent: Number(e.target.value)})
                    }
                    className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm font-mono font-bold text-black"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Nocturno (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={draft.nightSurchargePercent}
                    onChange={(e) =>
                      setDraft({...draft, nightSurchargePercent: Number(e.target.value)})
                    }
                    className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm font-mono font-bold text-black"
                  />
                </div>
              </div>

              <div className="border-t border-slate-100 pt-3">
                <p className="text-xs font-bold text-slate-600 mb-2">
                  Multiplicador por tipo de vehículo (nocturno activo 22:00–06:00)
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {(Object.keys(VEHICLE_LABELS) as VehicleType[]).map((vt) => (
                    <div key={vt}>
                      <label className="block text-[11px] text-slate-500 truncate mb-1">
                        {VEHICLE_LABELS[vt]}
                      </label>
                      <input
                        type="number"
                        step="0.05"
                        min={0.5}
                        max={4}
                        value={draft.vehicleMultipliers[vt]}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            vehicleMultipliers: {
                              ...draft.vehicleMultipliers,
                              [vt]: Number(e.target.value),
                            },
                          })
                        }
                        className="w-full min-h-[38px] rounded-lg border border-slate-300 px-2.5 text-xs font-mono font-bold text-black"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                {hasDraft && (
                  <button
                    type="button"
                    onClick={clearDraft}
                    className="min-h-[42px] px-3.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    Descartar
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    updateTariff(draft);
                    clearDraft();
                  }}
                  className="inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-xl bg-[#004B9A] text-white text-xs font-bold hover:bg-[#003b7a] cursor-pointer"
                >
                  <UserCheck className="w-4 h-4" />
                  <span>Guardar Tarifa</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const ADMIN_NAV_ITEMS = [
  {id: 'mapa', label: 'Mapa Vivo', icon: MapIcon},
  {id: 'servicios', label: 'Servicios', icon: ClipboardList},
  {id: 'usuarios', label: 'Usuarios', icon: Users},
  {id: 'tarifas', label: 'Tarifas', icon: Settings2},
];
