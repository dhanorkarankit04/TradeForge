import PDFDocument from 'pdfkit';

export interface ResearchDigestPayload {
  exchange: 'NSE' | 'BSE';
  generatedAtIst: string;
  breadth: {
    universeCount: number;
    advancing: number;
    declining: number;
    bullishCount: number;
    bearishCount: number;
    sidewaysCount: number;
  };
  indices: Array<{
    code: string;
    exchange: string;
    value: number;
    changePct: number;
  }>;
  topSetups: Array<{
    symbol: string;
    sector: string;
    price: number;
    changePct: number;
    score: number;
    trend: string;
    rsi: number | null;
    pattern: string;
  }>;
  tradePlans: Array<{
    symbol: string;
    direction: string;
    entry: number;
    stopLoss: number;
    target1: number;
    rr: number;
    status: string;
  }>;
  paperSummary: {
    openCount: number;
    closedCount: number;
    realizedPnl: number;
    unrealizedPnl: number;
    winRatePct: number;
  };
  fnoSnapshot?: {
    symbol: string;
    spotPrice: number;
    pcrOi: number;
    maxPainStrike: number;
    atmIvPct: number;
    sentimentLabel: string;
    maxCallOiStrike: number;
    maxPutOiStrike: number;
  };
  journalNotes: Array<{
    symbol: string;
    title: string;
    bias: string;
    date: string;
  }>;
}

function cleanText(raw: unknown, maxLen = 120): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/₹/g, 'INR ')
    .replace(/[—–]/g, '-')
    .replace(/[^\x20-\x7E]/g, '')
    .trim()
    .slice(0, maxLen);
}

function safeNum(raw: unknown, fallback = 0): number {
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : fallback;
}

export function sanitizeResearchDigestInput(body: unknown): ResearchDigestPayload | null {
  if (!body || typeof body !== 'object') return null;
  const obj = body as Record<string, unknown>;
  const exchange = obj.exchange === 'BSE' ? 'BSE' : 'NSE';
  const generatedAtIst = cleanText(obj.generatedAtIst, 60) || new Date().toISOString();

  const b = (obj.breadth && typeof obj.breadth === 'object' ? obj.breadth : {}) as Record<string, unknown>;
  const p = (obj.paperSummary && typeof obj.paperSummary === 'object'
    ? obj.paperSummary
    : {}) as Record<string, unknown>;

  const indices = Array.isArray(obj.indices)
    ? obj.indices.slice(0, 8).map((item) => {
        const x = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
        return {
          code: cleanText(x.code, 24),
          exchange: cleanText(x.exchange, 8),
          value: safeNum(x.value),
          changePct: safeNum(x.changePct),
        };
      })
    : [];

  const topSetups = Array.isArray(obj.topSetups)
    ? obj.topSetups.slice(0, 15).map((item) => {
        const x = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
        return {
          symbol: cleanText(x.symbol, 20),
          sector: cleanText(x.sector, 24),
          price: safeNum(x.price),
          changePct: safeNum(x.changePct),
          score: Math.round(safeNum(x.score)),
          trend: cleanText(x.trend, 16),
          rsi: typeof x.rsi === 'number' && Number.isFinite(x.rsi) ? x.rsi : null,
          pattern: cleanText(x.pattern, 34) || 'None',
        };
      })
    : [];

  const tradePlans = Array.isArray(obj.tradePlans)
    ? obj.tradePlans.slice(0, 12).map((item) => {
        const x = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
        return {
          symbol: cleanText(x.symbol, 20),
          direction: cleanText(x.direction, 12),
          entry: safeNum(x.entry),
          stopLoss: safeNum(x.stopLoss),
          target1: safeNum(x.target1),
          rr: safeNum(x.rr),
          status: cleanText(x.status, 18),
        };
      })
    : [];

  const journalNotes = Array.isArray(obj.journalNotes)
    ? obj.journalNotes.slice(0, 8).map((item) => {
        const x = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
        return {
          symbol: cleanText(x.symbol, 20),
          title: cleanText(x.title, 90),
          bias: cleanText(x.bias, 16),
          date: cleanText(x.date, 28),
        };
      })
    : [];

  let fnoSnapshot: ResearchDigestPayload['fnoSnapshot'] | undefined;
  if (obj.fnoSnapshot && typeof obj.fnoSnapshot === 'object') {
    const f = obj.fnoSnapshot as Record<string, unknown>;
    fnoSnapshot = {
      symbol: cleanText(f.symbol, 24),
      spotPrice: safeNum(f.spotPrice),
      pcrOi: safeNum(f.pcrOi),
      maxPainStrike: safeNum(f.maxPainStrike),
      atmIvPct: safeNum(f.atmIvPct),
      sentimentLabel: cleanText(f.sentimentLabel, 32),
      maxCallOiStrike: safeNum(f.maxCallOiStrike),
      maxPutOiStrike: safeNum(f.maxPutOiStrike),
    };
  }

  return {
    exchange,
    generatedAtIst,
    breadth: {
      universeCount: Math.max(0, Math.round(safeNum(b.universeCount))),
      advancing: Math.max(0, Math.round(safeNum(b.advancing))),
      declining: Math.max(0, Math.round(safeNum(b.declining))),
      bullishCount: Math.max(0, Math.round(safeNum(b.bullishCount))),
      bearishCount: Math.max(0, Math.round(safeNum(b.bearishCount))),
      sidewaysCount: Math.max(0, Math.round(safeNum(b.sidewaysCount))),
    },
    indices,
    topSetups,
    tradePlans,
    paperSummary: {
      openCount: Math.max(0, Math.round(safeNum(p.openCount))),
      closedCount: Math.max(0, Math.round(safeNum(p.closedCount))),
      realizedPnl: safeNum(p.realizedPnl),
      unrealizedPnl: safeNum(p.unrealizedPnl),
      winRatePct: safeNum(p.winRatePct),
    },
    fnoSnapshot,
    journalNotes,
  };
}

