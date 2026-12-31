'use client';
import { useEffect, useState } from "react";
import defaultContent from "./withdrawal-date-bn-content.json";
import defaultRules from "./withdraw-date-rules.json";
import site from "@/app/seo/site.json";
import { buildGraph, graphToString, faqRaw } from "@/app/seo/structured-data";
import { Icon } from "./icons";
import { waProps } from "./whatsapp";
import { WhatsAppFab } from "./WhatsAppFab";
import { linkPieces, fill } from "./text";
import { calculate, bdNow, makeLocale, fromBnDigits } from "./withdrawRules";

/**
 * Withdrawal Date Calculator v1 (MOBILE-FIRST: base classes = 360 px phone, `md:` = two columns).
 * All rules and the holiday calendar are in withdraw-date-rules.json; all words are in withdrawal-date-content.json. The date logic is in
 * withdrawRules.js (pure, tested). Nothing here knows a date, a number of days or a holiday.
 * Design: white cards, hairline borders, no coloured bars. Navy is for the main result, buttons and links. WhatsApp green only on WhatsApp.
 * Languages: the same component renders English (withdrawal-date-content.json) and Bangla (withdrawal-date-bn-content.json, see
 *   WithdrawalDateCalculatorBn.jsx). Language comes from content.seo.inLanguage; Bangla uses Bangla digits and dates (makeLocale), the
 *   Noto Sans Bengali stack and a taller line height. header.altLang links the two twins. The date logic never knows the language.
 * Structured data: JSON-LD @graph (WebApplication, FAQPage, BreadcrumbList) is built from the same content object as the visible text.
 */
const card = "rounded-lg border border-[#e5e7e5] bg-white";

/** Text with inline [label](key) links. */
function Rich({ text, links }) {
  return linkPieces(text, links).map((x, i) => x.href
    ? <a key={i} href={x.href} {...(x.external ? { target: "_blank", rel: "noopener" } : {})} className="font-semibold text-[#004990] underline decoration-[#9db9d4] underline-offset-2">{x.text}</a>
    : <span key={i}>{x.text}</span>);
}

