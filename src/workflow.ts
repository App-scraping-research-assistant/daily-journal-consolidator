/**
 * <summary>
 * One run of the daily journal consolidator (Workflow C).
 *
 * Reads ~3 days of `Top Ideas` rows (covering the late-night → midnight
 * boundary), runs **Pass F** through Gemini to produce a journal-style
 * "best of the day" writeup with 10 ideas + 5 niches, posts a polished Notion
 * page, expands the 10 ideas into rows on the `App Ideas` tab, and sends a
 * Telegram notification.
 * </summary>
 */

import { readTab, appendRows } from "./lib/sheets.js";
import { runGemini, parseGeminiJSON } from "./lib/gemini.js";
import { createPage, h1, h2, h3, para, bullet, divider, callout, quote } from "./lib/notion.js";
import { sendTelegram } from "./lib/telegram.js";

const SHEET_ID = process.env.GOOGLE_SHEET_ID!;
const NOTION_DB = process.env.NOTION_DB_DAILY_JOURNAL!;

interface FResult {
  title: string;
  intro: string;
  themes: string[];
  top_ideas: Array<{ rank: number; idea: string; pitch: string; problem: string; target_users: string; why_it_wins: string; mvp: string; pain_score: number; demand_level: string; emoji: string }>;
  top_niches: Array<{ niche: string; emoji: string; why: string }>;
  closing: string;
}

/**
 * <summary>Builds the Pass F prompt — consolidate the day's top ideas.</summary>
 */
function buildFPrompt(rows: Record<string, string>[]): string {
  const ideas = rows.filter((r) => (r.Type || "idea").toLowerCase() === "idea");
  const niches = rows.filter((r) => (r.Type || "").toLowerCase() === "niche");
  return [
    "You are a startup journalist consolidating the day's research into a polished journal entry.",
    "From the pool below, pick the TOP 10 ideas + TOP 5 niches that survived a strict quality bar.",
    "QUALITY BAR: pain ≥7 OR demand=high; buildable MVP; clear willingness-to-pay.",
    "Write in journal voice — emoji 'stickers', warm + curious tone, but professional underneath.",
    "",
    "RESPOND WITH EXACTLY ONE JSON OBJECT — NO PROSE, NO MARKDOWN, NO CODE FENCES.",
    "Schema:",
    "{ title, intro, themes: [], top_ideas: [{rank, idea, pitch, problem, target_users, why_it_wins, mvp, pain_score, demand_level, emoji}], top_niches: [{niche, emoji, why}], closing }",
    "",
    `Pool — ideas (${ideas.length}):`,
    JSON.stringify(ideas, null, 2),
    `Pool — niches (${niches.length}):`,
    JSON.stringify(niches, null, 2),
  ].join("\n");
}

/**
 * <summary>Builds the journal-style Notion page from Pass F output.</summary>
 */
function buildNotionBlocks(p: FResult): object[] {
  const blocks: object[] = [];
  blocks.push(callout("🌅", p.intro || ""));
  if ((p.themes || []).length) {
    blocks.push(h2("🎯 Themes"));
    for (const t of p.themes) blocks.push(bullet(t));
  }
  blocks.push(divider());
  blocks.push(h2("💡 Top 10 Ideas"));
  for (const it of p.top_ideas || []) {
    blocks.push(h3(`${it.emoji || "💡"} #${it.rank} — ${it.idea}`));
    blocks.push(para(it.pitch || ""));
    blocks.push(para(`Problem: ${it.problem || ""}`));
    blocks.push(para(`Target: ${it.target_users || ""}`));
    blocks.push(para(`Why it wins: ${it.why_it_wins || ""}`));
    blocks.push(para(`MVP: ${it.mvp || ""}`));
    blocks.push(para(`Pain ${it.pain_score}/10 — Demand ${it.demand_level}`));
  }
  blocks.push(divider());
  blocks.push(h2("🎯 Top 5 Niches"));
  for (const n of p.top_niches || []) blocks.push(bullet(`${n.emoji || "•"} ${n.niche} — ${n.why || ""}`));
  blocks.push(divider());
  blocks.push(quote(p.closing || ""));
  return blocks;
}

/**
 * <summary>Main cycle — read sheets, run Pass F, write Notion + App Ideas, Telegram.</summary>
 */
export async function runOneCycle(): Promise<void> {
  const today = new Date().toISOString().slice(0, 10);
  const rows = await readTab(SHEET_ID, "Top Ideas");
  const recent = rows.filter((r) => {
    const d = (r.Date || "").slice(0, 10);
    if (!d) return false;
    const t = Date.parse(d + "T00:00:00Z");
    return !isNaN(t) && Date.now() - t <= 3 * 24 * 60 * 60 * 1000;
  });
  const pool = recent.length ? recent : rows.slice(-200);
  if (pool.length === 0) { console.log("[C] no input rows"); return; }

  const text = await runGemini(buildFPrompt(pool));
  const p = parseGeminiJSON<FResult>(text, { title: "", intro: "", themes: [], top_ideas: [], top_niches: [], closing: "" });

  const blocks = [h1(`📔 ${p.title || "Daily Journal"} — ${today}`), ...buildNotionBlocks(p)];
  const url = await createPage(NOTION_DB, `${p.title || "Daily Journal"} — ${today}`, blocks, "📔",
    "https://images.unsplash.com/photo-1499750310107-5fef28a66643?w=1600");

  // Append top 10 ideas to App Ideas tab
  const appRows = (p.top_ideas || []).slice(0, 10).map((it) => ({
    Date: today, Rank: it.rank, Idea: it.idea, Problem: it.problem, "Target Users": it.target_users,
    "Why It Wins": it.why_it_wins, MVP: it.mvp, "Pain Score": it.pain_score, "Demand Level": it.demand_level,
    Emoji: it.emoji, "Notion URL": url,
  }));
  if (appRows.length) await appendRows(SHEET_ID, "App Ideas", appRows);

  await sendTelegram(`📔 *Daily Journal Ready — ${today}*\n\n${p.intro || ""}\n\n[Open in Notion](${url})`);
  console.log(`[C] done — ${appRows.length} app ideas, page=${url}`);
}
