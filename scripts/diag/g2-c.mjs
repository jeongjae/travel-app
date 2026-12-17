// G2 단계 C: 직접 만든 가상 여행(시간대 있음, 2032-06-01~03 Asia/Tokyo)에서
// 빈 준비 화면, 여행 가이드 작성 창, 장소 2곳 작성(+ 지역 없는 장소 -> 지역 정하기),
// 사진 넣기(로컬 PNG 업로드 -> 56px 썸네일 -> 라이트박스), 오프라인 상태 검색 탭 확인.
import { launch, measure, out, MOBILE, BASE } from './lib.mjs';

const o = out('docs/design/diag-2026-12/g2');
const browser = await launch('chromium');
const log = [];
const note = async (page, label) => {
  log.push(`===== ${label}\n${await page.locator('body').innerText()}`);
};

try {
  const context = await browser.newContext({ ...MOBILE, timezoneId: 'Asia/Seoul', locale: 'ko-KR' });
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date('2032-05-20T03:00:00Z'));

  // 240×180 테스트 PNG 만들기
  await page.goto(BASE);
  const pngBytes = await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 240;
    canvas.height = 180;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('no 2d');
    }
    ctx.fillStyle = '#2d6a4f';
    ctx.fillRect(0, 0, 240, 180);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(60, 45, 120, 90);
    const blob = await new Promise((res) => canvas.toBlob(res, 'image/png'));
    return Array.from(new Uint8Array(await blob.arrayBuffer()));
  });

  // 새 여행 직접 만들기(시간대 Asia/Tokyo, 기본 지역 가나자와)
  await page.getByRole('button', { name: '새 여행', exact: true }).first().click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^직접 만들기/ })
    .click();
  await page.getByLabel('여행 이름').fill('가나자와 가상 여행');
  await page.getByLabel('시작 날짜').fill('2032-06-01');
  await page.getByLabel('종료 날짜').fill('2032-06-03');
  await page.getByLabel('현지 시간대', { exact: true }).selectOption('Asia/Tokyo');
  await page.getByRole('button', { name: '여행 만들기', exact: true }).click();
  await page.getByRole('heading', { name: '가나자와 가상 여행', level: 1 }).waitFor();
  await page.waitForTimeout(1100);

  // 여행 전 첫 화면에서 '할 일 0개 남음' -> 빈 준비 화면 확인
  const todoBtn = page.getByRole('button', { name: /할 일 0개 남음/ });
  log.push(`===== custom pretrip todo button\nvisible=${await todoBtn.isVisible()}`);
  await todoBtn.click();
  await page.waitForTimeout(500);
  await o.shot(page, 'c1-empty-prep-m', false);
  await o.shot(page, 'c1-empty-prep-full-m');
  await note(page, 'custom empty prep');
  const m = { empty_prep_m: await measure(page) };

  // 여행 가이드 작성 창 열기 + 1개 저장해 준비->가이드 열기/돌아가기 경로 확인
  await page.getByRole('button', { name: '여행 가이드 작성', exact: true }).click();
  await page.waitForTimeout(400);
  await o.shot(page, 'c2-guide-authoring-m', false);
  m.guide_authoring_m = await measure(page);
  const gDialog = page.getByRole('dialog');
  await gDialog.getByLabel('가이드 제목').fill('현지 교통');
  await gDialog.getByLabel('섹션 1 제목').fill('버스');
  await gDialog.getByLabel('섹션 1 본문').fill('1일권으로 이동합니다.');
  await page.waitForTimeout(1100);
  await gDialog.getByRole('button', { name: '가이드 저장', exact: true }).click();
  await page.waitForTimeout(1100);
  const prepGuideBtn = page
    .getByRole('region', { name: '회화' })
    .getByRole('button', { name: '현지 교통', exact: true });
  if (await prepGuideBtn.count()) {
    await prepGuideBtn.click();
    await page.waitForTimeout(400);
    await o.shot(page, 'c2b-prep-guide-detail-m', false);
    const backLinks = await page
      .getByRole('button', { name: /‹ (이전|가이드|준비)/ })
      .evaluateAll((els) => els.map((e) => e.textContent?.trim()));
    log.push(`===== prep guide back buttons\n${JSON.stringify(backLinks)}`);
    await page.getByRole('button', { name: '‹ 준비', exact: true }).first().click();
    await page.waitForTimeout(400);
  }

  // 가이드 탭으로 이동해 두 번째 지역 추가 + 장소 2개 작성
  await page
    .getByRole('navigation', { name: '주요 메뉴' })
    .getByRole('button', { name: '가이드', exact: true })
    .click();
  await page.waitForTimeout(400);
  await page.getByRole('button', { name: '가이드 추가', exact: true }).click();
  await page.locator('.action-menu-panel').getByRole('button', { name: '지역 작성', exact: true }).click();
  await page.getByLabel('지역 이름').fill('히가시 차야가이');
  await page.waitForTimeout(1100);
  await page.getByRole('button', { name: '지역 저장', exact: true }).click();
  await page.waitForTimeout(1100);
  await page.getByRole('button', { name: '‹ 가이드', exact: true }).click();
  await page.waitForTimeout(400);

  const places = [
    ['겐로쿠엔', '일본 3대 정원', true],
    ['오미초 시장', '해산물 덮밥과 시장 구경', false],
  ];
  for (const [name, why, pickFirstRegion] of places) {
    await page.getByRole('button', { name: '가이드 추가', exact: true }).click();
    await page.locator('.action-menu-panel').getByRole('button', { name: '장소 작성', exact: true }).click();
    if (pickFirstRegion) {
      await page.getByLabel('가나자와', { exact: true }).check();
    }
    await page.getByLabel('장소 이름').fill(name);
    await page.getByLabel('왜 가는가 (필수)').fill(why);
    await page.waitForTimeout(1100);
    await page.getByRole('button', { name: '장소 저장', exact: true }).click();
    await page.waitForTimeout(1100);
    await page.getByRole('button', { name: '‹ 가이드', exact: true }).click();
    await page.waitForTimeout(400);
  }

  await o.shot(page, 'c3-custom-guide-list-m', false);
  await o.shot(page, 'c3-custom-guide-list-full-m');
  m.custom_guide_list_m = await measure(page);

  // 지역 없는 장소(오미초 시장) '지역 정하기' 시트 확인
  const assignBtn = page.getByRole('button', { name: '지역 정하기', exact: true });
  if (await assignBtn.count()) {
    await assignBtn.click();
    await page.waitForTimeout(400);
    await o.shot(page, 'c4-region-assign-m', false);
    m.region_assign_m = await measure(page);
    await page.getByRole('dialog').getByRole('button', { name: '닫기', exact: true }).click();
    await page.waitForTimeout(300);
  }

  // 목록의 '+ 사진' 눌러 로컬 PNG 업로드 -> 56px 썸네일 -> 상세 4:3 -> 라이트박스
  const genrokuRow = page.locator('li.guide-place-row', {
    has: page.getByRole('button', { name: '겐로쿠엔', exact: true }),
  });
  await genrokuRow.getByRole('button', { name: '겐로쿠엔 사진 넣기', exact: true }).click();
  await page.waitForTimeout(400);
  const photoDialog = page.getByRole('dialog');
  await photoDialog.getByRole('tab', { name: '사진 선택', exact: true }).click();
  await photoDialog.locator('input[type="file"]').setInputFiles({
    name: 'kenrokuen.png',
    mimeType: 'image/png',
    buffer: Buffer.from(pngBytes),
  });
  await page.waitForTimeout(400);
  await o.shot(page, 'c5-photo-preview-m', false);
  m.photo_preview_m = await measure(page);
  await photoDialog.getByRole('button', { name: '이 사진 쓰기', exact: true }).click();
  await page.waitForTimeout(1100);
  await o.shot(page, 'c6-guide-list-thumb-m', false);

  await page.getByRole('button', { name: '겐로쿠엔', exact: true }).click();
  await page.waitForTimeout(400);
  await o.shot(page, 'c7-place-with-photo-m', false);
  await page.getByRole('button', { name: '겐로쿠엔 사진 크게 보기', exact: true }).click();
  await page.waitForTimeout(300);
  await o.shot(page, 'c8-photo-lightbox-m', false);
  m.photo_lightbox_m = await measure(page);
  await page.getByRole('dialog').getByRole('button', { name: '닫기', exact: true }).click();
  await page.waitForTimeout(300);

  // 오프라인 상태에서 검색 탭 메시지 확인
  await context.setOffline(true);
  await page.getByRole('button', { name: '사진 바꾸기', exact: true }).click();
  await page.waitForTimeout(300);
  await o.shot(page, 'c9-photo-offline-search-m', false);
  m.photo_offline_m = await measure(page);
  await page.getByRole('dialog').getByRole('button', { name: '닫기', exact: true }).click();
  await context.setOffline(false);

  // 이 여행의 준비 자료(AI 준비 자료): AI로 계획 만들기로 새 여행 생성 후 준비 탭에서 RecordView 확인
  await page.locator('.trip-switch').click();
  await page.locator('.journey-library').waitFor();
  await page.locator('.journey-library').getByRole('button', { name: '새 여행', exact: true }).click();
  await page.waitForTimeout(300);
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^AI로 계획 만들기/ })
    .click();
  await page.waitForTimeout(300);
  await page.getByLabel('여행지 (여러 곳은 쉼표로)').fill('가상 교토');
  await page.getByRole('button', { name: '3 결과 붙여넣기', exact: true }).click();
  await page.waitForTimeout(200);
  const aiPlan = [
    '# 여행: 가상 교토 여행',
    '- 양식: travel-app-plan/1',
    '- 기간: 2032-07-01 ~ 2032-07-02',
    '- 시간대: Asia/Tokyo',
    '',
    '## 일정',
    '### 2032-07-01 첫날',
    '| ID | 시간 | 제목 | 종류 | 장소 | 메모 | 예약 | 링크 |',
    '|---|---|---|---|---|---|---|---|',
    '|  | 09:00 | 산책 | 관광 | 기요미즈데라 |  |  |  |',
  ].join('\n');
  await page.getByLabel('붙여 넣은 글').fill(aiPlan);
  await page.getByRole('button', { name: '미리보기', exact: true }).click();
  await page.waitForTimeout(1100);
  await page.getByRole('button', { name: '새 여행으로 저장', exact: true }).click();
  await page.waitForTimeout(1100);
  await page.getByRole('dialog').getByRole('button', { name: '닫기', exact: true }).click();
  await page.waitForTimeout(300);
  await page
    .getByRole('navigation', { name: '주요 메뉴' })
    .getByRole('button', { name: '더보기', exact: true })
    .click();
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: '준비', exact: true }).click();
  await page.waitForTimeout(500);
  const aiRecSection = page.getByRole('region', { name: 'AI 준비 자료' });
  await aiRecSection.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await o.shot(page, 'c10-ai-prep-record-m', false);
  m.ai_prep_record_m = await measure(page);
  const loadDraftBtn = aiRecSection.getByRole('button', { name: '준비 초안으로 불러오기', exact: true });
  if (await loadDraftBtn.count()) {
    await loadDraftBtn.click();
    await page.waitForTimeout(400);
    await o.shot(page, 'c10b-ai-prep-loaded-toast-m', false);
    log.push(`===== load draft notice\n${await page.locator('.toast-notice, [role=status]').allInnerTexts()}`);
  }

  o.write('_c-measure.json', m);
  o.write('_c-log.txt', log.join('\n\n'));
  await context.close();
} finally {
  await browser.close();
}
