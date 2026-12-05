/**
 * 검수 완료 처리. 사용법:
 *   npm run review:approve -- VALUATION-037 LAW_ETHICS-012 ...
 * 지정한 문제의 reviewed를 true로 바꾼다. 형식이 틀리거나 없는 id가 있으면 아무것도 쓰지 않고 종료 코드 1로 끝난다.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CATEGORY_CODES } from '../src/lib/categories';
import { QUESTION_FILES } from '../src/lib/questionAudit';
import { approveInJsonText, categoryOfId, type ApproveResult } from '../src/lib/reviewApproval';
import type { CategoryCode } from '../src/lib/types';

const QUESTIONS_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../src/data/questions');
const ids = process.argv.slice(2).map((s) => s.trim().toUpperCase()).filter(Boolean);

if (ids.length === 0) {
  console.error('승인할 문제 id를 지정하세요. 예: npm run review:approve -- VALUATION-037 FINANCE-012');
  process.exit(1);
}

const invalid = ids.filter((id) => categoryOfId(id) === null);
if (invalid.length > 0) {
  console.error(`✗ id 형식 오류 (CODE-### 형식이어야 함): ${invalid.join(', ')}`);
  process.exit(1);
}

const byCategory = new Map<CategoryCode, string[]>();
for (const id of ids) {
  const c = categoryOfId(id)!;
  byCategory.set(c, [...(byCategory.get(c) ?? []), id]);
}

// 모든 파일을 먼저 계산하고, 문제가 없을 때만 한꺼번에 쓴다.
const pending: { path: string; result: ApproveResult }[] = [];
for (const category of CATEGORY_CODES) {
  const targets = byCategory.get(category);
  if (!targets) continue;
  const path = resolve(QUESTIONS_DIR, QUESTION_FILES[category]);
  pending.push({ path, result: approveInJsonText(readFileSync(path, 'utf8'), targets) });
}

const notFound = pending.flatMap((p) => p.result.notFound);
if (notFound.length > 0) {
  console.error(`✗ 문제를 찾지 못함: ${notFound.join(', ')} — 파일을 수정하지 않았습니다.`);
  process.exit(1);
}

for (const { path, result } of pending) {
  if (result.approved.length > 0) writeFileSync(path, result.text, 'utf8');
}
const approved = pending.flatMap((p) => p.result.approved);
const already = pending.flatMap((p) => p.result.alreadyReviewed);
if (approved.length > 0) console.log(`✓ 검수 완료 처리 ${approved.length}건: ${approved.join(', ')}`);
if (already.length > 0) console.log(`- 이미 검수 완료: ${already.join(', ')}`);
console.log('다음: npm run validate:questions && npm run test');
