# Notice: The Licences of the Fallback Packs

Each pack in this folder names its source, edition and date in its first three lines. This page says on what terms each source is used.

| Pack | Source | Terms |
|---|---|---|
| threats-stride.md | STRIDE (Microsoft; Shostack) | A method and six class names, described in our own words. No text is copied. |
| threats-llm-top10-2025.md | OWASP Top 10 for LLM Applications, 2025 | Creative Commons Attribution-ShareAlike 4.0 International. The pack lists the entry identifiers and titles and credits OWASP. |
| actors-nist-800-30.md | NIST SP 800-30 Rev. 1 | A work of the United States government: free to reuse. NIST asks for credit, which the pack gives. |
| controls-nist-csf-2.md | NIST Cybersecurity Framework 2.0 | A work of the United States government: free to reuse. NIST asks for credit, which the pack gives. |
| standards-nist-800-53-families.md | NIST SP 800-53 Rev. 5 | A work of the United States government: free to reuse. NIST asks for credit, which the pack gives. |
| risk-scales-and-matrix.md | after NIST SP 800-30 Rev. 1 | The levels follow NIST; the matrix cells are this skill's own. |
| classification-levels.md | this skill | Our own generic scheme. |

Which terms were read, and when. On 2 December 2026 the build read, in search results, the OWASP project repository's statement that the project carries Creative Commons Attribution-ShareAlike 4.0 International. It did not re-read the licence text itself. A reader confirms the OWASP terms on the OWASP site before the first promotion. The NIST position rests on the general rule for United States government works and on NIST's own request for credit. No separate NIST licence text was read.

Two parts ship no pack on purpose. The reference architecture: none is shipped, and that part of an assessment reads "not assessed: no reference architecture supplied". The industry: no pack is shipped. The local page's industry question offers the ANZSIC list described below, and the skill itself ships no industry document.

## The industry list of the local page: ANZSIC 2006

The industry question of the local page offers the 19 divisions of ANZSIC 2006, and "Other". The divisions are the Australian Bureau of Statistics' own, used under its Creative Commons licence with this attribution. "Other" is this skill's own addition and is not an ABS division.

Source: Australian Bureau of Statistics, Australian and New Zealand Standard Industrial Classification (ANZSIC), 2006 (Revision 2.0), CC BY 4.0

- Publisher: the Australian Bureau of Statistics (ABS).
- Standard: Australian and New Zealand Standard Industrial Classification (ANZSIC), 2006, catalogue 1292.0.
- Edition and date: 2006 (Revision 2.0), released 26/06/2013 (ANZSIC 2006 was first released in February 2006).

- Licence: Creative Commons Attribution 4.0 International. The ABS copyright page says that all material on its website is provided under that licence. None of the exceptions it lists names ANZSIC or a classification. The architect read that page on 5 December 2026 (decision 2026-12-05#legion7-026).

- The titles below were read from the ABS page "Division and subdivision codes and titles" on 5 December 2026 by a read-only helper. The helper read a summary of the page, so a person should still look at that page once.

The 19 division titles as the ABS publishes them, with the division letter. The build (`node page/build-page.mjs`) compares the page's industry list with these, word for word, and fails on a mismatch:

<!-- industry-titles-begin -->
- A Agriculture, Forestry and Fishing
- B Mining
- C Manufacturing
- D Electricity, Gas, Water and Waste Services
- E Construction
- F Wholesale Trade
- G Retail Trade
- H Accommodation and Food Services
- I Transport, Postal and Warehousing
- J Information Media and Telecommunications
- K Financial and Insurance Services
- L Rental, Hiring and Real Estate Services
- M Professional, Scientific and Technical Services
- N Administrative and Support Services
- O Public Administration and Safety
- P Education and Training
- Q Health Care and Social Assistance
- R Arts and Recreation Services
- S Other Services
<!-- industry-titles-end -->

No publisher-restricted standard is shipped or paraphrased, and that includes the standards that a publisher sells under licence. The checker refuses a pack that names one as shipped text.
