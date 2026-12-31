'use client'
import { useEffect, useState } from "react";
import defaultContent from "./auction-calendar-content.json";
import site from "../seo/site.json";
import { buildGraph, graphToString } from "../seo/structured-data";
import { seoContent } from "./auctionRules";
import { Icon } from "./icons";
import { waProps } from "./whatsapp";
import { WhatsAppFab } from "./WhatsAppFab";

/** For the page head: buildHead(seoContent(content), site) (or toNextMetadata). Same object feeds the JSON-LD below. */
export { seoContent };

/**
 * Treasury Bond Auction Calendar (v5): MOBILE-FIRST.
 * Base classes = phone (cards, sticky action bar). `md:` = tables and columns.
 *
 * Colors (arbitrary values, no Tailwind config needed):
 *   #004990 navy, #fad870 gold, #e8f0f8 navy tint
 *   #1f7a4d / #e7f3ec  Government Bonds accent
 *   #15803d WhatsApp green (WhatsApp actions only)
 *
 * Monthly update: run gsec-daily-update/gsec_update.py --publish (it rewrites the data sections of
 * auction-calendar-content.json), or edit the JSON by hand
 * (calendar.months, lastResults.*, bills.*).
 * SEO (standard in /seo/README.md): JSON-LD @graph (WebPage, FAQPage, BreadcrumbList, Organization) is built from this same content,
 *   so it always matches the visible text. seo.dateModified is written by gsec-daily-update when the data really changes.
 * Policy: no bond fee is shown here. Clients are told charges on WhatsApp.
 */
const card = "rounded-lg border border-[#e5e7e5] bg-white";

/** Taka sign drawn 20% larger than the surrounding text (the glyph is small in most fonts). Use <Taka/> in JSX, tk(text) for strings from the JSON. */
const Taka = () => <span className="text-[1.2em] leading-none">৳</span>;
const tk = (text) => String(text).split("৳").flatMap((part, i) => (i ? [<Taka key={"t" + i} />, part] : [part]));


function Reissue({ children }) {
  return (
    <span className="inline-block rounded-full bg-[#e7f3ec] px-2 py-0.5 text-[11px] font-semibold text-[#1f7a4d]">
      {children}
    </span>
  );
}

function Th({ children, right }) {
  return (
    <th className={"px-4 py-3 text-[11px] font-semibold uppercase tracking-wide text-[#6b7280] " + (right ? "text-right" : "text-left")}>
      {children}
    </th>
  );
}

/* ---------- Calendar helpers (dates are ISO yyyy-mm-dd, Bangladesh time) ---------- */
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const utc = (iso) => { const [y, m, d] = iso.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const fmt = (n) => n.toLocaleString("en-US");
function dayInfo(iso) {
  const t = utc(iso);
  return { wd: DAY[t.getUTCDay()], d: t.getUTCDate(), mon: MON[t.getUTCMonth()] };
}
/** Midway rule: apply by the Thursday, 1:00 PM before the Sunday-to-Thursday week of the auction. */
function applyBy(iso) {
  const t = utc(iso);
  const thu = new Date(t.getTime() - t.getUTCDay() * 864e5 - 3 * 864e5);
  const date = thu.toISOString().slice(0, 10);
  return { date, ms: Date.parse(date + "T13:00:00+06:00"), ...dayInfo(date) };
}
const dhakaToday = (ms) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));

function Chip({ tone = "grey", children }) {
  const tones = {
    grey: "bg-[#f3f4f6] text-[#6b7280]",
    green: "bg-[#e7f3ec] text-[#1f7a4d]",
    gold: "bg-[#fff3c4] text-[#8a6a0f]",
  };
  return <span className={"inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold " + tones[tone]}>{children}</span>;
}

const addDays = (iso, n) => new Date(utc(iso).getTime() + n * 864e5).toISOString().slice(0, 10);

/** Special (out-of-calendar) bond auctions. gsec-daily-update fills calendar.specials from Bangladesh Bank's Auction Notices
 *  and removes each one when its results appear. The page also hides one 10 days after its notice, so it never lingers. */
