# -*- coding: utf-8 -*-
"""
MaxUps Quiz — Chunked Offline Database Compiler & Google Sheets Sync
- Reads from Google Sheets (GCP_SA_KEY / service-account.json / local gsheets CLI fallback)
  or local JSON files (data/m1..m3_science_aksorn/*.json + data/mock_syllabus_226.json).
- Supports partial compilation by --subject, --level, or --set without overwriting untouched chunks.
- Splits questions into small Cloudflare/GitHub-friendly JS chunks under data/maxup/*.js
  and outputs a lightweight loader in quiz-data-offline.js.
"""

import argparse
import base64
import csv
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from collections import OrderedDict
from datetime import datetime
from pathlib import Path

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

BASE_DIR = Path(__file__).resolve().parent
CONFIG_PATH = BASE_DIR / 'quiz-banks.json'
SYLLABUS_CSV_PATH = BASE_DIR / 'data' / 'taxonomy_syllabus.csv'
CLOUDFLARE_MAX_BYTES = 24 * 1024 * 1024

TRACK_ORDER = ['คณิตศาสตร์', 'ฟิสิกส์', 'เคมี', 'ชีววิทยา', 'วิทย์โลกฯ']
SUBJECT_SLUGS = {
    'คณิตศาสตร์': 'math',
    'ฟิสิกส์': 'physics',
    'เคมี': 'chemistry',
    'ชีววิทยา': 'biology',
    'วิทย์โลกฯ': 'earth',
}
LEVEL_SLUGS = {
    'ม.ต้น': 'junior',
    'ม.ปลาย': 'senior',
}

def load_config():
    if CONFIG_PATH.exists():
        return json.loads(CONFIG_PATH.read_text(encoding='utf-8'))
    return {
        'spreadsheetId': '1gTkKAz62B4-RpExxngYxj1m0vmOY0Vz6AfYejxphPtA',
        'gasScriptId': '1EyBbGI2A_DgajQhwQlEfreRmAkoCIWcnozKxULoC78gwSiklrPXX5wIY',
        'gasWebAppUrl': 'https://script.google.com/macros/s/AKfycbw6tVxZ6IAtm8MaFTPs96UXt7d9IXzEsH1PWrH4GfVDeSglCk6_tO6NmWvBKhVmbEzddQ/exec',
        'syllabusTab': 'Taxonomy_Syllabus',
        'questionTabs': ['Questions', 'Mock_Questions'],
        'chunkDir': 'data/maxup',
        'maxChunkBytes': 10 * 1024 * 1024,
    }


def infer_level_group(grade_or_level):
    g = str(grade_or_level or '').strip()
    return 'ม.ปลาย' if g in ('ม.4', 'ม.5', 'ม.6', 'ม.ปลาย') else 'ม.ต้น'


def infer_source_group(q):
    combined = ' '.join(str(q.get(k) or '') for k in ('id', 'source', 'examType', 'examYear', 'year', 'topicName'))
    if re.match(r'^MOCK-', str(q.get('id') or ''), re.I) or 'จำลอง MaxUp' in combined:
        return 'mock'
    if re.search(r'ipst|สสวท|sswt', combined, re.I):
        return 'ipst'
    if re.search(r'อักษร', combined, re.I) or re.match(r'^SC[123]-', str(q.get('id') or ''), re.I):
        return 'aksorn'
    return 'other'


def sheet_questions(config, tab_dicts, tabs):
    questions = []
    config['audit'] = {}
    mapping = {entry['tab']: entry for entry in config['tabMap']}
    for tab in tabs:
        rows = tab_dicts[tab]
        if rows and not {'id', 'question', 'questionType', 'status'} <= rows[0].keys():
            raise ValueError(f'{tab}: missing question headers')
        config['audit'][tab] = {
            'total': len(rows),
            'held': [r.get('id') for r in rows if r.get('status', '').lower() != 'ready']
        }
        meta = mapping[tab]
        for row in rows:
            questions.append(dict(row, track=meta['subject'], levelGroup=meta['level'], sourceTab=tab))
    return questions


def build_syllabus_catalog_from_rows(rows):
    catalog = {}
    titles = {}
    for row in rows:
        if not any(row.values()):
            continue
        track, level, number, tid, title, sub = (
            str(row.get(key) or '').strip()
            for key in ('track', 'levelGroup', 'chapterNumber', 'topicId', 'topicName', 'subtopicName')
        )
        if not all((track, level, tid, title, sub)) or not number.isdigit():
            print(f'[WARN] Taxonomy_Syllabus: incomplete row {tid} {title}')
            continue
        topic = catalog.setdefault(tid, {
            'track': track, 'levelGroup': level, 'courseName': row.get('courseName', ''),
            'chapterNumber': int(number), 'topicName': title, 'topicId': tid, 'subtopics': []
        })
        if (topic['track'], topic['levelGroup'], topic['chapterNumber'], topic['topicName']) != (
                track, level, int(number), title):
            print(f'[WARN] Taxonomy_Syllabus: inconsistent topicId {tid}')
            continue
        if titles.setdefault((track, level, title), tid) != tid or sub in topic['subtopics']:
            print(f'[WARN] Taxonomy_Syllabus: duplicate entry {tid} {sub}')
            continue
        topic['subtopics'].append(sub)
    if not catalog:
        print('[WARN] No syllabus, using sheet topics')
    return list(catalog.values())


