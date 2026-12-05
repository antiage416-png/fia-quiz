"""선생님 모드 집계 도구 (/teacher-* 명령이 공유한다).

학생 명단(teacher.local/roster.json)의 닉네임으로 플레이 기록을 모아 학생별·카테고리별로 집계한다.
기록은 읽기만 한다. 결과는 stdout에 JSON으로 출력하고, 명령 파일(.claude/commands/teacher-*.md)이 표로 정리한다.

사용법:
  python scripts/teacher.py roster   [--roster PATH]
  python scripts/teacher.py collect  [--roster PATH] [--period ALL|WEEK|<N>d] [--files F1.json F2.json ...]
  python scripts/teacher.py students [--roster PATH]
  python scripts/teacher.py compare  [--roster PATH]
  python scripts/teacher.py alerts   [--roster PATH] [--inactive-days 7] [--low-acc 0.5]
  python scripts/teacher.py html     [--roster PATH] [--out teacher.local/reports/teacher_report.html]
  python scripts/teacher.py export   [--input teacher.local/reports/teacher_report.html] [--format csv|pdf|both]
                                     [--out-dir teacher.local/exports]

html은 students·compare·alerts 결과를 한 HTML로 만든다(표마다 data-export 속성). export는 그 HTML만 읽어
표마다 CSV(UTF-8 BOM)를, 또는 Edge/Chrome 헤드리스 인쇄로 PDF를 만든다(브라우저 경로는 TEACHER_PDF_BROWSER로 지정 가능).

종료 코드: 0 성공, 1 입력·데이터 오류(메시지는 stderr의 JSON {"error": ...}), 2 네트워크·서버 오류.
표준 라이브러리만 쓴다. Supabase 키는 출력하지 않는다.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import statistics
import sys
import urllib.error
import urllib.parse
import urllib.request
from collections import defaultdict
from datetime import datetime, timedelta, timezone

KST = timezone(timedelta(hours=9))
CATEGORIES = ['BASIC', 'VALUATION', 'FINANCE', 'LAW_ETHICS']
BOARDS = ['MIXED', *CATEGORIES]
NICKNAME_RE = re.compile(r'^[가-힣A-Za-z0-9]{2,12}$')
QUESTIONS_PER_GAME = 20
DEFAULT_ROSTER = 'teacher.local/roster.json'
CACHE_PATH = 'teacher.local/cache/records.json'
REPORT_HTML = 'teacher.local/reports/teacher_report.html'   # 최신 HTML 보고서 (teacher-report가 덮어쓴다)
EXPORT_DIR = 'teacher.local/exports'

# lib/scoring.ts · lib/recordStore.ts의 scoreRangeFor와 같은 규칙
BASE_POINTS, MAX_TIME_BONUS, STREAK_BONUS, STREAK_BONUS_FROM = 100, 50, 20, 3

# 경고 기준 (alerts)
MIN_QUESTIONS_FOR_ACC = 20      # 전체 정답률 판단 최소 문제 수
MIN_QUESTIONS_FOR_CAT = 10      # 카테고리 정답률 판단 최소 문제 수
TREND_WINDOW = 3                # 최근 3판 vs 그 전 3판
TREND_DROP = 0.15               # 정답률 15%p 이상 하락

# 상대평가 등급: 기록 있는 학생 n명 중 석차 r(동점은 가장 높은 석차)일 때 r/n이 기준 이하인 첫 등급.
# (상위 비율 %, 등급) — 정수 비교(r × 100 <= 비율 × n)로 경계값 오차를 피한다.
GRADE_CUTOFFS = [(20, 'A'), (40, 'B'), (70, 'C'), (100, 'D')]
GRADES = [g for _, g in GRADE_CUTOFFS]


class Fail(Exception):
    def __init__(self, message: str, code: int = 1):
        super().__init__(message)
        self.code = code


def out(obj) -> None:
    print(json.dumps(obj, ensure_ascii=False, indent=2))


def now_kst() -> datetime:
    return datetime.now(KST)


def fmt_kst(dt: datetime | None) -> str | None:
    return dt.astimezone(KST).strftime('%Y-%m-%d %H:%M') if dt else None


def parse_time(s: str) -> datetime:
    dt = datetime.fromisoformat(s.replace('Z', '+00:00'))
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def score_range(c: int) -> tuple[int, int]:
    streak = max(0, c - (STREAK_BONUS_FROM - 1))
    return c * BASE_POINTS, c * (BASE_POINTS + MAX_TIME_BONUS) + streak * STREAK_BONUS


# ---------- 명단 ----------

def load_roster(path: str) -> dict:
    if not os.path.exists(path):
        raise Fail(f'명단 파일이 없다: {path} (/teacher-roster add 로 만든다)')
    try:
        roster = json.load(open(path, encoding='utf-8'))
    except json.JSONDecodeError as e:
        raise Fail(f'명단 JSON 오류: {e}')
    problems = []
    students = roster.get('students')
    if not isinstance(students, list) or not students:
        raise Fail('명단에 students 배열이 없거나 비어 있다')
    names, owner = set(), {}
    for i, s in enumerate(students):
        name = s.get('name')
        nicks = s.get('nicknames')
        if not isinstance(name, str) or not name.strip():
            problems.append(f'{i}번째 학생: name 없음')
            continue
        if name in names:
            problems.append(f'이름 중복: {name}')
        names.add(name)
        if not isinstance(nicks, list) or not nicks:
            problems.append(f'{name}: nicknames 없음')
            continue
        for n in nicks:
            if not isinstance(n, str) or not NICKNAME_RE.match(n):
                problems.append(f'{name}: 닉네임 형식 오류 {n!r} (한글·영문·숫자 2~12자)')
            elif n in owner and owner[n] != name:
                problems.append(f'닉네임 {n}이 {owner[n]}와 {name}에게 중복 배정됨')
            else:
                owner[n] = name
        if 'group' in s and not isinstance(s['group'], str):
            problems.append(f'{name}: group은 문자열이어야 한다')
    if problems:
        raise Fail('명단 검증 실패: ' + '; '.join(problems))
    roster['_owner'] = owner
    return roster


# ---------- 기록 수집 ----------

def period_start(period: str) -> datetime | None:
    p = period.upper()
    if p == 'ALL':
        return None
    now = now_kst()
    if p == 'WEEK':  # lib/leaderboard.ts weekStartSeoul: Asia/Seoul 월요일 00:00
        monday = (now - timedelta(days=now.weekday())).replace(hour=0, minute=0, second=0, microsecond=0)
        return monday
    m = re.fullmatch(r'(\d{1,3})D', p)
    if m and int(m.group(1)) >= 1:
        return now - timedelta(days=int(m.group(1)))
    raise Fail(f'기간 값 오류: {period} (ALL | WEEK | <N>d)')


def read_env() -> dict:
    env = {}
    if os.path.exists('.env.local'):
        for line in open('.env.local', encoding='utf-8'):
            line = line.strip()
            if line and not line.startswith('#') and '=' in line:
                k, v = line.split('=', 1)
                env[k.strip()] = v.strip().strip('"').strip("'")
    return env


def fetch_supabase(since: datetime | None) -> list[dict]:
    env = read_env()
    url, key = env.get('VITE_SUPABASE_URL'), env.get('VITE_SUPABASE_ANON_KEY')
    if not (url and key):
        raise Fail('Supabase 설정 없음: .env.local에 VITE_SUPABASE_URL·VITE_SUPABASE_ANON_KEY가 없으면 --files로 내보낸 기록 파일을 지정한다')
    headers = {'apikey': key, 'Authorization': f'Bearer {key}'}
    cols = 'id,nickname,mode,category,score,correct_count,total_time_sec,category_stats,created_at'
    rows, off = [], 0
    while True:
        q = {'select': cols, 'order': 'created_at.asc,id.asc', 'limit': '1000', 'offset': str(off)}
        if since:
            q['created_at'] = 'gte.' + since.astimezone(timezone.utc).isoformat().replace('+00:00', 'Z')
        req = urllib.request.Request(f'{url}/rest/v1/scores?{urllib.parse.urlencode(q)}', headers=headers)
        try:
            page = json.load(urllib.request.urlopen(req, timeout=20))
        except urllib.error.HTTPError as e:
            hint = ' (마이그레이션 실행 여부 확인)' if e.code == 404 else ''
            raise Fail(f'Supabase HTTP {e.code}: {e.read()[:200].decode("utf-8", "replace")}{hint}', 2)
        except (urllib.error.URLError, TimeoutError) as e:
            raise Fail(f'Supabase 연결 실패: {e}', 2)
        rows += page
        off += len(page)
        if len(page) < 1000:
            break
    return [
        {
            'id': r['id'], 'nickname': r['nickname'], 'mode': r['mode'], 'category': r['category'],
            'score': r['score'], 'correctCount': r['correct_count'], 'totalTimeSec': r['total_time_sec'],
            'categoryStats': r['category_stats'] or {}, 'createdAt': r['created_at'],
        }
        for r in rows
    ]


def read_files(paths: list[str], since: datetime | None) -> list[dict]:
    """브라우저 localStorage('fia-quiz:records:v1')에서 내보낸 GameRecord[] 파일들. id가 없어 내용으로 중복 제거."""
    seen, rows = set(), []
    for p in paths:
        if not os.path.exists(p):
            raise Fail(f'기록 파일 없음: {p}')
        try:
            data = json.load(open(p, encoding='utf-8'))
        except json.JSONDecodeError as e:
            raise Fail(f'기록 파일 JSON 오류 ({p}): {e}')
        if isinstance(data, str):  # copy(localStorage.getItem(...))를 문자열째 저장한 경우
            data = json.loads(data)
        if not isinstance(data, list):
            raise Fail(f'기록 파일 형식 오류 ({p}): GameRecord 배열이 아니다')
        for r in data:
            need = ['nickname', 'mode', 'score', 'correctCount', 'totalTimeSec', 'categoryStats', 'createdAt']
            if not isinstance(r, dict) or any(k not in r for k in need):
                raise Fail(f'기록 파일 형식 오류 ({p}): 필드 누락 {r!r:.120}')
            sig = (r['nickname'], r['createdAt'], r['score'], r['correctCount'])
            if sig in seen:
                continue
            seen.add(sig)
            rows.append({**r, 'id': r.get('id') or f'file:{len(rows)}', 'category': r.get('category')})
    if since:
        rows = [r for r in rows if parse_time(r['createdAt']) >= since]
    return sorted(rows, key=lambda r: r['createdAt'])


def cmd_collect(a) -> None:
    roster = load_roster(a.roster)
    since = period_start(a.period)
    source = 'files' if a.files else 'supabase'
    rows = read_files(a.files, since) if a.files else fetch_supabase(since)
    owner = roster['_owner']
    mine = [r for r in rows if r['nickname'] in owner]
    played = {owner[r['nickname']] for r in mine}
    names = [s['name'] for s in roster['students']]
    cache = {
        'collectedAt': now_kst().isoformat(timespec='seconds'),
        'period': a.period.upper(),
        'periodStart': since.isoformat(timespec='seconds') if since else None,
        'source': source if source == 'supabase' else {'files': a.files},
        'records': [{**r, 'student': owner[r['nickname']]} for r in mine],
    }
    os.makedirs(os.path.dirname(CACHE_PATH), exist_ok=True)
    with open(CACHE_PATH, 'w', encoding='utf-8') as f:
        json.dump(cache, f, ensure_ascii=False, indent=1)
    out({
        'cache': CACHE_PATH, 'collectedAt': fmt_kst(now_kst()), 'period': cache['period'],
        'periodStartKst': fmt_kst(since), 'source': source,
        'totalRecords': len(rows), 'rosterRecords': len(mine), 'outsideRosterRecords': len(rows) - len(mine),
        'students': len(names), 'studentsWithRecords': len(played),
        'studentsWithoutRecords': [n for n in names if n not in played],
    })


# ---------- 집계 ----------

def load_cache() -> dict:
    if not os.path.exists(CACHE_PATH):
        raise Fail(f'수집 결과 없음: {CACHE_PATH} (먼저 collect)')
    return json.load(open(CACHE_PATH, encoding='utf-8'))


def acc(c: int, t: int) -> float | None:
    return round(c / t, 4) if t else None


def per_student(roster: dict, records: list[dict]) -> list[dict]:
    by = defaultdict(list)
    for r in records:
        by[r['student']].append(r)
    now = now_kst()
    result = []
    for s in roster['students']:
        rs = sorted(by.get(s['name'], []), key=lambda r: r['createdAt'])
        cat = {c: [0, 0] for c in CATEGORIES}
        q_total = 0
        for r in rs:
            for c, v in (r['categoryStats'] or {}).items():
                if c in cat:
                    cat[c][0] += v['correct']
                    cat[c][1] += v['total']
                    q_total += v['total']
        game_acc = [acc(r['correctCount'], sum(v['total'] for v in r['categoryStats'].values()) or QUESTIONS_PER_GAME) for r in rs]
        trend = None
        if len(rs) >= TREND_WINDOW + 1:
            recent = game_acc[-TREND_WINDOW:]
            prev = game_acc[-2 * TREND_WINDOW:-TREND_WINDOW]
            trend = round(statistics.mean(recent) - statistics.mean(prev), 4)
        boards = defaultdict(list)
        for r in rs:
            boards['MIXED' if r['mode'] == 'MIXED' else r['category']].append(r['score'])
        last = parse_time(rs[-1]['createdAt']) if rs else None
        suspicious = []
        for r in rs:
            lo, hi = score_range(r['correctCount'])
            if not lo <= r['score'] <= hi:
                suspicious.append({'id': r['id'], 'reason': f"점수 {r['score']}가 정답 {r['correctCount']}개 범위({lo}~{hi}) 밖"})
            elif r['correctCount'] >= 15 and r['totalTimeSec'] < r['correctCount'] * 3:
                suspicious.append({'id': r['id'], 'reason': f"정답 {r['correctCount']}개를 {r['totalTimeSec']}초에 풂"})
        result.append({
            'name': s['name'], 'group': s.get('group'), 'nicknames': s['nicknames'],
            'games': len(rs),
            'questions': q_total,
            'avgScore': round(statistics.mean(r['score'] for r in rs), 1) if rs else None,
            'bestScore': max((r['score'] for r in rs), default=None),
            'bestMixedScore': max(boards.get('MIXED', []), default=None),
            'avgCorrect': round(statistics.mean(r['correctCount'] for r in rs), 2) if rs else None,
            'accuracy': acc(sum(v[0] for v in cat.values()), q_total),
            'secPerQuestion': round(sum(r['totalTimeSec'] for r in rs) / q_total, 2) if q_total else None,
            'categories': {c: {'correct': v[0], 'total': v[1], 'accuracy': acc(*v)} for c, v in cat.items()},
            'boards': {b: {'games': len(v), 'best': max(v), 'avg': round(statistics.mean(v), 1)} for b, v in boards.items()},
            'firstPlayedKst': fmt_kst(parse_time(rs[0]['createdAt'])) if rs else None,
            'lastPlayedKst': fmt_kst(last),
            'daysSinceLast': (now - last).days if last else None,
            'recentGameAccuracy': game_acc[-6:],
            'trend': trend,
            'suspicious': suspicious,
        })
    # 순위: 정답률 → 평균 점수 → 판 수 (기록 없는 학생은 순위·등급 없음)
    ranked = sorted([x for x in result if x['games']], key=lambda x: (-x['accuracy'], -x['avgScore'], -x['games']))
    n = len(ranked)
    prev_key, tie_rank = None, 0
    for i, x in enumerate(ranked, 1):
        x['rank'] = i
        # 등급용 석차: 정답률과 평균 점수가 같으면 동점 (판 수는 실력 지표가 아니므로 제외)
        key = (x['accuracy'], x['avgScore'])
        if key != prev_key:
            tie_rank, prev_key = i, key
        x['gradeRank'] = tie_rank
        x['topPercent'] = round(tie_rank / n * 100, 1)
        x['grade'] = grade_for(tie_rank, n)
    for x in result:
        x.setdefault('rank', None)
        x.setdefault('gradeRank', None)
        x.setdefault('topPercent', None)
        x.setdefault('grade', None)
    return result


def grade_for(rank: int, n: int) -> str:
    for pct, grade in GRADE_CUTOFFS:
        if rank * 100 <= pct * n:
            return grade
    return GRADES[-1]


def build_students(a) -> dict:
    roster = load_roster(a.roster)
    cache = load_cache()
    stu = per_student(roster, cache['records'])
    played = [x for x in stu if x['games']]
    return {
        'collectedAtKst': fmt_kst(datetime.fromisoformat(cache['collectedAt'])), 'period': cache['period'],
        'className': roster.get('className'),
        'class': {
            'students': len(stu), 'played': len(played),
            'games': sum(x['games'] for x in stu),
            'avgAccuracy': round(statistics.mean(x['accuracy'] for x in played), 4) if played else None,
            'medianAccuracy': round(statistics.median(x['accuracy'] for x in played), 4) if played else None,
            'avgScore': round(statistics.mean(x['avgScore'] for x in played), 1) if played else None,
            'smallSample': len(played) < 5 or sum(x['games'] for x in stu) < 30,
            'gradeCutoffs': {g: (f'상위 {pct}%' if pct < 100 else f'하위 {100 - GRADE_CUTOFFS[-2][0]}%')
                             for pct, g in GRADE_CUTOFFS},
            'gradeCounts': {g: sum(1 for x in played if x['grade'] == g) for g in GRADES},
        },
        'students': sorted(stu, key=lambda x: (x['rank'] is None, x['rank'] or 0, x['name'])),
    }


def cmd_students(a) -> None:
    out(build_students(a))


def build_compare(a) -> dict:
    roster = load_roster(a.roster)
    cache = load_cache()
    stu = [x for x in per_student(roster, cache['records']) if x['games']]
    class_cat = {}
    for c in CATEGORIES:
        cc = sum(x['categories'][c]['correct'] for x in stu)
        tt = sum(x['categories'][c]['total'] for x in stu)
        class_cat[c] = {'correct': cc, 'total': tt, 'accuracy': acc(cc, tt),
                        'studentsWithData': sum(1 for x in stu if x['categories'][c]['total'])}
    matrix = []
    for x in stu:
        row = {'name': x['name'], 'group': x['group'], 'rank': x['rank'], 'grade': x['grade'],
               'accuracy': x['accuracy'], 'cells': {}}
        scored = []
        for c in CATEGORIES:
            v = x['categories'][c]
            ca = class_cat[c]['accuracy']
            diff = round(v['accuracy'] - ca, 4) if v['accuracy'] is not None and ca is not None else None
            row['cells'][c] = {**v, 'diffFromClass': diff, 'enough': v['total'] >= MIN_QUESTIONS_FOR_CAT}
            if v['total'] >= MIN_QUESTIONS_FOR_CAT:
                scored.append((v['accuracy'], c))
        row['strongest'] = max(scored)[1] if len(scored) >= 2 else None
        row['weakest'] = min(scored)[1] if len(scored) >= 2 else None
        matrix.append(row)
    groups = defaultdict(list)
    for x in stu:
        groups[x['group'] or '(모둠 없음)'].append(x)
    group_rows = []
    for g, xs in sorted(groups.items()):
        cats = {}
        for c in CATEGORIES:
            cc = sum(x['categories'][c]['correct'] for x in xs)
            tt = sum(x['categories'][c]['total'] for x in xs)
            cats[c] = acc(cc, tt)
        group_rows.append({'group': g, 'students': len(xs), 'games': sum(x['games'] for x in xs),
                           'avgAccuracy': round(statistics.mean(x['accuracy'] for x in xs), 4), 'categories': cats})
    boards = {}
    for b in BOARDS:
        entries = [(x['name'], x['boards'][b]['best']) for x in stu if b in x['boards']]
        boards[b] = [{'name': n, 'best': s} for n, s in sorted(entries, key=lambda e: -e[1])]
    return {
        'collectedAtKst': fmt_kst(datetime.fromisoformat(cache['collectedAt'])), 'period': cache['period'],
        'minQuestionsPerCell': MIN_QUESTIONS_FOR_CAT,
        'classCategories': class_cat, 'matrix': sorted(matrix, key=lambda r: r['rank']),
        'groups': group_rows, 'boardBest': boards,
    }


def cmd_compare(a) -> None:
    out(build_compare(a))


def build_alerts(a) -> dict:
    roster = load_roster(a.roster)
    cache = load_cache()
    stu = per_student(roster, cache['records'])
    alerts = []

    def add(name, kind, level, detail):
        alerts.append({'name': name, 'type': kind, 'level': level, 'detail': detail})

    for x in stu:
        n = x['name']
        if not x['games']:
            add(n, 'NO_RECORD', 'high', f"기간({cache['period']}) 안 기록 없음")
            continue
        if x['daysSinceLast'] is not None and x['daysSinceLast'] >= a.inactive_days:
            add(n, 'INACTIVE', 'medium', f"마지막 플레이 {x['lastPlayedKst']} ({x['daysSinceLast']}일 전)")
        if x['questions'] >= MIN_QUESTIONS_FOR_ACC and x['accuracy'] < a.low_acc:
            add(n, 'LOW_ACCURACY', 'high', f"전체 정답률 {x['accuracy']:.0%} ({x['questions']}문제)")
        for c, v in x['categories'].items():
            if v['total'] >= MIN_QUESTIONS_FOR_CAT and v['accuracy'] < a.low_acc:
                add(n, 'WEAK_CATEGORY', 'medium', f"{c} 정답률 {v['accuracy']:.0%} ({v['total']}문제)")
        if x['trend'] is not None and x['trend'] <= -TREND_DROP:
            add(n, 'DECLINING', 'medium', f"최근 {TREND_WINDOW}판 정답률이 그 전 {TREND_WINDOW}판보다 {abs(x['trend']):.0%}p 낮음")
        for s in x['suspicious']:
            add(n, 'SUSPICIOUS', 'low', f"{s['reason']} (id {s['id']})")
    order = {'high': 0, 'medium': 1, 'low': 2}
    return {
        'collectedAtKst': fmt_kst(datetime.fromisoformat(cache['collectedAt'])), 'period': cache['period'],
        'criteria': {'inactiveDays': a.inactive_days, 'lowAccuracy': a.low_acc,
                     'minQuestionsForAccuracy': MIN_QUESTIONS_FOR_ACC, 'minQuestionsForCategory': MIN_QUESTIONS_FOR_CAT,
                     'trendWindow': TREND_WINDOW, 'trendDrop': TREND_DROP},
        'alerts': sorted(alerts, key=lambda x: (order[x['level']], x['name'], x['type'])),
        'studentsWithoutAlerts': sorted({x['name'] for x in stu} - {al['name'] for al in alerts}),
    }


def cmd_alerts(a) -> None:
    out(build_alerts(a))


def cmd_roster(a) -> None:
    roster = load_roster(a.roster)
    out({
        'path': a.roster, 'className': roster.get('className'),
        'students': len(roster['students']),
        'nicknames': len(roster['_owner']),
        'groups': sorted({s.get('group') or '(모둠 없음)' for s in roster['students']}),
        'list': [{'name': s['name'], 'nicknames': s['nicknames'], 'group': s.get('group')} for s in roster['students']],
    })


# ---------- HTML 보고서 ----------

EXPORT_TABLES = ['students', 'categories', 'groups', 'alerts']  # HTML 표의 data-export 값 = CSV 파일 접미사
LEVEL_LABELS = {'high': '높음', 'medium': '중간', 'low': '낮음'}


def category_labels() -> dict:
    """src/lib/categories.ts의 CATEGORY_LABELS. 읽지 못하면 코드를 그대로 쓴다."""
    labels = {c: c for c in CATEGORIES}
    path = 'src/lib/categories.ts'
    if os.path.exists(path):
        src = open(path, encoding='utf-8').read()
        block = re.search(r'CATEGORY_LABELS[^{]*\{(.*?)\}', src, re.S)
        if block:
            for code, label in re.findall(r"(\w+):\s*'([^']*)'", block.group(1)):
                if code in labels:
                    labels[code] = label
    return labels


def pct(v, digits=1) -> str:
    return '—' if v is None else f'{v * 100:.{digits}f}%'


def num(v) -> str:
    if v is None:
        return '—'
    return f'{v:,.0f}' if float(v).is_integer() else f'{v:,.1f}'


def html_table(export: str, headers: list[str], rows: list[list], caption: str, left: tuple = ()) -> str:
    """left: 왼쪽 정렬할 열 번호(0부터). 나머지 열은 가운데 정렬."""
    import html as h
    head = ''.join(f'<th>{h.escape(str(c))}</th>' for c in headers)
    td = lambda i, c: f'<td class="l">{h.escape(str(c))}</td>' if i in left else f'<td>{h.escape(str(c))}</td>'
    body = ''.join('<tr>' + ''.join(td(i, c) for i, c in enumerate(r)) + '</tr>' for r in rows)
    if not rows:
        body = f'<tr><td colspan="{len(headers)}">해당 없음</td></tr>'
    return (f'<table data-export="{export}"><caption>{h.escape(caption)}</caption>'
            f'<thead><tr>{head}</tr></thead><tbody>{body}</tbody></table>')


def build_html(a) -> str:
    import html as h
    s, c, al = build_students(a), build_compare(a), build_alerts(a)
    labels = category_labels()
    cls = s['class']
    title = f"{s['className'] or '반'} 성적 보고서"
    trend = lambda t: '—' if t is None else ('▲ ' if t >= 0.05 else '▼ ' if t <= -0.05 else '') + f'{t * 100:+.0f}%p'

    students = [[x['rank'] or '—', x['grade'] or '—', '—' if x['topPercent'] is None else f"{x['topPercent']:g}%",
                 x['name'], x['group'] or '', x['games'], pct(x['accuracy']), num(x['avgScore']), num(x['bestScore']),
                 num(x['avgCorrect']), '—' if x['secPerQuestion'] is None else f"{x['secPerQuestion']:.1f}",
                 trend(x['trend']), x['lastPlayedKst'] or '—'] for x in s['students']]
    cats = []
    for r in c['matrix']:
        cells = []
        for code in CATEGORIES:
            v = r['cells'][code]
            mark = '' if v['enough'] else '*'
            diff = '' if v['diffFromClass'] is None else f" ({v['diffFromClass'] * 100:+.0f})"
            cells.append('—' if v['accuracy'] is None else f"{pct(v['accuracy'], 0)}{mark}{diff}")
        cats.append([r['rank'], r['grade'], r['name'], *cells, pct(r['accuracy']),
                     labels.get(r['strongest'], '—') if r['strongest'] else '—',
                     labels.get(r['weakest'], '—') if r['weakest'] else '—'])
    cats.append(['', '', '반 평균', *[pct(c['classCategories'][code]['accuracy'], 0) for code in CATEGORIES], '', '', ''])
    groups = [[g['group'], g['students'], g['games'], pct(g['avgAccuracy']),
               *[pct(g['categories'][code], 0) for code in CATEGORIES]] for g in c['groups']]
    name_group = {x['name']: x['group'] or '' for x in s['students']}
    alerts = [[LEVEL_LABELS[x['level']], x['name'], name_group.get(x['name'], ''), x['type'], x['detail']] for x in al['alerts']]

    grade_rows = ''.join(
        f"<tr><td>{g}</td><td>{h.escape(cls['gradeCutoffs'][g])}</td><td>{cls['gradeCounts'][g]}</td>"
        f"<td class=\"l\">{h.escape(', '.join(x['name'] for x in s['students'] if x['grade'] == g))}</td></tr>" for g in GRADES)
    no_rec = [x['name'] for x in s['students'] if not x['games']]
    grade_rows += f"<tr><td>—</td><td>기록 없음</td><td>{len(no_rec)}</td><td class=\"l\">{h.escape(', '.join(no_rec))}</td></tr>"
    small = ('<p class="note">참여 학생이 5명 미만이거나 30판 미만이라 비교·등급이 흔들릴 수 있다.</p>'
             if cls['smallSample'] else '')

    css = """
    body{font-family:'Malgun Gothic','Apple SD Gothic Neo','Noto Sans KR',sans-serif;color:#1e293b;margin:24px;font-size:13px}
    h1{font-size:20px;margin:0 0 4px} h2{font-size:15px;margin:22px 0 6px;border-bottom:2px solid #6366f1;padding-bottom:3px}
    .meta{color:#475569;margin:0 0 4px} .note{color:#b45309;margin:4px 0}
    table{border-collapse:collapse;width:100%;margin:6px 0 10px;page-break-inside:auto}
    caption{text-align:left;font-weight:600;padding:2px 0}
    th,td{border:1px solid #cbd5e1;padding:3px 6px;text-align:center;white-space:nowrap}
    th{background:#eef2ff} tr{page-break-inside:avoid} td.l{text-align:left}
    @page{size:A4 landscape;margin:12mm}
    """
    cat_heads = [labels[code] for code in CATEGORIES]
    return f"""<!DOCTYPE html>
<html lang="ko"><head><meta charset="utf-8"><title>{h.escape(title)}</title>
<meta name="generator" content="scripts/teacher.py html"><style>{css}</style></head><body>
<h1>{h.escape(title)}</h1>
<p class="meta">기준 {s['collectedAtKst']} KST · 기간 {s['period']} · 학생 {cls['students']}명 중 {cls['played']}명 참여 · 총 {cls['games']}판 · 반 평균 정답률 {pct(cls['avgAccuracy'])} (중앙값 {pct(cls['medianAccuracy'])}) · 평균 점수 {num(cls['avgScore'])}</p>
{small}
<h2>1. 등급 분포 (상위 비율 기준 상대평가)</h2>
<table data-export="grades"><thead><tr><th>등급</th><th>기준</th><th>인원</th><th>학생</th></tr></thead><tbody>{grade_rows}</tbody></table>
<h2>2. 학생별 성적</h2>
{html_table('students', ['순위', '등급', '상위', '이름', '모둠', '판 수', '정답률', '평균 점수', '최고 점수', '평균 정답(/20)', '문제당 초', '추세', '마지막 플레이(KST)'], students, '정답률 → 평균 점수 → 판 수 순', left=(3,))}
<h2>3. 과목별 비교</h2>
{html_table('categories', ['순위', '등급', '이름', *cat_heads, '전체', '강점', '약점'], cats, '괄호는 반 평균 대비 %p, * = 문제 10개 미만', left=(2,))}
{html_table('groups', ['모둠', '학생', '판 수', '평균 정답률', *cat_heads], groups, '모둠별 비교', left=(0,))}
<h2>4. 관심 학생</h2>
{html_table('alerts', ['수준', '이름', '모둠', '신호', '내용'], alerts, left=(1, 4), caption=f"기준: 미접속 {al['criteria']['inactiveDays']}일 · 정답률 {al['criteria']['lowAccuracy']:.0%}")}
<p class="meta">기록에는 문제별 정답 여부가 없어 문제 단위 분석은 하지 않는다. 학생 실명이 포함된 문서이므로 외부에 게시하지 않는다.</p>
</body></html>
"""


def cmd_html(a) -> None:
    doc = build_html(a)
    os.makedirs(os.path.dirname(a.out) or '.', exist_ok=True)
    with open(a.out, 'w', encoding='utf-8') as f:
        f.write(doc)
    found = TableReader.read(a.out)
    missing = [t for t in EXPORT_TABLES if t not in found]
    if missing:
        raise Fail(f'HTML 재확인 실패: 표 {missing} 없음 ({a.out})')
    out({'html': a.out, 'bytes': os.path.getsize(a.out),
         'tables': {k: len(v['rows']) for k, v in found.items()}})


# ---------- 내보내기 (HTML → CSV / PDF) ----------

class TableReader:
    """HTML에서 data-export 속성이 있는 표를 읽는다 (표준 라이브러리 html.parser)."""

    @staticmethod
    def read(path: str) -> dict:
        from html.parser import HTMLParser

        tables: dict = {}

        class P(HTMLParser):
            def __init__(self):
                super().__init__()
                self.cur = None
                self.row = None
                self.cell = None
                self.in_head = False

            def handle_starttag(self, tag, attrs):
                d = dict(attrs)
                if tag == 'table' and d.get('data-export'):
                    self.cur = tables.setdefault(d['data-export'], {'headers': [], 'rows': []})
                elif self.cur is None:
                    return
                elif tag == 'thead':
                    self.in_head = True
                elif tag == 'tr':
                    self.row = []
                elif tag in ('td', 'th'):
                    self.cell = []

            def handle_endtag(self, tag):
                if self.cur is None:
                    return
                if tag in ('td', 'th') and self.cell is not None:
                    self.row.append(''.join(self.cell).strip())
                    self.cell = None
                elif tag == 'tr' and self.row is not None:
                    if self.in_head:
                        self.cur['headers'] = self.row
                    elif not (len(self.row) == 1 and self.row[0] == '해당 없음'):
                        self.cur['rows'].append(self.row)
                    self.row = None
                elif tag == 'thead':
                    self.in_head = False
                elif tag == 'table':
                    self.cur = None

            def handle_data(self, data):
                if self.cell is not None:
                    self.cell.append(data)

        if not os.path.exists(path):
            raise Fail(f'HTML 보고서 없음: {path} (/teacher-report 로 먼저 만든다)')
        P().feed(open(path, encoding='utf-8').read())
        return tables


def unique_path(path: str) -> str:
    base, ext = os.path.splitext(path)
    n, cand = 2, path
    while os.path.exists(cand):
        cand, n = f'{base}-{n}{ext}', n + 1
    return cand


def find_browser() -> str | None:
    import shutil
    env = os.environ.get('TEACHER_PDF_BROWSER')
    if env and os.path.exists(env):
        return env
    cands = [
        r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe',
        r'C:\Program Files\Microsoft\Edge\Application\msedge.exe',
        r'C:\Program Files\Google\Chrome\Application\chrome.exe',
        r'C:\Program Files (x86)\Google\Chrome\Application\chrome.exe',
        os.path.expandvars(r'%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe'),
        '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
        '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    ]
    for c in cands:
        if os.path.exists(c):
            return c
    for name in ['msedge', 'microsoft-edge', 'google-chrome', 'chromium', 'chromium-browser', 'chrome']:
        if shutil.which(name):
            return shutil.which(name)
    return None


def export_pdf(src: str, dst: str) -> dict:
    import pathlib
    import subprocess
    import tempfile
    browser = find_browser()
    if not browser:
        raise Fail('PDF 변환용 브라우저(Edge/Chrome)를 찾지 못했다. TEACHER_PDF_BROWSER 환경 변수로 경로를 지정한다')
    uri = pathlib.Path(os.path.abspath(src)).as_uri()
    last_err = ''
    for headless in ('--headless=new', '--headless'):
        with tempfile.TemporaryDirectory() as prof:
            cmd = [browser, headless, '--disable-gpu', '--no-first-run', '--no-pdf-header-footer',
                   f'--user-data-dir={prof}', f'--print-to-pdf={os.path.abspath(dst)}', uri]
            try:
                r = subprocess.run(cmd, capture_output=True, text=True, timeout=90)
                last_err = (r.stderr or r.stdout)[-300:]
            except subprocess.TimeoutExpired:
                last_err = '시간 초과(90초)'
        if os.path.exists(dst) and os.path.getsize(dst) > 1000:
            with open(dst, 'rb') as f:
                if f.read(5) == b'%PDF-':
                    return {'pdf': dst, 'bytes': os.path.getsize(dst), 'browser': os.path.basename(browser)}
    raise Fail(f'PDF 생성 실패 ({os.path.basename(browser)}): {last_err.strip() or "출력 파일 없음"}')


def cmd_export(a) -> None:
    import csv
    src = a.input
    tables = TableReader.read(src)
    missing = [t for t in EXPORT_TABLES if t not in tables]
    if missing:
        raise Fail(f'teacher.py html이 만든 보고서가 아니거나 손상됨: 표 {missing} 없음 ({src})')
    os.makedirs(a.out_dir, exist_ok=True)
    stamp = now_kst().strftime('%Y%m%d-%H%M')
    base = f"{a.out_dir.rstrip('/').rstrip(chr(92))}/{os.path.splitext(os.path.basename(src))[0]}_{stamp}"
    result = {'input': src, 'outputs': []}
    if a.format in ('csv', 'both'):
        for name in [t for t in ['grades', *EXPORT_TABLES] if t in tables]:
            t = tables[name]
            path = unique_path(f'{base}_{name}.csv')
            with open(path, 'w', encoding='utf-8-sig', newline='') as f:  # BOM: 엑셀에서 한글 깨짐 방지
                w = csv.writer(f)
                w.writerow(t['headers'])
                w.writerows(t['rows'])
            # 재확인: 다시 읽어 행 수 비교
            with open(path, encoding='utf-8-sig', newline='') as f:
                back = list(csv.reader(f))
            if len(back) != len(t['rows']) + 1:
                raise Fail(f'CSV 재확인 실패: {path} (행 수 {len(back) - 1} ≠ {len(t["rows"])})')
            result['outputs'].append({'csv': path, 'table': name, 'rows': len(t['rows'])})
    if a.format in ('pdf', 'both'):
        result['outputs'].append(export_pdf(src, unique_path(f'{base}.pdf')))
    out(result)


def main() -> None:
    p = argparse.ArgumentParser(description='선생님 모드 집계')
    p.add_argument('command', choices=['roster', 'collect', 'students', 'compare', 'alerts', 'html', 'export'])
    p.add_argument('--roster', default=DEFAULT_ROSTER)
    p.add_argument('--period', default='ALL')
    p.add_argument('--files', nargs='*')
    p.add_argument('--inactive-days', type=int, default=7)
    p.add_argument('--low-acc', type=float, default=0.5)
    p.add_argument('--out', default=REPORT_HTML)
    p.add_argument('--input', default=REPORT_HTML)
    p.add_argument('--format', choices=['csv', 'pdf', 'both'], default='csv')
    p.add_argument('--out-dir', default=EXPORT_DIR)
    a = p.parse_args()
    try:
        {'roster': cmd_roster, 'collect': cmd_collect, 'students': cmd_students,
         'compare': cmd_compare, 'alerts': cmd_alerts, 'html': cmd_html, 'export': cmd_export}[a.command](a)
    except Fail as e:
        print(json.dumps({'error': str(e)}, ensure_ascii=False), file=sys.stderr)
        sys.exit(e.code)


if __name__ == '__main__':
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8')
        sys.stderr.reconfigure(encoding='utf-8')
    main()
