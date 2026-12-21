---
title: "Format demonstration: how a research note looks"
date: 2026-12-21
kind: note
summary: "Layout preview with made-up content: headings, figures, tables, footnotes and sources on one axis. Never part of the release build."
dek: "Everything in this entry is invented to show the layout."
projects: [dfg-pluricentricity]
themes: [variation-standardization]
illustrative: true
draft: true
---

## Text and structure

A research note is a short, citable text with a single column. Paragraphs, headings, quotations and footnotes share one vertical axis, so that the eye never has to find the text again.[^1]

> A quotation is set off by a rule and an italic face, nothing more.

## Figures and tables

<figure class="fig">
  <div class="plate">
    <span class="flag">Illustrative data</span>
    <p class="ftitle">Figure 1 · Made-up values</p>
    <p class="fsub">Invented numbers for layout purposes only</p>
    <table class="data-table">
      <thead><tr><th>Country</th><th class="num">Value</th></tr></thead>
      <tbody><tr><td>A</td><td class="num">12</td></tr><tr><td>B</td><td class="num">27</td></tr><tr><td>C</td><td class="num">19</td></tr></tbody>
    </table>
  </div>
  <figcaption><b>Figure 1.</b> Figures stay inside the text column; captions are set in the sans-serif face.</figcaption>
</figure>

<figure class="fig">
  <div class="plate">
    <span class="flag">Illustrative data</span>
    <p class="ftitle">Figure 2 · Made-up bar chart</p>
    <p class="fsub">Invented shares, inline SVG in the theme colours</p>
    <svg viewBox="0 0 400 118" role="img" aria-label="Invented bar chart: country A 30 per cent, country B 68 per cent, country C 48 per cent" style="font-family:var(--sans);font-size:13px">
      <g style="fill:var(--text-2)"><text x="0" y="24">A</text><text x="0" y="62">B</text><text x="0" y="100">C</text></g>
      <g style="fill:var(--accent)"><rect x="22" y="10" width="102" height="20"></rect><rect x="22" y="48" width="231" height="20"></rect><rect x="22" y="86" width="163" height="20"></rect></g>
      <g style="fill:var(--muted)"><text x="132" y="25">30 %</text><text x="261" y="63">68 %</text><text x="193" y="101">48 %</text></g>
    </svg>
  </div>
  <figcaption><b>Figure 2.</b> Charts are inline SVG: they scale with the column and follow light and dark mode. Source: invented.</figcaption>
</figure>

<figure class="fig">
  <div class="plate">
    <span class="flag">Illustrative data</span>
    <p class="ftitle">Figure 3 · Made-up tile map</p>
    <p class="fsub">Schematic positions, invented categories</p>
    <svg viewBox="0 0 220 132" role="img" aria-label="Invented schematic tile map: units A and C in category 1, units B, D and E in category 2" style="font-family:var(--sans);font-size:13px;max-width:22rem">
      <g style="fill:var(--accent-soft);stroke:var(--rule-strong)"><rect x="4" y="4" width="60" height="60"></rect><rect x="68" y="68" width="60" height="60"></rect></g>
      <g style="fill:var(--bg-soft);stroke:var(--rule-strong)"><rect x="68" y="4" width="60" height="60"></rect><rect x="132" y="68" width="60" height="60"></rect><rect x="4" y="68" width="60" height="60"></rect></g>
      <g style="fill:var(--text)" text-anchor="middle"><text x="34" y="39">A · 1</text><text x="98" y="39">B · 2</text><text x="98" y="103">C · 1</text><text x="162" y="103">D · 2</text><text x="34" y="103">E · 2</text></g>
    </svg>
  </div>
  <figcaption><b>Figure 3.</b> A map states its categories in the labels, not by colour alone. Source: invented.</figcaption>
</figure>

## Sources

- Invented, A. (2026). *A made-up reference for layout purposes.* Example Press.
- Invented, B. (2026). *A made-up data set* (version 0). No DOI.

[^1]: Footnotes are collected at the end and linked in both directions.
