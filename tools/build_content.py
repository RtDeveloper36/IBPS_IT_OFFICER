#!/usr/bin/env python3
"""
Builds the app's question files from simple text files.

    python3 tools/build_content.py          # reads content-src/, writes public/content/

Input (content-src/):
  subjects.json            the subjects (id, name, short, color)
  bank/<subject-id>.txt    Question Bank: subject-wise questions, grouped by topic
  tests/<NNN>.txt          Test Series: one file per full test (test console)

Question format (same in bank and tests):

    Q: Which memory is volatile?
    A) ROM
    B) RAM *                 <- mark the correct option with ' *' at the end
    C) Hard disk
    D) CD-ROM
    E) Flash drive           <- 4 or 5 options
    EXP: RAM loses its contents when power is switched off.

  Instead of '*', you may write a line  ANS: B
  A stem can run over several lines (everything after 'Q:' up to the first option).
  Blank lines between questions are fine. Lines starting with '//' are comments.

Bank files: a topic header starts each group of questions:
    ## dbms | Database Management Systems
Test files start with a header:
    TITLE: Computer Awareness – Test 1
    SUBJECT: computer-awareness        (or 'mixed' for a full mock with several subjects)
    DATE: 2026-12-06                   (optional)
  In a 'mixed' test, write '## <subject-id>' before each subject's questions.
"""
import hashlib, json, re, sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'content-src'
OUT = ROOT / 'public' / 'content'
LETTERS = 'ABCDE'
errors, warnings = [], []


def parse_questions(path: Path, text: str, header_cb):
    """Yields dicts: stem, options, answer (0-based), explanation, ctx (from header_cb), line."""
    qs, cur, ctx = [], None, None

    def flush():
        nonlocal cur
        if not cur:
            return
        where = f'{path.name}:{cur["line"]}'
        opts = cur['options']
        if not cur['stem'].strip():
            errors.append(f'{where}: question has no text')
        if not 2 <= len(opts) <= 5:
            errors.append(f'{where}: needs 2–5 options, found {len(opts)}')
        stars = [i for i, (_, star) in enumerate(opts) if star]
        ans = cur['ans']
        if ans is not None and stars and stars != [ans]:
            errors.append(f'{where}: ANS line and * disagree')
        if ans is None:
            if len(stars) != 1:
                errors.append(f'{where}: mark exactly one correct option with * (or add ANS: B)')
            ans = stars[0] if stars else None
        if ans is not None and ans >= len(opts):
            errors.append(f'{where}: answer {LETTERS[ans]} but only {len(opts)} options')
        qs.append({'stem': cur['stem'].strip(), 'options': [o for o, _ in opts], 'answer': ans,
                   'explanation': cur['exp'].strip(), 'ctx': cur['ctx'], 'line': cur['line']})
        cur = None

    for no, raw in enumerate(text.splitlines(), 1):
        line = raw.rstrip()
        s = line.strip()
        if s.startswith('//'):
            continue
        if s.startswith('## '):
            flush(); ctx = header_cb(s[3:].strip(), no); continue
        m = re.match(r'^Q\s*[:.]\s*(.*)$', s)
        if m:
            flush(); cur = {'stem': m.group(1), 'options': [], 'ans': None, 'exp': '', 'ctx': ctx, 'line': no, 'in_exp': False}; continue
        if cur is None:
            if s and not re.match(r'^(TITLE|SUBJECT|DATE)\s*:', s):
                warnings.append(f'{path.name}:{no}: line outside a question was ignored: {s[:60]}')
            continue
        m = re.match(r'^\(?([A-Ea-e])[).]\s*(.*?)(\s+\*)?$', s)
        if m and not cur['in_exp']:
            cur['options'].append((m.group(2).strip(), bool(m.group(3)))); continue
        m = re.match(r'^ANS\s*:\s*\(?([A-Ea-e])\)?\s*$', s)
        if m:
            cur['ans'] = LETTERS.index(m.group(1).upper()); continue
        m = re.match(r'^(EXP|E)\s*:\s*(.*)$', s)
        if m and not (m.group(1) == 'E' and not cur['options']):
            cur['exp'] = m.group(2); cur['in_exp'] = True; continue
        if cur['in_exp']:
            cur['exp'] += '\n' + line
        elif not cur['options']:
            cur['stem'] += '\n' + line
        elif s:
            warnings.append(f'{path.name}:{no}: text after the options was ignored: {s[:60]}')
    flush()
    return qs


