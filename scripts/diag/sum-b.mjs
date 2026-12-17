// 종합 B 재시험 B: G2-02, G3(01~04), G4(01~03), G5(01~03).
import { readFileSync } from 'node:fs';
import { launch, measure, openSample, out, MOBILE, BASE } from './lib.mjs';

const o = out('docs/design/diag-2026-12/sum');
const browser = await launch('chromium');
const log = [];
const m = {};

try {
  // 1. G2-02, G3-01~04 (체험용 여행 + 백업 zip 만들어 복원 미리보기·새 빈 공간 확인 + 여행 삭제)
  {
    const { context, page } = await openSample(browser, { which: 'A', at: '2026-10-19T03:00:00Z', device: MOBILE });

    // G2-02: 준비 > 여행 가이드 작성 저장 알림 또는 가이드 목록 토스트 확인
    await page
      .getByRole('navigation', { name: '주요 메뉴' })
      .getByRole('button', { name: '더보기', exact: true })
      .click();
    await page
      .getByRole('navigation', { name: '더보기 메뉴' })
      .getByRole('button', { name: '백업·복원', exact: true })
      .click();
    await page.waitForTimeout(300);

    // G3-04: 여행 있을 때 파일 입력 차단 여부
    const hasExistingNotice = await page.locator('main').innerText();
    log.push(`[G3-04 existing] ${JSON.stringify(hasExistingNotice.replace(/\s+/g, ' ').slice(0, 260))}`);

    // 백업 다운로드 후 새 컨텍스트에서 복원 미리보기(G3-02)·완료 안내(G3-04) 확인
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: '백업 파일 만들기', exact: true }).click(),
    ]);
    const zipPath = '.cache/diag/sum-backup.zip';
    await download.saveAs(zipPath);

    // G3-03: 더보기 > 계획 하위 메뉴 열림 방식(여행 정보 모달 vs AI 도우미 화면)
    await page.getByRole('button', { name: '‹ 더보기', exact: true }).click();
    await page
      .getByRole('navigation', { name: '더보기 메뉴' })
      .getByRole('button', { name: '여행 정보', exact: true })
      .click();
    const tripInfoBtns = await page.getByRole('dialog').locator('button').allInnerTexts();
    log.push(`[G3-03] tripInfoModalButtons=${JSON.stringify(tripInfoBtns)}`);
    await page.getByRole('dialog').getByRole('button', { name: '닫기', exact: true }).click();

    // G3-01: 여행 삭제 확인 창 초점
    await page
      .getByRole('navigation', { name: '더보기 메뉴' })
      .getByRole('button', { name: '여행 삭제', exact: true })
      .click();
    await page.locator('main input[type=checkbox]').first().check();
    await page.getByRole('button', { name: '여행 1개 삭제', exact: true }).click();
    await page.waitForTimeout(250);
    const deleteConfirmFocus = await page.evaluate(() => ({
      active: document.activeElement?.textContent?.trim(),
      buttons: [...document.querySelectorAll('dialog button')].map((b) => b.innerText.trim()),
    }));
    log.push(`[G3-01] ${JSON.stringify(deleteConfirmFocus)}`);
    await context.close();

    // 새 빈 공간에서 복원 미리보기(G3-02) & 완료(G3-04)
    const rCtx = await browser.newContext({ ...MOBILE, timezoneId: 'Asia/Seoul', locale: 'ko-KR' });
    const rPage = await rCtx.newPage();
    await rPage.goto(`${BASE}&review=sum-restore`);
    await rPage.locator('section.empty-start').waitFor();
    await rPage.getByRole('button', { name: '백업 파일로 복원', exact: true }).click();
    await rPage.locator('main input[type=file]').setInputFiles(zipPath);
    await rPage.waitForTimeout(400);
    const restorePreviewText = await rPage.locator('main').innerText();
    log.push(`[G3-02] preview=${JSON.stringify(restorePreviewText.replace(/\s+/g, ' '))}`);
    await rPage.getByRole('button', { name: '복원하기', exact: true }).click();
    await rPage.waitForTimeout(500);
    const restoreDoneText = await rPage.locator('main, .toast, [role=status]').allInnerTexts();
    log.push(`[G3-04 done] ${JSON.stringify(restoreDoneText)}`);
    await rCtx.close();
  }

  // 2. G4-01, G4-03, G4-02, G5-01, G5-03
  {
    const ctx = await browser.newContext({ ...MOBILE, timezoneId: 'Asia/Seoul', locale: 'ko-KR' });
    const page = await ctx.newPage();
    await page.clock.setFixedTime(new Date('2032-05-20T03:00:00Z'));
    await page.goto(`${BASE}&review=sum-g45`);
    await page.locator('section.empty-start').waitFor();

    // G4-01 & G4-03: AI 결과 붙여넣기 4단계 & 장소 단계
    await page.getByRole('button', { name: 'AI 결과 붙여넣기', exact: true }).click();
    const md = readFileSync('tests/fixtures/plan-format/claude-t1-run2.md', 'utf8');
    await page.getByLabel('붙여 넣은 글').fill(md);
    await page.getByRole('button', { name: '미리보기', exact: true }).click();
    await page.waitForTimeout(400);
    const step4Check = await page.evaluate(() => ({
      textareaVisible: Boolean(document.querySelector('dialog textarea')?.offsetParent),
      saveBtnTop: Math.round(
        [...document.querySelectorAll('dialog button')]
          .find((b) => b.innerText.includes('새 여행으로 저장'))
          ?.getBoundingClientRect().top ?? -1,
      ),
      vh: window.innerHeight,
    }));
    log.push(`[G4-01] ${JSON.stringify(step4Check)}`);

    await page.getByRole('dialog').getByRole('button', { name: '새 여행으로 저장', exact: true }).click();
    await page.getByRole('heading', { name: '장소 단계', level: 2 }).waitFor({ timeout: 10000 });
    await page.waitForTimeout(300);
    const placeStageCheck = await page.evaluate(() => ({
      selectCount: document.querySelectorAll('dialog select').length,
      saveBtnTop: Math.round(
        [...document.querySelectorAll('dialog button')]
          .find((b) => b.innerText.includes('만들기'))
          ?.getBoundingClientRect().top ?? -1,
      ),
      vh: window.innerHeight,
    }));
    log.push(`[G4-03] ${JSON.stringify(placeStageCheck)}`);
    await page.getByRole('dialog').getByRole('button', { name: '장소 없이 닫기', exact: true }).click();
    await page.getByRole('dialog').waitFor({ state: 'hidden', timeout: 10000 });

    // G2-02: 하단 토스트가 '더보기 > 준비 > AI 준비 자료' 확인 배너나 단추 가림 확인(직접 만든 후쿠오카 여행 또는 준비에서)
    await page
      .getByRole('navigation', { name: '주요 메뉴' })
      .getByRole('button', { name: '더보기', exact: true })
      .click();
    await page
      .getByRole('navigation', { name: '더보기 메뉴' })
      .getByRole('button', { name: '준비', exact: true })
      .click();
    await page.getByRole('button', { name: '여행 가이드 작성', exact: true }).click();
    await page.getByRole('dialog').getByLabel('가이드 제목').fill('재시험 가이드');
    await page.getByRole('dialog').getByLabel('섹션 1 제목').fill('메모');
    await page.getByRole('dialog').getByLabel('섹션 1 본문').fill('테스트 메모');
    await page.waitForTimeout(1100);
    await page.getByRole('dialog').getByRole('button', { name: '가이드 저장', exact: true }).click();
    await page.getByRole('dialog').waitFor({ state: 'hidden', timeout: 10000 });
    await page.waitForTimeout(250);
    const toastOverlap = await page.evaluate(() => ({
      toast: document.querySelector('.toast-notice')?.getBoundingClientRect(),
      toastText: document.querySelector('.toast-notice')?.textContent,
      addGuideBtn: [...document.querySelectorAll('main button')]
        .find((b) => b.innerText.includes('여행 가이드 작성'))
        ?.getBoundingClientRect(),
    }));
    log.push(`[G2-02] ${JSON.stringify(toastOverlap)}`);
    await ctx.close();
  }

  // 3. G4-02 + G5-01~03 (활동 시각 수정 순서, 기록/회고 axe, 기록 당시 내용)
  {
    const ctx = await browser.newContext({ ...MOBILE, timezoneId: 'Asia/Seoul', locale: 'ko-KR' });
    const page = await ctx.newPage();
    await page.clock.setFixedTime(new Date('2032-05-20T03:00:00Z'));
    await page.goto(`${BASE}&review=sum-g4-t3`);
    await page.locator('section.empty-start').waitFor();
    await page.getByRole('button', { name: '새 여행', exact: true }).click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /^직접 만들기/ })
      .click();
    await page.getByLabel('여행 이름').fill('재시험 계획 회고');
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
    for (const [t, s] of [
      ['아침 산책', '09:00'],
      ['점심 식당', '12:00'],
      ['오후 전시', '15:00'],
    ]) {
      await page.getByRole('button', { name: '+ 활동', exact: true }).click();
      const d = page.getByRole('dialog');
      await d.getByLabel('활동 제목').fill(t);
      await d.getByLabel('시각 (선택)', { exact: true }).fill(s);
      await d.getByRole('button', { name: '계획 저장', exact: true }).click();
      await d.waitFor({ state: 'hidden', timeout: 10000 });
      await page.waitForTimeout(1100);
    }
    await page.getByRole('button', { name: '오후 전시 더보기 메뉴', exact: true }).click();
    await page.locator('.action-menu-panel').getByRole('button', { name: '일정 수정', exact: true }).click();
    await page.getByRole('dialog').getByLabel('시각 (선택)', { exact: true }).fill('11:00');
    await page.waitForTimeout(1100);
    await page.getByRole('dialog').getByRole('button', { name: '계획 저장', exact: true }).click();
    await page.getByRole('dialog').waitFor({ state: 'hidden', timeout: 10000 });
    await page.waitForTimeout(600);
    const orderAfterTimeEdit = await page.locator('.timeline-stop h3').allInnerTexts();
    log.push(`[G4-02] orderAfterTimeEdit=${JSON.stringify(orderAfterTimeEdit)}`);

    // 여행 중 방문 기록 -> 여행 완료 후 기록 탭(G5-01, G5-03)
    await page.clock.setFixedTime(new Date('2032-06-01T02:00:00Z'));
    await page.reload();
    await page.waitForTimeout(400);
    await page.getByRole('button', { name: '방문 기록', exact: true }).first().click();
    await page.waitForTimeout(1100);

    await page.clock.setFixedTime(new Date('2032-06-04T03:00:00Z'));
    await page.reload();
    await page.waitForTimeout(400);
    await page.locator('main').getByRole('button', { name: '회고', exact: true }).click();
    await page.waitForTimeout(300);
    m.retro_after_m = await measure(page);
    log.push(`[G5-01] axe=${JSON.stringify(m.retro_after_m.axe)}`);

    await page.getByRole('tab', { name: '기록', exact: true }).click();
    await page.waitForTimeout(300);
    await page.getByRole('button', { name: '고치기', exact: true }).first().click();
    await page.getByRole('dialog').getByLabel('시각 (선택)', { exact: true }).fill('09:30');
    await page.waitForTimeout(1100);
    await page.getByRole('dialog').getByRole('button', { name: '저장', exact: true }).click();
    await page.getByRole('dialog').waitFor({ state: 'hidden', timeout: 10000 });
    await page.waitForTimeout(400);
    await page.locator('details.correction-fold summary').first().click();
    await page.locator('details.row-more summary').first().click();
    await page.waitForTimeout(200);
    const cardHeight = await page.evaluate(() =>
      Math.round(document.querySelector('.record-row')?.getBoundingClientRect().height ?? 0),
    );
    log.push(`[G5-03] expandedRecordCardHeight=${cardHeight}px`);
    await ctx.close();
  }

  // 4. G5-02 (체험용 여행 A 기록 당시 내용 -> 장소 없는 기록 클릭)
  {
    const { context, page } = await openSample(browser, { which: 'A', at: '2026-11-05T03:00:00Z', device: MOBILE });
    await page
      .getByRole('navigation', { name: '주요 메뉴' })
      .getByRole('button', { name: '기록', exact: true })
      .click();
    await page.locator('details.row-more summary').first().click();
    await page.getByRole('button', { name: '기록 당시 내용', exact: true }).click();
    await page.waitForTimeout(250);
    const ctxMsg = await page.locator('.toast-notice').allInnerTexts();
    log.push(`[G5-02] ${JSON.stringify(ctxMsg)}`);
    await context.close();
  }

  o.write('_b-measure.json', m);
  o.write('_b-log.txt', log.join('\n\n'));
} finally {
  await browser.close();
}