function SpecialAuctions({ calendar, today, whatsappHref }) {
  const L = calendar.labels;
  const list = (calendar.specials || []).filter((x) => today <= addDays(x.noticeDate, 10));
  if (!list.length) return null;
  return (
    <div className="mt-4 grid gap-3" role="region" aria-label={L.special}>
      {list.map((x) => {
        const n = dayInfo(x.noticeDate);
        return (
          <div key={x.ref} className={card + " p-4"}>
            <div className="flex flex-wrap items-center gap-2">
              <Chip tone="gold">{L.special}</Chip>
              <span className="text-[12px] text-[#6b7280]">{L.noticeDate} {n.d} {n.mon}</span>
            </div>
            <p className="mt-2 flex flex-wrap items-center gap-2 text-[16px] font-semibold text-[#111827]">
              {x.tenor} · <Taka />{fmt(x.amount)} Cr {x.reissue && <Reissue>{L.reissue}</Reissue>}
            </p>
            <p className="mt-1 text-[13px] text-[#4b5563]">{x.yearsLeft} {L.yearsLeft} · {x.coupon} {L.coupon}</p>
            <p className="mt-2 text-[13px] leading-relaxed text-[#4b5563]">{L.specialHelp}</p>
            <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[14px] font-semibold">
              {x.noticeUrl && (
                <a href={x.noticeUrl} target="_blank" rel="noopener noreferrer" className="text-[#004990]">{L.readNotice} ↗</a>
              )}
              {whatsappHref}
            </p>
          </div>
        );
      })}
    </div>
  );
}