def question(qid, n, subject, p, extra):
    return {
        'id': qid, 'year': 0, 'n': n, 'srcNo': n, 'subject': subject,
        'labels': list(LETTERS[:len(p['options'])]),
        'key': str(p['answer'] + 1) if p['answer'] is not None else None,
        'answer': str(p['answer'] + 1) if p['answer'] is not None else None,
        'verification': {'status': 'confirmed', 'checkedAnswer': str(p['answer'] + 1) if p['answer'] is not None else None, 'confidence': 'high', 'reason': ''},
        'display': 'text', 'stem': p['stem'], 'options': p['options'],
        'search': p['stem'] + ' ' + ' '.join(p['options']),
        **extra,
    }


def write_hashed(folder: Path, stem: str, data) -> str:
    body = json.dumps(data, ensure_ascii=False, separators=(',', ':'))
    name = f'{stem}.{hashlib.md5(body.encode()).hexdigest()[:10]}.json'
    (folder / name).write_text(body, encoding='utf-8')
    return name


def norm(s):
    # \W keeps letters of every script (Devanagari vowel signs are \W, so keep the Mn/Mc range too)
    return re.sub(r'[^\w\u0900-\u097F]|_', '', s.lower())


def main():
    subjects = json.loads((SRC / 'subjects.json').read_text(encoding='utf-8'))
    ids = {s['id'] for s in subjects}
    for i, s in enumerate(subjects):
        s.setdefault('code', s['id'][:3].upper()); s.setdefault('short', s['name']); s.setdefault('order', i); s.setdefault('color', '#0f766e')

    # ---- question bank
    bank_meta, bank_total, seen = [], 0, {}
    for s in subjects:
        f = SRC / 'bank' / f"{s['id']}.txt"
        if not f.exists():
            continue
        titles = {}

        def topic(h, no, titles=titles, f=f):
            tid, _, title = (x.strip() for x in h.partition('|'))
            if not re.fullmatch(r'[a-z0-9-]+', tid):
                errors.append(f'{f.name}:{no}: topic id "{tid}" must be lowercase letters, digits and dashes')
            titles[tid] = title or tid
            return tid
        parsed = parse_questions(f, f.read_text(encoding='utf-8'), topic)
        qs = []
        for n, p in enumerate(parsed, 1):
            if p['ctx'] is None:
                errors.append(f'{f.name}:{p["line"]}: question before the first "## topic | Title" line')
            k = norm(p['stem']) + '|' + '|'.join(sorted(norm(o) for o in p['options']))
            if k in seen:
                warnings.append(f'{f.name}:{p["line"]}: same question as {seen[k]}')
            seen[k] = f'{f.name}:{p["line"]}'
            qs.append(question(f"exp-{s['id']}-{n:03d}", n, s['id'], p,
                               {'expected': {'topic': p['ctx'] or 'general', 'format': 's', 'difficulty': 'moderate',
                                             'explanation': p['explanation'], 'source': ''}}))
        topics = {}
        for q in qs:
            topics[q['expected']['topic']] = topics.get(q['expected']['topic'], 0) + 1
        bank_meta.append({'subject': s['id'], 'count': len(qs), 'file': None, 'topics': topics, 'titles': titles, '_qs': qs})
        bank_total += len(qs)

    # ---- test series
    tests, series_total = [], 0
    for f in sorted((SRC / 'tests').glob('*.txt')):
        m = re.match(r'^(\d+)', f.stem)
        if not m:
            errors.append(f'{f.name}: test file names must start with the test number, e.g. 001.txt'); continue
        num = int(m.group(1))
        text = f.read_text(encoding='utf-8')
        head = dict(re.findall(r'^(TITLE|SUBJECT|DATE)\s*:\s*(.+)$', text, flags=re.M))
        subj = head.get('SUBJECT', '').strip()
        if subj != 'mixed' and subj not in ids:
            errors.append(f'{f.name}: SUBJECT must be one of {sorted(ids)} or mixed'); continue

        def part(h, no, f=f):
            if h not in ids:
                errors.append(f'{f.name}:{no}: unknown subject "{h}"')
            return h
        parsed = parse_questions(f, text, part)
        qs = []
        title = head.get('TITLE', f'Test {num}').strip()
        for n, p in enumerate(parsed, 1):
            qsub = subj if subj != 'mixed' else (p['ctx'] or '')
            if subj == 'mixed' and not p['ctx']:
                errors.append(f'{f.name}:{p["line"]}: in a mixed test, put "## <subject-id>" before the questions')
            qs.append(question(f'ts-{num:03d}-{n:03d}', n, qsub, p, {'series': {'test': num, 'title': title, 'explanation': p['explanation']}}))
        tests.append({'test': num, 'title': title, 'subject': subj, 'date': head.get('DATE', '').strip() or None,
                      'count': len(qs), 'scored': sum(1 for q in qs if q['answer']), 'file': None, '_qs': qs})
        series_total += len(qs)
    if len({t['test'] for t in tests}) != len(tests):
        errors.append('two test files have the same test number')

    for w in warnings:
        print('warning:', w)
    if errors:
        for e in errors:
            print('ERROR:', e)
        print(f'\n{len(errors)} error(s) – nothing was written. Fix them and run again.')
        sys.exit(1)

    # ---- write
    for sub in ('bank', 'series'):
        (OUT / sub).mkdir(parents=True, exist_ok=True)
        for old in (OUT / sub).glob('*.json'):
            old.unlink()
    today = date.today().isoformat()
    for b in bank_meta:
        b['file'] = write_hashed(OUT / 'bank', b['subject'], {'subject': b['subject'], 'questions': b.pop('_qs')})
    for t in tests:
        t['file'] = write_hashed(OUT / 'series', f"t{t['test']:03d}", {'test': t['test'], 'title': t['title'], 'subject': t['subject'], 'questions': t.pop('_qs')})
    ver = lambda x: hashlib.md5(json.dumps(x, sort_keys=True).encode()).hexdigest()[:10]
    (OUT / 'bank' / 'index.json').write_text(json.dumps({'version': ver(bank_meta), 'generated': today, 'total': bank_total, 'subjects': bank_meta}, ensure_ascii=False, indent=1), encoding='utf-8')
    (OUT / 'series' / 'index.json').write_text(json.dumps({'version': ver(tests), 'generated': today, 'total': series_total, 'tests': tests}, ensure_ascii=False, indent=1), encoding='utf-8')
    (OUT / 'subjects.json').write_text(json.dumps(subjects, ensure_ascii=False, indent=1), encoding='utf-8')
    manifest = {'version': ver([bank_meta, tests]), 'generated': today, 'questions': bank_total + series_total,
                'bank': bank_total, 'series': series_total, 'tests': len(tests)}
    (OUT / 'manifest.json').write_text(json.dumps(manifest, indent=1), encoding='utf-8')
    print(f'Question Bank: {bank_total} questions in {len(bank_meta)} subjects ' +
          ', '.join(f"{b['subject']} {b['count']}" for b in bank_meta))
    print(f'Test Series: {len(tests)} tests, {series_total} questions')


if __name__ == '__main__':
    main()