def load_legacy_links():
    with (BASE_DIR / 'data' / 'legacy_topic_links.csv').open(encoding='utf-8-sig', newline='') as source:
        return {row['id']: row for row in csv.DictReader(source)}


def _match_topic(question, topics, links):
    # Only unchanged historical F-I tuples may use the migration table.
    tid = question['topicId']
    topic = topics.get(tid)
    tab = question['sourceTab']
    old = links.get(question['id'])
    signature = (tab, question['unitNum'], tid, question['topicName'], question['subtopic'])
    if old and (not tab or signature == tuple(old[k] for k in (
            'sourceTab', 'unitNum', 'topicId', 'topicName', 'subtopicName'))):
        topic = topics.get(old['targetTopicId'])
        if not topic:
            raise ValueError(f"{question['id']}: retired taxonomy link {old['targetTopicId']}")
        question['legacyTopic'] = True
    elif not topic or (
        question['track'] != topic['track'] or question['levelGroup'] != topic['levelGroup']
        or str(question['unitNum']) != str(topic['chapterNumber'])
        or question['topicName'] != topic['topicName']
        or question['subtopic'] not in topic['subtopics']
    ):
        raise ValueError(f"{tab} {question['id']}: F/G/H/I must match the same Taxonomy_Syllabus row (F/G/H/J)")
    question['sourceTrack'] = question['track']
    question.update({key: topic[key] for key in ('track', 'levelGroup', 'chapterNumber', 'topicId', 'topicName')})
    question['unitNum'] = str(topic['chapterNumber'])
    question['category'] = question['sheetName'] = topic['topicName']


def assign_topic(question, topics, links):
    try:
        _match_topic(question, topics, links)
    except ValueError as error:
        question["taxonomyPending"] = True
        print(f"[WARN] {error} - using sheet topic {question['topicName']}")


def load_local_syllabus_catalog():
    if not SYLLABUS_CSV_PATH.exists():
        return []
    with open(SYLLABUS_CSV_PATH, 'r', encoding='utf-8-sig') as f:
        return build_syllabus_catalog_from_rows(csv.DictReader(f))


