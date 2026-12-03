import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Download,
  Printer,
  Copy,
  Check,
  Plus,
  Trash2,
  RotateCcw,
  Upload,
  FileText,
  ArrowLeft,
  SlidersHorizontal,
  Receipt,
  History,
  Lock,
  Loader2,
  Sun,
  Moon
} from 'lucide-react';
import {
  BALAGA_PERMANENT_DETAILS,
  DEFAULT_RAJYOTSAVA_CONFIG,
  PAYMENT_MODES,
  SPONSORSHIP_TIERS,
  SponsorEventConfig,
  SponsorReceiptEntry,
  buildSponsorPdfFilename,
  generateSponsorReceiptPdf,
  generateSponsorSummaryReportPdf,
  getNextReceiptNumber,
  getStoredSponsorEventConfigs,
  getStoredSponsorReceipts,
  saveStoredSponsorEventConfigs,
  saveStoredSponsorReceipts
} from '../utils/sponsorReceiptUtils';
import { compressImageFile } from '../utils/dataUtils';
import { fmt, fmtDate, numWords, today } from '../utils/helpers';
import { triggerReceiptDirectPrint } from '../utils/pdfGenerator';

interface SponsorReceiptGeneratorViewProps {
  onNavigateHome: () => void;
  initialEventId?: string;
}

type EditorTab = 'sponsor' | 'event-config' | 'history';

