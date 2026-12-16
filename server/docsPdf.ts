import fs from 'fs/promises';
import path from 'path';
import PDFDocument from 'pdfkit';

export interface DocCatalogEntry {
  id: string;
  title: string;
  subtitle: string;
  category: 'Overview' | 'Architecture' | 'Data & APIs' | 'Quant Engine' | 'Design' | 'Roadmap' | 'Quality';
  pdfFilename: string;
  relativePath: string;
}

// Strict static whitelist of all TradeForge documentation files
export const TRADEFORGE_DOCS: readonly DocCatalogEntry[] = [
  {
    id: 'readme',
    title: 'Project Overview & Setup Guide',
    subtitle: 'TradeForge overview, module summary, and environment setup',
    category: 'Overview',
    pdfFilename: 'TradeForge-01-Overview-README.pdf',
    relativePath: 'README.md',
  },
  {
    id: 'architecture',
    title: 'System Architecture (Django 5.2)',
    subtitle: 'Modular monolith topology, Celery workers, ASGI WebSockets & deployment',
    category: 'Architecture',
    pdfFilename: 'TradeForge-02-System-Architecture.pdf',
    relativePath: 'docs/ARCHITECTURE.md',
  },
  {
    id: 'database-schema',
    title: 'PostgreSQL & ORM Database Schema',
    subtitle: 'Entity relationships, indexes, OHLCV partitioning & audit tables',
    category: 'Architecture',
    pdfFilename: 'TradeForge-03-Database-Schema.pdf',
    relativePath: 'docs/DATABASE_SCHEMA.md',
  },
  {
    id: 'data-providers',
    title: 'Market Data Providers & Groww SDK',
    subtitle: 'NSE/BSE feeds, official Groww Python SDK adapter & CSV ingestion',
    category: 'Data & APIs',
    pdfFilename: 'TradeForge-04-Market-Data-Providers.pdf',
    relativePath: 'docs/DATA_PROVIDERS.md',
  },
  {
    id: 'strategy-engine',
    title: 'Strategy, Screener & Scoring Engine',
    subtitle: 'Rule JSON DSL, technical indicators, multi-factor ranking & backtester',
    category: 'Quant Engine',
    pdfFilename: 'TradeForge-05-Strategy-Engine.pdf',
    relativePath: 'docs/STRATEGY_ENGINE.md',
  },
  {
    id: 'pattern-detection',
    title: 'Candlestick & Chart Pattern Detection',
    subtitle: 'Deterministic OHLCV candlestick formulas, S/R clustering & chart setups',
    category: 'Quant Engine',
    pdfFilename: 'TradeForge-06-Pattern-Detection.pdf',
    relativePath: 'docs/PATTERN_DETECTION.md',
  },
  {
    id: 'ui-design-system',
    title: 'UI Design System & Themes',
    subtitle: 'Layout tokens, typography, tabular numerals, light & dark palettes',
    category: 'Design',
    pdfFilename: 'TradeForge-07-UI-Design-System.pdf',
    relativePath: 'docs/UI_DESIGN_SYSTEM.md',
  },
  {
    id: 'development-plan',
    title: 'Phased Development Plan',
    subtitle: 'End-to-end delivery phases, milestones & architectural priorities',
    category: 'Roadmap',
    pdfFilename: 'TradeForge-08-Development-Plan.pdf',
    relativePath: 'docs/DEVELOPMENT_PLAN.md',
  },
  {
    id: 'testing',
    title: 'Testing & Quality Assurance Strategy',
    subtitle: 'Pytest, indicator verification, strategy replay & security test suites',
    category: 'Quality',
    pdfFilename: 'TradeForge-09-Testing-Strategy.pdf',
    relativePath: 'docs/TESTING.md',
  },
  {
    id: 'deployment',
    title: 'Production VPS Deployment & Optimization',
    subtitle: 'Hardened Docker Compose, Nginx SSE proxy, security & automated backups',
    category: 'Architecture',
    pdfFilename: 'TradeForge-10-Production-Deployment.pdf',
    relativePath: 'docs/DEPLOYMENT.md',
  },
  {
    id: 'tasks',
    title: 'Engineering Task Board & Checklist',
    subtitle: 'Detailed phase-by-phase build checklist and completion tracking',
    category: 'Roadmap',
    pdfFilename: 'TradeForge-11-Engineering-Tasks.pdf',
    relativePath: 'TASKS.md',
  },
] as const;