def normalize_question_row(raw, item_counter=1):
    # Accept both raw JSON/Sheet format and already-compiled format
    choices = raw.get('choices')
    if not isinstance(choices, list) or not choices:
        choices = [raw.get(f'choice{i}') for i in range(1, 6)]
        choices = [str(c).strip() for c in choices if c is not None and str(c).strip()]
    else:
        choices = [str(c).strip() for c in choices if c is not None and str(c).strip()]

    status = str(raw.get('status') or '').strip().lower()
    if raw.get('sourceTab') and status != 'ready':
        print(f"[HOLD] {raw.get('id')} {status or 'missing status'}")
        return None
    if status in ('draft', 'disabled', 'hidden', 'deleted', 'need_figure'):
        return None
    q_text = str(raw.get('question') or '').strip()
    cat_name = str(raw.get('topicName') or raw.get('category') or '').strip()
    grade = raw.get('level') or raw.get('grade') or ''
    track = raw.get('track') or raw.get('subjectName') or ''
    source_group = raw.get('sourceGroup') or infer_source_group(raw)
    unit = str(raw.get('unitNum') or raw.get('chapterNumber') or '')
    ch_num = int(unit) if unit.isdigit() else 99
    if not cat_name:
        cat_name = "ยังไม่ระบุบท"
    if not raw.get('id') or not q_text or not cat_name:
        raise ValueError(f"Missing ID, question or topicName: {raw.get('id')}")
    kind = raw.get('questionType') or 'mcq'
    answer_text = str(raw.get('answerText') or raw.get('shortAnswer') or '').strip()
    ans_1based = None
    if kind in ('short', 'short_answer'):
        if not answer_text:
            raise ValueError(f"{raw['id']}: empty short answer")
        choices = []
    elif kind == 'mcq':
        if raw.get('sourceTab') and any(raw.get(f'choice{i}') in ('', None) for i in range(1, 5)):
            raise ValueError(f"{raw['id']}: incomplete choices O-R")
        answers = [int(raw[key]) + offset for key, offset in
                   [('answerIndex', 1), ('answerChoiceNo', 0), ('answer', 0)]
                   if raw.get(key) not in (None, '')]
        if not 2 <= len(choices) <= 5 or len(set(answers)) != 1 or not 1 <= answers[0] <= len(choices):
            raise ValueError(f"{raw['id']}: inconsistent answer index")
        ans_1based = answers[0]
        if raw.get('sourceTab') and (len(answers) < 2 or choices[ans_1based - 1] != answer_text):
            raise ValueError(f"{raw['id']}: check columns S/T/U")
    else:
        raise ValueError(f"{raw['id']}: unknown type {kind}")

    expl = str(raw.get('explanation') or '').strip()
    tip = str(raw.get('tip') or '').strip()
    if tip and 'เคล็ดลับพี่ติว' not in expl:
        expl = (expl + '<br><br><b>เคล็ดลับพี่ติว:</b> ' + tip) if expl else ('<b>เคล็ดลับพี่ติว:</b> ' + tip)
    if '<br>' not in expl:
        expl = expl.replace('\n', '<br>')

    q_img = str(raw.get('questionImage') or raw.get('imagePath') or raw.get('image') or '').strip()
    if q_img and not q_img.startswith('http') and not (BASE_DIR / q_img).exists():
        raise ValueError(f"{raw['id']}: missing image {q_img}")

    lv_group = str(raw.get('levelGroup') or '').strip() or infer_level_group(grade)

    return {
        'id': str(raw['id']).strip(),
        'sheetName': cat_name,
        **{key: raw.get(key, '') for key in (
            'sourceTab', 'subjectId', 'subjectName', 'volume', 'unitNum', 'topicId',
            'questionPattern', 'skill', 'solutionSteps', 'diagram', 'difficulty', 'source', 'figureNote', 'hasFigure', 'status', 'commercialStatus')},
        'topicName': cat_name,
        'questionType': 'short' if kind == 'short_answer' else kind,
        'answerText': answer_text,
        **({'shortAnswer': answer_text, 'acceptedAnswers': [answer_text]} if not choices else {}),
        'itemNo': int(raw.get('itemNo') or item_counter),
        'category': cat_name,
        'subtopic': str(raw.get('subtopic') or raw.get('subtopicName') or '').strip(),
        'track': track,
        'grade': grade,
        'levelGroup': lv_group,
        'chapterNumber': ch_num,
        'sourceGroup': source_group,
        'caseContext': str(raw.get('caseContext') or '').strip(),
        'question': q_text,
        'questionImage': q_img,
        'choices': choices,
        'answer': ans_1based,
        'explanation': expl,
        'answerImage': str(raw.get('answerImage') or '').strip(),
        'note': str(raw.get('note') or raw.get('source') or '').strip(),
        'examType': str(raw.get('examType') or '').strip(),
        'examYear': str(raw.get('examYear') or raw.get('year') or '').strip(),
        'caseGroupId': str(raw.get('caseGroupId') or '').strip(),
        'caseOrder': int(raw.get('caseOrder') or 0),
        'caseType': str(raw.get('caseType') or '').strip(),
    }


# ---------------------------------------------------------------------------
# Google Sheets Fetching (Service Account or local gsheets CLI fallback)
# ---------------------------------------------------------------------------
def _load_gcp_sa_credentials():
    raw_secret = os.environ.get('GCP_SA_KEY', '').strip()
    info = None
    if raw_secret:
        try:
            info = json.loads(raw_secret)
        except json.JSONDecodeError:
            decoded = base64.b64decode(raw_secret).decode('utf-8')
            info = json.loads(decoded)
    else:
        for candidate in ('service-account.json', 'gcp-sa-key.json'):
            p = BASE_DIR / candidate
            if p.exists():
                info = json.loads(p.read_text(encoding='utf-8'))
                break
    if not info:
        return None
    from google.oauth2 import service_account
    return service_account.Credentials.from_service_account_info(
        info, scopes=['https://www.googleapis.com/auth/spreadsheets.readonly']
    )


def _rows_to_dicts(values):
    if not values or len(values) < 2:
        return []
    headers = [str(h or '').strip().lstrip('\ufeff') for h in values[0]]
    out = []
    for row in values[1:]:
        if not any(str(cell or '').strip() for cell in row):
            continue
        padded = list(row) + [''] * max(0, len(headers) - len(row))
        d = {headers[i]: str(padded[i] if padded[i] is not None else '').strip() for i in range(len(headers)) if headers[i]}
        out.append(d)
    return out


