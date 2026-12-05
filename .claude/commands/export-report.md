---
description: 선생님 모드 HTML 보고서(teacher_report.html)를 읽어 CSV(표별 파일) 또는 PDF로 저장한다
argument-hint: "[형식: csv | pdf | both, 기본 csv] [HTML 경로, 기본 teacher.local/reports/teacher_report.html]"
allowed-tools: Bash(python:*), Read, Glob
---

`/teacher-report`가 만든 **HTML 보고서**를 읽어 CSV나 PDF 파일로 저장한다. 엑셀 정리나 인쇄·배포용으로 쓴다.
이 명령은 HTML만 읽는다. 기록을 다시 모으거나 다시 집계하지 않으므로, 결과는 HTML을 만든 시점의 데이터이다. 변환은 모두 `python scripts/teacher.py export`가 하고, 이 명령에서 변환 코드를 따로 짜지 않는다.

## 입력

입력 인자: `$ARGUMENTS` (형식 `$0`, HTML 경로 `$1`)
- **형식**
  - `csv`(기본): 표마다 CSV 파일을 하나씩 만든다.
  - `pdf`: 보고서 전체를 PDF 한 개로 만든다 (A4 가로).
  - `both`: 둘 다 만든다.
  - `엑셀`·`excel`은 csv로, `인쇄`·`print`는 pdf로 받는다.
- **HTML 경로**: 기본은 `teacher.local/reports/teacher_report.html`이며, `/teacher-report`가 매번 최신본으로 덮어쓴다.
- 형식이 위에 없으면 아무것도 만들지 말고 사용법(`/export-report`, `/export-report pdf`, `/export-report both teacher.local/reports/teacher_report.html`)을 보여 준다.

## 절차

1. **원본 확인**: HTML 파일이 있는지 본다.
   - 없으면 변환하지 않는다. "HTML 보고서가 없음 → `/teacher-report`(또는 `/teacher-mode`)를 먼저 실행"이라고 안내하고 끝낸다.
   - 있으면 파일 수정 시각(KST)을 보고에 적는다. 하루 이상 지났으면 "오래된 보고서일 수 있음"을 덧붙인다.
2. **변환**: `python scripts/teacher.py export --input <HTML 경로> --format <csv|pdf|both>`
   - 출력 폴더는 `teacher.local/exports/`이다. 파일 이름은 `<HTML 이름>_<YYYYMMDD-HHmm>`이고, 같은 이름이 있으면 `-2`를 붙여 덮어쓰지 않는다.
   - **CSV**: HTML에서 `data-export` 속성이 있는 표를 읽어 표마다 파일을 하나씩 만든다. 표는 `grades`(등급 분포), `students`(학생별 성적), `categories`(과목별 비교), `groups`(모둠별), `alerts`(관심 학생)이다. 인코딩은 UTF-8 BOM이라 엑셀에서 한글이 깨지지 않는다. 스크립트가 쓴 뒤 다시 읽어 행 수를 확인한다.
   - **PDF**: 이 PC의 Edge 또는 Chrome을 헤드리스로 실행해 인쇄한다. 브라우저를 못 찾으면 환경 변수 `TEACHER_PDF_BROWSER`에 실행 파일 경로를 넣으라고 안내한다. 스크립트가 파일 머리(`%PDF-`)와 크기를 확인한다.
3. 종료 코드가 0이 아니면 stderr의 `{"error": …}`를 그대로 보고하고 끝낸다. 자주 나오는 원인은 이렇다.
   - `HTML 보고서 없음`: `/teacher-report`를 먼저 실행한다.
   - `표 … 없음`: `teacher.py html`이 만든 HTML이 아니거나, 손으로 고치다 표 구조가 깨진 경우이다. `/teacher-report`로 다시 만든다.
   - `PDF 생성 실패`: 브라우저 경로를 확인하거나, 실행 중인 브라우저 정책(회사 PC 등) 때문인지 확인한다. 그동안은 `csv` 형식을 쓸 수 있다고 안내한다.
4. PDF를 만들었으면 Read로 첫 쪽을 열어 제목과 첫 표가 보이는지 확인한다 (한글 깨짐 여부).

## 보고 형식

```
## 보고서 내보내기 완료 (<형식>)

원본: <HTML 경로> (생성 <YYYY-MM-DD HH:mm KST>)

| 파일 | 내용 | 행 수 / 크기 |
|---|---|---|
| teacher.local/exports/…_students.csv | 학생별 성적 | 5행 |
| teacher.local/exports/….pdf | 보고서 전체 (A4 가로) | 154 KB · Edge |

확인: CSV 행 수 재확인 통과 · PDF 첫 쪽 한글 표시 정상
```

- 내보낸 파일에는 학생 실명이 들어 있다. `teacher.local/` 안에 있어 git에는 올라가지 않는다. 메일·메신저로 보낼 때는 받는 사람을 확인하라고 한 줄로 안내한다. 이 명령은 파일을 외부로 보내지 않는다.