export interface DocSummaryItem {
  id: string;
  title: string;
  subtitle: string;
  category: DocCatalogEntry['category'];
  pdfFilename: string;
  sourceLabel: string;
  sizeBytes: number;
  lineCount: number;
  wordCount: number;
  headings: string[];
}

export function getDocEntryById(idRaw: unknown): DocCatalogEntry | null {
  if (typeof idRaw !== 'string') return null;
  const cleaned = idRaw.trim().toLowerCase();
  return TRADEFORGE_DOCS.find((d) => d.id === cleaned) ?? null;
}

/**
 * Normalize Unicode punctuation/symbols to clean WinAnsi characters supported natively by PDF standard fonts.
 */
function sanitizePdfText(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/\t/g, '  ')
    .replace(/₹/g, 'INR ')
    .replace(/[—–]/g, ' - ')
    .replace(/→/g, '->')
    .replace(/←/g, '<-')
    .replace(/↔/g, '<->')
    .replace(/≥/g, '>=')
    .replace(/≤/g, '<=')
    .replace(/≠/g, '!=')
    .replace(/×/g, 'x')
    .replace(/÷/g, '/')
    .replace(/±/g, '+/-')
    .replace(/•/g, '-')
    .replace(/·/g, ' | ')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/…/g, '...')
    .replace(/✅|☑/g, '[DONE]')
    .replace(/☐/g, '[ ]')
    .replace(/⚠️?/g, '[!]')
    .replace(/[^\x20-\x7E\n\xA0-\xFF]/g, '');
}

function stripInlineMarkdown(text: string): string {
  return sanitizePdfText(
    text
      .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/__([^_]+)__/g, '$1')
      .replace(/\*([^*]+)\*/g, '$1')
      .replace(/_([^_]+)_/g, '$1')
      .replace(/~~([^~]+)~~/g, '$1')
  );
}

export async function readDocMarkdown(
  workspaceRoot: string,
  entry: DocCatalogEntry
): Promise<string | null> {
  const resolved = path.resolve(workspaceRoot, entry.relativePath);
  // Defense-in-depth: ensure resolved path stays strictly within workspaceRoot
  const normalizedRoot = path.resolve(workspaceRoot) + path.sep;
  if (!resolved.startsWith(normalizedRoot)) return null;
  try {
    return await fs.readFile(resolved, 'utf8');
  } catch {
    return null;
  }
}