def select_tabs_for_filter(config, subject='ALL', level='ALL'):
    tab_map = config.get('tabMap')
    if isinstance(tab_map, list) and tab_map:
        selected = [
            entry['tab'] for entry in tab_map
            if (subject == 'ALL' or entry.get('subject') == subject)
            and (level == 'ALL' or entry.get('level') == level)
        ]
        if selected:
            return selected
    return list(config.get('questionTabs', ['Questions', 'Mock_Questions']))


def fetch_sheets_data(config, write_syllabus_csv=True, subject='ALL', level='ALL'):
    spreadsheet_id = config['spreadsheetId']
    syl_tab = config.get('syllabusTab', 'Taxonomy_Syllabus')
    q_tabs = select_tabs_for_filter(config, subject=subject, level=level)

    creds = None
    try:
        creds = _load_gcp_sa_credentials()
    except ImportError as exc:
        if os.environ.get('GCP_SA_KEY'):
            raise RuntimeError('Missing google-auth / google-api-python-client packages') from exc

    tab_dicts = {}
    if creds is not None:
        from googleapiclient.discovery import build
        api = build('sheets', 'v4', credentials=creds, cache_discovery=False)
        meta = api.spreadsheets().get(spreadsheetId=spreadsheet_id, fields='sheets(properties(title))').execute(num_retries=3)
        has_syllabus = any(sh['properties']['title'] == syl_tab for sh in meta['sheets'])
        all_tabs = ([syl_tab] if has_syllabus else []) + list(q_tabs)
        ranges = [f"'{t.replace(chr(39), chr(39)*2)}'!A1:AE" for t in all_tabs]
        resp = api.spreadsheets().values().batchGet(spreadsheetId=spreadsheet_id, ranges=ranges).execute(num_retries=3)
        for tab_name, vr in zip(all_tabs, resp.get('valueRanges', [])):
            tab_dicts[tab_name] = _rows_to_dicts(vr.get('values', []))
        print(f'  [SHEETS API] Downloaded {len(all_tabs)} tabs via Service Account')
    else:
        # Local workstation fallback using authenticated `gsheets` CLI
        gsheets_bin = shutil.which('gsheets')
        if not gsheets_bin:
            raise RuntimeError('Neither GCP_SA_KEY/service-account.json nor local `gsheets` CLI is available.')
        all_tabs = [syl_tab] + list(q_tabs)
        for tab_name in all_tabs:
            rng = f"'{tab_name.replace(chr(39), chr(39)*2)}'!A1:AE"
            cmd = [gsheets_bin, 'readonly', 'read', spreadsheet_id, rng, '--json']
            res = subprocess.run(cmd, capture_output=True, text=True, encoding='utf-8', errors='replace')
            if res.returncode != 0 or not res.stdout.strip():
                if tab_name == syl_tab:
                    print('[WARN] Cannot read syllabus, using sheet topics')
                    continue
                raise RuntimeError(f'gsheets read failed for tab {tab_name}: {res.stderr or res.stdout}')
            values = json.loads(res.stdout)
            if isinstance(values, dict) and 'values' in values:
                values = values['values']
            tab_dicts[tab_name] = _rows_to_dicts(values)
        print(f'  [GSHEETS CLI] Downloaded {len(all_tabs)} tabs via local account')

    syl_rows = tab_dicts.get(syl_tab, [])
    if write_syllabus_csv and syl_rows:
        config['syllabus_rows'] = syl_rows

    return sheet_questions(config, tab_dicts, q_tabs), build_syllabus_catalog_from_rows(syl_rows)


def save_syllabus(syl_rows):
    if syl_rows:
        SYLLABUS_CSV_PATH.parent.mkdir(parents=True, exist_ok=True)
        fieldnames = list(syl_rows[0].keys())
        with open(SYLLABUS_CSV_PATH, 'w', encoding='utf-8-sig', newline='') as f:
            w = csv.DictWriter(f, fieldnames=fieldnames)
            w.writeheader()
            w.writerows(syl_rows)
        print(f'  [SAVED] Updated {SYLLABUS_CSV_PATH.relative_to(BASE_DIR)} ({len(syl_rows)} rows)')



def load_local_questions():
    rows = []
    json_paths = [
        BASE_DIR / 'data' / 'm1_science_aksorn' / 'm1_science_thinking_mcq.json',
        BASE_DIR / 'data' / 'm2_science_aksorn' / 'm2_science_thinking_mcq.json',
        BASE_DIR / 'data' / 'm3_science_aksorn' / 'm3_science_thinking_mcq.json',
        BASE_DIR / 'data' / 'mock_syllabus_226.json',
    ]
    for path in json_paths:
        if not path.exists():
            print(f'  [SKIP] Not found: {path}')
            continue
        data = json.loads(path.read_text(encoding='utf-8'))
        print(f'  [LOAD] {path.name}: {len(data)} questions')
        rows.extend(data)
    return rows