function Segment({ label, options, value, onChange, cols }) {
  return (
    <div role="radiogroup" aria-label={label} className={"grid gap-1.5 " + cols}>
      {options.map((o) => {
        const on = o.id === value;
        return (
          <button key={o.id} type="button" role="radio" aria-checked={on} onClick={() => onChange(o.id)}
            className={"rounded-lg border px-3 py-3 text-[14px] font-semibold leading-tight " + (on ? "border-[#004990] bg-[#004990] text-white" : "border-[#c9cdc9] bg-white text-[#004990]")}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

function AmountField({ id, label, hint, prefix, placeholder, value, onChange }) {
  return (
    <div>
      <label htmlFor={id} className="text-[13px] font-semibold">{label}</label>
      <div className="mt-1 flex items-center rounded-lg border border-[#c9cdc9] bg-white px-3 focus-within:border-[#004990]">
        <span className="mr-2 text-[16px] font-semibold text-[#6b7280]">{prefix}</span>
        <input id={id} inputMode="numeric" autoComplete="off" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className="w-full bg-transparent py-3 text-[16px] font-semibold text-[#111827] outline-none placeholder:font-normal placeholder:text-[#9ca3af]" />
      </div>
      {hint && <p className="mt-1 text-[12px] leading-relaxed text-[#6b7280]">{hint}</p>}
    </div>
  );
}

function DateField({ id, label, hint, value, onChange, min, max }) {
  return (
    <div>
      <label htmlFor={id} className="text-[13px] font-semibold">{label}</label>
      <input id={id} type="date" value={value} min={min} max={max} onChange={(e) => onChange(e.target.value)}
        className="mt-1 block w-full rounded-lg border border-[#c9cdc9] bg-white px-3 py-3 text-[16px] font-semibold text-[#111827] outline-none focus:border-[#004990]" />
      {hint && <p className="mt-1 text-[12px] leading-relaxed text-[#6b7280]">{hint}</p>}
    </div>
  );
}

export default function WithdrawalDateCalculator({ content = defaultContent, rules = defaultRules }) {
  const { seo, values, labels, links, header, inputs, messages, result, how, faq, glossary, related, legal, cta } = content;
  const lang = seo.inLanguage || "en", bn = lang === "bn", loc = makeLocale(labels);
  const waKey = content.whatsappKey || "withdrawal-date-calculator";
  const lh = bn ? "leading-[1.85]" : "leading-relaxed";
  const [mode, setMode] = useState("sale");
  const [saleDate, setSaleDate] = useState("");
  const [category, setCategory] = useState(rules.categories[0]);
  const [spot, setSpot] = useState("no");
  const [amount, setAmount] = useState("");
  const [requestDate, setRequestDate] = useState("");
  const [now, setNow] = useState(null); // set after the page loads, so the server and the browser render the same first view
  useEffect(() => {
    const n = bdNow(rules); setNow(n); setRequestDate(n.date);
    const t = setInterval(() => setNow(bdNow(rules)), 60000);
    return () => clearInterval(t);
  }, []);

  const long = loc.long;
  const t = (s, extra) => fill(s, values, extra);

  const amt = Number(fromBnDigits(amount).replace(/[^\d.]/g, ""));
  const haveDate = now && (mode === "sale" ? saleDate : requestDate);
  const ready = haveDate && amount.trim() !== "";
  const r = ready ? calculate(rules, mode === "sale" ? { mode, saleDate, category, spot: spot === "yes", amount: amt } : { mode, requestDate, amount: amt }, now, lang) : null;
  const warn = r && r.status !== "ok" ? (
    r.status === "closed" ? t(r.why === "holiday" ? messages.closedHoliday : messages.closedWeekend, { date: long(r.saleDate), name: r.name })
      : r.status === "invalid" ? t(messages[r.why] || messages.invalid)
        : t(r.why === "unconfirmed" ? messages.checkUnconfirmed : messages.checkCalendar)
  ) : null;

  const S = result.steps;
  const row = r && r.status === "ok" ? r.rows[0] : null;
  const dayWord = (n) => loc.days(n, true);
  const settleStep = (k) => { const x = S[k + (r.spot ? "Spot" : "")]; return { ...x, detail: t(x.detail, { days: dayWord(r.settlementDays) }) }; };
  const send = row ? S["send" + row.rail] : null;
  const arrive = row && row.status === "ok" && row.date !== r.transferDate ? [[S.arrive, long(row.date)]] : [];
  const steps = !row ? [] : r.mode === "sale"
    ? (r.settled
      ? [[S.trade, long(r.tradeDate)], [settleStep("settled"), long(r.settlementDate)], [send, long(r.transferDate)], ...arrive]
      : [[S.trade, long(r.tradeDate)],
      r.requestOpen ? [S.requestNow, S.requestNow.date] : [S.requestFrom, t(S.requestFrom.dateTemplate, { date: long(r.requestFrom) })],
      [settleStep("settle"), long(r.settlementDate)],
      [send, long(r.transferDate)], ...arrive])
    : [[r.requestDay === r.requestDate ? S.requestDay : S.requestMoved, long(r.requestDay)], [send, long(r.transferDate)], ...arrive];
  const skippedText = r && r.status === "ok" && r.skipped.length ? t(result.skipped, { list: r.skipped.map((x) => `${x.name} (${x.from === x.to ? long(x.from) : long(x.from) + " to " + long(x.to)})`).join("; ") }) : null;
  const graph = buildGraph(content, site);

  return (
    <div lang={lang} style={bn ? { fontFamily: '"Noto Sans Bengali","Segoe UI",system-ui,sans-serif' } : undefined} className={"mx-auto max-w-7xl lg:container lg:px-8 bg-[#f7f8f7] pb-24 text-[#111827] md:pb-0 " + (bn ? "[&_.leading-relaxed]:leading-[1.85]" : "")}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: graphToString(graph) }} />

      <header className="border-b border-[#e5e7e5] bg-white px-4 pb-6 pt-5 md:px-10 md:pb-10 md:pt-8">
        <div className="flex items-start justify-between gap-3">
          <nav aria-label={labels.ariaBreadcrumb} className={"text-[12px] text-[#6b7280] " + lh}>
            {header.breadcrumb.map((b, i) => (
              <span key={b}>{i > 0 && " / "}{i === header.breadcrumb.length - 1 ? <span aria-current="page" className="text-[#111827]">{b}</span> : b}</span>
            ))}
          </nav>
          {header.altLang && (
            <a href={header.altLang.href} hrefLang={header.altLang.lang} lang={header.altLang.lang} className="shrink-0 rounded-full border border-[#c9cdc9] px-3 py-1 text-[12px] font-semibold text-[#004990]">{header.altLang.label}</a>
          )}
        </div>
        <h1 className={"mt-4 text-[26px] font-bold text-[#004990] md:text-5xl " + (bn ? "leading-[1.4] md:leading-[1.4]" : "leading-tight md:leading-tight")}>{header.headline}</h1>
        <p className={"mt-3 max-w-2xl text-[15px] text-[#4b5563] md:text-lg " + lh}>{header.subhead}</p>
        <p className={"mt-3 max-w-2xl text-[14px] text-[#4b5563] md:text-[15px] " + lh}>{t(header.summary)}</p>
      </header>

      <section aria-labelledby="calculator" className="grid gap-4 px-4 py-6 md:grid-cols-2 md:gap-6 md:px-10 md:py-10">
        <div className={card + " h-fit p-4 md:p-6"}>
          <h2 id="calculator" className="text-[18px] font-semibold">{inputs.title}</h2>
          <div className="mt-4 grid gap-5">
            <div>
              <p className="mb-1.5 text-[13px] font-semibold">{inputs.modeLabel}</p>
              <Segment label={inputs.modeLabel} options={inputs.modes} value={mode} onChange={setMode} cols="grid-cols-2" />
            </div>
            {mode === "sale" ? (
              <>
                <DateField id="sale-date" label={inputs.saleDate.label} hint={inputs.saleDate.hint && t(inputs.saleDate.hint)} value={saleDate} onChange={setSaleDate} min={rules.calendar.coveredFrom} max={now ? now.date : undefined} />
                <div>
                  <p className="mb-1.5 text-[13px] font-semibold">{inputs.category.label}</p>
                  <Segment label={inputs.category.label} options={rules.categories.map((c) => ({ id: c, label: c }))} value={category} onChange={setCategory} cols="grid-cols-4" />
                  <p className="mt-1 text-[12px] leading-relaxed text-[#6b7280]">{t(inputs.category.hint)}</p>
                </div>
                <div>
                  <p className="mb-1.5 text-[13px] font-semibold">{inputs.spot.label}</p>
                  <Segment label={inputs.spot.label} options={inputs.spot.options} value={spot} onChange={setSpot} cols="grid-cols-2" />
                  <p className="mt-1 text-[12px] leading-relaxed text-[#6b7280]">{t(inputs.spot.hint)}</p>
                </div>
              </>
            ) : (
              <DateField id="request-date" label={inputs.requestDate.label} hint={t(inputs.requestDate.hint)} value={requestDate} onChange={setRequestDate} min={now ? now.date : undefined} />
            )}
            <AmountField id="amount" label={inputs.amount.label} hint={inputs.amount.hint && t(inputs.amount.hint)} prefix={inputs.amount.prefix} placeholder={inputs.amount.placeholder} value={amount} onChange={setAmount} />
          </div>
        </div>

        <div className={card + " h-fit p-4 md:p-6"}>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-[18px] font-semibold">{result.title}</h2>
            <span className="rounded-md bg-[#fff3c4] px-2 py-1 text-[11px] font-bold text-[#8a6a0f]">{result.estimate}</span>
          </div>

          <div aria-live="polite">
            {!r && <p className="mt-4 rounded-lg bg-[#f7f8f7] p-4 text-[14px] leading-relaxed text-[#4b5563]">{!haveDate ? (mode === "sale" ? messages.empty : messages.emptyAccount) : messages.emptyAmount}</p>}

            {warn && (
              <div role="alert" className="mt-4 rounded-lg border border-[#fad870] bg-[#fffbea] p-3 text-[14px] leading-relaxed text-[#4b5563]">
                <p>{warn}</p>
                {r.status === "check" && (
                  <a {...waProps(links.whatsapp, waKey, "page_cta")} className="mt-2 inline-flex items-center gap-2 text-[14px] font-semibold text-[#004990]">
                    <Icon name="whatsapp" className="h-4 w-4" />{messages.askUs}
                  </a>
                )}
              </div>
            )}

            {r && r.status === "ok" && (
              <>
                <div className="mt-4 rounded-lg bg-[#e8f0f8] p-4">
                  <p className="text-[12px] font-semibold uppercase tracking-wide text-[#004990]">{result.bigLabel}</p>
                  {row.status === "ok"
                    ? <p className="mt-2 text-[22px] font-bold leading-tight text-[#004990] md:text-[26px]">{long(row.date)}{row.isToday && <span className="ml-2 rounded bg-white px-1.5 py-0.5 align-middle text-[11px] font-bold text-[#004990]">{result.today}</span>}</p>
                    : <p className="mt-2 text-[16px] font-semibold text-[#8a6a0f]">{messages.checkRow}</p>}
                  <p className="mt-2 text-[13px] text-[#4b5563]"><b className="text-[#111827]">{result.rails[row.rail].name}</b> · {loc.money(amt)}</p>
                </div>

                <h3 className="mt-5 text-[15px] font-semibold">{result.stepsTitle}</h3>
                <ol className="mt-2 divide-y divide-[#e5e7e5]">
                  {steps.map(([s, date], i) => (
                    <li key={s.title + i} className="flex gap-3 py-3">
                      <span aria-hidden="true" className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[#c9cdc9] text-[12px] font-semibold text-[#4b5563]">{loc.num(i + 1)}</span>
                      <div>
                        <p className="text-[14px] font-semibold">{s.title}: <span className="text-[#004990]">{date}</span></p>
                        <p className="mt-0.5 text-[13px] leading-relaxed text-[#6b7280]">{s.detail}</p>
                      </div>
                    </li>
                  ))}
                </ol>
                {skippedText && <p className="mt-2 rounded-lg bg-[#f7f8f7] p-3 text-[13px] leading-relaxed text-[#4b5563]">{skippedText}</p>}
              </>
            )}
          </div>

          <p className="mt-4 text-[12px] leading-relaxed text-[#6b7280]">
            {t(result.estimateNote)}{" "}
            {t(result.calendarNote, { checkedOn: long(rules.calendar.checkedOn) })}{" "}
            <a href={rules.calendar.source.url} target="_blank" rel="noopener" className="font-semibold text-[#004990]">{result.calendarLink} ↗</a>
          </p>
        </div>
      </section>

      <section aria-labelledby="how-it-works" className="px-4 pb-6 md:px-10 md:pb-10">
        <h2 id="how-it-works" className="text-xl font-semibold md:text-2xl">{how.title}</h2>
        <ol className="mt-4 grid gap-3 md:grid-cols-3 md:gap-4">
          {how.items.map((h, i) => (
            <li key={h.title} className={card + " p-4"}>
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#e8f0f8] text-[13px] font-semibold text-[#004990]">{loc.num(i + 1)}</span>
              <p className="mt-3 text-[15px] font-semibold">{h.title}</p>
              <p className="mt-1 text-[14px] leading-relaxed text-[#4b5563]"><Rich text={t(h.body)} links={links} /></p>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-[14px] leading-relaxed text-[#4b5563]">{how.example}</p>
      </section>

      <section aria-labelledby="faq" className="px-4 pb-6 md:px-10 md:pb-10">
        <h2 id="faq" className="text-xl font-semibold md:text-2xl">{faq.title}</h2>
        <dl className="mt-4 grid gap-3 md:grid-cols-2 md:gap-4">
          {faq.items.map((q, i) => (
            <div key={q.q} id={"q" + (i + 1)} className={card + " p-4"}>
              <dt className="text-[15px] font-semibold">{q.q}</dt>
              {faqRaw(q, values).map((p) => (
                <dd key={p} className="mt-1 text-[14px] leading-relaxed text-[#4b5563]"><Rich text={p} links={links} /></dd>
              ))}
            </div>
          ))}
        </dl>

        <h2 id="glossary" className="mt-8 text-xl font-semibold md:text-2xl">{glossary.title}</h2>
        <dl className="mt-4 grid gap-3 md:grid-cols-2 md:gap-4">
          {glossary.items.map((g) => (
            <div key={g.term} className={card + " p-4"}>
              <dt className="text-[14px] font-semibold text-[#004990]">{g.term}</dt>
              <dd className="mt-1 text-[13px] leading-relaxed text-[#4b5563]">{g.def}</dd>
            </div>
          ))}
        </dl>
      </section>

      <p className="px-4 pb-4 text-[11px] leading-relaxed text-[#6b7280] md:px-10 md:text-xs">{legal}</p>
      <nav aria-label={labels.ariaRelated}>
        <ul className="flex flex-wrap gap-x-5 gap-y-2 px-4 pb-6 md:px-10">
          {related.map((l) => (
            <li key={l.href}><a href={l.href} className="text-[14px] font-semibold text-[#004990]">{l.label} →</a></li>
          ))}
        </ul>
      </nav>

      <section className="bg-[#004990] px-4 py-6 text-white md:flex md:items-center md:justify-between md:gap-12 md:px-10 md:py-9">
        <div>
          <h2 className="text-xl font-semibold md:text-2xl">{cta.title}</h2>
          <p className="mt-2 max-w-xl text-[14px] leading-relaxed text-[#dbe7f3] md:text-base">{cta.body}</p>
        </div>
        <div className="mt-4 flex flex-col gap-3 md:mt-0 md:shrink-0 md:flex-row">
          <a href={links.portal} className="rounded-lg bg-[#fad870] px-5 py-3.5 text-center text-[15px] font-semibold text-[#004990] md:px-6 md:py-3">{cta.primary}</a>
          <a href={links.app} className="rounded-lg border border-white px-5 py-3.5 text-center text-[15px] font-semibold text-white md:px-6 md:py-3">{cta.secondary}</a>
          <a {...waProps(links.whatsapp, waKey, "page_cta")} className="flex items-center justify-center gap-2 rounded-lg bg-[#1fa855] px-5 py-3.5 text-[15px] font-semibold text-white md:px-6 md:py-3">
            <Icon name="whatsapp" className="h-5 w-5" />{cta.whatsapp}
          </a>
        </div>
      </section>

      <div className="fixed inset-x-0 bottom-0 z-20 flex gap-2 border-t border-[#e5e7e5] bg-white p-3 md:hidden">
        <a href={links.portal} className="flex-1 rounded-lg bg-[#004990] py-3 text-center text-[14px] font-semibold text-white">{cta.primary}</a>
        <a {...waProps(links.whatsapp, waKey, "mobile_bar")} aria-label={labels.ariaWhatsapp} className="flex w-12 items-center justify-center rounded-lg bg-[#1fa855] text-white"><Icon name="whatsapp" className="h-6 w-6" /></a>
      </div>
      <WhatsAppFab pageKey={waKey} label={labels.chatWhatsapp} />
    </div>
  );
}