function CalendarSection({ calendar, links }) {
  const L = calendar.labels;
  const months = calendar.months;
  const asOfMs = Date.parse(calendar.asOf + "T09:00:00+06:00");
  const [now, setNow] = useState(asOfMs);
  const [key, setKey] = useState(months.find((m) => m.key === calendar.asOf.slice(0, 7))?.key || months[0].key);

  // After load: use the real date; open the month in the URL hash (#2026-12) or the current month.
  useEffect(() => {
    const n = Date.now();
    setNow(n);
    const hash = window.location.hash.replace("#", "");
    const today = dhakaToday(n);
    const pick =
      months.find((m) => m.key === hash) ||
      months.find((m) => m.key === today.slice(0, 7)) ||
      months.find((m) => m.auctions.some((a) => a.date >= today)) ||
      months[0];
    setKey(pick.key);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const today = dhakaToday(now);
  const nextDate = months.flatMap((m) => m.auctions).find((a) => a.date >= today)?.date;
  const month = months.find((m) => m.key === key) || months[0];

  const choose = (k) => {
    setKey(k);
    try {
      window.history.replaceState(null, "", "#" + k);
      (window.dataLayer = window.dataLayer || []).push({ event: "calendar_month_select", month: k });
    } catch (e) { }
  };
  const onKey = (e) => {
    const i = months.findIndex((m) => m.key === key);
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = months[(i + step + months.length) % months.length].key;
    choose(next);
    document.getElementById("cal-tab-" + next)?.focus();
  };

  const auctions = month.auctions.map((a) => {
    const items = calendar.tenors.filter((t) => a.amounts[t]).map((t) => ({ tenor: t, amount: a.amounts[t] }));
    const total = items.reduce((s, x) => s + x.amount, 0);
    const done = a.date < today;
    const ab = applyBy(a.date);
    return { ...a, items, total, done, isToday: a.date === today, isNext: a.date === nextDate, ab, closed: now >= ab.ms, ...dayInfo(a.date) };
  });
  const monthTotal = auctions.reduce((s, a) => s + a.total, 0);
  const statusChip = (a) =>
    a.done ? <Chip>{L.completed}</Chip> : a.isToday ? <Chip tone="green">{L.today}</Chip> : a.isNext ? <Chip tone="green">{L.next}</Chip> : null;
  const abText = (a) => `${a.ab.wd} ${a.ab.d} ${a.ab.mon}, 1:00 PM`;

  return (
    <section className="px-4 py-6 md:px-10 md:py-10">
      <div className="flex flex-wrap items-baseline justify-between gap-1">
        <h2 className="text-xl font-semibold md:text-2xl">
          {calendar.title} · {month.label}
        </h2>
        <p className="text-[12px] text-[#6b7280]">{tk(calendar.unit)}</p>
      </div>

      <SpecialAuctions
        calendar={calendar}
        today={today}
        whatsappHref={
          <a {...waProps(links.whatsapp, "auction-calendar", "special_auction")} className="text-[#004990]">{L.askWhatsapp}</a>
        }
      />

      {/* Month selector */}
      <div role="tablist" aria-label={L.tabs} onKeyDown={onKey} className="mt-4 flex gap-2 overflow-x-auto pb-1">
        {months.map((m) => {
          const on = m.key === key;
          return (
            <button
              key={m.key}
              id={"cal-tab-" + m.key}
              role="tab"
              type="button"
              aria-selected={on}
              aria-controls={"cal-panel"}
              tabIndex={on ? 0 : -1}
              onClick={() => choose(m.key)}
              className={
                "shrink-0 rounded-full border px-3.5 py-2 text-[14px] font-semibold sm:px-4 " +
                (on ? "border-[#004990] bg-[#004990] text-white" : "border-[#cfe0f2] bg-white text-[#004990]")
              }
            >
              {m.label}
              <span className={"ml-2 hidden sm:inline text-[12px] font-medium " + (on ? "text-[#dbe7f3]" : "text-[#6b7280]")}>
                {m.auctions.length} {m.auctions.length === 1 ? L.oneAuction : L.auctions}
              </span>
            </button>
          );
        })}
      </div>
      <p className="mt-3 text-[13px] text-[#4b5563]" aria-live="polite">
        {auctions.length} {auctions.length === 1 ? L.oneAuction : L.auctions} · <Taka />{fmt(monthTotal)} Cr {L.monthTotal}
      </p>
      {!nextDate && calendar.awaitingNext && L.awaiting && (
        <p className={card + " mt-3 p-3 text-[14px] text-[#374151]"}>{L.awaiting}</p>
      )}

      <div id="cal-panel" role="tabpanel" aria-labelledby={"cal-tab-" + key}>
        {/* Phone: one card per auction date */}
        <ul className="mt-4 grid gap-3 md:hidden">
          {auctions.map((a) => (
            <li key={a.date} className={card + " p-4"}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[16px] font-semibold">{a.wd}, {a.d} {a.mon}</p>
                <span className="flex gap-1.5">{statusChip(a)}</span>
              </div>
              <ul className="mt-2 divide-y divide-[#e5e7e5]">
                {a.items.map((it) => (
                  <li key={it.tenor} className="flex justify-between py-2 text-[14px]">
                    <span>{it.tenor}</span>
                    <span className="font-semibold tabular-nums"><Taka />{fmt(it.amount)} Cr</span>
                  </li>
                ))}
              </ul>
              {a.items.length > 1 && (
                <p className="mt-1 flex justify-between border-t border-[#e5e7e5] pt-2 text-[13px] font-semibold text-[#1f7a4d]">
                  <span>{calendar.totalLabel}</span>
                  <span className="tabular-nums"><Taka />{fmt(a.total)} Cr</span>
                </p>
              )}
              {a.note && <p className="mt-2 text-[12px] text-[#4b5563]">{a.note}</p>}
              {!a.done && (
                <p className={"mt-2 border-t border-[#e5e7e5] pt-2 text-[13px] font-semibold " + (a.closed ? "text-[#6b7280]" : "text-[#004990]")}>
                  {a.closed ? L.applyClosed : `${L.applyBy} ${abText(a)}`}
                </p>
              )}
            </li>
          ))}
        </ul>

        {/* Desktop: matrix */}
        <div className={card + " mt-5 hidden overflow-hidden md:block"}>
          <table className="w-full text-[15px]">
            <thead className="bg-[#f7f8f7]">
              <tr>
                <Th>{L.tenor}</Th>
                {auctions.map((a) => (
                  <th key={a.date} className="px-4 py-3 text-right align-top">
                    <span className="block text-[11px] font-semibold uppercase tracking-wide text-[#6b7280]">{a.wd}</span>
                    <span className="block text-[15px] font-semibold text-[#111827]">{a.d} {a.mon}</span>
                    <span className="mt-1 flex flex-col items-end gap-1">{statusChip(a)}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e5e7e5]">
              {calendar.tenors.map((t) => (
                <tr key={t}>
                  <td className="px-4 py-3.5 font-semibold">{t}</td>
                  {auctions.map((a) => (
                    <td key={a.date} className={"px-4 py-3.5 text-right tabular-nums " + (a.amounts[t] ? (a.done ? "font-semibold text-[#6b7280]" : "font-semibold text-[#1f7a4d]") : "text-[#c9cdc9]")}>
                      {a.amounts[t] ? fmt(a.amounts[t]) : "—"}
                    </td>
                  ))}
                </tr>
              ))}
              <tr className="bg-[#e7f3ec]">
                <td className="px-4 py-3.5 font-semibold">{calendar.totalLabel}</td>
                {auctions.map((a) => (
                  <td key={a.date} className="px-4 py-3.5 text-right font-semibold tabular-nums text-[#1f7a4d]">{fmt(a.total)}</td>
                ))}
              </tr>
              <tr>
                <td className="px-4 py-3 text-[13px] font-semibold text-[#4b5563]">{L.applyByRow}</td>
                {auctions.map((a) => (
                  <td key={a.date} className={"px-4 py-3 text-right text-[13px] " + (a.done ? "text-[#c9cdc9]" : a.closed ? "text-[#6b7280]" : "font-semibold text-[#004990]")}>
                    {a.done ? "—" : a.closed ? L.closed : `${a.ab.wd} ${a.ab.d} ${a.ab.mon}`}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* How to apply */}
      <div className={card + " mt-4 p-4 md:mt-6 md:p-6"}>
        <h3 className="text-[16px] font-semibold">{calendar.howToApply.title}</h3>
        <ol className="mt-3 grid gap-3 md:grid-cols-3 md:gap-6">
          {calendar.howToApply.steps.map((s, i) => (
            <li key={s} className="flex gap-3 md:flex-col">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#004990] text-[14px] font-semibold text-[#fad870]">
                {i + 1}
              </span>
              <p className="text-[14px] leading-relaxed text-[#4b5563]">{tk(s)}</p>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-[12px] text-[#6b7280]">{calendar.howToApply.note}</p>
      </div>
    </section>
  );
}

export default function AuctionCalendarPage({ content = defaultContent }) {
  const { links, header, calendar, lastResults, afterYouBuy, bills, glossary, faq, cta, disclaimer } = content;
  const graph = buildGraph(seoContent(content), site);

  return (
    <div className="mx-auto max-w-7xl lg:container lg:px-8 bg-[#f7f8f7] pb-24 text-[#111827] md:pb-0">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: graphToString(graph) }} />

      {/* Header */}
      <header className="border-b border-[#e5e7e5] bg-white px-4 pb-6 pt-5 md:px-10 md:pb-10 md:pt-8">
        {/* <nav aria-label="Breadcrumb" className="text-[12px] text-[#6b7280]">
          {header.breadcrumb.map((b, i) => (
            <span key={b}>
              {i > 0 && " / "}
              {i === header.breadcrumb.length - 1 ? <span aria-current="page" className="text-[#111827]">{b}</span> : b}
            </span>
          ))}
        </nav> */}
        <p className="mt-0 text-[11px] font-semibold uppercase tracking-wide text-[#1f7a4d] md:text-xs">
          {header.eyebrow}
        </p>
        <h1 className="mt-2 max-w-2xl text-[26px] font-semibold leading-tight md:text-5xl md:leading-tight">{header.headline}</h1>
        <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-[#4b5563] md:text-lg">{header.subhead}</p>
        <a href={links.treasuryCenter} className="mt-4 inline-block text-[14px] font-semibold text-[#004990]">
          ← {header.back}
        </a>
      </header>

      <CalendarSection calendar={calendar} links={links} />

      {/* Last results */}
      <section className="border-y border-[#e5e7e5] bg-white px-4 py-6 md:px-10 md:py-10">
        <h2 className="text-xl font-semibold md:text-2xl">
          {lastResults.title} · {lastResults.month}
        </h2>

        {/* Phone cards */}
        <ul className="mt-4 grid gap-3 md:hidden">
          {lastResults.rows.map((r) => (
            <li key={r.tenor} className={card + " bg-[#f7f8f7] p-4"}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[16px] font-semibold">{r.tenor}</p>
                  {r.reissue && <span className="mt-1 inline-block"><Reissue>{lastResults.reissueTag}</Reissue></span>}
                </div>
                <div className="text-right">
                  <p className="text-[11px] uppercase tracking-wide text-[#6b7280]">{lastResults.columns[5]}</p>
                  <p className="text-[20px] font-semibold leading-tight text-[#1f7a4d] tabular-nums">{r.cutoff}</p>
                </div>
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 border-t border-[#e5e7eb] pt-3 text-[13px] tabular-nums">
                <div><dt className="text-[11px] uppercase tracking-wide text-[#6b7280]">{lastResults.columns[1]}</dt><dd className="font-semibold">{r.yearsLeft}</dd></div>
                <div><dt className="text-[11px] uppercase tracking-wide text-[#6b7280]">{lastResults.columns[2]}</dt><dd className="font-semibold">{r.auctionDate}</dd></div>
                <div><dt className="text-[11px] uppercase tracking-wide text-[#6b7280]">{lastResults.columns[3]}</dt><dd className="font-semibold">{r.issueDate}</dd></div>
                <div><dt className="text-[11px] uppercase tracking-wide text-[#6b7280]">{lastResults.columns[4]}</dt><dd className="font-semibold">{r.coupon}</dd></div>
              </dl>
            </li>
          ))}
        </ul>

        {/* Desktop table */}
        <div className={card + " mt-5 hidden max-w-5xl overflow-hidden md:block"}>
          <table className="w-full text-[15px]">
            <thead className="bg-[#f7f8f7]">
              <tr>
                <Th>{lastResults.columns[0]}</Th>
                <Th right>{lastResults.columns[1]}</Th>
                <Th>{lastResults.columns[2]}</Th>
                <Th>{lastResults.columns[3]}</Th>
                <Th right>{lastResults.columns[4]}</Th>
                <Th right>{lastResults.columns[5]}</Th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e5e7e5]">
              {lastResults.rows.map((r) => (
                <tr key={r.tenor}>
                  <td className="px-4 py-3.5 font-semibold">{r.tenor}</td>
                  <td className="px-4 py-3.5 text-right tabular-nums">{r.yearsLeft}</td>
                  <td className="px-4 py-3.5">{r.auctionDate}</td>
                  <td className="px-4 py-3.5">
                    <span className="inline-block w-[7.25rem]">{r.issueDate}</span>
                    {r.reissue && <Reissue>{lastResults.reissueTag}</Reissue>}
                  </td>
                  <td className="px-4 py-3.5 text-right tabular-nums">{r.coupon}</td>
                  <td className="px-4 py-3.5 text-right font-semibold tabular-nums text-[#1f7a4d]">{r.cutoff}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className={card + " mt-4 p-4 md:p-5"}>
          <h3 className="text-[15px] font-semibold">{lastResults.reissueNote.title}</h3>
          <p className="mt-1 text-[13px] leading-relaxed text-[#4b5563] md:text-sm">{lastResults.reissueNote.body}</p>
          <a href={links.reissuedExplainer} className="mt-2 inline-block text-[14px] font-semibold text-[#004990]">
            {lastResults.reissueNote.link} →
          </a>
        </div>
      </section>

      {/* After you buy */}
      <section className="px-4 py-6 md:px-10 md:py-10">
        <h2 className="text-xl font-semibold md:text-2xl">{afterYouBuy.title}</h2>
        <ul className="mt-4 grid gap-3 md:grid-cols-3 md:gap-4">
          {afterYouBuy.items.map((it) => (
            <li key={it.title} className={card + " p-4 md:p-5"}>
              <span className="text-[#1f7a4d]"><Icon name={it.icon} className="h-6 w-6" /></span>
              <p className="mt-2 text-[15px] font-semibold">{it.title}</p>
              <p className="mt-1 text-[13px] leading-relaxed text-[#4b5563]">{it.body}</p>
            </li>
          ))}
        </ul>
        <a href={links.calculator} className="mt-4 inline-block text-[14px] font-semibold text-[#004990]">
          {afterYouBuy.calculatorLabel} →
        </a>
      </section>

      {/* Bills: information only */}
      <section className="border-y border-[#e5e7e5] bg-white px-4 py-6 md:px-10 md:py-10">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-xl font-semibold md:text-2xl">{bills.title}</h2>
          <span className="rounded-full bg-[#e8f0f8] px-3 py-1 text-[12px] font-semibold text-[#004990]">{bills.badge}</span>
        </div>
        <p className="mt-2 max-w-3xl text-[13px] leading-relaxed text-[#4b5563] md:text-sm">{bills.note}</p>

        <ul className="mt-4 grid gap-3 md:hidden">
          {bills.rows.map((r) => (
            <li key={r.tenor} className={card + " bg-[#f7f8f7] p-4"}>
              <div className="flex items-start justify-between gap-3">
                <p className="text-[16px] font-semibold">{r.tenor}</p>
                <div className="text-right">
                  <p className="text-[11px] uppercase tracking-wide text-[#6b7280]">{bills.columns[3]}</p>
                  <p className="text-[20px] font-semibold leading-tight tabular-nums">{r.cutoff}</p>
                </div>
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 border-t border-[#e5e7eb] pt-3 text-[13px] tabular-nums">
                <div><dt className="text-[11px] uppercase tracking-wide text-[#6b7280]">{bills.columns[1]}</dt><dd className="font-semibold">{r.auctionDate}</dd></div>
                <div><dt className="text-[11px] uppercase tracking-wide text-[#6b7280]">{bills.columns[2]}</dt><dd className="font-semibold">{r.issueDate}</dd></div>
              </dl>
            </li>
          ))}
        </ul>

        <div className={card + " mt-5 hidden max-w-4xl overflow-hidden md:block"}>
          <table className="w-full text-[15px]">
            <thead className="bg-[#f7f8f7]">
              <tr>
                <Th>{bills.columns[0]}</Th>
                <Th>{bills.columns[1]}</Th>
                <Th>{bills.columns[2]}</Th>
                <Th right>{bills.columns[3]}</Th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e5e7e5]">
              {bills.rows.map((r) => (
                <tr key={r.tenor}>
                  <td className="px-4 py-3.5 font-semibold">{r.tenor}</td>
                  <td className="px-4 py-3.5">{r.auctionDate}</td>
                  <td className="px-4 py-3.5">{r.issueDate}</td>
                  <td className="px-4 py-3.5 text-right font-semibold tabular-nums">{r.cutoff}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Glossary */}
      <section className="px-4 py-6 md:px-10 md:py-10">
        <h2 className="text-xl font-semibold md:text-2xl">{glossary.title}</h2>
        <dl className="mt-4 grid gap-3 md:grid-cols-2 md:gap-4">
          {glossary.items.map((g) => (
            <div key={g.term} className={card + " p-4"}>
              <dt className="text-[14px] font-semibold text-[#004990]">{g.term}</dt>
              <dd className="mt-1 text-[13px] leading-relaxed text-[#4b5563]">{g.def}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* FAQ (the same items feed the FAQPage structured data) */}
      <section aria-labelledby="faq" className="border-t border-[#e5e7e5] bg-white px-4 py-6 md:px-10 md:py-10">
        <h2 id="faq" className="text-xl font-semibold md:text-2xl">{faq.title}</h2>
        <dl className="mt-4 grid gap-3 md:grid-cols-2 md:gap-4">
          {faq.items.map((f, i) => (
            <div key={f.q} id={"q" + (i + 1)} className={card + " bg-[#f7f8f7] p-4"}>
              <dt className="text-[15px] font-semibold">{f.q}</dt>
              <dd className="mt-1 text-[14px] leading-relaxed text-[#4b5563]">{f.a}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* CTA */}
      <section className="bg-[#004990] px-4 py-6 text-white md:flex md:items-center md:justify-between md:gap-12 md:px-10 md:py-9">
        <div>
          <h2 className="text-xl font-semibold md:text-2xl">{cta.title}</h2>
          <p className="mt-2 max-w-xl text-[14px] leading-relaxed text-[#dbe7f3] md:text-base">{cta.body}</p>
        </div>
        <div className="mt-4 flex flex-col gap-3 md:mt-0 md:shrink-0 md:flex-row">
          <a href={links.portal} className="rounded-lg bg-[#fad870] px-5 py-3.5 text-center text-[15px] font-semibold text-[#004990] md:px-6 md:py-3">
            {cta.primary}
          </a>
          <a {...waProps(links.whatsapp, "auction-calendar", "page_cta")} className="flex items-center justify-center gap-2 rounded-lg bg-[#15803d] px-5 py-3.5 text-[15px] font-semibold text-white md:px-6 md:py-3">
            <Icon name="whatsapp" className="h-5 w-5" />
            {cta.whatsapp}
          </a>
        </div>
      </section>

      <p className="px-4 py-4 text-[11px] leading-relaxed text-[#6b7280] md:px-10 md:py-6 md:text-xs">{disclaimer}</p>

      {/* Mobile sticky action bar */}
      <div className="fixed inset-x-0 bottom-0 z-20 flex gap-2 border-t border-[#e5e7e5] bg-white p-3 md:hidden">
        <a href={links.portal} className="flex-1 rounded-lg bg-[#004990] py-3 text-center text-[14px] font-semibold text-white">
          {cta.primary}
        </a>
        <a {...waProps(links.whatsapp, "auction-calendar", "mobile_bar")} aria-label="WhatsApp" className="flex w-12 items-center justify-center rounded-lg bg-[#15803d] text-white">
          <Icon name="whatsapp" className="h-6 w-6" />
        </a>
      </div>
      <WhatsAppFab pageKey="auction-calendar" />
    </div>
  );
}