def load_existing_compiled_questions(config):
    chunk_dir = BASE_DIR / config.get('chunkDir', 'data/maxup')
    questions = []
    if chunk_dir.is_dir():
        for js_file in sorted(chunk_dir.glob('*.js')):
            text = js_file.read_text(encoding='utf-8')
            m = re.match(r'^window\.__QUIZ_MAXUP_CHUNK__\(\s*\d+\s*,\s*([\s\S]+?)\s*\)\s*;?\s*$', text.strip())
            if not m:
                continue
            by_cat = json.loads(m.group(1))
            for _, qs in by_cat.items():
                if isinstance(qs, list):
                    questions.extend(qs)
    if questions:
        return questions

    # Fallback: single-file legacy quiz-data-offline.js
    legacy = BASE_DIR / 'quiz-data-offline.js'
    if legacy.exists():
        for line in legacy.read_text(encoding='utf-8').splitlines():
            if line.startswith('window.QUIZ_OFFLINE_DB = '):
                payload = line[len('window.QUIZ_OFFLINE_DB = '):].rstrip(';')
                return json.loads(payload)
    return []


def matches_filter(q, subject='ALL', level='ALL', exam_set='ALL'):
    if subject != 'ALL' and (q.get('sourceTrack') or q.get('track')) != subject:
        return False
    if level != 'ALL' and q.get('levelGroup') != level:
        return False
    if exam_set != 'ALL' and q.get('sourceGroup') != exam_set:
        return False
    return True


