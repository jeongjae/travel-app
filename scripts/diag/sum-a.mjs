// 종합 B 재시험 A: G1(01~08,13), G2(01~06,10 · PR #6 사진 넣기 포함), G6(01~03).
import { launch, measure, openSample, out, MOBILE, BASE } from './lib.mjs';

const o = out('docs/design/diag-2026-12/sum');
const browser = await launch('chromium');
const log = [];
const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

try {
  // 1. G6-02, G6-03, G6-01 (빈 화면 시작 -> 복원 순서 -> 긴 이름 전환 잘림)
  {
    const ctx = await browser.newContext({ ...MOBILE, timezoneId: 'Asia/Seoul', locale: 'ko-KR' });
    const page = await ctx.newPage();
    await page.clock.setFixedTime(new Date('2032-05-20T03:00:00Z'));
    await page.goto(`${BASE}&review=sum-g6`);
    await page.locator('section.empty-start').waitFor();

    const startBtns = await page.locator('section.empty-start button, section.empty-start label').allInnerTexts();
    await page.getByRole('button', { name: '새 여행', exact: true }).click();
    await page.waitForTimeout(200);
    const choiceBtns = await page.getByRole('dialog').locator('button').allInnerTexts();
    log.push(`[G6-02] empty=${JSON.stringify(startBtns)} choiceDialog=${JSON.stringify(choiceBtns)}`);
    await page.getByRole('dialog').getByRole('button', { name: '닫기', exact: true }).click();

    await page.getByRole('button', { name: '백업 파일로 복원', exact: true }).click();
    await page.waitForTimeout(300);
    const restoreHeadings = await page.locator('main h3').allInnerTexts();
    log.push(`[G6-03] restore headings=${JSON.stringify(restoreHeadings)}`);

    await page.getByRole('button', { name: '‹ 돌아가기', exact: true }).click();
    await page.getByRole('button', { name: '새 여행', exact: true }).click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /^직접 만들기/ })
      .click();
    await page.getByLabel('여행 이름').fill('교토·나라·오사카 봄 벚꽃 가족 자유 여행 2032');
    await page.getByLabel('시작 날짜').fill('2032-06-01');
    await page.getByLabel('종료 날짜').fill('2032-06-03');
    await page.waitForTimeout(1100);
    await page.getByRole('button', { name: '여행 만들기', exact: true }).click();
    await page.waitForTimeout(400);
    await page.locator('button.trip-switch').click();
    await page.waitForTimeout(250);
    const g6Boxes = await page.evaluate(() => ({
      switchRect: document.querySelector('button.trip-switch')?.getBoundingClientRect(),
      infoRect: document.querySelector('#trip-library .trip-info-btn')?.getBoundingClientRect(),
      vw: window.innerWidth,
    }));
    log.push(`[G6-01] ${JSON.stringify(g6Boxes)}`);
    await o.shot(page, 'b-g6-01-long-name-m', false);
    await ctx.close();
  }

  // 2. G2-01~06, G2-10, G1-01, G1-02 (체험용 여행 A + PR #6 사진 넣기 창)
  const m = {};
  {
    const { context, page } = await openSample(browser, { which: 'A', at: '2026-10-19T03:00:00Z', device: MOBILE });

    // G2-03: 오늘 '할 일 1개 남음' -> 준비 진입 시 탭·뒤로 링크
    await page.getByRole('button', { name: /할 일 1개 남음/ }).click();
    await page.waitForTimeout(300);
    const activeTabAfterTodo = await page
      .getByRole('navigation', { name: '주요 메뉴' })
      .locator('[aria-current=page]')
      .innerText();
    const backFromPrep = await page.locator('main button.back-link').first().innerText();
    log.push(`[G2-03] activeTab=${activeTabAfterTodo} back=${backFromPrep}`);

    // G2-01: 예약 상태 수정(인라인 폼)
    await page.getByRole('button', { name: '예약 상태 수정', exact: true }).click();
    await page.waitForTimeout(200);
    const bookingInput = page.getByLabel('새 예약 상태');
    const bookingDefault = await bookingInput.inputValue();
    log.push(`[G2-01] inputTag=input defaultValue=${JSON.stringify(bookingDefault)}`);
    await page.getByRole('button', { name: '취소', exact: true }).click();

    // 가이드 탭 -> G2-04(+ 사진 위치), PR #6(사진 넣기 창 G2-06·G2-10·G1-08·G1-13), G2-05(사진 빼기)
    await page
      .getByRole('navigation', { name: '주요 메뉴' })
      .getByRole('button', { name: '가이드', exact: true })
      .click();
    await page.waitForTimeout(300);
    const guideBoxes = await page.evaluate(() => {
      const row = document.querySelector('li.guide-place-row');
      const btn = row?.querySelector('button.guide-place-add-photo');
      const title = row?.querySelector('button:not(.guide-place-add-photo)');
      return { addPhoto: btn?.getBoundingClientRect(), firstTitle: title?.getBoundingClientRect() };
    });
    log.push(`[G2-04] ${JSON.stringify(guideBoxes)}`);

    // PR #6: 사진 넣기 창
    await page.locator('button.guide-place-add-photo').first().click();
    await page.waitForTimeout(300);
    await o.shot(page, 'b-pr6-photo-search-m', false);
    m.pr6_photo_search_m = await measure(page);
    const photoSearchInfo = await page.evaluate(() => ({
      title: document.querySelector('dialog h2')?.innerText,
      subtitle: document.querySelector('dialog .photo-place-name')?.innerText,
      tabs: [...document.querySelectorAll('dialog .photo-modes button')].map((b) => ({
        text: b.innerText,
        h: Math.round(b.getBoundingClientRect().height),
      })),
      actionTexts: [...document.querySelectorAll('dialog button')].map((b) => ({
        text: b.innerText,
        disabled: b.hasAttribute('disabled'),
        h: Math.round(b.getBoundingClientRect().height),
      })),
    }));
    log.push(`[PR6 / G2-06 / G2-10] ${JSON.stringify(photoSearchInfo)}`);

    // 사진 선택으로 실제 PNG 붙이고 장소 상세 -> G2-05 사진 빼기 확인
    await page.getByRole('tab', { name: '사진 선택', exact: true }).click();
    await page.waitForTimeout(200);
    await o.shot(page, 'b-pr6-photo-pick-m', false);
    m.pr6_photo_pick_m = await measure(page);
    await page.locator('dialog input[type=file]').setInputFiles({
      name: 'sample.png',
      mimeType: 'image/png',
      buffer: PNG_1X1,
    });
    await page.waitForTimeout(400);
    await o.shot(page, 'b-pr6-photo-preview-m', false);
    await page.getByRole('dialog').getByRole('button', { name: '이 사진 쓰기', exact: true }).click();
    await page.getByRole('dialog').waitFor({ state: 'hidden', timeout: 10000 });
    await page.waitForTimeout(1100);

    // G2-05: 첫 번째 장소 상세 -> 사진 빼기 확인
    await page.locator('li.guide-place-row button:not(.guide-place-add-photo)').first().click();
    await page.waitForTimeout(300);
    await o.shot(page, 'b-g2-05-place-photo-m', false);
    const hasRemoveBtn = await page.getByRole('button', { name: '사진 빼기', exact: true }).isVisible();
    await page.getByRole('button', { name: '사진 빼기', exact: true }).click();
    await page.waitForTimeout(400);
    const confirmOpened = await page
      .getByRole('dialog')
      .isVisible()
      .catch(() => false);
    const removeStillThere = await page
      .getByRole('button', { name: '사진 빼기', exact: true })
      .isVisible()
      .catch(() => false);
    log.push(`[G2-05] visibleBefore=${hasRemoveBtn} confirmOpened=${confirmOpened} stillThere=${removeStillThere}`);

    // G1-01: 브라우저 뒤로 가기
    const urlBeforeBack = page.url();
    await page.goBack();
    await page.waitForTimeout(300);
    log.push(`[G1-01] urlBefore=${urlBeforeBack} urlAfterGoBack=${page.url()}`);
    await context.close();
  }

  // 3. G1-02 & G1-06 (체험용 여행 A 여행 중 지금·다음 카드 없음 + 시간대 없을 때 8칸 방문 기록 창)
  {
    const { context, page } = await openSample(browser, { which: 'A', at: '2026-10-31T03:00:00Z', device: MOBILE });
    const hasNowCard = await page.locator('section.next-action').count();
    log.push(`[G1-02] nowCardCount=${hasNowCard}`);
    await page.locator('.timeline-stop').getByRole('button', { name: '방문 기록', exact: true }).first().click();
    await page.waitForTimeout(250);
    const visitFields = await page.getByRole('dialog').locator('label').allInnerTexts();
    const outcomes = await page.getByRole('dialog').locator('select option').allInnerTexts();
    log.push(`[G1-06 sampleA] labels=${JSON.stringify(visitFields)} outcomes=${JSON.stringify(outcomes)}`);
    await page.getByRole('dialog').getByRole('button', { name: '닫기', exact: true }).click();
    await context.close();
  }

  // 4. G1-03, G1-04, G1-06, G1-07, G1-08 (맞춤 시간대 여행 중)
  {
    const ctx = await browser.newContext({ ...MOBILE, timezoneId: 'Asia/Seoul', locale: 'ko-KR' });
    const page = await ctx.newPage();
    await page.clock.setFixedTime(new Date('2032-05-20T03:00:00Z'));
    await page.goto(`${BASE}&review=sum-g1`);
    await page.locator('section.empty-start').waitFor();
    await page.getByRole('button', { name: '새 여행', exact: true }).click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /^직접 만들기/ })
      .click();
    await page.getByLabel('여행 이름').fill('재시험 도시 여행');
    await page.getByLabel('시작 날짜').fill('2032-06-01');
    await page.getByLabel('종료 날짜').fill('2032-06-02');
    await page.getByLabel('현지 시간대', { exact: true }).selectOption('Asia/Tokyo');
    await page.waitForTimeout(1100);
    await page.getByRole('button', { name: '여행 만들기', exact: true }).click();
    await page.waitForTimeout(1100);
    await page
      .getByRole('navigation', { name: '주요 메뉴' })
      .getByRole('button', { name: '일정', exact: true })
      .click();
    await page.locator('.journey-card-trigger').first().click();
    for (const [t, s, e] of [
      ['첫 산책', '09:00', '10:30'],
      ['둘째 전시', '11:00', '12:00'],
    ]) {
      await page.getByRole('button', { name: '+ 활동', exact: true }).click();
      const d = page.getByRole('dialog');
      await d.getByLabel('활동 제목').fill(t);
      await d.getByLabel('시각 (선택)', { exact: true }).fill(s);
      await d.getByLabel('종료 시각 (선택)').fill(e);
      await d.getByRole('button', { name: '계획 저장', exact: true }).click();
      await d.waitFor({ state: 'hidden', timeout: 10000 });
      await page.waitForTimeout(1100);
    }

    // 여행 중 10:00 JST (01:00 UTC)
    await page.clock.setFixedTime(new Date('2032-06-01T01:00:00Z'));
    await page.reload();
    await page.getByRole('heading', { name: '재시험 도시 여행', level: 1 }).waitFor();
    await page.waitForTimeout(400);

    const cardBefore = await page.locator('section.next-action').innerText();
    await page.locator('section.next-action').getByRole('button', { name: '방문 기록', exact: true }).click();
    await page.waitForTimeout(1100);
    const cardAfter = await page.locator('section.next-action').innerText();
    const listBtns = await page
      .locator('.timeline-stop')
      .filter({ hasText: '첫 산책' })
      .locator('button')
      .allInnerTexts();
    log.push(
      `[G1-03/04] cardBefore=${JSON.stringify(cardBefore.replace(/\s+/g, ' '))} cardAfter=${JSON.stringify(cardAfter.replace(/\s+/g, ' '))} listBtns=${JSON.stringify(listBtns)}`,
    );

    // 목록 방문 기록 -> 시간대 있는 여행에서 바로 중복 저장 여부 (G1-04)
    await page
      .locator('.timeline-stop')
      .filter({ hasText: '첫 산책' })
      .getByRole('button', { name: '방문 기록', exact: true })
      .click();
    await page.waitForTimeout(1100);
    const listDialogOpen = await page
      .getByRole('dialog')
      .isVisible()
      .catch(() => false);
    const toastAfterListVisit = await page
      .locator('.toast')
      .innerText()
      .catch(() => '');
    await page
      .getByRole('navigation', { name: '주요 메뉴' })
      .getByRole('button', { name: '기록', exact: true })
      .click();
    await page.waitForTimeout(250);
    const recordCount = await page.locator('.record-row').count();
    log.push(
      `[G1-04 withTZ] listDialogOpen=${listDialogOpen} toast=${JSON.stringify(toastAfterListVisit)} recordCount=${recordCount}`,
    );
    await page
      .getByRole('navigation', { name: '주요 메뉴' })
      .getByRole('button', { name: '오늘', exact: true })
      .click();
    await page.waitForTimeout(250);

    // 예정 외 + 기록 (G1-07)
    await page.getByRole('button', { name: '+ 기록', exact: true }).click();
    await page.waitForTimeout(250);
    const unplannedText = await page.getByRole('dialog').innerText();
    log.push(`[G1-07] dialog=${JSON.stringify(unplannedText.slice(0, 260))}`);
    await page.getByRole('dialog').getByRole('button', { name: '닫기', exact: true }).click();

    // 활동 ⋯ 메뉴 사진 넣기 이름 (G1-08)
    await page.getByRole('button', { name: '첫 산책 더보기 메뉴', exact: true }).click();
    await page.waitForTimeout(200);
    const menuItems = await page.locator('.action-menu-panel button').allInnerTexts();
    log.push(`[G1-08] activityMenu=${JSON.stringify(menuItems)}`);
    await ctx.close();
  }

  o.write('_a-measure.json', m);
  o.write('_a-log.txt', log.join('\n\n'));
} finally {
  await browser.close();
}
