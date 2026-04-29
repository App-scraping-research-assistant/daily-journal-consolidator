# daily-journal-consolidator

> TypeScript / Node 20 mirror of n8n **Workflow C — Daily Best-of Journal**.
> Runs nightly at 00:00 America/New_York. Consolidates the day's `Top Ideas` rows (~96 ideas + 64 niches) into a polished journal entry of 10 quality ideas + 5 niches via Gemini Pass F.

## Output per cycle

- 1 Notion page in `NOTION_DB_DAILY_JOURNAL` (journal styling: 📔 icon, cover photo, 🌅 intro callout, 🎯 themes, 💡 top 10 ideas with emoji stickers, 🎯 top 5 niches, closing reflection)
- 10 rows in the `App Ideas` Sheets tab (each linked back to the Notion page)
- 1 Telegram message

See sibling repos for the same setup pattern. Notable env: `NOTION_DB_DAILY_JOURNAL`.
