/**
 * 문제은행 검증. 사용법:
 *   npm run validate:questions                       # 출시 기준 (카테고리당 최소 100문제, 난이도별 최소 30/50/20)
 *   npm run validate:questions -- --allow-incomplete # 작성 중: 최소 문제 수 미달은 경고만
 * 오류가 있으면 파일명·문제 id·사유를 출력하고 종료 코드 1로 끝난다.
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CATEGORY_CODES } from '../src/lib/categories';
import { auditQuestions, formatReport, QUESTION_FILES, type QuestionFileInput } from '../src/lib/questionAudit';

const QUESTIONS_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../src/data/questions');
const allowIncomplete = process.argv.includes('--allow-incomplete');

const files: QuestionFileInput[] = CATEGORY_CODES.map((category) => {
  const file = QUESTION_FILES[category];
  try {
    return { file, category, data: JSON.parse(readFileSync(resolve(QUESTIONS_DIR, file), 'utf8')) as unknown };
  } catch (err) {
    return { file, category, parseError: err instanceof Error ? err.message : String(err) };
  }
});

const result = auditQuestions(files, { requireComplete: !allowIncomplete });
console.log(formatReport(result));
if (allowIncomplete) console.log('(--allow-incomplete: 최소 문제 수·난이도별 최소 문제 수 미달은 경고로만 표시)');
process.exitCode = result.issues.length > 0 ? 1 : 0;
