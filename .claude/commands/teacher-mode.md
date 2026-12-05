---
description: 선생님 모드 통합 실행 — 명단 확인 → 기록 수집 → 학생별 성적 → 과목별 비교 → 관심 학생 → 보고서 저장 → (선택) CSV·PDF 내보내기를 한 번에 수행한다 (단계 실패 시 즉시 중단)
argument-hint: "[기간: ALL | WEEK | <N>d] [내보내기: csv | pdf | both] [기록 파일 경로 …]"
allowed-tools: Bash(python:*), Read, Write, Edit, Glob
---

선생님 모드의 개별 명령을 **정해진 순서로 한 번에** 실행해, 여러 학생의 성적을 한눈에 비교할 수 있게 만든다.
각 단계의 세부 절차와 보고 형식은 해당 명령 파일에 있다. 단계를 시작할 때 그 파일을 Read로 읽고 그대로 따른다. 이 파일에는 순서, 단계 사이의 연결, 중단 규칙만 적는다.

| 단계 | 명령 파일 | 하는 일 |
|---|---|---|
| 1. 명단 확인 | `.claude/commands/teacher-roster.md` (`check`) | 명단이 있고 형식이 맞는지 검사 |
| 2. 기록 수집 | `python scripts/teacher.py collect` | 기간 안의 기록을 모아 `teacher.local/cache/records.json`에 저장 |
| 3. 학생별 성적 | `.claude/commands/teacher-scores.md` | 순위 · 정답률 · 점수 · 추세 표 |
| 4. 과목별 비교 | `.claude/commands/teacher-compare.md` | 학생 × 카테고리 표, 모둠 비교, 보드별 순위 |
| 5. 관심 학생 | `.claude/commands/teacher-alert.md` (기본 기준 7일 · 50%) | 경고 학생과 지도 제안 |
| 6. 보고서 저장 | `.claude/commands/teacher-report.md` | `teacher.local/reports/`에 마크다운·HTML(`teacher_report.html`) 저장, 직전 보고서와 비교 |
| 7. 내보내기 (선택) | `.claude/commands/export-report.md` | 6단계 HTML을 CSV(표별)·PDF로 `teacher.local/exports/`에 저장. 내보내기 인자를 줄 때만 실행 |

## 입력

입력 인자: `$ARGUMENTS`
- **기간**(`$0`): 규칙은 `/teacher-scores`와 같다. 기본은 `ALL`이다.
- **내보내기**(선택): 기간 다음 인자가 `csv`·`pdf`·`both`(또는 `엑셀`→csv, `인쇄`→pdf)이면 7단계를 실행한다. 없으면 7단계를 건너뛰고, 최종 요약에 `/export-report`로 따로 실행할 수 있다고 안내한다.
- **기록 파일**: 나머지 인자(`.json` 경로)는 Supabase 대신 쓸 기록 파일이다.
- 값이 잘못되면 아무것도 실행하지 않는다. 사용법(`/teacher-mode`, `/teacher-mode WEEK pdf`, `/teacher-mode 30d both recs/a.json recs/b.json`)을 보여 준다.

## 실행 규칙

- **수집은 2단계에서 한 번만 한다.** 3~6단계는 각 명령 파일의 '수집' 단계를 건너뛰고, 2단계가 만든 캐시를 읽는 집계 명령(`students` · `compare` · `alerts`)만 실행한다. 그래야 모든 표가 같은 시점의 데이터로 만들어진다.
- 각 단계가 끝나면 `✅ n단계 <이름> 통과`를 한 줄로 알린 뒤, 그 단계 명령의 보고 형식대로 결과를 출력한다.
- **어느 단계든 실패하면 즉시 중단한다.** 실패는 스크립트 종료 코드가 0이 아니거나, JSON 파싱에 실패하거나, 보고서 파일 쓰기·재확인에 실패한 경우이다. 이후 단계는 실행하지 않고, 우회하거나 데이터를 임의로 고치지 않는다.
- 이 명령이 쓰는 파일은 `teacher.local/cache/records.json`, `teacher.local/reports/`(`*.md`, `teacher_report.html`), 7단계를 실행할 때의 `teacher.local/exports/`뿐이다. 명단(`roster.json`)은 1단계에서 검사만 하고 고치지 않는다. 문제가 있으면 `/teacher-roster`로 고치라고 안내한다.
- 학생 실명이 들어간 결과는 대화와 `teacher.local/` 안에만 둔다. 외부 서비스(아티팩트·문서 공유·웹 요청)에 보내지 않는다.