export function generateResearchDigestPdf(payload: ResearchDigestPayload): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: 48, bottom: 48, left: 44, right: 44 },
      bufferPages: true,
      info: {
        Title: `TradeForge Daily Research Digest (${payload.exchange})`,
        Author: 'TradeForge',
        Subject: 'Indian Equity Technical, F&O & Trade Plan Research Packet',
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const W = doc.page.width - doc.page.margins.left - doc.page.margins.right;
    const L = doc.page.margins.left;

    const ensureSpace = (h: number) => {
      if (doc.y + h > doc.page.height - doc.page.margins.bottom - 24) {
        doc.addPage();
      }
    };

    const drawSectionHeader = (title: string) => {
      ensureSpace(34);
      doc.moveDown(0.5);
      doc.font('Helvetica-Bold').fontSize(11).fillColor('#1E3A8A').text(title, L, doc.y, { width: W });
      const y = doc.y + 2;
      doc.save().strokeColor('#2563EB').lineWidth(0.9).moveTo(L, y).lineTo(L + W, y).stroke().restore();
      doc.y = y + 6;
    };

    // Header Banner
    const topY = doc.y;
    doc
      .save()
      .fillColor('#F1F5F9')
      .roundedRect(L, topY, W, 62, 6)
      .fill()
      .fillColor('#2563EB')
      .rect(L, topY, 4, 62)
      .fill()
      .restore();

    doc
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .fillColor('#2563EB')
      .text(`TRADEFORGE RESEARCH PACKET  |  EXCHANGE: ${payload.exchange}  |  MANUAL EXECUTION VIA GROWW`, L + 14, topY + 10, { width: W - 24 });

    doc
      .font('Helvetica-Bold')
      .fontSize(16)
      .fillColor('#0F172A')
      .text('Daily Stock & F&O Research Digest', L + 14, topY + 24, { width: W - 24 });

    doc
      .font('Helvetica')
      .fontSize(8.5)
      .fillColor('#64748B')
      .text(`Generated: ${payload.generatedAtIst}  |  Research & Decision Support Only (Not Automated Order Execution)`, L + 14, topY + 45, { width: W - 24 });

    doc.y = topY + 72;

    // 1. Market Breadth & Benchmark Indices
    drawSectionHeader('1. Market Breadth & Benchmark Indices');
    doc
      .font('Helvetica')
      .fontSize(9)
      .fillColor('#334155')
      .text(
        `Tracked Universe: ${payload.breadth.universeCount} stocks   |   Advancing: ${payload.breadth.advancing}   |   Declining: ${payload.breadth.declining}   |   Trend Split: ${payload.breadth.bullishCount} Bullish / ${payload.breadth.bearishCount} Bearish / ${payload.breadth.sidewaysCount} Sideways`,
        L,
        doc.y,
        { width: W }
      );
    doc.moveDown(0.5);

    if (payload.indices.length > 0) {
      const colW = W / Math.min(payload.indices.length, 5);
      const boxY = doc.y;
      payload.indices.slice(0, 5).forEach((ix, i) => {
        const x = L + i * colW;
        doc
          .save()
          .fillColor('#F8FAFC')
          .strokeColor('#CBD5E1')
          .lineWidth(0.5)
          .roundedRect(x + 2, boxY, colW - 4, 42, 4)
          .fillAndStroke()
          .restore();
        doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#64748B').text(`${ix.code} (${ix.exchange})`, x + 7, boxY + 6, { width: colW - 14 });
        doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#0F172A').text(ix.value.toLocaleString('en-IN', { maximumFractionDigits: 2 }), x + 7, boxY + 17, { width: colW - 14 });
        doc
          .font('Helvetica-Bold')
          .fontSize(8)
          .fillColor(ix.changePct >= 0 ? '#15803D' : '#B91C1C')
          .text(`${ix.changePct >= 0 ? '+' : ''}${ix.changePct.toFixed(2)}%`, x + 7, boxY + 29, { width: colW - 14 });
      });
      doc.y = boxY + 50;
    }

    // 2. F&O Positioning Snapshot
    if (payload.fnoSnapshot) {
      const f = payload.fnoSnapshot;
      drawSectionHeader(`2. F&O Derivatives Positioning (${f.symbol})`);
      doc
        .font('Helvetica')
        .fontSize(9)
        .fillColor('#334155')
        .text(
          `Spot: INR ${f.spotPrice.toFixed(2)}  |  PCR (OI): ${f.pcrOi.toFixed(2)}  |  Max Pain: ${f.maxPainStrike}  |  ATM IV: ${f.atmIvPct.toFixed(1)}%  |  Max Call OI Wall: ${f.maxCallOiStrike}  |  Max Put OI Wall: ${f.maxPutOiStrike}  |  Bias: ${f.sentimentLabel}`,
          L,
          doc.y,
          { width: W, lineGap: 2 }
        );
      doc.moveDown(0.4);
    }

    // 3. Top Ranked Technical Setups
    drawSectionHeader('3. Top Ranked Technical & Pattern Setups');
    const cols = [
      { label: 'Symbol', w: 72 },
      { label: 'Sector', w: 72 },
      { label: 'Price (INR)', w: 66 },
      { label: '1D %', w: 48 },
      { label: 'Score', w: 42 },
      { label: 'Trend', w: 54 },
      { label: 'RSI', w: 40 },
      { label: 'Detected Pattern', w: W - 394 },
    ];

    const drawTableHeader = () => {
      ensureSpace(20);
      const y = doc.y;
      doc.save().fillColor('#E2E8F0').rect(L, y, W, 17).fill().restore();
      let cx = L;
      doc.font('Helvetica-Bold').fontSize(8).fillColor('#0F172A');
      cols.forEach((c) => {
        doc.text(c.label, cx + 4, y + 4.5, { width: c.w - 8, lineBreak: false });
        cx += c.w;
      });
      doc.y = y + 17;
    };

    drawTableHeader();
    payload.topSetups.forEach((row, idx) => {
      ensureSpace(17);
      const y = doc.y;
      if (idx % 2 === 1) {
        doc.save().fillColor('#F8FAFC').rect(L, y, W, 16).fill().restore();
      }
      doc.save().strokeColor('#E2E8F0').lineWidth(0.4).moveTo(L, y + 16).lineTo(L + W, y + 16).stroke().restore();
      const vals = [
        row.symbol,
        row.sector,
        row.price.toFixed(2),
        `${row.changePct >= 0 ? '+' : ''}${row.changePct.toFixed(2)}%`,
        `${row.score}/100`,
        row.trend,
        row.rsi !== null ? row.rsi.toFixed(1) : '-',
        row.pattern,
      ];
      let cx = L;
      doc.font('Helvetica').fontSize(8).fillColor('#334155');
      cols.forEach((c, ci) => {
        if (ci === 0) doc.font('Helvetica-Bold').fillColor('#0F172A');
        else if (ci === 3) doc.font('Helvetica-Bold').fillColor(row.changePct >= 0 ? '#15803D' : '#B91C1C');
        else doc.font('Helvetica').fillColor('#334155');
        doc.text(vals[ci], cx + 4, y + 4, { width: c.w - 8, lineBreak: false });
        cx += c.w;
      });
      doc.y = y + 16;
    });

    // 4. Active Trade Plans & Paper Trading Summary
    drawSectionHeader('4. Active Trade Plans & Paper Trading Summary');
    doc
      .font('Helvetica')
      .fontSize(9)
      .fillColor('#334155')
      .text(
        `Paper Trades: ${payload.paperSummary.openCount} Open / ${payload.paperSummary.closedCount} Closed   |   Realized P&L: INR ${payload.paperSummary.realizedPnl.toFixed(2)}   |   Unrealized P&L: INR ${payload.paperSummary.unrealizedPnl.toFixed(2)}   |   Win Rate: ${payload.paperSummary.winRatePct.toFixed(1)}%`,
        L,
        doc.y,
        { width: W }
      );
    doc.moveDown(0.4);

    if (payload.tradePlans.length === 0) {
      doc.font('Helvetica-Oblique').fontSize(8.5).fillColor('#64748B').text('No active trade plans saved yet.', L, doc.y);
    } else {
      payload.tradePlans.forEach((tp) => {
        ensureSpace(15);
        doc
          .font('Helvetica')
          .fontSize(8.5)
          .fillColor('#334155')
          .text(
            `- ${tp.symbol} (${tp.direction} · ${tp.status}): Entry INR ${tp.entry.toFixed(2)} | Stop-Loss INR ${tp.stopLoss.toFixed(2)} | Target 1 INR ${tp.target1.toFixed(2)} | R:R 1:${tp.rr.toFixed(2)}`,
            L,
            doc.y,
            { width: W }
          );
      });
    }

    // 5. Recent Journal Entries
    if (payload.journalNotes.length > 0) {
      drawSectionHeader('5. Recent Research Journal Notes');
      payload.journalNotes.forEach((j) => {
        ensureSpace(16);
        doc
          .font('Helvetica')
          .fontSize(8.5)
          .fillColor('#334155')
          .text(`- [${j.symbol} · ${j.bias} · ${j.date}] ${j.title}`, L, doc.y, { width: W });
      });
    }

    // Stamp page numbers
    const range = doc.bufferedPageRange();
    for (let i = 0; i < range.count; i++) {
      doc.switchToPage(range.start + i);
      const fy = doc.page.height - 30;
      doc
        .save()
        .font('Helvetica')
        .fontSize(7.5)
        .fillColor('#64748B')
        .text('TradeForge Personal Equity & F&O Research Digest', L, fy, { width: W * 0.7, lineBreak: false })
        .text(`Page ${i + 1} of ${range.count}`, L, fy, { width: W, align: 'right', lineBreak: false })
        .restore();
    }

    doc.end();
  });
}
