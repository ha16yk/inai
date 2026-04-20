"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

const SAMPLE_INVOICES = [
  {
    label: "Vendor Invoice A",
    raw: `INVOICE
Tech Supplies Ltd
123 Business Park, Yerevan

Bill To: Acme Corp
Invoice #: INV-2024-0891
Date: March 15, 2024
Due Date: April 14, 2024

Items:
- MacBook Pro M3 x2       $4,998.00
- USB-C Hub x5             $249.95
- Shipping                  $45.00
Subtotal:                $5,292.95
VAT (20%):               $1,058.59
TOTAL DUE:               $6,351.54

Payment: Bank Transfer
IBAN: AM00 1234 5678 9012`,
    extracted: {
      vendor: "Tech Supplies Ltd",
      invoice_number: "INV-2024-0891",
      date: "2024-03-15",
      due_date: "2024-04-14",
      subtotal: "$5,292.95",
      tax: "$1,058.59",
      total: "$6,351.54",
      payment_method: "Bank Transfer",
      line_items: 3,
      confidence: 98,
    },
  },
  {
    label: "Freelance Invoice B",
    raw: `Freelance Development Services
Contractor: Anna Petrosyan
Taxpayer ID: 12345678

Client: GlobalRetail Inc
Ref: FRL/2024/044
Issue date: 10-Feb-2024
Payment due: 10-Mar-2024

Service: API Integration (80hrs @ $85)
                          $6,800.00
Service: Code Review (12hrs @ $85)
                          $1,020.00

Total (USD):              $7,820.00
No VAT — freelance contractor

Wire to: Chase Bank
Account: 987654321`,
    extracted: {
      vendor: "Anna Petrosyan",
      invoice_number: "FRL/2024/044",
      date: "2024-02-10",
      due_date: "2024-03-10",
      subtotal: "$7,820.00",
      tax: "$0.00",
      total: "$7,820.00",
      payment_method: "Wire Transfer",
      line_items: 2,
      confidence: 94,
    },
  },
  {
    label: "Utility Bill C",
    raw: `ARMENIAN ELECTRIC NETWORKS
Customer: Ararat Manufacturing LLC
Account: 550-221-8834
Billing Period: Jan 2024

Previous Reading:  84,210 kWh
Current Reading:   86,455 kWh
Usage:              2,245 kWh

Rate: 42.5 AMD/kWh
Energy charge:    95,412 AMD
Transmission:      8,200 AMD
Tax (VAT 20%):    20,722 AMD

AMOUNT DUE:      124,334 AMD
Due By: February 20, 2024`,
    extracted: {
      vendor: "Armenian Electric Networks",
      invoice_number: "550-221-8834",
      date: "2024-01-31",
      due_date: "2024-02-20",
      subtotal: "103,612 AMD",
      tax: "20,722 AMD",
      total: "124,334 AMD",
      payment_method: "Utility Payment",
      line_items: 3,
      confidence: 91,
    },
  },
];

type Stage = "idle" | "scanning" | "done";

