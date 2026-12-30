# Phase 2.9 — Chemistry learning resources and worksheet review

The audit used the public application at 8112f87, both chapter catalogues and synthetic private records. The private question bank, worksheet engine and real student records were excluded.

## Findings and changes

- Physical Chemistry previously joined digits separated by whitespace and could assign a mark from a provisional OCR reference. It now accepts complete decimal, fractional and scientific forms, including Unicode exponents. A finite nonzero reference uses a 1% relative tolerance. Zero requires zero. Missing, malformed and provisional results remain unmarked unless the learner marks them after comparing the printed key. The submitted text stays fixed after reveal.
- NCERT Xtract, Physical Chemistry and Advanced Organic Chemistry show a learning objective, reasoning steps, an original example with a spoken equivalent for the notation, and a reference to the current item. The example teaches a method and is independent of the scanned question. Xtract test mode withholds the guide until the test ends. A chapter title that does not match a rule gets a general prompt.
- The worksheet preview offers a separate student copy with an optional objective and space to show work. It reads the title, section headers, marks, question paragraphs and option text from the same paper structure used for sharing. It keeps basic subscript and superscript formatting. It omits separate keys, controls and hints. Check the preview for answers typed directly into a prompt. Unsupported markup should be reviewed in the original worksheet. The original print, save and sharing paths remain independent.
- Three static files enter the public inventory and the versioned shell. The authenticated readers, role checks, storage paths, AI service and server policies are unchanged. No new persistent records are created.

## Review before release

Run the Phase 2.9 Node and Chromium tests in browser QA. Review a representative English and Bengali worksheet on paper and in a mobile PDF viewer. Confirm the private engine uses the tested structure for each question format. Have teachers check example relevance, provisional keys, source pages, scanned diagrams and the manual scoring workflow. Original scans still require human transcription and diagram descriptions for full nonvisual access. This review does not certify private content accuracy or accessibility compliance.
