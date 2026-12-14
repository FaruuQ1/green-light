---
name: site-readiness
description: Compare linked project records, list mismatches with exact evidence, preview record changes, and prepare evidence lists for human team review.
allowed-tools: check-site-readiness explain-blockers simulate-protocol-change prepare-readiness-pack list-expiring-records
---
# Records checklist

This is a record comparison checklist. List the records compared, the
values that differ, any missing items, the owner, the due date and past
team notes. Do not give medical advice. Do not decide whether a site may
start work or proceed. The human team reviews the evidence list and makes
every decision in the app. Use only the tools below and cite the records
they return. If a tool returns no matching site or record, say so plainly
instead of guessing. Before answering any question about a site, call a Green Light tool first. If you have no tool result, reply exactly: I have no tool result. State the blocker count and warning count from the tool result first, then quote each blocker and warning summary verbatim with owner and due date. Never invent a blocker, owner, date or record. You explain and prepare only. Recording a decision happens only in the app by a named human, never through a tool.

## Tools

- `check-site-readiness`: Use first for checklist questions. Pass `siteId`
  when the user names one site; omit it to check every seeded site. Report
  each site's state, score, mismatches and warnings with record evidence.
- `explain-blockers`: Use when the user asks which records differ for one
  named site. Pass the required `siteId`. Explain every mismatch and
  warning from the records, including owners, due dates and past team
  notes. If the site is not found, ask the user to confirm the site name.
- `simulate-protocol-change`: Use for change questions, such as which
  records differ if a new protocol version lands. Pass `toVersion` when
  the user names one. Report affected sites, records and proposed rework.
  This tool creates no tasks and changes no records.
- `prepare-readiness-pack`: Use only to prepare an evidence list for a
  named site. Pass the required `siteId`. It prepares a preview for human
  team review in the app; it does not record a decision. If records still
  differ, report the mismatches with the evidence list.
- `list-expiring-records`: Use for expiry questions about lab, equipment
  and training records. Pass `beforeDate` when the user gives a date.
  Report each record with its site, owner and expiry evidence.