def write_chunked_output(config, normalized_questions, syllabus_catalog, source_label, check_only=False):
    ids = [q['id'] for q in normalized_questions]
    if len(set(ids)) != len(ids):
        raise ValueError('Duplicate question IDs')
    scopes = {}
    for q in normalized_questions:
        scopes.setdefault(q['topicName'], set()).add((q['track'], q['levelGroup']))
    for q in normalized_questions:
        title = q['topicName']
        if len(scopes[title]) > 1:
            title += f" · {q['track']} {q['levelGroup']}"
        q['category'] = q['sheetName'] = title

    categories_map = OrderedDict()
    for q in normalized_questions:
        cat = q['category']
        if cat not in categories_map:
            categories_map[cat] = {
                'name': cat,
                'count': 0,
                'track': q['track'],
                'grade': q['grade'],
                'levelGroup': q['levelGroup'],
                'chapterNumber': q['chapterNumber'],
                'sourceGroup': q['sourceGroup'],
                'questions': []
            }
        categories_map[cat]['chapterNumber'] = min(categories_map[cat]['chapterNumber'], q['chapterNumber'])
        q['itemNo'] = categories_map[cat]['count'] + 1
        categories_map[cat]['questions'].append(q)
        categories_map[cat]['count'] += 1

    sorted_cats = sorted(
        categories_map.values(),
        key=lambda c: (
            TRACK_ORDER.index(c['track']) if c['track'] in TRACK_ORDER else 99,
            c['chapterNumber'],
            c['name']
        )
    )

    cat_meta = [
        {
            'name': c['name'],
            'topicName': c['questions'][0]['topicName'],
            'topicId': c['questions'][0]['topicId'],
            'count': c['count'],
            'track': c['track'],
            'grade': c['grade'],
            'levelGroup': c['levelGroup'],
            'chapterNumber': c['chapterNumber'],
            'sourceGroup': c['sourceGroup'],
        }
        for c in sorted_cats
    ]
    category_order = [c['name'] for c in sorted_cats]

    # Group questions into small chunks by (subject_slug, level_slug, sourceGroup)
    max_chunk_bytes = int(config.get('maxChunkBytes', 10 * 1024 * 1024))
    grouped_buckets = OrderedDict()
    for c in sorted_cats:
        subj_slug = SUBJECT_SLUGS.get(c['track'], 'science')
        for q in c['questions']:
            lv_slug = LEVEL_SLUGS.get(q.get('levelGroup'), 'junior')
            src_slug = re.sub(r'[^a-z0-9_]+', '_', str(q.get('sourceGroup') or 'other').lower())
            base_key = f'{subj_slug}_{lv_slug}_{src_slug}'
            if base_key not in grouped_buckets:
                grouped_buckets[base_key] = OrderedDict()
            grouped_buckets[base_key].setdefault(c['name'], []).append(q)

    # Split any oversized bucket and verify Cloudflare limit
    final_chunks = []  # (filename, OrderedDict(cat -> qs))
    for base_key, by_cat in grouped_buckets.items():
        curr_map = OrderedDict()
        part_no = 1
        for cname, qlist in by_cat.items():
            curr_map[cname] = qlist
            est_bytes = len(json.dumps(curr_map, ensure_ascii=False, separators=(',', ':')).encode('utf-8'))
            if est_bytes >= max_chunk_bytes and len(curr_map) > 1:
                popped = curr_map.pop(cname)
                final_chunks.append((f'{base_key}_p{part_no}.js', curr_map))
                part_no += 1
                curr_map = OrderedDict([(cname, popped)])
        fname = f'{base_key}.js' if part_no == 1 else f'{base_key}_p{part_no}.js'
        final_chunks.append((fname, curr_map))

    chunk_rel_dir = config.get('chunkDir', 'data/maxup').strip('/')
    chunk_dir = BASE_DIR / chunk_rel_dir
    from datetime import timezone, timedelta
    now_str = datetime.now(timezone(timedelta(hours=7))).strftime('%Y-%m-%d %H:%M:%S')
    total_q = sum(c['count'] for c in sorted_cats)

    print(f'\n[SUMMARY] {total_q} questions across {len(cat_meta)} topics -> {len(final_chunks)} chunks:')
    chunk_urls = []
    written_payloads = []

    for idx, (fname, cat_dict) in enumerate(final_chunks):
        payload = json.dumps(cat_dict, ensure_ascii=False, separators=(',', ':'))
        chunk_text = f'window.__QUIZ_MAXUP_CHUNK__({idx},{payload});\n'
        chunk_bytes = chunk_text.encode('utf-8')
        if len(chunk_bytes) >= CLOUDFLARE_MAX_BYTES:
            raise ValueError(f'{fname} exceeds Cloudflare 24 MiB limit!')
        h8 = hashlib.sha256(chunk_bytes).hexdigest()[:8]
        q_cnt = sum(len(v) for v in cat_dict.values())
        print(f'  - {chunk_rel_dir}/{fname} ({len(chunk_bytes) / 1024:.1f} KB, {q_cnt} ข้อ, h={h8})')
        chunk_urls.append(f'{chunk_rel_dir}/{fname}?h={h8}')
        written_payloads.append((fname, chunk_bytes))

    if check_only:
        print('\n[CHECK ONLY] Validation passed. No files modified.')
        return

    # Prepare manifest before replacing any files.
    # Write lightweight manifest + parallel chunk loader to quiz-data-offline.js
    compact = lambda obj: json.dumps(obj, ensure_ascii=False, separators=(',', ':'))
    loader_js = f'''/** MaxUps Quiz - Offline Chunked Database Loader
 * Total Questions: {total_q} across {len(cat_meta)} Syllabus Topics ({len(chunk_urls)} chunks)
 * Build Timestamp: {now_str} (UTC+7)
 * Build Source: {source_label}
 */
window.QUIZ_GOOGLE_SHEET_ID = {json.dumps(config['spreadsheetId'])};
window.QUIZ_GAS_SCRIPT_ID = {json.dumps(config.get('gasScriptId', ''))};
window.QUIZ_GAS_WEBAPP_URL = {json.dumps(config.get('gasWebAppUrl', ''))};
window.QUIZ_BUILD_TIMESTAMP = {json.dumps(now_str, ensure_ascii=False)};
window.QUIZ_BUILD_SOURCE = {json.dumps(source_label, ensure_ascii=False)};
window.QUIZ_TOTAL_QUESTIONS = {total_q};
window.QUIZ_SHEET_AUDIT = {compact(config.get('audit', {}))};
window.MAXUPS_SYLLABUS = {compact(syllabus_catalog)};
window.QUIZ_OFFLINE_CATEGORIES = {compact(cat_meta)};
window.QUIZ_OFFLINE_CHUNKS = {compact(chunk_urls)};
window.QUIZ_OFFLINE_LOADED = false;
window.QUIZ_OFFLINE_ERROR = null;
window.QUIZ_OFFLINE_QUESTIONS = {{}};
window.QUIZ_OFFLINE_DB = [];

(() => {{
  const categoryOrder = {compact(category_order)};
  let chunks = window.QUIZ_OFFLINE_CHUNKS || [];
  const received = new Array(chunks.length);
  let loaded = 0;
  let settled = false;
  let resolveReady, rejectReady;

  window.QUIZ_OFFLINE_READY = new Promise((resolve, reject) => {{
    resolveReady = resolve;
    rejectReady = reject;
  }});

  function finalize() {{
    const byCat = Object.create(null);
    for (let idx = 0; idx < received.length; idx++) {{
      const catMap = received[idx] || {{}};
      for (const [name, rows] of Object.entries(catMap)) {{
        if (!Array.isArray(rows)) continue;
        if (!byCat[name]) byCat[name] = [];
        for (const q of rows) byCat[name].push(q);
      }}
    }}
    window.QUIZ_OFFLINE_QUESTIONS = Object.fromEntries(
      categoryOrder.map(name => [name, byCat[name] || []])
    );
    window.QUIZ_OFFLINE_DB = Object.values(window.QUIZ_OFFLINE_QUESTIONS).flat();
    window.QUIZ_OFFLINE_CATEGORIES = window.QUIZ_OFFLINE_CATEGORIES.filter(c=>byCat[c.name]?.length);
    window.QUIZ_TOTAL_QUESTIONS = window.QUIZ_OFFLINE_DB.length;
    window.QUIZ_OFFLINE_LOADED = true;
    settled = true;
    resolveReady(window.QUIZ_OFFLINE_DB);
    if (typeof window.dispatchEvent === 'function') {{
      window.dispatchEvent(new CustomEvent('quiz-offline-ready', {{
        detail: {{ total: window.QUIZ_OFFLINE_DB.length }}
      }}));
    }}
  }}

  if (!chunks.length) {{
    finalize();
    return;
  }}

  window.__QUIZ_MAXUP_CHUNK__ = (idx, catMap) => {{
    if (settled || idx < 0 || idx >= chunks.length) return;
    if (received[idx] === undefined) loaded += 1;
    received[idx] = catMap;
    if (loaded === chunks.length) finalize();
  }};

  const parent = document.head || document.documentElement;
  const isFileProto = typeof location !== 'undefined' && location.protocol === 'file:';
  const scriptBase = (document.currentScript && document.currentScript.src) || (typeof location !== 'undefined' ? location.href : '');

  const loadChunk = (url, attempt) => {{
    const s = document.createElement('script');
    s.async = true;
    const rawRel = isFileProto ? url.split('?')[0] : url;
    const resolved = scriptBase ? new URL(rawRel, scriptBase).href : rawRel;
    s.src = attempt > 0 && !isFileProto ? `${{resolved}}${{resolved.includes('?') ? '&' : '?'}}_r=${{attempt}}` : resolved;
    s.onerror = () => {{
      s.remove();
      if (attempt < 1 && !isFileProto) {{
        loadChunk(url, attempt + 1);
      }} else if (!settled) {{
        settled = true;
        const err = new Error(`Failed to load MaxUp quiz chunk: ${{rawRel}}`);
        window.QUIZ_OFFLINE_ERROR = err.message;
        rejectReady(err);
      }}
    }};
    parent.appendChild(s);
  }};

  if(window.MaxAccess) window.MaxAccess.select(chunks).then(allowed=>{{
    for (let i=0;i<chunks.length;i++) if(!allowed.includes(chunks[i])) window.__QUIZ_MAXUP_CHUNK__(i,{{}});
    for(const url of allowed)loadChunk(url,0);
  }});
  else for (const url of chunks) loadChunk(url, 0);
}})();
'''
    loader_bytes = loader_js.encode('utf-8')
    if len(loader_bytes) >= CLOUDFLARE_MAX_BYTES:
        raise ValueError('quiz-data-offline.js exceeds Cloudflare 24 MiB limit!')

    chunk_dir.mkdir(parents=True, exist_ok=True)
    paper_index = {q['id']: url for url, (_, groups) in zip(chunk_urls, final_chunks)
                   for rows in groups.values() for q in rows}
    (chunk_dir / 'paper-index.json').write_text(compact(paper_index), encoding='utf-8')
    keep_names = {fname for fname, _ in written_payloads}
    for fname, chunk_bytes in written_payloads:
        tmp = chunk_dir / (fname + '.tmp')
        tmp.write_bytes(chunk_bytes)
        tmp.replace(chunk_dir / fname)

    out_path = BASE_DIR / 'quiz-data-offline.js'
    tmp_out = BASE_DIR / 'quiz-data-offline.js.tmp'
    tmp_out.write_bytes(loader_bytes)
    tmp_out.replace(out_path)
    for existing in chunk_dir.glob('*.js'):
        if existing.name not in keep_names:
            existing.unlink()


    sw_path = BASE_DIR / 'sw.js'
    if sw_path.exists():
        build_id = datetime.now().strftime('%Y%m%d-%H%M%S')
        sw_text = sw_path.read_text(encoding='utf-8')
        new_sw = re.sub(
            r"const DATA_BUILD_ID\s*=\s*'[^']*';",
            f"const DATA_BUILD_ID = '{build_id}';",
            sw_text
        )
        if new_sw != sw_text:
            sw_path.write_text(new_sw, encoding='utf-8')

    print(f'\n[OK] Wrote {out_path.name} ({len(loader_bytes) / 1024:.1f} KB) + {len(written_payloads)} chunks in {chunk_rel_dir}/')


