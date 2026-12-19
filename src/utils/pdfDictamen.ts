import {jsPDF} from 'jspdf';
import {
  DictamenData,
  SERVICE_LABELS,
  ServiceRequest,
  STATUS_LABELS,
  VEHICLE_LABELS,
} from '../types/libra';
import {formatCoords, formatCurrencyMXN, formatDateTimeMX} from './geo';

export function buildDefaultDictamen(service: ServiceRequest): DictamenData {
  return (
    service.dictamen ?? {
      folio: `DIC-${service.folio.replace('LBR-', '')}`,
      incidentType: 'Colisión / Incidente vial urbano',
      weatherCondition: 'Despejado — Visibilidad óptima',
      roadCondition: 'Asfalto seco en condiciones regulares',
      preliminaryResponsibility: 'En valoración técnica según evidencias recabadas en sitio',
      visibleDamages: service.incidentDescription || 'Daños materiales documentados en galería fotográfica.',
      technicalNarrative: `Se acude a la ubicación ${service.incidentAddress} (${formatCoords(
        service.clientLocation
      )}) para atención de ${SERVICE_LABELS[service.serviceType]} al vehículo ${
        service.vehicleSummary
      } con placas ${service.vehiclePlate}. Se recopilan evidencias multimedia y se levanta acta circunstanciada para deslinde de responsabilidad.`,
      legalAdviceEnabled: service.serviceType === 'abogado',
      legalNotes:
        'Expediente digital integrado con marca de tiempo GPS y evidencias de respaldo para trámites ante aseguradora o autoridad vial.',
      thirdPartyVehicle: 'No registrado',
      thirdPartyPlate: 'N/A',
      generatedAt: new Date().toISOString(),
      signedByProvider: service.providerName || 'Perito / Librador Libra Asistencia Víal',
    }
  );
}

