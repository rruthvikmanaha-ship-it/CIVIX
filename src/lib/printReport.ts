import {
  Complaint,
  ComplaintEvidence,
  ComplaintUpdate,
  FieldVisitRecord,
  WorkOrder,
} from '../types/civix';
import { generateQrDataUrl } from './civicTools';
import { computeSlaStatus } from './sla';

function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Generates and prints an official institutional PDF receipt or resolution report
 * via a sandboxed hidden iframe (avoids window.open popups).
 */
export function printComplaintReport(
  complaint: Complaint,
  updates: ComplaintUpdate[] = [],
  evidenceList: ComplaintEvidence[] = []
): void {
  const isResolved = complaint.status === 'Resolved';
  const reportTitle = isResolved
    ? 'Verified Complaint Resolution Report'
    : 'Official Complaint Acknowledgement Receipt';
  const sla = computeSlaStatus(complaint);
  const generatedAt = new Date().toLocaleString('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  const coordsRow =
    typeof complaint.latitude === 'number' && typeof complaint.longitude === 'number'
      ? `<tr><th>GPS Coordinates</th><td>${esc(complaint.latitude.toFixed(6))}, ${esc(complaint.longitude.toFixed(6))}</td></tr>`
      : '';

  const aiSection = complaint.aiAnalysis
    ? `
      <section class="section">
        <h2>Image Inspection Summary (${esc(complaint.aiAnalysis.model)})</h2>
        <table>
          <tr><th>Issue Identified</th><td>${esc(complaint.aiAnalysis.issueIdentified)}</td></tr>
          <tr><th>Detected Category</th><td>${esc(complaint.aiAnalysis.correctedCategory || complaint.aiAnalysis.category)}</td></tr>
          <tr><th>Severity</th><td>${esc(complaint.aiAnalysis.severity || 'Not specified')}</td></tr>
          <tr><th>Description</th><td>${esc(complaint.aiAnalysis.description)}</td></tr>
          <tr><th>Recommended Action</th><td>${esc(complaint.aiAnalysis.recommendedAction)}</td></tr>
          <tr><th>Model Confidence</th><td>${
            typeof complaint.aiAnalysis.confidence === 'number'
              ? `${esc(complaint.aiAnalysis.confidence)}%`
              : 'Not provided by model'
          }</td></tr>
        </table>
      </section>
    `
    : '';

  const feedbackSection = complaint.citizenRating
    ? `
      <section class="section">
        <h2>Citizen Feedback</h2>
        <p><strong>Rating:</strong> ${esc(complaint.citizenRating)} / 5</p>
        <p>${esc(complaint.citizenFeedback || 'No written comments provided.')}</p>
      </section>
    `
    : '';

  const evidenceRows =
    evidenceList.length > 0
      ? evidenceList
          .map(
            (e) =>
              `<tr><td>${esc(e.fileName)}</td><td>${esc(e.caption || '—')}</td><td>${esc(e.uploadedByName)}</td><td>${esc(e.createdLabel)}</td></tr>`
          )
          .join('')
      : '<tr><td colspan="4">No resolution evidence files attached yet.</td></tr>';

  const updateRows =
    updates.length > 0
      ? updates
          .map(
            (u) =>
              `<tr><td>${esc(u.createdLabel)}</td><td>${esc(u.authorName)} (${esc(u.authorRole)})</td><td>${
                u.statusTag ? `<strong>[${esc(u.statusTag)}]</strong> ` : ''
              }${esc(u.note)}${
                u.attachmentName ? `<br/><small>Attachment: ${esc(u.attachmentName)}</small>` : ''
              }</td></tr>`
          )
          .join('')
      : '<tr><td colspan="3">No updates recorded yet.</td></tr>';

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>CIVIX ${esc(complaint.referenceCode)} - ${esc(reportTitle)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      color: #1b1734;
      margin: 0;
      padding: 28px 34px;
      font-size: 12px;
      line-height: 1.5;
      background: #ffffff;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #5b32b8;
      padding-bottom: 14px;
      margin-bottom: 18px;
    }
    .brand { font-size: 20px; font-weight: 700; letter-spacing: 0.08em; color: #1b1734; margin: 0; }
    .subtitle { font-size: 11px; color: #5e5878; margin: 2px 0 0; }
    .ref-block { text-align: right; }
    .ref-code { font-size: 15px; font-weight: 700; color: #5b32b8; margin: 0; }
    .meta { font-size: 10.5px; color: #5e5878; margin: 3px 0 0; }
    h1 { font-size: 15px; margin: 0 0 12px; color: #1b1734; }
    h2 { font-size: 12.5px; margin: 0 0 8px; color: #3a2378; border-bottom: 1px solid #e6e1f1; padding-bottom: 4px; }
    .section { margin-bottom: 16px; break-inside: avoid; }
    table { width: 100%; border-collapse: collapse; margin-top: 4px; }
    th, td { border: 1px solid #e2dced; padding: 6px 8px; text-align: left; vertical-align: top; }
    th { width: 28%; background: #f7f5fc; font-weight: 600; color: #2d2549; }
    .list-table th { width: auto; }
    .desc { background: #faf9fd; border: 1px solid #e6e1f1; padding: 9px 11px; border-radius: 4px; margin: 0; }
    .footer { margin-top: 24px; padding-top: 10px; border-top: 1px solid #e2dced; font-size: 10px; color: #6d6687; display: flex; justify-content: space-between; }
    @page { margin: 14mm; }
  </style>
</head>
<body>
  <header class="header">
    <div>
      <p class="brand">CIVIX</p>
      <p class="subtitle">Smart Civic Community Management Platform</p>
    </div>
    <div class="ref-block">
      <p class="ref-code">${esc(complaint.referenceCode)}</p>
      <p class="meta">Status: ${esc(complaint.status)}</p>
      <p class="meta">Generated: ${esc(generatedAt)}</p>
    </div>
  </header>

  <h1>${esc(reportTitle)}</h1>

  <section class="section">
    <h2>Complaint Summary</h2>
    <table>
      <tr><th>Title</th><td>${esc(complaint.title)}</td></tr>
      <tr><th>Category</th><td>${esc(complaint.category)}</td></tr>
      <tr><th>Department</th><td>${esc(complaint.department)}</td></tr>
      <tr><th>Priority</th><td>${esc(complaint.priority)}</td></tr>
      <tr><th>SLA Status</th><td>${esc(sla.label)} (Target: ${esc(sla.targetDays)} day(s))</td></tr>
      <tr><th>Location</th><td>${esc(complaint.location)}</td></tr>
      ${coordsRow}
      <tr><th>Filed By</th><td>${esc(complaint.ownerName)}</td></tr>
      <tr><th>Registered Date</th><td>${esc(complaint.createdLabel)}</td></tr>
      <tr><th>Assigned Officer</th><td>${esc(complaint.assignedOfficerName)}</td></tr>
      <tr><th>Assigned Field Worker</th><td>${esc(complaint.assignedFieldWorkerName)}</td></tr>
      <tr><th>Last Updated</th><td>${esc(complaint.updatedLabel)}</td></tr>
    </table>
  </section>

  <section class="section">
    <h2>Citizen Description</h2>
    <p class="desc">${esc(complaint.description)}</p>
  </section>

  ${
    complaint.resolutionRemarks
      ? `<section class="section"><h2>Resolution Remarks</h2><p class="desc">${esc(complaint.resolutionRemarks)}</p></section>`
      : ''
  }

  ${aiSection}

  <section class="section">
    <h2>Resolution Evidence (${evidenceList.length})</h2>
    <table class="list-table">
      <thead><tr><th>File</th><th>Caption</th><th>Uploaded By</th><th>Date</th></tr></thead>
      <tbody>${evidenceRows}</tbody>
    </table>
  </section>

  <section class="section">
    <h2>Audit Trail &amp; Remarks (${updates.length})</h2>
    <table class="list-table">
      <thead><tr><th>Timestamp</th><th>Author</th><th>Update</th></tr></thead>
      <tbody>${updateRows}</tbody>
    </table>
  </section>

  ${feedbackSection}

  <footer class="footer">
    <span>CIVIX Digital Governance Record</span>
    <span>Reference ${esc(complaint.referenceCode)} · Use browser Print &gt; Save as PDF</span>
  </footer>
</body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    document.body.removeChild(iframe);
    return;
  }

  doc.open();
  doc.write(html);
  doc.close();

  window.setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      window.setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 1500);
    }
  }, 250);
}

/**
 * Generates an official PDF complaint receipt with an embedded scannable QR code.
 */
export async function printComplaintReportWithQr(
  complaint: Complaint,
  updates: ComplaintUpdate[] = [],
  evidenceList: ComplaintEvidence[] = []
): Promise<void> {
  const trackingUrl = `${window.location.origin}/?track=${encodeURIComponent(complaint.referenceCode)}`;
  let qrImgHtml = '';
  try {
    const qrDataUrl = await generateQrDataUrl(trackingUrl, 130);
    qrImgHtml = `<img src="${qrDataUrl}" alt="QR Code" style="width:92px;height:92px;border:1px solid #e2dced;padding:4px;border-radius:6px;background:#fff;" />`;
  } catch {
    qrImgHtml = '';
  }

  const isResolved = complaint.status === 'Resolved';
  const reportTitle = isResolved
    ? 'Verified Complaint Resolution Report'
    : 'Digital Complaint Acknowledgement & PDF Receipt';
  const sla = computeSlaStatus(complaint);
  const generatedAt = new Date().toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });

  const updateRows =
    updates.length > 0
      ? updates
          .map(
            (u) =>
              `<tr><td>${esc(u.createdLabel)}</td><td>${esc(u.authorName)} (${esc(u.authorRole)})</td><td>${esc(u.note)}</td></tr>`
          )
          .join('')
      : '<tr><td colspan="3">No updates recorded yet.</td></tr>';

  const evidenceRows =
    evidenceList.length > 0
      ? evidenceList
          .map(
            (e) =>
              `<tr><td>${esc(e.fileName)}</td><td>${esc(e.uploadedByName)}</td><td>${esc(e.createdLabel)}</td></tr>`
          )
          .join('')
      : '<tr><td colspan="3">No evidence uploaded yet.</td></tr>';

  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8" />
    <title>CIVIX ${esc(complaint.referenceCode)}</title>
    <style>
      body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:#1b1734;padding:28px 34px;font-size:12px;line-height:1.5;}
      .hdr{display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #5b32b8;padding-bottom:14px;margin-bottom:18px;gap:16px;}
      .brand{font-size:20px;font-weight:700;letter-spacing:.08em;margin:0;}
      .sub{font-size:11px;color:#5e5878;margin:2px 0 0;}
      .ref{font-size:15px;font-weight:700;color:#5b32b8;margin:0;}
      table{width:100%;border-collapse:collapse;margin:8px 0 16px;}
      th,td{border:1px solid #e2dced;padding:6px 8px;text-align:left;}
      th{background:#f7f5fc;width:28%;}
      .list th{width:auto;}
      .badge{display:inline-block;padding:2px 8px;border-radius:4px;background:#fef2f2;color:#991b1b;font-weight:600;font-size:10.5px;}
      @page{margin:14mm;}
    </style></head><body>
    <header class="hdr">
      <div><p class="brand">CIVIX</p><p class="sub">Smart Civic Community Management Platform</p><p class="ref">${esc(complaint.referenceCode)} ${complaint.isEmergency ? '<span class="badge">EMERGENCY</span>' : ''}</p></div>
      <div style="text-align:right;display:flex;align-items:center;gap:12px;">
        <div><p style="margin:0;font-weight:600;">${esc(complaint.status)}</p><p class="sub">${esc(generatedAt)}</p></div>
        ${qrImgHtml}
      </div>
    </header>
    <h1 style="font-size:15px;margin:0 0 10px;">${esc(reportTitle)}</h1>
    <table>
      <tr><th>Title</th><td>${esc(complaint.title)}</td></tr>
      <tr><th>Category / Department</th><td>${esc(complaint.category)} · ${esc(complaint.department)}</td></tr>
      <tr><th>Ward / Location</th><td>${esc(complaint.ward ? `${complaint.ward} — ` : '')}${esc(complaint.location)}</td></tr>
      <tr><th>Priority / SLA</th><td>${esc(complaint.priority)} · ${esc(sla.label)}</td></tr>
      <tr><th>Citizen</th><td>${esc(complaint.ownerName)}</td></tr>
      <tr><th>Assigned Officer</th><td>${esc(complaint.assignedOfficerName)}</td></tr>
      <tr><th>Assigned Field Worker</th><td>${esc(complaint.assignedFieldWorkerName)}</td></tr>
      <tr><th>Registered</th><td>${esc(complaint.createdLabel)}</td></tr>
    </table>
    <h2 style="font-size:12.5px;color:#3a2378;margin:12px 0 6px;">Description</h2>
    <p style="background:#faf9fd;border:1px solid #e6e1f1;padding:10px;border-radius:4px;margin:0 0 14px;">${esc(complaint.description)}</p>
    ${complaint.resolutionRemarks ? `<h2 style="font-size:12.5px;color:#3a2378;margin:12px 0 6px;">Resolution Remarks</h2><p style="background:#eef8f1;border:1px solid #ccebd6;padding:10px;border-radius:4px;margin:0 0 14px;">${esc(complaint.resolutionRemarks)}</p>` : ''}
    <h2 style="font-size:12.5px;color:#3a2378;margin:12px 0 6px;">Evidence Files (${evidenceList.length})</h2>
    <table class="list"><thead><tr><th>File</th><th>Uploaded By</th><th>Date</th></tr></thead><tbody>${evidenceRows}</tbody></table>
    <h2 style="font-size:12.5px;color:#3a2378;margin:12px 0 6px;">Timeline &amp; Remarks (${updates.length})</h2>
    <table class="list"><thead><tr><th>Date</th><th>Author</th><th>Note</th></tr></thead><tbody>${updateRows}</tbody></table>
    <p style="font-size:10px;color:#6d6687;border-top:1px solid #e2dced;padding-top:8px;margin-top:20px;">Scan the QR code to verify tracking reference ${esc(complaint.referenceCode)} · Print &gt; Save as PDF.</p>
  </body></html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);
  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    iframe.remove();
    return;
  }
  doc.open();
  doc.write(html);
  doc.close();
  window.setTimeout(() => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    window.setTimeout(() => iframe.remove(), 1500);
  }, 280);
}

/**
 * Generates a printable Digital Field Inspection Report for Officers & Field Workers.
 */
export function printInspectionReport(
  workOrder: WorkOrder,
  visits: FieldVisitRecord[]
): void {
  const checklistHtml = workOrder.checklist
    .map((c) => `<tr><td>${c.done ? 'Completed' : 'Pending'}</td><td>${esc(c.label)}</td></tr>`)
    .join('') || '<tr><td colspan="2">No checklist items added.</td></tr>';
  const visitsHtml = visits
    .map(
      (v) =>
        `<tr><td>${esc(v.visitDate)}</td><td>${esc(v.officerName)}</td><td>${esc(v.statusAfterVisit)}</td><td>${esc(v.findings)}</td></tr>`
    )
    .join('') || '<tr><td colspan="4">No field visits recorded yet.</td></tr>';
  const html = `<!doctype html><html><head><meta charset="utf-8" /><title>Inspection Report ${esc(workOrder.complaintRef)}</title>
    <style>body{font-family:sans-serif;padding:28px 34px;font-size:12px;color:#1b1734;}table{width:100%;border-collapse:collapse;margin:8px 0 16px;}th,td{border:1px solid #e2dced;padding:6px 8px;text-align:left;}th{background:#f7f5fc;}@page{margin:14mm;}</style>
    </head><body>
    <h1 style="margin:0;color:#5b32b8;">CIVIX Digital Inspection Report</h1>
    <p style="margin:4px 0 16px;color:#5e5878;">Complaint ${esc(workOrder.complaintRef)} · ${esc(workOrder.department)} · Due ${esc(workOrder.dueDate || '—')}</p>
    <table><tr><th>Work Order</th><td>${esc(workOrder.title)}</td></tr>
    <tr><th>Status</th><td>${esc(workOrder.status)}</td></tr>
    <tr><th>Assigned Officer</th><td>${esc(workOrder.assignedOfficerName)}</td></tr>
    <tr><th>Field Worker</th><td>${esc(workOrder.assignedFieldWorkerName)}</td></tr>
    <tr><th>Instructions</th><td>${esc(workOrder.instructions || '—')}</td></tr>
    <tr><th>Inspection Summary</th><td>${esc(workOrder.inspectionSummary || 'Pending')}</td></tr></table>
    <h3>Work Completion Checklist</h3><table><thead><tr><th>State</th><th>Item</th></tr></thead><tbody>${checklistHtml}</tbody></table>
    <h3>Field Visit Records</h3><table><thead><tr><th>Date</th><th>Staff</th><th>Outcome</th><th>Findings</th></tr></thead><tbody>${visitsHtml}</tbody></table>
    </body></html>`;
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);
  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) return;
  doc.open();
  doc.write(html);
  doc.close();
  window.setTimeout(() => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    window.setTimeout(() => iframe.remove(), 1200);
  }, 240);
}

/**
 * Generates a printable Monthly Governance & SLA Performance Report for Super Admins.
 */
export function printGovernanceReport(input: {
  monthLabel: string;
  total: number;
  resolved: number;
  escalated: number;
  slaPct: string;
  deptRows: Array<{ department: string; total: number; resolved: number; escalated: number; slaPct: string }>;
  budgetRows: Array<{ department: string; allocated: number; spent: number }>;
}): void {
  const deptHtml = input.deptRows
    .map(
      (r) =>
        `<tr><td>${esc(r.department)}</td><td>${r.total}</td><td>${r.resolved}</td><td>${r.escalated}</td><td>${esc(r.slaPct)}</td></tr>`
    )
    .join('') || '<tr><td colspan="5">No complaints recorded for this period.</td></tr>';
  const budgetHtml = input.budgetRows
    .map(
      (b) =>
        `<tr><td>${esc(b.department)}</td><td>${b.allocated.toLocaleString()}</td><td>${b.spent.toLocaleString()}</td><td>${(b.allocated - b.spent).toLocaleString()}</td></tr>`
    )
    .join('') || '<tr><td colspan="4">No budget allocations recorded yet.</td></tr>';
  const html = `<!doctype html><html><head><meta charset="utf-8" /><title>CIVIX Governance Report ${esc(input.monthLabel)}</title>
    <style>body{font-family:sans-serif;padding:28px 34px;font-size:12px;color:#1b1734;}table{width:100%;border-collapse:collapse;margin:8px 0 18px;}th,td{border:1px solid #e2dced;padding:6px 8px;text-align:left;}th{background:#f7f5fc;}.kpi{display:flex;gap:12px;margin:12px 0 18px;}.kpi div{flex:1;border:1px solid #e2dced;padding:10px;border-radius:6px;background:#faf9fd;}@page{margin:14mm;}</style>
    </head><body>
    <h1 style="margin:0;color:#5b32b8;">CIVIX Monthly Governance Report</h1>
    <p style="margin:4px 0 14px;color:#5e5878;">Reporting Period: ${esc(input.monthLabel)} · Generated ${esc(new Date().toLocaleString())}</p>
    <div class="kpi">
      <div><strong>Total Complaints</strong><br/>${input.total}</div>
      <div><strong>Resolved</strong><br/>${input.resolved}</div>
      <div><strong>Escalated</strong><br/>${input.escalated}</div>
      <div><strong>SLA Compliance</strong><br/>${esc(input.slaPct)}</div>
    </div>
    <h3>Department Performance Comparison</h3>
    <table><thead><tr><th>Department</th><th>Total</th><th>Resolved</th><th>Escalated</th><th>SLA %</th></tr></thead><tbody>${deptHtml}</tbody></table>
    <h3>Department Budget Monitoring</h3>
    <table><thead><tr><th>Department</th><th>Allocated</th><th>Spent</th><th>Remaining</th></tr></thead><tbody>${budgetHtml}</tbody></table>
    </body></html>`;
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);
  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) return;
  doc.open();
  doc.write(html);
  doc.close();
  window.setTimeout(() => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    window.setTimeout(() => iframe.remove(), 1200);
  }, 240);
}