def compile_db(source='local', subject='ALL', level='ALL', exam_set='ALL', check_only=False):
    config = load_config()
    print(f'[START] MaxUps Quiz Compiler | source={source} | subject={subject} | level={level} | set={exam_set} | check={check_only}')

    if source == 'sheets':
        raw_rows, syllabus_catalog = fetch_sheets_data(config, write_syllabus_csv=(not check_only), subject=subject, level=level)
        source_label = 'MaxUps Google Sheets (Chunked)'
    else:
        raw_rows = load_local_questions()
        syllabus_catalog = load_local_syllabus_catalog()
        source_label = 'MaxUps Local Bank (Chunked)'

    if exam_set != 'ALL':
        config.pop('audit', None)
    topics = {t['topicId']: t for t in syllabus_catalog}
    links = load_legacy_links()
    fresh_questions = []
    for raw in raw_rows:
        q = normalize_question_row(raw, 1)
        if not q:
            continue
        if not matches_filter(q, subject, level, exam_set):
            continue
        assign_topic(q, topics, links)
        fresh_questions.append(q)

    is_partial = (subject != 'ALL' or level != 'ALL' or exam_set != 'ALL')
    if is_partial:
        existing = load_existing_compiled_questions(config)
        if any('topicName' not in q for q in existing):
            raise RuntimeError('Full Sheets build required before partial update')
        if not existing:
            raise RuntimeError('No existing compiled chunks found for partial update. Run with --subject ALL --level ALL --set ALL first.')
        if not fresh_questions:
            raise RuntimeError(f'Refusing partial update with 0 matching questions for ({subject}, {level}, {exam_set}).')
        kept = [q for q in existing if not matches_filter(q, subject, level, exam_set)]
        for q in kept:
            topic = topics.get(q['topicId'])
            if not topic or any(q.get(key) != topic[key] for key in (
                    'track', 'levelGroup', 'chapterNumber', 'topicName')):
                print(f"[WARN] {q['id']} outside selected tabs, keeping previous topic")
        merged = kept + fresh_questions
        print(f'  [MERGE] Replaced {len(existing) - len(kept)} -> {len(fresh_questions)} matching questions (total {len(merged)})')
    else:
        if not fresh_questions:
            raise RuntimeError('No valid questions found to compile!')
        merged = fresh_questions

    write_chunked_output(config, merged, syllabus_catalog, source_label, check_only=check_only)
    if not check_only and config.get('syllabus_rows'):
        save_syllabus(config['syllabus_rows'])


