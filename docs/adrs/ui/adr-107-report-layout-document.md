# ADR-107: Report Layout Stored as One Document

- **Status**: Accepted
- **Date**: 2026-12-14

## Context

A saved report was a flat grid of charts (`metric_report_charts`). Reports now need tabs, collapsible sections, text and KPI blocks (roadmap: dashboard UX). The editor already saves the whole report at once, and the same layout will later drive the emailed version.

## Decision

The layout is a JSONB document in `metric_reports.layout`: `tabs → sections → blocks`, each section with its own 12-column grid. Blocks are `chart`, `kpi` (both reference a saved chart) or `text` (basic Markdown). `PUT .../reports/{id}/layout` replaces it; the API validates its shape and size.

Saved charts are referenced by id without a foreign key: the API only resolves ids of the same experiment and drops the blocks of deleted charts when reading.

## Alternatives

- **Tables for tabs, sections and blocks**: referential integrity, but four tables and ordering columns to rewrite on every save, and nothing queries inside a layout.
- **Extra columns on `metric_report_charts`** (tab and section names): cannot hold empty sections or text.

## Consequences

- A new block type needs no migration.
- `metric_report_charts` is no longer written. It is kept so the previous version can be rolled back to (without the changes made since), and can be dropped in a later release.
- Text is parsed into a tree and rendered as elements, never as HTML.