export async function listDocSummaries(workspaceRoot: string): Promise<DocSummaryItem[]> {
  const results = await Promise.all(
    TRADEFORGE_DOCS.map(async (entry): Promise<DocSummaryItem | null> => {
      const content = await readDocMarkdown(workspaceRoot, entry);
      if (content === null) return null;
      const lines = content.split(/\r?\n/);
      const headings = lines
        .filter((l) => /^#{1,2}\s+/.test(l))
        .map((l) => l.replace(/^#{1,2}\s+/, '').trim())
        .slice(0, 8);
      const wordCount = content.trim() ? content.trim().split(/\s+/).length : 0;
      return {
        id: entry.id,
        title: entry.title,
        subtitle: entry.subtitle,
        category: entry.category,
        pdfFilename: entry.pdfFilename,
        sourceLabel: entry.relativePath,
        sizeBytes: Buffer.byteLength(content, 'utf8'),
        lineCount: lines.length,
        wordCount,
        headings,
      };
    })
  );
  return results.filter((x): x is DocSummaryItem => x !== null);
}

const COLORS = {
  primary: '#2563EB',
  primaryDark: '#1E3A8A',
  ink: '#0F172A',
  body: '#334155',
  muted: '#64748B',
  line: '#CBD5E1',
  surfaceTint: '#F1F5F9',
  codeBg: '#F8FAFC',
  tableHeaderBg: '#E2E8F0',
};

function ensureSpace(doc: PDFKit.PDFDocument, neededHeight: number) {
  const bottomLimit = doc.page.height - doc.page.margins.bottom - 24;
  if (doc.y + neededHeight > bottomLimit) {
    doc.addPage();
  }
}

function renderMarkdownTable(doc: PDFKit.PDFDocument, tableLines: string[]) {
  const parseRow = (line: string): string[] =>
    line
      .trim()
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map((c) => stripInlineMarkdown(c.trim()));

  const rows = tableLines
    .filter((l) => !/^\s*\|?[\s:-]+\|[\s|:-]*$/.test(l))
    .map(parseRow)
    .filter((r) => r.length > 0);

  if (rows.length === 0) return;

  const colCount = Math.max(...rows.map((r) => r.length));
  const contentWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const colWidth = contentWidth / colCount;
  const cellPadX = 5;
  const cellPadY = 4;

  doc.moveDown(0.3);

  for (let rIdx = 0; rIdx < rows.length; rIdx++) {
    const row = rows[rIdx];
    const isHeader = rIdx === 0;

    doc.font(isHeader ? 'Helvetica-Bold' : 'Helvetica').fontSize(8.5);
    let maxH = 14;
    for (let c = 0; c < colCount; c++) {
      const cellText = row[c] ?? '';
      const h = doc.heightOfString(cellText, { width: Math.max(24, colWidth - cellPadX * 2) });
      if (h > maxH) maxH = h;
    }
    const rowHeight = maxH + cellPadY * 2;
    ensureSpace(doc, rowHeight + 4);

    const startY = doc.y;
    const startX = doc.page.margins.left;

    if (isHeader) {
      doc.save().fillColor(COLORS.tableHeaderBg).rect(startX, startY, contentWidth, rowHeight).fill().restore();
    } else if (rIdx % 2 === 0) {
      doc.save().fillColor(COLORS.codeBg).rect(startX, startY, contentWidth, rowHeight).fill().restore();
    }

    doc
      .save()
      .strokeColor(COLORS.line)
      .lineWidth(0.5)
      .rect(startX, startY, contentWidth, rowHeight)
      .stroke()
      .restore();

    doc
      .font(isHeader ? 'Helvetica-Bold' : 'Helvetica')
      .fontSize(8.5)
      .fillColor(isHeader ? COLORS.ink : COLORS.body);

    for (let c = 0; c < colCount; c++) {
      const cellText = row[c] ?? '';
      const x = startX + c * colWidth;
      if (c > 0) {
        doc
          .save()
          .strokeColor(COLORS.line)
          .lineWidth(0.4)
          .moveTo(x, startY)
          .lineTo(x, startY + rowHeight)
          .stroke()
          .restore();
      }
      doc.text(cellText, x + cellPadX, startY + cellPadY, {
        width: Math.max(24, colWidth - cellPadX * 2),
        lineGap: 1.5,
      });
    }

    doc.y = startY + rowHeight;
  }

  doc.moveDown(0.5);
}

function renderCodeBlock(doc: PDFKit.PDFDocument, codeLines: string[]) {
  if (codeLines.length === 0) return;
  const contentWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const startX = doc.page.margins.left;
  const padX = 10;
  const padY = 6;
  const maxLinesPerChunk = 34;

  for (let offset = 0; offset < codeLines.length; offset += maxLinesPerChunk) {
    const chunkText = sanitizePdfText(codeLines.slice(offset, offset + maxLinesPerChunk).join('\n'));
    doc.font('Courier').fontSize(8);
    const textHeight = doc.heightOfString(chunkText, {
      width: contentWidth - padX * 2,
      lineGap: 1.5,
    });
    const boxHeight = textHeight + padY * 2;
    ensureSpace(doc, Math.min(boxHeight + 6, 480));

    const y = doc.y;
    doc
      .save()
      .fillColor(COLORS.codeBg)
      .strokeColor(COLORS.line)
      .lineWidth(0.6)
      .roundedRect(startX, y, contentWidth, boxHeight, 4)
      .fillAndStroke()
      .restore();

    doc
      .font('Courier')
      .fontSize(8)
      .fillColor(COLORS.ink)
      .text(chunkText, startX + padX, y + padY, {
        width: contentWidth - padX * 2,
        lineGap: 1.5,
      });

    doc.y = y + boxHeight + 6;
  }
}

function renderMarkdownDocument(
  doc: PDFKit.PDFDocument,
  entry: DocCatalogEntry,
  markdown: string,
  sectionIndex?: number
) {
  const contentWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const leftX = doc.page.margins.left;

  // Document Section Header Banner
  const bannerY = doc.y;
  doc
    .save()
    .fillColor(COLORS.surfaceTint)
    .roundedRect(leftX, bannerY, contentWidth, 56, 6)
    .fill()
    .fillColor(COLORS.primary)
    .rect(leftX, bannerY, 4, 56)
    .fill()
    .restore();

  doc
    .font('Helvetica-Bold')
    .fontSize(8.5)
    .fillColor(COLORS.primary)
    .text(
      `${sectionIndex !== undefined ? `DOCUMENT ${String(sectionIndex).padStart(2, '0')}  |  ` : ''}${entry.category.toUpperCase()}  |  ${entry.relativePath}`,
      leftX + 14,
      bannerY + 10,
      { width: contentWidth - 24 }
    );

  doc
    .font('Helvetica-Bold')
    .fontSize(15)
    .fillColor(COLORS.ink)
    .text(sanitizePdfText(entry.title), leftX + 14, bannerY + 24, {
      width: contentWidth - 24,
    });

  doc.y = bannerY + 66;

  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  let i = 0;

  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    // Blank line
    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      renderCodeBlock(doc, codeLines);
      continue;
    }

    // Horizontal rule
    if (/^[-*_]{3,}$/.test(trimmed)) {
      ensureSpace(doc, 14);
      const y = doc.y + 4;
      doc
        .save()
        .strokeColor(COLORS.line)
        .lineWidth(0.7)
        .moveTo(leftX, y)
        .lineTo(leftX + contentWidth, y)
        .stroke()
        .restore();
      doc.y = y + 8;
      i++;
      continue;
    }

    // Markdown table block
    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1])
    ) {
      const tableLines: string[] = [];
      while (i < lines.length && lines[i].trim().includes('|')) {
        tableLines.push(lines[i]);
        i++;
      }
      renderMarkdownTable(doc, tableLines);
      continue;
    }

    // Headings
    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = stripInlineMarkdown(headingMatch[2]);
      const sizes: Record<number, number> = { 1: 14, 2: 12, 3: 10.5, 4: 9.5 };
      const size = sizes[level] ?? 10;

      ensureSpace(doc, size * 2.5 + 14);
      doc.moveDown(level === 1 ? 0.5 : 0.4);
      doc
        .font('Helvetica-Bold')
        .fontSize(size)
        .fillColor(level === 1 ? COLORS.primaryDark : COLORS.ink)
        .text(text, leftX, doc.y, { width: contentWidth, lineGap: 2 });

      if (level <= 2) {
        const lineY = doc.y + 2;
        doc
          .save()
          .strokeColor(level === 1 ? COLORS.primary : COLORS.line)
          .lineWidth(level === 1 ? 1.1 : 0.6)
          .moveTo(leftX, lineY)
          .lineTo(leftX + (level === 1 ? contentWidth : contentWidth * 0.45), lineY)
          .stroke()
          .restore();
        doc.y = lineY + 5;
      } else {
        doc.moveDown(0.15);
      }
      i++;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      const quoteText = stripInlineMarkdown(quoteLines.join(' '));
      doc.font('Helvetica-Oblique').fontSize(9.2);
      const qHeight = doc.heightOfString(quoteText, { width: contentWidth - 18, lineGap: 2 }) + 8;
      ensureSpace(doc, qHeight + 6);
      const qy = doc.y;
      doc
        .save()
        .fillColor(COLORS.surfaceTint)
        .rect(leftX, qy, contentWidth, qHeight)
        .fill()
        .fillColor(COLORS.primary)
        .rect(leftX, qy, 3, qHeight)
        .fill()
        .restore();
      doc
        .font('Helvetica-Oblique')
        .fontSize(9.2)
        .fillColor(COLORS.body)
        .text(quoteText, leftX + 12, qy + 4, { width: contentWidth - 18, lineGap: 2 });
      doc.y = qy + qHeight + 5;
      continue;
    }

    // Bullet / Checkbox / Numbered list item
    const bulletMatch = /^(\s*)([-*+]|\d+\.)\s+(?:\[([ xX])\]\s+)?(.+)$/.exec(rawLine);
    if (bulletMatch) {
      const indentSpaces = Math.min(bulletMatch[1].length, 8);
      const indentPx = Math.floor(indentSpaces / 2) * 12;
      const markerRaw = bulletMatch[2];
      const checkbox = bulletMatch[3];
      const prefix =
        checkbox !== undefined
          ? checkbox.toLowerCase() === 'x'
            ? '[DONE]'
            : '[ ]'
          : /^\d+\.$/.test(markerRaw)
            ? markerRaw
            : '-';
      const bodyText = stripInlineMarkdown(bulletMatch[4]);

      ensureSpace(doc, 16);
      const itemY = doc.y;
      const bulletWidth = checkbox !== undefined ? 34 : 16;
      doc
        .font('Helvetica-Bold')
        .fontSize(9.2)
        .fillColor(checkbox?.toLowerCase() === 'x' ? COLORS.primary : COLORS.muted)
        .text(prefix, leftX + indentPx, itemY, { width: bulletWidth });

      doc
        .font('Helvetica')
        .fontSize(9.3)
        .fillColor(COLORS.body)
        .text(bodyText, leftX + indentPx + bulletWidth, itemY, {
          width: contentWidth - indentPx - bulletWidth,
          lineGap: 2,
        });
      doc.moveDown(0.15);
      i++;
      continue;
    }

    // Normal paragraph (merge consecutive non-special lines)
    const paraLines: string[] = [trimmed];
    i++;
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].trim().startsWith('#') &&
      !lines[i].trim().startsWith('```') &&
      !lines[i].trim().startsWith('>') &&
      !/^\s*([-*+]|\d+\.)\s+/.test(lines[i]) &&
      !(lines[i].includes('|') && i + 1 < lines.length && /^\s*\|?[\s:-]+\|/.test(lines[i + 1]))
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }
    const paraText = stripInlineMarkdown(paraLines.join(' '));
    ensureSpace(doc, 22);
    doc
      .font('Helvetica')
      .fontSize(9.5)
      .fillColor(COLORS.body)
      .text(paraText, leftX, doc.y, { width: contentWidth, lineGap: 2.5 });
    doc.moveDown(0.35);
  }
}