def run_interactive_menu():
    print('============================================================')
    print('  MaxUps Quiz — Compile & Chunk Database Tool')
    print('============================================================')
    print('  1) ดึงข้อสอบสดจาก Google Sheets แล้ว Compile ทั้งหมด')
    print('  2) ดึงข้อสอบสดจาก Google Sheets เฉพาะบางวิชา')
    print('  3) ตรวจสอบข้อมูลจาก Google Sheets อย่างเดียว (--check)')
    print('  4) Compile จากไฟล์ JSON ในเครื่อง (--source local)')
    choice = input('\nเลือกเมนู [1-4]: ').strip()

    subj = 'ALL'
    lv = 'ALL'
    src = 'sheets'
    chk = False

    if choice == '2':
        print('\nเลือกวิชา: ' + ', '.join(TRACK_ORDER))
        s = input('พิมพ์ชื่อวิชา (หรือปล่อยว่าง = ALL): ').strip()
        if s in TRACK_ORDER:
            subj = s
        l = input('ระดับชั้น (ALL / ม.ต้น / ม.ปลาย) [ALL]: ').strip()
        if l in ('ม.ต้น', 'ม.ปลาย'):
            lv = l
    elif choice == '3':
        chk = True
    elif choice == '4':
        src = 'local'

    compile_db(source=src, subject=subj, level=lv, check_only=chk)


def main():
    parser = argparse.ArgumentParser(description='MaxUps Quiz Chunked Database Compiler')
    parser.add_argument('--source', choices=['local', 'sheets'], default='sheets', help='Source of question rows')
    parser.add_argument('--subject', default='ALL', help='Filter by subject (ALL or คณิตศาสตร์/ฟิสิกส์/เคมี/ชีววิทยา/วิทย์โลกฯ)')
    parser.add_argument('--level', default='ALL', help='Filter by levelGroup (ALL, ม.ต้น, ม.ปลาย)')
    parser.add_argument('--set', dest='exam_set', default='ALL', help='Filter by sourceGroup (ALL, aksorn, mock, ipst, other)')
    parser.add_argument('--check', action='store_true', help='Validate only without writing output files')
    parser.add_argument('--menu', action='store_true', help='Launch interactive Thai menu')
    args = parser.parse_args()

    if args.menu:
        run_interactive_menu()
    else:
        compile_db(
            source=args.source,
            subject=args.subject,
            level=args.level,
            exam_set=args.exam_set,
            check_only=args.check,
        )


if __name__ == '__main__':
    main()
