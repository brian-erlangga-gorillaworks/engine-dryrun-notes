# 0001 · Filter titles in the existing Notes API

**Status** Accepted 2026-12-15 for the Notes pilot.

## Context

The browser currently renders the initial list and reloads after a write. A reload loses the filter. The engine's existing search check exercises the API directly.

## Decision

Use the existing GET /api/notes endpoint with an optional q parameter. Trim the query, lowercase both strings, and match literal substrings in insertion order. A missing or empty query returns the full list. Preserve stable note IDs and remove only the requested ID.

Keep the query in the page while mutations are in progress. Refresh the current results after a successful write. Cancel superseded reads or discard older responses so an earlier result cannot overwrite newer input. Use text nodes for titles and match highlighting. Do not add dependencies or persistence.

## Options considered

Filtering only in the browser is simple for four notes but gives API consumers different results. A search index offers more features than this in-memory dataset needs. Filtering on the existing endpoint keeps one matching rule across callers.

## Consequences

Each pause in typing may make a read request. Delayed responses and retry paths need explicit tests. A restart still clears the sample dataset.
