---
title: Conversational product search with an LLM
headline: Letting shoppers search the catalogue in plain language
summary: Shoppers describe what they want in plain language; an LLM turns it into an Elasticsearch query. Non-technical users can now run searches that used to need filters and exact keywords.
description: How I shipped LLM-powered conversational search at Grabbit, translating natural language into validated Elasticsearch queries for a 14,000+ user delivery platform.
seoTitle: "LLM product search with Elasticsearch"
seoDescription: "How I shipped a production LLM search feature at Grabbit, turning plain language into validated Elasticsearch queries on a 14,000+ user platform."
status: At Grabbit
date: 2026-03-01
featured: true
order: 3
types: [ai-engineering, full-stack]
tags: [llm, search]
stack: [LLM, Elasticsearch, Spring Boot, React Native, AWS]
links:
  demoNote: in Grabbit app
  githubNote: private
---

Keyword search failed whenever a shopper didn’t know a product’s exact name. I built a conversational search layer where an LLM translates the request into a structured Elasticsearch query, so non-technical users can run searches that used to need filters.

## From a sentence to a query

The examples below are illustrative — field names are simplified, not Grabbit’s real schema.

<!-- widget:search-examples -->

## One search request

<!-- widget:search-pipeline -->

<!-- Hidden until real details exist: the "hard parts" table and the Outcome number. Text kept in docs/drafts/grabbit-llm-search-hidden.md -->

## Outcome

Non-technical users can run complex product searches, which made the catalogue noticeably easier to discover.