function stampHeadersAndFooters(doc: PDFKit.PDFDocument, headerLabel: string, skipFirstPageHeader = false) {
  const range = doc.bufferedPageRange();
  const totalPages = range.count;
  const generatedDate = new Date().toISOString().slice(0, 10);

  for (let i = 0; i < totalPages; i++) {
    doc.switchToPage(range.start + i);
    const pageW = doc.page.width;
    const pageH = doc.page.height;
    const leftX = doc.page.margins.left;
    const rightX = pageW - doc.page.margins.right;

    // Running Header
    if (!(skipFirstPageHeader && i === 0)) {
      doc
        .save()
        .font('Helvetica')
        .fontSize(7.5)
        .fillColor(COLORS.muted)
        .text(`TradeForge Documentation  |  ${sanitizePdfText(headerLabel)}`, leftX, 24, {
          width: rightX - leftX,
          align: 'left',
          lineBreak: false,
        })
        .strokeColor(COLORS.line)
        .lineWidth(0.5)
        .moveTo(leftX, 36)
        .lineTo(rightX, 36)
        .stroke()
        .restore();
    }

    // Running Footer
    const footerY = pageH - 34;
    doc
      .save()
      .strokeColor(COLORS.line)
      .lineWidth(0.5)
      .moveTo(leftX, footerY - 6)
      .lineTo(rightX, footerY - 6)
      .stroke()
      .font('Helvetica')
      .fontSize(7.5)
      .fillColor(COLORS.muted)
      .text(
        `TradeForge Personal Stock Research Platform  |  Generated ${generatedDate}`,
        leftX,
        footerY,
        { width: (rightX - leftX) * 0.72, align: 'left', lineBreak: false }
      )
      .text(`Page ${i + 1} of ${totalPages}`, leftX, footerY, {
        width: rightX - leftX,
        align: 'right',
        lineBreak: false,
      })
      .restore();
  }
}