### 단계별 통과 조건

1. `python scripts/teacher.py roster`가 종료 코드 0을 내고, 학생이 1명 이상이다.
2. `collect`가 종료 코드 0을 낸다. `rosterRecords`가 0이면 실패가 아니다. 이때는 "명단 학생의 기록이 아직 없음"을 알리고, `studentsWithoutRecords`와 `outsideRosterRecords`를 보여 준 뒤 3~5단계를 건너뛴다. 6단계 보고서에는 기록 없음 상태를 남긴다.
3. `students` 출력의 학생 수가 1단계 명단 학생 수와 같다.
4. `compare` 출력 `matrix`의 행 수가 3단계에서 기록이 있는 학생 수와 같다.
5. `alerts`가 종료 코드 0을 낸다. 경고가 0건이어도 통과이다.
6. 마크다운 보고서 파일이 생겼고, 다시 읽었을 때 데이터 주석이 JSON으로 파싱된다. `teacher.py html`이 종료 코드 0을 내고 표 5개를 확인했다.
7. (실행할 때만) `teacher.py export`가 종료 코드 0을 내고, 출력 목록의 파일이 모두 존재한다. PDF는 첫 쪽에서 한글이 보인다. 7단계가 실패해도 1~6단계 결과와 보고서는 유효하므로 그대로 둔다. '중단' 보고에 7단계 실패를 적고, `/export-report csv`로 다시 시도할 수 있다고 안내한다.

실패 보고 형식:

```
## ❌ teacher-mode 중단: <n>단계 (<이름>)
- 실패한 검사: …
- 오류 내용: <stderr의 error 메시지 또는 예외 원문>
- 원인 추정과 해결: <예: 명단 없음 → /teacher-roster add, Supabase HTTP 404 → 마이그레이션 실행 확인, 기록 파일 형식 오류 → 내보내기 방법 재안내>
- 완료된 단계: 1~<n-1> (이미 출력한 결과는 유효)
- 만들어진 파일: 캐시 / 보고서 경로 (없으면 '없음')
```

## 최종 요약

모든 단계를 통과하면 마지막에 한 화면 요약을 붙인다.

```
## 선생님 모드 완료 (<className>, 기간: …, 수집 <KST>)

| 항목 | 값 |
|---|---|
| 참여 | 학생 n명 중 m명 · 총 k판 |
| 반 평균 정답률 | x% (직전 보고서 대비 ±y%p) |
| 1위 | 이름 (정답률 …, n판) |
| 등급 분포 | A a명 · B b명 · C c명 · D d명 (상위 20/40/70% · 하위 30%) |
| 반이 가장 약한 과목 | 카테고리 (x%) |
| 관심 학생 | 높음 a명 · 중간 b명 · 낮음 c명 |
| 보고서 | teacher.local/reports/<파일명> · teacher_report.html |
| 내보내기 | teacher.local/exports/<파일들> (7단계를 건너뛰었으면 '건너뜀 — /export-report csv|pdf') |

다음에 할 일 (해당할 때만):
- 기록 없는 학생 닉네임 확인 → /teacher-roster
- 반이 약한 과목 문제 점검 → /quiz-check <카테고리>
- 의심 기록 확인 → /quiz-leaderboard audit
```