export function InvoiceExtractDemo() {
  const [selected, setSelected] = useState<number | null>(null);
  const [stage, setStage] = useState<Stage>("idle");
  const [scanLine, setScanLine] = useState(0);

  function runExtraction(idx: number) {
    setSelected(idx);
    setStage("scanning");
    setScanLine(0);
    let progress = 0;
    const id = setInterval(() => {
      progress += 3;
      setScanLine(progress);
      if (progress >= 100) {
        clearInterval(id);
        setTimeout(() => setStage("done"), 300);
      }
    }, 25);
  }

  const invoice = selected !== null ? SAMPLE_INVOICES[selected] : null;
  const data = invoice?.extracted;

  return (
    <div className="flex flex-col gap-4" style={{ minHeight: 420 }}>
      <div className="font-mono text-[9px] tracking-widest text-cyan-primary uppercase">Invoice Data Extraction</div>

      {/* Sample selector */}
      <div className="flex gap-2 flex-wrap">
        {SAMPLE_INVOICES.map((inv, i) => (
          <button
            key={i}
            onClick={() => { setStage("idle"); runExtraction(i); }}
            className="font-mono text-[9px] px-3 py-1.5 border transition-all duration-150 tracking-wide"
            style={
              selected === i && stage !== "idle"
                ? { borderColor: "#00d4d0", color: "#00d4d0", background: "#00d4d010" }
                : { borderColor: "#1a1a2e", color: "#6b7280" }
            }
          >
            {inv.label}
          </button>
        ))}
      </div>

      {selected === null ? (
        <div className="flex-1 border border-dashed border-bg-border flex items-center justify-center">
          <p className="font-mono text-[9px] text-text-muted tracking-widest">Select an invoice to extract</p>
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row gap-4 flex-1">
          {/* Raw document */}
          <div className="flex-1 relative overflow-hidden border border-bg-border bg-bg-surface">
            <div className="font-mono text-[8px] text-text-muted tracking-widest px-3 py-2 border-b border-bg-border uppercase">
              Raw Document
            </div>
            <pre className="font-mono text-[9px] text-text-secondary leading-relaxed px-3 py-3 whitespace-pre-wrap">
              {invoice!.raw}
            </pre>
            {/* Scan line */}
            {stage === "scanning" && (
              <div
                className="absolute left-0 right-0 h-0.5 bg-cyan-primary/60 pointer-events-none"
                style={{ top: `${scanLine}%`, boxShadow: "0 0 8px #00d4d0" }}
              />
            )}
          </div>

          {/* Extracted data */}
          <div className="flex-1 border border-bg-border bg-bg-surface flex flex-col">
            <div className="font-mono text-[8px] text-text-muted tracking-widest px-3 py-2 border-b border-bg-border uppercase">
              Extracted Fields
            </div>

            <AnimatePresence mode="wait">
              {stage === "scanning" && (
                <motion.div
                  key="scanning"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="flex-1 flex items-center justify-center flex-col gap-3"
                >
                  <div className="flex gap-1">
                    {[0, 1, 2].map((i) => (
                      <motion.div
                        key={i}
                        className="w-1.5 h-1.5 rounded-full bg-cyan-primary"
                        animate={{ scale: [1, 1.4, 1], opacity: [0.4, 1, 0.4] }}
                        transition={{ duration: 0.7, repeat: Infinity, delay: i * 0.2 }}
                      />
                    ))}
                  </div>
                  <p className="font-mono text-[9px] text-text-muted tracking-widest">Extracting fields...</p>
                </motion.div>
              )}

              {stage === "done" && data && (
                <motion.div
                  key="result"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="flex flex-col gap-0 flex-1"
                >
                  {(
                    [
                      ["Vendor",          data.vendor],
                      ["Invoice #",       data.invoice_number],
                      ["Date",            data.date],
                      ["Due Date",        data.due_date],
                      ["Subtotal",        data.subtotal],
                      ["Tax",             data.tax],
                      ["Total",           data.total],
                      ["Payment",         data.payment_method],
                      ["Line Items",      String(data.line_items)],
                    ] as [string, string][]
                  ).map(([label, value], i) => (
                    <motion.div
                      key={label}
                      initial={{ opacity: 0, x: -8 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: i * 0.06 }}
                      className="flex items-center justify-between px-3 py-2 border-b border-bg-border/40 last:border-0"
                    >
                      <span className="font-mono text-[8px] text-text-muted tracking-widest uppercase">{label}</span>
                      <span className="font-mono text-[9px] text-text-primary">{value}</span>
                    </motion.div>
                  ))}

                  {/* Confidence */}
                  <div className="px-3 py-3 mt-auto border-t border-bg-border flex items-center gap-3">
                    <span className="font-mono text-[8px] text-text-muted tracking-widest uppercase shrink-0">Confidence</span>
                    <div className="flex-1 h-1 bg-bg-base rounded-full overflow-hidden">
                      <motion.div
                        className="h-full rounded-full"
                        style={{ background: data.confidence >= 95 ? "#22c55e" : data.confidence >= 85 ? "#f59e0b" : "#f97316" }}
                        initial={{ width: 0 }}
                        animate={{ width: `${data.confidence}%` }}
                        transition={{ duration: 0.8, delay: 0.5, ease: "easeOut" }}
                      />
                    </div>
                    <span className="font-mono text-[9px] text-text-primary shrink-0">{data.confidence}%</span>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      )}
    </div>
  );
}