function collectPdfBuffer(doc: PDFKit.PDFDocument): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    doc.end();
  });
}

export async function generateSingleDocPdf(
  workspaceRoot: string,
  entry: DocCatalogEntry
): Promise<Buffer | null> {
  const markdown = await readDocMarkdown(workspaceRoot, entry);
  if (markdown === null) return null;

  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: 52, bottom: 52, left: 48, right: 48 },
    bufferPages: true,
    info: {
      Title: `TradeForge - ${entry.title}`,
      Author: 'TradeForge',
      Subject: entry.subtitle,
    },
  });

  renderMarkdownDocument(doc, entry, markdown);
  stampHeadersAndFooters(doc, entry.title, false);
  return collectPdfBuffer(doc);
}

export async function generateAllDocsPackPdf(workspaceRoot: string): Promise<Buffer> {
  const loaded: Array<{ entry: DocCatalogEntry; markdown: string }> = [];
  for (const entry of TRADEFORGE_DOCS) {
    const md = await readDocMarkdown(workspaceRoot, entry);
    if (md !== null) loaded.push({ entry, markdown: md });
  }

  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: 52, bottom: 52, left: 48, right: 48 },
    bufferPages: true,
    info: {
      Title: 'TradeForge - Complete Documentation Pack',
      Author: 'TradeForge',
      Subject: 'Complete Architecture, Schema, Strategy Engine, Pattern Detection, UI & Roadmap PDF Pack',
    },
  });

  const contentWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const leftX = doc.page.margins.left;

  // === Cover Page ===
  doc.save().fillColor(COLORS.primary).rect(0, 0, doc.page.width, 10).fill().restore();

  doc.y = 90;
  doc
    .font('Helvetica-Bold')
    .fontSize(10)
    .fillColor(COLORS.primary)
    .text('PERSONAL INDIAN EQUITY RESEARCH PLATFORM', leftX, doc.y, { width: contentWidth });

  doc.moveDown(0.5);
  doc
    .font('Helvetica-Bold')
    .fontSize(28)
    .fillColor(COLORS.ink)
    .text('TradeForge', leftX, doc.y, { width: contentWidth });

  doc
    .font('Helvetica')
    .fontSize(16)
    .fillColor(COLORS.body)
    .text('Complete Technical Documentation & Architecture Pack', leftX, doc.y + 4, {
      width: contentWidth,
    });

  doc.moveDown(0.8);
  doc
    .save()
    .strokeColor(COLORS.primary)
    .lineWidth(2)
    .moveTo(leftX, doc.y)
    .lineTo(leftX + 120, doc.y)
    .stroke()
    .restore();

  doc.moveDown(1.2);
  doc
    .font('Helvetica')
    .fontSize(10)
    .fillColor(COLORS.body)
    .text(
      'This master PDF compiles all TradeForge specification, architecture, database schema, market data provider, quantitative strategy engine, candlestick & chart pattern detection, UI design system, testing, and development roadmap documents into one printable volume.',
      leftX,
      doc.y,
      { width: contentWidth, lineGap: 3 }
    );

  doc.moveDown(1.4);
  doc
    .font('Helvetica-Bold')
    .fontSize(11)
    .fillColor(COLORS.ink)
    .text(`Included Documents (${loaded.length})`, leftX, doc.y, { width: contentWidth });

  doc.moveDown(0.5);

  loaded.forEach(({ entry }, idx) => {
    const rowY = doc.y;
    const isAlt = idx % 2 === 0;
    if (isAlt) {
      doc
        .save()
        .fillColor(COLORS.surfaceTint)
        .roundedRect(leftX, rowY - 2, contentWidth, 34, 4)
        .fill()
        .restore();
    }

    doc
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .fillColor(COLORS.primary)
      .text(String(idx + 1).padStart(2, '0'), leftX + 8, rowY + 4, { width: 22 });

    doc
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .fillColor(COLORS.ink)
      .text(sanitizePdfText(entry.title), leftX + 32, rowY + 3, { width: contentWidth - 130 });

    doc
      .font('Helvetica')
      .fontSize(8)
      .fillColor(COLORS.muted)
      .text(entry.category.toUpperCase(), leftX + contentWidth - 95, rowY + 4, {
        width: 87,
        align: 'right',
      });

    doc
      .font('Helvetica')
      .fontSize(8.2)
      .fillColor(COLORS.muted)
      .text(sanitizePdfText(entry.subtitle), leftX + 32, rowY + 16, { width: contentWidth - 40 });

    doc.y = rowY + 38;
  });

  // Render each document on a fresh page
  loaded.forEach(({ entry, markdown }, idx) => {
    doc.addPage();
    renderMarkdownDocument(doc, entry, markdown, idx + 1);
  });

  stampHeadersAndFooters(doc, 'Complete Documentation Pack', true);
  return collectPdfBuffer(doc);
}