export const SponsorReceiptGeneratorView: React.FC<SponsorReceiptGeneratorViewProps> = ({
  onNavigateHome,
  initialEventId
}) => {
  const receiptRef = useRef<HTMLDivElement | null>(null);
  const posterInputRef = useRef<HTMLInputElement | null>(null);

  // Sync workspace theme with existing website preference
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem('kb_theme_is_dark') === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem('kb_theme_is_dark', String(isDark));
    } catch {
      // ignore
    }
  }, [isDark]);

  // Configurable events list & selected event
  const [eventConfigs, setEventConfigs] = useState<SponsorEventConfig[]>(() =>
    getStoredSponsorEventConfigs()
  );

  const resolveInitialEventId = (configs: SponsorEventConfig[]): string => {
    if (initialEventId) {
      const matched = configs.find(
        (c) => c.id.toLowerCase() === initialEventId.toLowerCase()
      );
      if (matched) return matched.id;
    }
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const qEvent = params.get('event');
      if (qEvent) {
        const matched = configs.find(
          (c) => c.id.toLowerCase() === qEvent.toLowerCase()
        );
        if (matched) return matched.id;
      }
    }
    return configs[0]?.id || DEFAULT_RAJYOTSAVA_CONFIG.id;
  };

  const [selectedEventId, setSelectedEventId] = useState<string>(() =>
    resolveInitialEventId(getStoredSponsorEventConfigs())
  );

  const activeEvent: SponsorEventConfig = useMemo(() => {
    return (
      eventConfigs.find((c) => c.id === selectedEventId) ||
      eventConfigs[0] ||
      DEFAULT_RAJYOTSAVA_CONFIG
    );
  }, [eventConfigs, selectedEventId]);

  // Saved sponsor receipt history
  const [receiptHistory, setReceiptHistory] = useState<SponsorReceiptEntry[]>(() =>
    getStoredSponsorReceipts()
  );

  const eventReceipts = useMemo(
    () => receiptHistory.filter((r) => r.eventId === activeEvent.id),
    [receiptHistory, activeEvent.id]
  );

  // Active left-pane tab
  const [activeTab, setActiveTab] = useState<EditorTab>('sponsor');
  const [isAddingEvent, setIsAddingEvent] = useState(false);
  const [newEventName, setNewEventName] = useState('');
  const [newEventKannadaName, setNewEventKannadaName] = useState('');
  const [newEventDates, setNewEventDates] = useState('');
  const [newEventVenue, setNewEventVenue] = useState('Grand Amphitheatre & Plaza, Brigade El Dorado');

  // Sponsor form fields
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [receiptNo, setReceiptNo] = useState<string>(() =>
    getNextReceiptNumber(activeEvent, getStoredSponsorReceipts())
  );
  const [receiptDate, setReceiptDate] = useState<string>(today());
  const [sponsorName, setSponsorName] = useState<string>('');
  const [contactPerson, setContactPerson] = useState<string>('');
  const [phone, setPhone] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [addressOrTaxId, setAddressOrTaxId] = useState<string>('');
  const [sponsorshipTier, setSponsorshipTier] = useState<string>('Gold Sponsor');
  const [customTier, setCustomTier] = useState<string>('');
  const [particulars, setParticulars] = useState<string>(
    'Event Sponsorship Contribution — Banner Branding, Stage Acknowledgement & Community Partnership'
  );
  const [amountInput, setAmountInput] = useState<string>('25000');
  const [paymentMode, setPaymentMode] = useState<string>('UPI');
  const [transactionRef, setTransactionRef] = useState<string>('');
  const [paymentStatus, setPaymentStatus] = useState<SponsorReceiptEntry['paymentStatus']>(
    'Received in Full'
  );
  const [remarks, setRemarks] = useState<string>('');

  // UI feedback states
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [toast, setToast] = useState<{ text: string; tone: 'success' | 'error' } | null>(null);
  const [historyQuery, setHistoryQuery] = useState('');
  const [logoError, setLogoError] = useState(false);
  const [posterError, setPosterError] = useState(false);

  const showToast = (text: string, tone: 'success' | 'error' = 'success') => {
    setToast({ text, tone });
    setTimeout(() => setToast(null), 3500);
  };

  // Update document title while on receipt page
  useEffect(() => {
    const prevTitle = document.title;
    document.title = `Sponsor Receipt Generator — ${activeEvent.eventNameEn} | EL DORADO KANNADIGARA BALAGA`;
    return () => {
      document.title = prevTitle;
    };
  }, [activeEvent.eventNameEn]);

  // Reset posterError whenever event poster changes
  useEffect(() => {
    setPosterError(false);
  }, [activeEvent.posterImage]);

  const numericAmount = useMemo(() => {
    const cleaned = Number(String(amountInput).replace(/,/g, '').trim());
    return Number.isFinite(cleaned) && cleaned >= 0 ? cleaned : 0;
  }, [amountInput]);

  const resolvedTier = sponsorshipTier === 'Custom' ? (customTier.trim() || 'Event Sponsor') : sponsorshipTier;

  const websiteUrl = BALAGA_PERMANENT_DETAILS.getWebsiteUrl();
  const shareableReceiptUrl = `${websiteUrl}/sponsor-receipt?event=${encodeURIComponent(activeEvent.id)}`;

  // Switch active event & update default receipt number if not editing a saved receipt
  const handleSelectEvent = (eventId: string) => {
    setSelectedEventId(eventId);
    const nextEvent = eventConfigs.find((c) => c.id === eventId);
    if (nextEvent && !editingEntryId) {
      setReceiptNo(getNextReceiptNumber(nextEvent, receiptHistory));
    }
    if (typeof window !== 'undefined') {
      const nextUrl = `/sponsor-receipt?event=${encodeURIComponent(eventId)}`;
      window.history.replaceState({}, '', nextUrl);
    }
  };

  // Update active event configurable fields
  const updateActiveEventField = <K extends keyof SponsorEventConfig>(
    field: K,
    value: SponsorEventConfig[K]
  ) => {
    setEventConfigs((prev) => {
      const updated = prev.map((ev) =>
        ev.id === activeEvent.id ? { ...ev, [field]: value } : ev
      );
      saveStoredSponsorEventConfigs(updated);
      return updated;
    });

    if (field === 'receiptPrefix' && !editingEntryId) {
      const updatedEv = { ...activeEvent, receiptPrefix: String(value) };
      setReceiptNo(getNextReceiptNumber(updatedEv, receiptHistory));
    }
  };

  const handleCreateNewEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEventName.trim()) {
      showToast('Please enter an event name.', 'error');
      return;
    }

    const slug = newEventName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const id = `${slug || 'event'}-${Date.now().toString(36)}`;
    const words = newEventName
      .replace(/[^a-zA-Z0-9\s]/g, ' ')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    const initials = words
      .slice(0, 2)
      .map((w) => w[0].toUpperCase())
      .join('');
    const yr = String(new Date().getFullYear()).slice(-2);

    const created: SponsorEventConfig = {
      id,
      eventNameEn: newEventName.trim(),
      eventNameKn: newEventKannadaName.trim(),
      tagline: `${BALAGA_PERMANENT_DETAILS.mottoKn} — Community Cultural Celebration`,
      eventDates: newEventDates.trim() || fmtDate(today()),
      venue: newEventVenue.trim() || 'Grand Amphitheatre & Plaza, Brigade El Dorado',
      receiptPrefix: `EKB-${initials || 'EV'}${yr}-SP-`,
      posterImage: BALAGA_PERMANENT_DETAILS.defaultPosterUrl,
      showWatermark: true,
      watermarkOpacity: 0.08,
      appreciationNote:
        'We sincerely thank you for your generous sponsorship and partnership in making this community celebration a memorable success at Brigade El Dorado.',
      signatoryTitle: 'Authorized Signatory',
      signatorySubtitle: 'Organizing Committee — El Dorado Kannadigara Balaga',
      documentLabel: 'OFFICIAL SPONSORSHIP RECEIPT'
    };

    const nextConfigs = [created, ...eventConfigs];
    setEventConfigs(nextConfigs);
    saveStoredSponsorEventConfigs(nextConfigs);
    setSelectedEventId(created.id);
    setEditingEntryId(null);
    setReceiptNo(`${created.receiptPrefix}001`);
    setIsAddingEvent(false);
    setNewEventName('');
    setNewEventKannadaName('');
    setNewEventDates('');
    setActiveTab('event-config');
    showToast(`Event "${created.eventNameEn}" created and ready for receipts.`);
  };

  const handleDeleteCurrentEvent = () => {
    if (eventConfigs.length <= 1) {
      showToast('At least one event template must remain configured.', 'error');
      return;
    }
    const remaining = eventConfigs.filter((c) => c.id !== activeEvent.id);
    setEventConfigs(remaining);
    saveStoredSponsorEventConfigs(remaining);
    setSelectedEventId(remaining[0].id);
    setReceiptNo(getNextReceiptNumber(remaining[0], receiptHistory));
    showToast(`Removed event template "${activeEvent.eventNameEn}".`);
  };

  const handlePosterUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 900, 900, 0.85);
      updateActiveEventField('posterImage', compressed);
      showToast('Event poster image updated.');
    } catch {
      showToast('Could not load selected image. Please try a JPG or PNG file.', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const buildCurrentEntry = (): SponsorReceiptEntry => ({
    id: editingEntryId || `sp_rcpt_${Date.now()}`,
    eventId: activeEvent.id,
    receiptNo: receiptNo.trim() || getNextReceiptNumber(activeEvent, receiptHistory),
    receiptDate: receiptDate || today(),
    sponsorName: sponsorName.trim(),
    contactPerson: contactPerson.trim(),
    phone: phone.trim(),
    email: email.trim(),
    addressOrTaxId: addressOrTaxId.trim(),
    sponsorshipTier: resolvedTier,
    particulars: particulars.trim(),
    amount: numericAmount,
    paymentMode,
    transactionRef: transactionRef.trim(),
    paymentStatus,
    remarks: remarks.trim(),
    createdAt: new Date().toISOString()
  });

  const persistCurrentEntry = (): SponsorReceiptEntry => {
    const entry = buildCurrentEntry();
    setReceiptHistory((prev) => {
      const exists = prev.some((r) => r.id === entry.id);
      const updated = exists
        ? prev.map((r) => (r.id === entry.id ? entry : r))
        : [entry, ...prev];
      saveStoredSponsorReceipts(updated);
      return updated;
    });
    setEditingEntryId(entry.id);
    return entry;
  };

  const handleGeneratePdf = async () => {
    if (!sponsorName.trim()) {
      showToast('Enter the Sponsor / Organization Name before generating the PDF.', 'error');
      setActiveTab('sponsor');
      return;
    }
    if (!receiptRef.current) return;

    setIsGeneratingPdf(true);
    try {
      const entry = persistCurrentEntry();
      const filename = buildSponsorPdfFilename(
        activeEvent.eventNameEn,
        entry.sponsorName,
        entry.receiptNo
      );
      await generateSponsorReceiptPdf(receiptRef.current, filename);
      showToast(`PDF receipt downloaded: ${filename}`);
    } catch (err) {
      console.error('Failed to generate sponsor PDF:', err);
      showToast('PDF export encountered an error. Please try Print Receipt instead.', 'error');
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const handlePrintReceipt = () => {
    if (!receiptRef.current) return;
    if (sponsorName.trim()) {
      persistCurrentEntry();
    }
    const title = buildSponsorPdfFilename(
      activeEvent.eventNameEn,
      sponsorName.trim() || 'Sponsor',
      receiptNo
    ).replace(/\.pdf$/i, '');
    triggerReceiptDirectPrint(receiptRef.current, title);
  };

  const handleResetForNextSponsor = () => {
    const nextNo = getNextReceiptNumber(activeEvent, receiptHistory);
    setEditingEntryId(null);
    setReceiptNo(nextNo);
    setReceiptDate(today());
    setSponsorName('');
    setContactPerson('');
    setPhone('');
    setEmail('');
    setAddressOrTaxId('');
    setSponsorshipTier('Gold Sponsor');
    setCustomTier('');
    setParticulars(
      'Event Sponsorship Contribution — Banner Branding, Stage Acknowledgement & Community Partnership'
    );
    setAmountInput('');
    setPaymentMode('UPI');
    setTransactionRef('');
    setPaymentStatus('Received in Full');
    setRemarks('');
    setActiveTab('sponsor');
    showToast(`Form ready for next sponsor (${nextNo}).`);
  };

  const handleLoadEntry = (entry: SponsorReceiptEntry) => {
    setEditingEntryId(entry.id);
    setReceiptNo(entry.receiptNo);
    setReceiptDate(entry.receiptDate);
    setSponsorName(entry.sponsorName);
    setContactPerson(entry.contactPerson);
    setPhone(entry.phone);
    setEmail(entry.email);
    setAddressOrTaxId(entry.addressOrTaxId);
    if (SPONSORSHIP_TIERS.includes(entry.sponsorshipTier)) {
      setSponsorshipTier(entry.sponsorshipTier);
      setCustomTier('');
    } else {
      setSponsorshipTier('Custom');
      setCustomTier(entry.sponsorshipTier);
    }
    setParticulars(entry.particulars);
    setAmountInput(String(entry.amount || ''));
    setPaymentMode(entry.paymentMode);
    setTransactionRef(entry.transactionRef);
    setPaymentStatus(entry.paymentStatus);
    setRemarks(entry.remarks);
    setActiveTab('sponsor');
    showToast(`Loaded receipt ${entry.receiptNo} into editor.`);
  };

  const handleDeleteHistoryEntry = (entryId: string) => {
    const updated = receiptHistory.filter((r) => r.id !== entryId);
    setReceiptHistory(updated);
    saveStoredSponsorReceipts(updated);
    if (editingEntryId === entryId) {
      setEditingEntryId(null);
    }
    showToast('Receipt removed from local history.');
  };

  const handleCopyShareUrl = async () => {
    try {
      await navigator.clipboard.writeText(shareableReceiptUrl);
      setCopiedUrl(true);
      showToast('Direct receipt generator URL copied to clipboard.');
      setTimeout(() => setCopiedUrl(false), 2200);
    } catch {
      showToast(`URL: ${shareableReceiptUrl}`);
    }
  };

  const handleDownloadSummaryReport = () => {
    if (eventReceipts.length === 0) {
      showToast('Generate at least one sponsor receipt for this event to export a summary report.', 'error');
      return;
    }
    generateSponsorSummaryReportPdf(activeEvent, eventReceipts);
    showToast(`Exported summary report PDF for ${activeEvent.eventNameEn}.`);
  };

  const filteredHistory = useMemo(() => {
    const q = historyQuery.trim().toLowerCase();
    if (!q) return eventReceipts;
    return eventReceipts.filter(
      (r) =>
        r.sponsorName.toLowerCase().includes(q) ||
        r.receiptNo.toLowerCase().includes(q) ||
        r.sponsorshipTier.toLowerCase().includes(q) ||
        r.contactPerson.toLowerCase().includes(q)
    );
  }, [eventReceipts, historyQuery]);

  const totalEventSponsorship = useMemo(
    () => eventReceipts.reduce((sum, r) => sum + Number(r.amount || 0), 0),
    [eventReceipts]
  );

  // Reusable input classes for consistent light/dark parity
  const inputCls =
    'w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-3.5 py-2.5 text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-400 dark:placeholder:text-stone-500 focus:outline-none focus:border-[#991B1B] dark:focus:border-amber-400 focus:ring-2 focus:ring-[#991B1B]/15 dark:focus:ring-amber-400/20 transition-colors';
  const labelCls =
    'block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1.5';

  return (
    <div className="min-h-screen bg-[#F7F4EE] dark:bg-stone-950 text-stone-900 dark:text-stone-100 flex flex-col font-sans transition-colors">
      {/* Subtle Karnataka Flag Ceremonial Top Hairline */}
      <div className="w-full no-print">
        <div className="h-1.5 bg-[#B91C1C] w-full" />
        <div className="h-1 bg-[#EAB308] w-full" />
      </div>

      {/* Top Bar — Strict 3-Zone Contract */}
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-stone-950/95 backdrop-blur-md border-b border-stone-200 dark:border-stone-800 no-print">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={onNavigateHome}
            className="flex items-center gap-3 text-left shrink-0 cursor-pointer group"
          >
            <img
              src={BALAGA_PERMANENT_DETAILS.logoUrl}
              alt="El Dorado Kannadigara Balaga Logo"
              className="w-9 h-9 rounded-md object-cover border border-amber-400/70 shrink-0"
              referrerPolicy="no-referrer"
            />
            <span className="font-serif font-bold text-base sm:text-lg tracking-tight text-stone-900 dark:text-stone-100 group-hover:text-[#991B1B] dark:group-hover:text-amber-400 transition-colors whitespace-nowrap shrink-0">
              El Dorado Kannadigara Balaga
            </span>
          </button>

          {/* Zone 2: Concise single-line navigation links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-stone-600 dark:text-stone-300">
            <button
              type="button"
              onClick={onNavigateHome}
              className="hover:text-[#991B1B] dark:hover:text-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Website Home
            </button>
            <button
              type="button"
              onClick={handleCopyShareUrl}
              className="hover:text-[#991B1B] dark:hover:text-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedUrl ? 'Link Copied' : 'Copy URL'}
            </button>
            <button
              type="button"
              onClick={handlePrintReceipt}
              className="hover:text-[#991B1B] dark:hover:text-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Print View
            </button>
            <button
              type="button"
              onClick={handleDownloadSummaryReport}
              className="hover:text-[#991B1B] dark:hover:text-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Event Report
            </button>
            <button
              type="button"
              onClick={() => setIsDark((prev) => !prev)}
              className="hover:text-[#991B1B] dark:hover:text-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5"
              aria-label="Toggle color theme"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              <span>{isDark ? 'Light' : 'Dark'}</span>
            </button>
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={handleGeneratePdf}
              disabled={isGeneratingPdf}
              className="px-4 py-2 rounded-lg bg-[#991B1B] hover:bg-[#7F1D1D] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {isGeneratingPdf ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              <span>{isGeneratingPdf ? 'Generating PDF...' : 'Generate PDF'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Workspace */}
      <main className="flex-1 max-w-[1380px] w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {/* Page Heading & Shareable URL Strip */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-stone-200 dark:border-stone-800 no-print">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-stone-400">
              <span>Sponsor Receipt Studio</span>
              <span aria-hidden="true">·</span>
              <span>Configurable Per Event</span>
              <span aria-hidden="true">·</span>
              <span>Permanent Balaga Identity</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-serif font-bold tracking-tight text-stone-900 dark:text-stone-100 text-balance">
              Event Sponsor Receipt Generator
            </h1>
            <p className="text-sm text-stone-600 dark:text-stone-400 max-w-2xl">
              Configure event details once per celebration while keeping El Dorado Kannadigara Balaga branding, logo, and contacts permanent. Enter sponsor details to preview and generate an official A4 PDF receipt.
            </p>
          </div>

          {/* Direct Shareable URL Bar + Mobile Quick Actions */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="flex items-center gap-2 rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 px-3 py-2 text-xs">
              <span className="text-stone-500 dark:text-stone-400 whitespace-nowrap shrink-0">Direct URL:</span>
              <code className="font-mono text-stone-800 dark:text-stone-200 truncate max-w-[220px] sm:max-w-[280px]">
                {shareableReceiptUrl}
              </code>
              <button
                type="button"
                onClick={handleCopyShareUrl}
                className="p-1 text-stone-500 hover:text-[#991B1B] dark:hover:text-amber-400 transition-colors cursor-pointer shrink-0"
                title="Copy direct URL"
              >
                {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
            <div className="flex md:hidden items-center gap-2">
              <button
                type="button"
                onClick={onNavigateHome}
                className="flex-1 px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Home</span>
              </button>
              <button
                type="button"
                onClick={handlePrintReceipt}
                className="flex-1 px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print</span>
              </button>
            </div>
          </div>
        </div>

        {/* Toast Feedback Banner */}
        {toast && (
          <div
            role="status"
            className={`px-4 py-3 rounded-lg border text-sm font-medium flex items-center justify-between no-print ${
              toast.tone === 'error'
                ? 'bg-red-50 dark:bg-red-950/60 border-red-200 dark:border-red-900 text-red-800 dark:text-red-200'
                : 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200'
            }`}
          >
            <span>{toast.text}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="text-xs underline ml-4 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Two-Column Split Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 xl:gap-8 items-start">
          {/* LEFT COLUMN: Controls & Data Entry */}
          <div className="lg:col-span-5 space-y-5 no-print">
            {/* Active Event Selector */}
            <section className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                    Active Event Template
                  </h2>
                  <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                    Select an event or add a new celebration to configure its receipt.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAddingEvent((v) => !v)}
                  className="px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 hover:border-[#991B1B] dark:hover:border-amber-400 text-xs font-semibold text-stone-800 dark:text-stone-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isAddingEvent ? 'Cancel' : 'New Event'}</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <select
                  aria-label="Select Event Template"
                  value={activeEvent.id}
                  onChange={(e) => handleSelectEvent(e.target.value)}
                  className={inputCls}
                >
                  {eventConfigs.map((cfg) => (
                    <option key={cfg.id} value={cfg.id}>
                      {cfg.eventNameEn} ({cfg.eventDates})
                    </option>
                  ))}
                </select>
              </div>

              {/* Inline Create New Event Form */}
              {isAddingEvent && (
                <form
                  onSubmit={handleCreateNewEvent}
                  className="pt-4 border-t border-stone-200 dark:border-stone-800 space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className={labelCls}>Event Name (English) *</label>
                      <input
                        type="text"
                        required
                        value={newEventName}
                        onChange={(e) => setNewEventName(e.target.value)}
                        placeholder="e.g. Ugadi Habba 2027"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Event Name (Kannada)</label>
                      <input
                        type="text"
                        value={newEventKannadaName}
                        onChange={(e) => setNewEventKannadaName(e.target.value)}
                        placeholder="e.g. ಯುಗಾದಿ ಹಬ್ಬ ೨೦೨೭"
                        className={inputCls}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className={labelCls}>Event Dates</label>
                      <input
                        type="text"
                        value={newEventDates}
                        onChange={(e) => setNewEventDates(e.target.value)}
                        placeholder="e.g. 28th March 2027"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Event Venue</label>
                      <input
                        type="text"
                        value={newEventVenue}
                        onChange={(e) => setNewEventVenue(e.target.value)}
                        placeholder="Grand Amphitheatre, Brigade El Dorado"
                        className={inputCls}
                      />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-lg bg-[#991B1B] hover:bg-[#7F1D1D] text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      Create Event Template
                    </button>
                  </div>
                </form>
              )}
            </section>

            {/* Interactive Segmented Tab Control */}
            <div
              role="tablist"
              aria-label="Receipt editor sections"
              className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-stone-200/75 dark:bg-stone-900 border border-stone-200 dark:border-stone-800"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'sponsor'}
                onClick={() => setActiveTab('sponsor')}
                className={`px-3 py-2.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'sponsor'
                    ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-xs'
                    : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                }`}
              >
                <Receipt className="w-3.5 h-3.5 shrink-0" />
                <span>Sponsor Details</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'event-config'}
                onClick={() => setActiveTab('event-config')}
                className={`px-3 py-2.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'event-config'
                    ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-xs'
                    : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                <span>Configure Event</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'history'}
                onClick={() => setActiveTab('history')}
                className={`px-3 py-2.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'history'
                    ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-xs'
                    : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                }`}
              >
                <History className="w-3.5 h-3.5 shrink-0" />
                <span>Issued ({eventReceipts.length})</span>
              </button>
            </div>

            {/* TAB 1: SPONSOR RECEIPT FIELDS */}
            {activeTab === 'sponsor' && (
              <section className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 sm:p-6 space-y-5">
                <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-800 pb-3.5">
                  <div>
                    <h2 className="text-base font-serif font-bold text-stone-900 dark:text-stone-100">
                      Sponsor &amp; Payment Fields
                    </h2>
                    <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                      Changes update the official receipt preview live on the right.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleResetForNextSponsor}
                    className="text-xs font-semibold text-[#991B1B] dark:text-amber-400 hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>New Sponsor</span>
                  </button>
                </div>

                {/* Receipt Number & Date */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={labelCls}>Receipt Number *</label>
                    <input
                      type="text"
                      value={receiptNo}
                      onChange={(e) => setReceiptNo(e.target.value)}
                      placeholder="EKB-KR26-SP-001"
                      className={`${inputCls} font-mono`}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Receipt Date *</label>
                    <input
                      type="date"
                      value={receiptDate}
                      onChange={(e) => setReceiptDate(e.target.value)}
                      className={inputCls}
                    />
                  </div>
                </div>

                {/* Sponsor Name */}
                <div>
                  <label className={labelCls}>Sponsor / Company / Brand Name *</label>
                  <input
                    type="text"
                    value={sponsorName}
                    onChange={(e) => setSponsorName(e.target.value)}
                    placeholder="e.g. Kesar International School / Sri Lakshmi Jewellers"
                    className={inputCls}
                  />
                </div>

                {/* Contact Person & Phone */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={labelCls}>Representative / Contact Person</label>
                    <input
                      type="text"
                      value={contactPerson}
                      onChange={(e) => setContactPerson(e.target.value)}
                      placeholder="e.g. Mr. Ramesh Rao"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Sponsor Phone</label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="e.g. +91 98450 12345"
                      className={inputCls}
                    />
                  </div>
                </div>

                {/* Email & Address/GST */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={labelCls}>Sponsor Email</label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="sponsor@company.com"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Address / GSTIN / PAN (Optional)</label>
                    <input
                      type="text"
                      value={addressOrTaxId}
                      onChange={(e) => setAddressOrTaxId(e.target.value)}
                      placeholder="e.g. Bengaluru · GSTIN 29XXXX"
                      className={inputCls}
                    />
                  </div>
                </div>

                {/* Sponsorship Category & Amount */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-stone-200 dark:border-stone-800">
                  <div>
                    <label className={labelCls}>Sponsorship Category</label>
                    <select
                      value={sponsorshipTier}
                      onChange={(e) => setSponsorshipTier(e.target.value)}
                      className={inputCls}
                    >
                      {SPONSORSHIP_TIERS.map((tier) => (
                        <option key={tier} value={tier}>
                          {tier}
                        </option>
                      ))}
                      <option value="Custom">Custom Category...</option>
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>Sponsorship Amount (₹) *</label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={amountInput}
                      onChange={(e) => setAmountInput(e.target.value)}
                      placeholder="25000"
                      className={`${inputCls} font-mono tabular-nums font-semibold`}
                    />
                  </div>
                </div>

                {sponsorshipTier === 'Custom' && (
                  <div>
                    <label className={labelCls}>Custom Sponsorship Category</label>
                    <input
                      type="text"
                      value={customTier}
                      onChange={(e) => setCustomTier(e.target.value)}
                      placeholder="e.g. Principal Cultural Partner"
                      className={inputCls}
                    />
                  </div>
                )}

                {/* Particulars / Deliverables */}
                <div>
                  <label className={labelCls}>Sponsorship Particulars &amp; Deliverables</label>
                  <textarea
                    rows={2}
                    value={particulars}
                    onChange={(e) => setParticulars(e.target.value)}
                    placeholder="Banner display, canopy stall, stage mention, brochure ad..."
                    className={inputCls}
                  />
                </div>

                {/* Payment Mode, Reference & Status */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={labelCls}>Payment Mode</label>
                    <select
                      value={paymentMode}
                      onChange={(e) => setPaymentMode(e.target.value)}
                      className={inputCls}
                    >
                      {PAYMENT_MODES.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>Payment Status</label>
                    <select
                      value={paymentStatus}
                      onChange={(e) =>
                        setPaymentStatus(e.target.value as SponsorReceiptEntry['paymentStatus'])
                      }
                      className={inputCls}
                    >
                      <option value="Received in Full">Received in Full</option>
                      <option value="Advance Received">Advance Received</option>
                      <option value="Committed / Invoice">Committed / Invoice</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={labelCls}>Transaction / UTR / Cheque No.</label>
                    <input
                      type="text"
                      value={transactionRef}
                      onChange={(e) => setTransactionRef(e.target.value)}
                      placeholder="e.g. UTR42901847123"
                      className={`${inputCls} font-mono`}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Additional Remarks (Optional)</label>
                    <input
                      type="text"
                      value={remarks}
                      onChange={(e) => setRemarks(e.target.value)}
                      placeholder="e.g. Includes 10x10 canopy stall"
                      className={inputCls}
                    />
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="pt-4 border-t border-stone-200 dark:border-stone-800 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={handleGeneratePdf}
                    disabled={isGeneratingPdf}
                    className="flex-1 px-4 py-2.5 rounded-lg bg-[#991B1B] hover:bg-[#7F1D1D] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {isGeneratingPdf ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Download className="w-4 h-4" />
                    )}
                    <span>{isGeneratingPdf ? 'Generating PDF...' : 'Generate PDF Receipt'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handlePrintReceipt}
                    className="px-4 py-2.5 rounded-lg border border-stone-300 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-800 dark:text-stone-200 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Printer className="w-4 h-4" />
                    <span>Print</span>
                  </button>
                </div>
              </section>
            )}

            {/* TAB 2: CONFIGURE EVENT DETAILS + LOCKED PERMANENT BALAGA DETAILS */}
            {activeTab === 'event-config' && (
              <div className="space-y-5">
                <section className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 sm:p-6 space-y-4">
                  <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-800 pb-3.5">
                    <div>
                      <h2 className="text-base font-serif font-bold text-stone-900 dark:text-stone-100">
                        Configurable Event Details
                      </h2>
                      <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                        Saved automatically per event. Customize for each celebration.
                      </p>
                    </div>
                    {eventConfigs.length > 1 && (
                      <button
                        type="button"
                        onClick={handleDeleteCurrentEvent}
                        className="text-xs font-medium text-red-700 dark:text-red-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete Event</span>
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className={labelCls}>Event Name (English)</label>
                      <input
                        type="text"
                        value={activeEvent.eventNameEn}
                        onChange={(e) => updateActiveEventField('eventNameEn', e.target.value)}
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Event Name (Kannada)</label>
                      <input
                        type="text"
                        value={activeEvent.eventNameKn}
                        onChange={(e) => updateActiveEventField('eventNameKn', e.target.value)}
                        className={inputCls}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className={labelCls}>Document Heading</label>
                      <input
                        type="text"
                        value={activeEvent.documentLabel}
                        onChange={(e) => updateActiveEventField('documentLabel', e.target.value)}
                        placeholder="OFFICIAL SPONSORSHIP RECEIPT"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Receipt Number Prefix</label>
                      <input
                        type="text"
                        value={activeEvent.receiptPrefix}
                        onChange={(e) => updateActiveEventField('receiptPrefix', e.target.value)}
                        placeholder="EKB-KR26-SP-"
                        className={`${inputCls} font-mono`}
                      />
                    </div>
                  </div>

                  <div>
                    <label className={labelCls}>Event Tagline / Theme</label>
                    <input
                      type="text"
                      value={activeEvent.tagline}
                      onChange={(e) => updateActiveEventField('tagline', e.target.value)}
                      className={inputCls}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className={labelCls}>Event Dates</label>
                      <input
                        type="text"
                        value={activeEvent.eventDates}
                        onChange={(e) => updateActiveEventField('eventDates', e.target.value)}
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Event Venue</label>
                      <input
                        type="text"
                        value={activeEvent.venue}
                        onChange={(e) => updateActiveEventField('venue', e.target.value)}
                        className={inputCls}
                      />
                    </div>
                  </div>

                  <div>
                    <label className={labelCls}>Sponsor Appreciation Message</label>
                    <textarea
                      rows={2}
                      value={activeEvent.appreciationNote}
                      onChange={(e) => updateActiveEventField('appreciationNote', e.target.value)}
                      className={inputCls}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className={labelCls}>Signatory Label</label>
                      <input
                        type="text"
                        value={activeEvent.signatoryTitle}
                        onChange={(e) => updateActiveEventField('signatoryTitle', e.target.value)}
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Signatory Committee Subtitle</label>
                      <input
                        type="text"
                        value={activeEvent.signatorySubtitle}
                        onChange={(e) => updateActiveEventField('signatorySubtitle', e.target.value)}
                        className={inputCls}
                      />
                    </div>
                  </div>

                  {/* Event Poster & Watermark Controls */}
                  <div className="pt-4 border-t border-stone-200 dark:border-stone-800 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-stone-800 dark:text-stone-200">
                        Event Poster Artwork &amp; Watermark
                      </span>
                      <div className="flex items-center gap-2">
                        <input
                          ref={posterInputRef}
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={handlePosterUpload}
                        />
                        <button
                          type="button"
                          onClick={() => posterInputRef.current?.click()}
                          className="px-2.5 py-1.5 rounded-md border border-stone-300 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>Upload Poster</span>
                        </button>
                        {activeEvent.posterImage !== BALAGA_PERMANENT_DETAILS.defaultPosterUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              updateActiveEventField(
                                'posterImage',
                                BALAGA_PERMANENT_DETAILS.defaultPosterUrl
                              )
                            }
                            className="px-2.5 py-1.5 rounded-md text-xs font-medium text-[#991B1B] dark:text-amber-400 hover:underline cursor-pointer"
                          >
                            Reset to Rajyotsava Poster
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-stone-600 dark:text-stone-400">
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={activeEvent.showWatermark}
                          onChange={(e) =>
                            updateActiveEventField('showWatermark', e.target.checked)
                          }
                          className="rounded border-stone-300 text-[#991B1B] focus:ring-[#991B1B]"
                        />
                        <span>Show subtle poster watermark on receipt</span>
                      </label>

                      {activeEvent.showWatermark && (
                        <div className="flex items-center gap-2">
                          <span>Opacity</span>
                          <input
                            type="range"
                            min={0.04}
                            max={0.2}
                            step={0.01}
                            value={activeEvent.watermarkOpacity}
                            onChange={(e) =>
                              updateActiveEventField('watermarkOpacity', Number(e.target.value))
                            }
                            className="w-24 accent-[#991B1B]"
                          />
                          <span className="font-mono tabular-nums w-8 text-right">
                            {Math.round(activeEvent.watermarkOpacity * 100)}%
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </section>

                {/* Locked Permanent Balaga Details Card */}
                <section className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-900/70 p-5 space-y-3">
                  <div className="flex items-center gap-2 text-stone-700 dark:text-stone-300">
                    <Lock className="w-4 h-4 text-[#991B1B] dark:text-amber-400" />
                    <h3 className="text-sm font-semibold">
                      Permanent Balaga Identity (Fixed Across All Events)
                    </h3>
                  </div>
                  <p className="text-xs text-stone-500 dark:text-stone-400 leading-relaxed">
                    These official details remain permanently anchored on every event receipt generated from this portal.
                  </p>
                  <dl className="divide-y divide-stone-200 dark:divide-stone-800 text-xs">
                    <div className="py-2 flex justify-between gap-4">
                      <dt className="text-stone-500 dark:text-stone-400">Organization</dt>
                      <dd className="font-semibold text-right text-stone-800 dark:text-stone-200">
                        {BALAGA_PERMANENT_DETAILS.nameEn}
                      </dd>
                    </div>
                    <div className="py-2 flex justify-between gap-4">
                      <dt className="text-stone-500 dark:text-stone-400">Kannada Name</dt>
                      <dd className="font-semibold text-right text-stone-800 dark:text-stone-200">
                        {BALAGA_PERMANENT_DETAILS.nameKn} ({BALAGA_PERMANENT_DETAILS.establishedKn})
                      </dd>
                    </div>
                    <div className="py-2 flex justify-between gap-4">
                      <dt className="text-stone-500 dark:text-stone-400">Address</dt>
                      <dd className="text-right text-stone-700 dark:text-stone-300 max-w-[65%]">
                        {BALAGA_PERMANENT_DETAILS.address}
                      </dd>
                    </div>
                    <div className="py-2 flex justify-between gap-4">
                      <dt className="text-stone-500 dark:text-stone-400">Official Email</dt>
                      <dd className="font-mono text-right text-stone-800 dark:text-stone-200">
                        {BALAGA_PERMANENT_DETAILS.email}
                      </dd>
                    </div>
                    <div className="py-2 flex justify-between gap-4">
                      <dt className="text-stone-500 dark:text-stone-400">Contacts</dt>
                      <dd className="text-right text-stone-700 dark:text-stone-300 max-w-[68%]">
                        {BALAGA_PERMANENT_DETAILS.contacts
                          .map((c) => `${c.name} (${c.phone})`)
                          .join(' · ')}
                      </dd>
                    </div>
                  </dl>
                </section>
              </div>
            )}

            {/* TAB 3: ISSUED RECEIPTS REGISTER & REPORT EXPORT */}
            {activeTab === 'history' && (
              <section className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 dark:border-stone-800 pb-3.5">
                  <div>
                    <h2 className="text-base font-serif font-bold text-stone-900 dark:text-stone-100">
                      Issued Sponsor Receipts
                    </h2>
                    <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5 tabular-nums">
                      {eventReceipts.length} receipt{eventReceipts.length === 1 ? '' : 's'} · Total ₹{' '}
                      {fmt(totalEventSponsorship)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleDownloadSummaryReport}
                    disabled={eventReceipts.length === 0}
                    className="px-3 py-1.5 rounded-lg bg-[#991B1B] hover:bg-[#7F1D1D] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Export Report PDF</span>
                  </button>
                </div>

                {eventReceipts.length > 0 && (
                  <input
                    type="search"
                    value={historyQuery}
                    onChange={(e) => setHistoryQuery(e.target.value)}
                    placeholder="Filter by sponsor name, receipt no, or category..."
                    className={inputCls}
                  />
                )}

                {filteredHistory.length === 0 ? (
                  <div className="py-10 text-center space-y-2 text-stone-500 dark:text-stone-400">
                    <p className="text-sm font-medium text-stone-700 dark:text-stone-300">
                      No sponsor receipts generated yet for {activeEvent.eventNameEn}.
                    </p>
                    <p className="text-xs">
                      Fill in sponsor details and click Generate PDF Receipt to log receipts here.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-stone-200 dark:divide-stone-800">
                    {filteredHistory.map((item) => (
                      <div
                        key={item.id}
                        className="py-3.5 flex items-start justify-between gap-4"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 text-xs text-stone-500 dark:text-stone-400">
                            <span className="font-mono font-semibold text-[#991B1B] dark:text-amber-400">
                              {item.receiptNo}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{fmtDate(item.receiptDate)}</span>
                            <span aria-hidden="true">·</span>
                            <span>{item.sponsorshipTier}</span>
                          </div>
                          <p className="text-sm font-semibold text-stone-900 dark:text-stone-100 truncate">
                            {item.sponsorName}
                          </p>
                          <p className="text-xs text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                            ₹ {fmt(item.amount)} · {item.paymentMode} · {item.paymentStatus}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleLoadEntry(item)}
                            className="px-2.5 py-1.5 rounded-md border border-stone-300 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 text-xs font-medium cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteHistoryEntry(item.id)}
                            className="p-1.5 rounded-md text-stone-400 hover:text-red-600 transition-colors cursor-pointer"
                            title="Delete from local register"
                            aria-label={`Delete receipt ${item.receiptNo}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}
          </div>

          {/* RIGHT COLUMN: Live Print-Grade Sponsor Receipt Preview */}
          <div className="lg:col-span-7 lg:sticky lg:top-24 space-y-3">
            <div className="flex items-center justify-between text-xs text-stone-500 dark:text-stone-400 px-1 no-print">
              <span>Live A4 Official Receipt Preview</span>
              <span className="font-mono">{receiptNo || 'DRAFT'}</span>
            </div>

            {/* Archival Mat Container */}
            <div className="rounded-xl bg-[#EAE5DC] dark:bg-stone-900 border border-stone-300/80 dark:border-stone-800 p-3 sm:p-6 overflow-x-auto">
              {/* PRINT / PDF TARGET — Always crisp archival white for exact 1:1 PDF output */}
              <div
                ref={receiptRef}
                id="sponsor-receipt-print-target"
                className="relative mx-auto bg-white text-[#1C1917] w-full max-w-[740px] border-2 border-[#991B1B] shadow-md overflow-hidden"
                style={{ isolation: 'isolate' }}
              >
                {/* Top Karnataka Cultural Accent Bar */}
                <div className="w-full">
                  <div className="h-2 bg-[#B91C1C]" />
                  <div className="h-1 bg-[#EAB308]" />
                </div>

                {/* Inner Gold Hairline Frame */}
                <div className="m-2.5 sm:m-3.5 border border-[#D97706]/55 relative overflow-hidden">
                  {/* Subtle Center Event Poster Watermark */}
                  {activeEvent.showWatermark && activeEvent.posterImage && !posterError && (
                    <div
                      className="pointer-events-none select-none absolute inset-0 flex items-center justify-center z-0"
                      aria-hidden="true"
                    >
                      <img
                        src={activeEvent.posterImage}
                        alt=""
                        referrerPolicy="no-referrer"
                        onError={() => setPosterError(true)}
                        className="w-[62%] max-w-[380px] h-auto object-contain"
                        style={{ opacity: activeEvent.watermarkOpacity }}
                      />
                    </div>
                  )}

                  {/* Receipt Foreground Content */}
                  <div className="relative z-10 px-5 sm:px-8 py-5 sm:py-6 space-y-5">
                    {/* 1. PERMANENT BALAGA HEADER + LOGO + KANNADA RAJYOTSAVA POSTER */}
                    <div className="flex items-center justify-between gap-3 sm:gap-5 pb-4 border-b-2 border-[#991B1B]">
                      {/* Permanent Balaga Logo */}
                      <div className="w-20 h-20 sm:w-24 sm:h-24 shrink-0 rounded-lg overflow-hidden border border-[#D97706]/70 bg-amber-50 flex items-center justify-center">
                        {!logoError ? (
                          <img
                            src={BALAGA_PERMANENT_DETAILS.logoUrl}
                            alt="El Dorado Kannadigara Balaga Official Logo"
                            referrerPolicy="no-referrer"
                            onError={() => setLogoError(true)}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="text-center p-2">
                            <span className="font-serif font-bold text-lg text-[#991B1B]">EKB</span>
                          </div>
                        )}
                      </div>

                      {/* Permanent Balaga Center Wordmark & Address */}
                      <div className="flex-1 text-center space-y-0.5 min-w-0">
                        <p className="text-[10px] sm:text-[11px] font-semibold tracking-wide text-[#B45309]">
                          {BALAGA_PERMANENT_DETAILS.mottoKn}
                        </p>
                        <p className="text-xs sm:text-sm font-bold text-[#991B1B] tracking-normal">
                          {BALAGA_PERMANENT_DETAILS.nameKn}
                        </p>
                        <h2 className="text-lg sm:text-[22px] font-serif font-black text-[#1C1917] tracking-tight leading-tight">
                          {BALAGA_PERMANENT_DETAILS.nameEn}
                        </h2>
                        <p className="text-[10px] sm:text-[11px] text-stone-600 leading-snug pt-0.5">
                          {BALAGA_PERMANENT_DETAILS.address}
                        </p>
                        <p className="text-[10px] text-stone-500 font-mono truncate">
                          {BALAGA_PERMANENT_DETAILS.email} · {websiteUrl.replace(/^https?:\/\//, '')}
                        </p>
                      </div>

                      {/* Configurable Event Poster / Kannada Rajyotsava Poster */}
                      <div className="w-20 h-20 sm:w-24 sm:h-24 shrink-0 rounded-lg overflow-hidden border border-stone-200 bg-[#FFFDF8] p-1 flex items-center justify-center">
                        {activeEvent.posterImage && !posterError ? (
                          <img
                            src={activeEvent.posterImage}
                            alt={`${activeEvent.eventNameEn} Poster`}
                            referrerPolicy="no-referrer"
                            onError={() => setPosterError(true)}
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          <div className="text-center text-[10px] font-serif font-bold text-[#991B1B] leading-tight p-1">
                            {activeEvent.eventNameEn}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* 2. CONFIGURABLE EVENT BANNER */}
                    <div className="bg-[#FAF6EE] border border-[#E7DCC8] px-4 py-3.5 text-center space-y-1">
                      <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#991B1B]">
                        {activeEvent.documentLabel || 'OFFICIAL SPONSORSHIP RECEIPT'}
                      </p>
                      <h3 className="text-lg sm:text-xl font-serif font-bold text-stone-900 leading-snug">
                        {activeEvent.eventNameEn}
                        {activeEvent.eventNameKn ? (
                          <span className="block sm:inline sm:ml-2 text-sm sm:text-base font-semibold text-[#991B1B]">
                            ({activeEvent.eventNameKn})
                          </span>
                        ) : null}
                      </h3>
                      {activeEvent.tagline && (
                        <p className="text-[11px] italic text-stone-600">{activeEvent.tagline}</p>
                      )}
                      <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-0.5 pt-1 text-[11px] font-medium text-stone-700">
                        <span>{activeEvent.eventDates}</span>
                        <span aria-hidden="true" className="text-[#D97706]">·</span>
                        <span>{activeEvent.venue}</span>
                      </div>
                    </div>

                    {/* 3. RECEIPT METADATA STRIP */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 border border-stone-200 divide-y sm:divide-y-0 sm:divide-x divide-stone-200 text-xs">
                      <div className="px-3 py-2.5">
                        <div className="text-[10px] uppercase tracking-wider text-stone-500 font-medium">
                          Receipt No.
                        </div>
                        <div className="font-mono font-bold text-[#991B1B] mt-0.5 tabular-nums">
                          {receiptNo || 'EKB-SP-001'}
                        </div>
                      </div>
                      <div className="px-3 py-2.5">
                        <div className="text-[10px] uppercase tracking-wider text-stone-500 font-medium">
                          Date
                        </div>
                        <div className="font-semibold text-stone-900 mt-0.5 tabular-nums">
                          {fmtDate(receiptDate || today())}
                        </div>
                      </div>
                      <div className="px-3 py-2.5">
                        <div className="text-[10px] uppercase tracking-wider text-stone-500 font-medium">
                          Sponsorship Tier
                        </div>
                        <div className="font-semibold text-stone-900 mt-0.5 truncate">
                          {resolvedTier}
                        </div>
                      </div>
                      <div className="px-3 py-2.5">
                        <div className="text-[10px] uppercase tracking-wider text-stone-500 font-medium">
                          Status
                        </div>
                        <div className="font-semibold text-stone-900 mt-0.5">
                          {paymentStatus}
                        </div>
                      </div>
                    </div>

                    {/* 4. SPONSOR PARTICULARS DEFINITION LIST */}
                    <div className="space-y-2.5">
                      <h4 className="text-[11px] font-bold uppercase tracking-widest text-stone-500">
                        Sponsor Particulars
                      </h4>
                      <dl className="divide-y divide-stone-200 border-y border-stone-200 text-xs sm:text-[13px]">
                        <div className="py-2.5 grid grid-cols-12 gap-2">
                          <dt className="col-span-4 text-stone-500 font-medium">
                            Received From
                          </dt>
                          <dd className="col-span-8 font-serif font-bold text-base text-stone-900">
                            {sponsorName.trim() || 'Sponsor / Organization Name'}
                          </dd>
                        </div>

                        {contactPerson.trim() && (
                          <div className="py-2 grid grid-cols-12 gap-2">
                            <dt className="col-span-4 text-stone-500 font-medium">
                              Contact Person
                            </dt>
                            <dd className="col-span-8 font-semibold text-stone-800">
                              {contactPerson.trim()}
                            </dd>
                          </div>
                        )}

                        {(phone.trim() || email.trim()) && (
                          <div className="py-2 grid grid-cols-12 gap-2">
                            <dt className="col-span-4 text-stone-500 font-medium">
                              Contact Details
                            </dt>
                            <dd className="col-span-8 text-stone-800">
                              {[phone.trim(), email.trim()].filter(Boolean).join(' · ')}
                            </dd>
                          </div>
                        )}

                        {addressOrTaxId.trim() && (
                          <div className="py-2 grid grid-cols-12 gap-2">
                            <dt className="col-span-4 text-stone-500 font-medium">
                              Address / Tax ID
                            </dt>
                            <dd className="col-span-8 text-stone-800">
                              {addressOrTaxId.trim()}
                            </dd>
                          </div>
                        )}
                      </dl>
                    </div>

                    {/* 5. CONTRIBUTION LEDGER TABLE */}
                    <div className="space-y-2">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-[#991B1B] text-white">
                            <th className="py-2.5 px-3 font-semibold uppercase tracking-wider text-[10px] w-10">
                              #
                            </th>
                            <th className="py-2.5 px-3 font-semibold uppercase tracking-wider text-[10px]">
                              Sponsorship Particulars &amp; Deliverables
                            </th>
                            <th className="py-2.5 px-3 font-semibold uppercase tracking-wider text-[10px] w-36">
                              Payment Mode
                            </th>
                            <th className="py-2.5 px-3 font-semibold uppercase tracking-wider text-[10px] text-right w-32">
                              Amount (₹)
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr className="border-b border-stone-200 align-top">
                            <td className="py-3 px-3 font-mono text-stone-600 tabular-nums">01</td>
                            <td className="py-3 px-3 space-y-1">
                              <div className="font-semibold text-stone-900">
                                {resolvedTier} — {activeEvent.eventNameEn}
                              </div>
                              {particulars.trim() && (
                                <p className="text-[11px] text-stone-600 leading-relaxed whitespace-pre-line">
                                  {particulars.trim()}
                                </p>
                              )}
                              {remarks.trim() && (
                                <p className="text-[11px] italic text-stone-500 pt-0.5">
                                  Note: {remarks.trim()}
                                </p>
                              )}
                            </td>
                            <td className="py-3 px-3 text-stone-800 space-y-0.5">
                              <div className="font-semibold">{paymentMode}</div>
                              {transactionRef.trim() && (
                                <div className="font-mono text-[10px] text-stone-500 break-all">
                                  Ref: {transactionRef.trim()}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-3 text-right font-mono font-bold text-sm text-stone-900 tabular-nums whitespace-nowrap">
                              {numericAmount > 0 ? `₹ ${fmt(numericAmount)}` : 'In-Kind'}
                            </td>
                          </tr>
                        </tbody>
                        <tfoot>
                          <tr className="bg-[#FAF6EE] border-t-2 border-[#991B1B]">
                            <td colSpan={3} className="py-2.5 px-3 font-bold text-stone-900 text-xs uppercase tracking-wider">
                              Total Sponsorship Contribution
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold text-base text-[#991B1B] tabular-nums whitespace-nowrap">
                              {numericAmount > 0 ? `₹ ${fmt(numericAmount)}` : 'In-Kind'}
                            </td>
                          </tr>
                        </tfoot>
                      </table>

                      {numericAmount > 0 && (
                        <div className="flex justify-between items-baseline gap-4 px-1 text-[11px] text-stone-600">
                          <span className="uppercase tracking-wider text-[10px] text-stone-500 font-medium">
                            Amount in Words
                          </span>
                          <span className="font-serif italic font-semibold text-stone-800 text-right">
                            Rupees {numWords(numericAmount)}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* 6. APPRECIATION NOTE */}
                    {activeEvent.appreciationNote && (
                      <div className="border-y border-stone-200 py-3 text-center">
                        <p className="text-xs font-serif italic text-stone-700 leading-relaxed max-w-xl mx-auto">
                          “{activeEvent.appreciationNote}”
                        </p>
                      </div>
                    )}

                    {/* 7. PERMANENT BALAGA CONTACTS & AUTHORIZED SIGNATORY */}
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-end pt-1">
                      <div className="sm:col-span-7 space-y-2 text-[10px] text-stone-600 leading-relaxed">
                        <div>
                          <span className="font-bold text-stone-800 uppercase tracking-wider">
                            Balaga Committee Contacts
                          </span>
                          <p className="mt-0.5 text-stone-700 font-medium">
                            {BALAGA_PERMANENT_DETAILS.contacts
                              .map((c) => `${c.name}: ${c.phone}`)
                              .join(' · ')}
                          </p>
                        </div>
                        <p className="text-[9.5px] text-stone-500">
                          {BALAGA_PERMANENT_DETAILS.declaration}
                        </p>
                      </div>

                      <div className="sm:col-span-5 flex flex-col items-center sm:items-end text-center sm:text-right">
                        <div
                          className="font-signature text-2xl text-[#991B1B] leading-none mb-1 select-none px-1 whitespace-nowrap"
                          style={{ fontFamily: "'Great Vibes', 'Dancing Script', cursive" }}
                        >
                          Kannadigara Balaga
                        </div>
                        <div className="w-48 border-t border-stone-800 my-1" />
                        <div className="text-[10px] font-bold uppercase tracking-wider text-stone-900">
                          {activeEvent.signatoryTitle || 'Authorized Signatory'}
                        </div>
                        <div className="text-[9.5px] text-stone-500">
                          {activeEvent.signatorySubtitle ||
                            'Organizing Committee — El Dorado Kannadigara Balaga'}
                        </div>
                      </div>
                    </div>

                    {/* Permanent Bottom Ceremonial Line */}
                    <div className="pt-2.5 border-t border-stone-200 flex flex-wrap items-center justify-between gap-2 text-[9.5px] text-stone-500">
                      <span className="font-semibold text-[#991B1B]">
                        {BALAGA_PERMANENT_DETAILS.nameKn} · {BALAGA_PERMANENT_DETAILS.establishedKn}
                      </span>
                      <span>
                        {BALAGA_PERMANENT_DETAILS.email} · {BALAGA_PERMANENT_DETAILS.mottoKn}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