export function downloadDictamenPDF(service: ServiceRequest): void {
  const doc = new jsPDF({orientation: 'portrait', unit: 'mm', format: 'a4'});
  const dictamen = buildDefaultDictamen(service);

  const navy: [number, number, number] = [0, 75, 154];
  const sky: [number, number, number] = [0, 136, 220];
  const ink: [number, number, number] = [0, 0, 0];
  const muted: [number, number, number] = [90, 102, 118];

  // Institutional Header Bar
  doc.setFillColor(...navy);
  doc.rect(0, 0, 210, 28, 'F');
  doc.setFillColor(...sky);
  doc.rect(0, 28, 210, 2.2, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text('LIBRA ASISTENCIA VÍAL', 14, 12.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text('DICTAMEN TÉCNICO DE TRÁNSITO Y DESLINDE DE RESPONSABILIDAD', 14, 20);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(`Folio: ${dictamen.folio}`, 196, 12.5, {align: 'right'});
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`Emitido: ${formatDateTimeMX(dictamen.generatedAt)}`, 196, 19.5, {align: 'right'});

  let y = 38;

  const addSectionTitle = (title: string) => {
    if (y > 260) {
      doc.addPage();
      y = 20;
    }
    doc.setFillColor(240, 246, 252);
    doc.rect(14, y - 4.5, 182, 7.5, 'F');
    doc.setTextColor(...navy);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text(title, 16, y + 0.5);
    y += 9;
  };

  const addFieldRow = (label: string, value: string, xStart = 14, width = 182) => {
    if (y > 268) {
      doc.addPage();
      y = 20;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...muted);
    doc.text(label, xStart, y);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(...ink);
    const lines = doc.splitTextToSize(value || '—', width);
    doc.text(lines, xStart, y + 4.5);
    y += Math.max(9.5, lines.length * 4.5 + 5.5);
  };

  // Section 1: Service & Location Data
  addSectionTitle('1. DATOS GENERALES DEL SERVICIO Y UBICACIÓN GPS');
  doc.setFontSize(9);
  const startY1 = y;
  addFieldRow('Folio de Servicio', `${service.folio} · ${SERVICE_LABELS[service.serviceType]}`, 14, 88);
  const afterLeft1 = y;
  y = startY1;
  addFieldRow('Estatus del Servicio', STATUS_LABELS[service.status], 108, 88);
  y = Math.max(afterLeft1, y);

  addFieldRow('Dirección / Referencia del Incidente', service.incidentAddress);
  const startY2 = y;
  addFieldRow('Coordenadas GPS Exactas', formatCoords(service.clientLocation), 14, 88);
  const afterLeft2 = y;
  y = startY2;
  addFieldRow(
    'Costo Cotizado / Distancia',
    `${formatCurrencyMXN(service.quotedPrice)} (${service.estimatedDistanceKm} km)`,
    108,
    88
  );
  y = Math.max(afterLeft2, y);

  // Section 2: Parties & Vehicles
  addSectionTitle('2. DATOS DEL SOLICITANTE, VEHÍCULO Y UNIDAD ASIGNADA');
  const startY3 = y;
  addFieldRow('Cliente / Conductor', `${service.clientName} · Tel. ${service.clientPhone}`, 14, 88);
  const afterLeft3 = y;
  y = startY3;
  addFieldRow(
    'Vehículo Asegurado',
    `${service.vehicleSummary} (${VEHICLE_LABELS[service.vehicleType]}) · Placas ${service.vehiclePlate}`,
    108,
    88
  );
  y = Math.max(afterLeft3, y);

  const startY4 = y;
  addFieldRow(
    'Proveedor / Unidad Asignada',
    `${service.providerName || 'Sin asignar'} · ${service.providerUnit || 'Unidad Libra'} (${
      service.providerPlate || 'N/A'
    })`,
    14,
    88
  );
  const afterLeft4 = y;
  y = startY4;
  addFieldRow(
    'Tercero Involucrado',
    `${dictamen.thirdPartyVehicle} · Placas: ${dictamen.thirdPartyPlate}`,
    108,
    88
  );
  y = Math.max(afterLeft4, y);

  // Section 3: Technical Assessment & Liability
  addSectionTitle('3. EVALUACIÓN PERICIAL Y DESLINDE DE RESPONSABILIDAD');
  const startY5 = y;
  addFieldRow('Tipo de Siniestro', dictamen.incidentType, 14, 88);
  const afterLeft5 = y;
  y = startY5;
  addFieldRow('Condiciones de Clima y Vía', `${dictamen.weatherCondition} / ${dictamen.roadCondition}`, 108, 88);
  y = Math.max(afterLeft5, y);

  addFieldRow('Determinación Preliminar de Responsabilidad', dictamen.preliminaryResponsibility);
  addFieldRow('Daños Visibles Reportados', dictamen.visibleDamages);
  addFieldRow('Narrativa Técnica y Conclusiones', dictamen.technicalNarrative);

  if (dictamen.legalAdviceEnabled || dictamen.legalNotes) {
    addSectionTitle('4. ASESORÍA LEGAL Y EXPEDIENTE JURÍDICO');
    addFieldRow(
      'Estatus del Expediente Legal',
      dictamen.legalAdviceEnabled
        ? 'Habilitado para seguimiento por Abogado Vial Libra'
        : 'Registro informativo de asistencia'
    );
    addFieldRow('Observaciones Jurídicas', dictamen.legalNotes);
  }

  // Section 5: Evidence Inventory & Embedded Photos
  addSectionTitle('5. REGISTRO DE EVIDENCIAS MULTIMEDIA');
  const photos = service.evidence.filter((e) => e.type === 'photo');
  const videos = service.evidence.filter((e) => e.type === 'video');
  const audios = service.evidence.filter((e) => e.type === 'audio');

  addFieldRow(
    'Resumen de Evidencias Adjuntas',
    `Fotografías: ${photos.length} · Videos: ${videos.length} · Audios / Declaraciones: ${audios.length}`
  );

  if (service.evidence.length > 0) {
    service.evidence.forEach((ev, idx) => {
      if (y > 270) {
        doc.addPage();
        y = 20;
      }
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(...ink);
      doc.text(
        `${idx + 1}. [${ev.type.toUpperCase()}] ${ev.title} — Capturado por ${ev.capturedByName} (${formatDateTimeMX(
          ev.createdAt
        )})`,
        16,
        y
      );
      y += 5;
    });
    y += 3;
  }

  // Embed up to 4 captured photos directly inside the PDF
  if (photos.length > 0) {
    let col = 0;
    const imgW = 86;
    const imgH = 54;
    for (const photo of photos.slice(0, 4)) {
      if (col === 0 && y + imgH + 12 > 275) {
        doc.addPage();
        y = 20;
      }
      const x = col === 0 ? 14 : 110;
      try {
        const format = photo.dataUrl.includes('image/png') ? 'PNG' : 'JPEG';
        doc.addImage(photo.dataUrl, format, x, y, imgW, imgH, undefined, 'FAST');
        doc.setFontSize(7.5);
        doc.setTextColor(...muted);
        doc.text(photo.title.slice(0, 42), x, y + imgH + 4);
      } catch {
        doc.setDrawColor(200, 210, 220);
        doc.rect(x, y, imgW, imgH);
        doc.setFontSize(8);
        doc.text(photo.title, x + 4, y + 26);
      }
      if (col === 1) {
        col = 0;
        y += imgH + 10;
      } else {
        col = 1;
      }
    }
    if (col === 1) {
      y += imgH + 10;
    }
  }

  // Signature Footer
  if (y > 248) {
    doc.addPage();
    y = 24;
  } else {
    y += 8;
  }

  doc.setDrawColor(180, 190, 200);
  doc.line(18, y + 14, 92, y + 14);
  doc.line(118, y + 14, 192, y + 14);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...ink);
  doc.text(service.clientName, 55, y + 19, {align: 'center'});
  doc.text(dictamen.signedByProvider, 155, y + 19, {align: 'center'});

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...muted);
  doc.text('Firma del Conductor / Solicitante', 55, y + 23.5, {align: 'center'});
  doc.text('Firma del Proveedor / Librador Autorizado', 155, y + 23.5, {align: 'center'});

  doc.setFontSize(7.5);
  doc.text(
    'Documento generado automáticamente por Libra Asistencia Víal · Validez digital con registro GPS y sello de tiempo.',
    105,
    290,
    {align: 'center'}
  );

  doc.save(`${dictamen.folio}_Libra_Asistencia_Vial.pdf`);
}
