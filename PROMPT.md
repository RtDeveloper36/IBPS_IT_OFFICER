# Prompt for the next chat

Attach **itprep-starter.zip** plus your question PDFs and test console files, then paste everything below the line.

---

I'm attaching **itprep-starter.zip**: a finished, working Vue study app for the **IBPS SO IT Officer** exam
(Question Bank, Test Series with a real exam screen, Error & Skip lists, bookmarks, search, backup; it
already builds and passes its tests). I'm also attaching question PDFs and test console files.
**Your only job is to turn my files into the app's question content. Don't redesign or rewrite the app.**

Rules to keep this quick and cheap:
- Read only `README.md` (section "Adding questions") and `content-src/` in the zip. Don't open `src/`
  unless a build error points there. The one code file you may change is `src/config.ts` (exam settings).
- Extract text with scripts (`pdftotext -layout`; OCR with `pdftoppm` + `tesseract` only if a PDF has no
  text layer; for HTML/JS test consoles, parse the question array with a small Python script).
  Don't read whole files into the chat. Look at a short sample of each file to learn its layout, then
  write one parser.
- Work in batches and print only counts and problems, not the questions themselves.

Steps:
1. Unzip, run `npm install`, run `python3 tools/build_content.py` and `npm run build` once to confirm the
   app works.
2. Two subjects only (already in `content-src/subjects.json`): `computer-awareness` (Computer Awareness)
   and `it-knowledge` (Professional Knowledge – IT). Each PDF's file name or heading tells you its subject.
3. **Question Bank** = all questions from the question PDFs, written subject-wise to
   `content-src/bank/computer-awareness.txt` and `content-src/bank/it-knowledge.txt`, in the format in the
   README. Delete the sample questions. Group them under topics with `## topic-id | Title`, using these
   topics (add another only if many questions don't fit):
   - computer-awareness: basics, hardware, memory, software, ms-office, internet, networking, security,
     number-systems, shortcuts, abbreviations
   - it-knowledge: dbms, sql, networking, os, dsa, software-engineering, programming-oop, web, security,
     cloud-emerging, data-warehousing, computer-organization
   Classify each question by keywords with a script, then check about 20 at random.
4. **Test Series** = each test console becomes one file `content-src/tests/NNN.txt` (numbered in order,
   keeping the questions in their original order). Set `SUBJECT:` to the subject, or `mixed` with `## subject-id`
   sections. Use the console's title as `TITLE:`. Delete the two sample tests.
5. **Answers:** take the correct answer from the answer key or explanation in the source file. If a
   question has no answer in the source, leave it out of the Question Bank and list it for me. Copy
   explanations when the source has them. Keep all options (IBPS has 5: A–E). Remove duplicate questions
   inside the Question Bank (the builder warns about them).
6. Run `python3 tools/build_content.py` until it reports no errors. Then run `npm test` and `npm run build`.
7. Report: questions per subject and per topic, number of tests and questions, questions skipped (and
   why), and 5 random questions with their answers for me to spot-check.
8. **Don't push** until I say so. When I do: create a GitHub repo and push, and I'll connect it in
   Cloudflare (Workers & Pages → Import repository, build `npm run build`, deploy `npx wrangler deploy`).
   Commit `public/content/` as well.

If marking or timing differ from +1 / −0.25 and 45 seconds per question, change `src/config.ts` only.
