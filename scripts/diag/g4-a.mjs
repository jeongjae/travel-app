// G4 단계 A: T2(AI로 계획 만들기 끝까지 - claude-t1-run2.md), 전체 일정·하루·AI 도우미·계획 버전·모의 변경안(밝음/어둠/PC).
import { readFileSync } from 'node:fs';
import { launch, measure, out, MOBILE, DESKTOP, BASE } from './lib.mjs';

const o = out('docs/design/diag-2026-12/g4');
const planMd = readFileSync('tests/fixtures/plan-format/claude-t1-run2.md', 'utf8');
const log = [];

const browser = await launch('chromium');
try {
  // 1. 빈 저장소 -> AI로 계획 만들기(T2 끝까지)
  const context = await browser.newContext({ ...MOBILE, timezoneId: 'Asia/Seoul', locale: 'ko-KR' });
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date('2027-03-20T03:00:00Z')); // 후쿠오카(2027-04-08) 시작 전
  await page.goto(`${BASE}&review=g4-t2`);
  await page.locator('section.empty-start').waitFor();

  await page.getByRole('button', { name: 'AI로 계획 만들기', exact: true }).click();
  await page.waitForTimeout(300);
  await page.getByLabel('여행지 (여러 곳은 쉼표로)').fill('후쿠오카');
  await page.waitForTimeout(200);
  await o.shot(page, 'a1-brief-step1-m', false);
  const m = { brief_step1_m: await measure(page) };

  await page.getByRole('button', { name: '2 챗봇', exact: true }).click();
  await page.waitForTimeout(200);
  await o.shot(page, 'a2-brief-step2-m', false);
  m.brief_step2_m = await measure(page);

  await page.getByRole('button', { name: '3 결과 붙여넣기', exact: true }).click();
  await page.waitForTimeout(200);
  await page.getByLabel('붙여 넣은 글').fill(planMd);
  await o.shot(page, 'a3-brief-step3-m', false);
  m.brief_step3_m = await measure(page);

  await page.getByRole('button', { name: '미리보기', exact: true }).click();
  await page.waitForTimeout(400);
  await o.shot(page, 'a4-brief-step4-preview-m', false);
  m.brief_step4_m = await measure(page);
  log.push(`===== step4 preview\n${await page.getByRole('dialog').innerText()}`);

  await page.waitForTimeout(1100);
  await page.getByRole('button', { name: '새 여행으로 저장', exact: true }).click();
  await page.getByRole('heading', { name: '장소 단계', level: 2 }).waitFor({ timeout: 15000 });
  await page.waitForTimeout(600);
  await o.shot(page, 'a5-place-stage-m', false);
  m.place_stage_m = await measure(page);
  log.push(`===== place stage\n${await page.getByRole('dialog').innerText()}`);

  const createPlacesBtn = page.getByRole('dialog').getByRole('button', { name: /^장소 \d+개 만들기/ });
  if (await createPlacesBtn.count()) {
    await page.waitForTimeout(1100);
    await createPlacesBtn.click();
    await page.waitForTimeout(1100);
  }
  const linkActsBtn = page.getByRole('dialog').getByRole('button', { name: /^활동 \d+개에 연결/ });
  if (await linkActsBtn.count()) {
    await linkActsBtn.click();
    await page.waitForTimeout(1100);
  }
  if (await page.getByRole('dialog').isVisible()) {
    await page.getByRole('dialog').getByRole('button', { name: '닫기', exact: true }).click();
    await page.waitForTimeout(300);
  }

  await page.getByRole('heading', { name: '후쿠오카 봄 3박 4일', level: 1 }).waitFor();
  await o.shot(page, 'a5b-after-t2-today-m', false);

  // 일정 탭(전체 일정 -> 하루)
  await page.getByRole('navigation', { name: '주요 메뉴' }).getByRole('button', { name: '일정', exact: true }).click();
  await page.waitForTimeout(400);
  await o.shot(page, 'a6-schedule-overview-m', false);
  await o.shot(page, 'a6-schedule-overview-full-m');
  m.schedule_overview_m = await measure(page);

  await page.locator('.journey-card-trigger').nth(1).click();
  await page.waitForTimeout(400);
  await o.shot(page, 'a7-day2-m', false);
  await o.shot(page, 'a7-day2-full-m');
  m.day2_m = await measure(page);

  // 더보기 -> 계획 -> AI 도우미 & 고급 -> 계획 버전, 개발용: 모의 변경안
  await page
    .getByRole('navigation', { name: '주요 메뉴' })
    .getByRole('button', { name: '더보기', exact: true })
    .click();
  await page.waitForTimeout(300);
  await page
    .getByRole('navigation', { name: '더보기 메뉴' })
    .getByRole('button', { name: 'AI 도우미', exact: true })
    .click();
  await page.waitForTimeout(400);
  await o.shot(page, 'a8-ai-assistant-m', false);
  m.ai_assistant_m = await measure(page);
  await page.getByRole('button', { name: '요청서 만들기', exact: true }).click();
  await page.waitForTimeout(300);
  await o.shot(page, 'a8b-update-export-m', false);
  m.update_export_from_ai_m = await measure(page);
  await page.getByRole('dialog').getByRole('button', { name: '닫기', exact: true }).click();
  await page.waitForTimeout(300);

  await page.getByRole('button', { name: 'AI 결과 붙여넣기', exact: true }).click();
  await page.waitForTimeout(300);
  await o.shot(page, 'a8c-update-paste-m', false);
  m.update_paste_m = await measure(page);
  await page.getByRole('dialog').getByRole('button', { name: '닫기', exact: true }).click();
  await page.waitForTimeout(300);

  await page.getByRole('button', { name: '‹ 더보기', exact: true }).click();
  await page.waitForTimeout(300);
  await page.locator('details.more-advanced summary').click();
  await page.waitForTimeout(200);
  await page
    .getByRole('navigation', { name: '더보기 메뉴' })
    .getByRole('button', { name: '계획 버전', exact: true })
    .click();
  await page.waitForTimeout(300);
  await o.shot(page, 'a9-plan-versions-m', false);
  m.plan_versions_m = await measure(page);
  await page.getByRole('button', { name: '‹ 더보기', exact: true }).click();
  await page.waitForTimeout(200);

  const adv = page.locator('details.more-advanced');
  if ((await adv.getAttribute('open')) === null) {
    await adv.locator('summary').click();
    await page.waitForTimeout(200);
  }
  await page
    .getByRole('navigation', { name: '더보기 메뉴' })
    .getByRole('button', { name: '개발용: 모의 변경안', exact: true })
    .click();
  await page.waitForTimeout(300);
  await o.shot(page, 'a10-mock-proposal-m', false);
  m.mock_proposal_m = await measure(page);
  const makeMockBtn = page.getByRole('button', { name: '모의 변경안 만들기', exact: true });
  await makeMockBtn.click();
  await page.waitForTimeout(300);
  await page.getByRole('dialog').getByRole('button', { name: '미적용 초안 저장', exact: true }).click();
  await page.getByRole('dialog').waitFor({ state: 'hidden', timeout: 10000 });
  await page.waitForTimeout(400);
  await page.getByRole('button', { name: '‹ 더보기', exact: true }).click();
  await page.waitForTimeout(200);
  await page
    .getByRole('navigation', { name: '더보기 메뉴' })
    .getByRole('button', { name: 'AI 도우미', exact: true })
    .click();
  await page.waitForTimeout(300);
  await o.shot(page, 'a10b-ai-received-proposal-m', false);
  m.ai_received_proposal_m = await measure(page);
  await context.close();

  // 2. 어두운 화면 & PC 1440×900: 전체 일정과 하루 일정
  const dark = await browser.newContext({ ...MOBILE, timezoneId: 'Asia/Seoul', locale: 'ko-KR', colorScheme: 'dark' });
  const dPage = await dark.newPage();
  await dPage.clock.setFixedTime(new Date('2026-10-19T03:00:00Z'));
  await dPage.goto(`${BASE}&review=g4-dark`);
  await dPage
    .getByRole('button', { name: /체험용 여행/ })
    .first()
    .click();
  await dPage.getByRole('button', { name: /가상 산책 여행 A/ }).click();
  await dPage.getByText('체험용 여행을 열었습니다.').waitFor();
  await dPage.getByRole('navigation', { name: '주요 메뉴' }).getByRole('button', { name: '일정', exact: true }).click();
  await dPage.waitForTimeout(400);
  await o.shot(dPage, 'a11-schedule-dark-m', false);
  m.schedule_dark_m = await measure(dPage);
  await dPage.locator('.journey-card-trigger').first().click();
  await dPage.waitForTimeout(400);
  await o.shot(dPage, 'a11b-day-dark-m', false);
  m.day_dark_m = await measure(dPage);
  await dark.close();

  const pc = await browser.newContext({ ...DESKTOP, timezoneId: 'Asia/Seoul', locale: 'ko-KR' });
  const pPage = await pc.newPage();
  await pPage.clock.setFixedTime(new Date('2026-10-19T03:00:00Z'));
  await pPage.goto(`${BASE}&review=g4-pc`);
  await pPage
    .getByRole('button', { name: /체험용 여행/ })
    .first()
    .click();
  await pPage.getByRole('button', { name: /가상 산책 여행 A/ }).click();
  await pPage.getByText('체험용 여행을 열었습니다.').waitFor();
  await pPage.getByRole('navigation', { name: '주요 메뉴' }).getByRole('button', { name: '일정', exact: true }).click();
  await pPage.waitForTimeout(400);
  await o.shot(pPage, 'a12-schedule-pc', false);
  m.schedule_pc = await measure(pPage);
  await pc.close();

  o.write('_a-measure.json', m);
  o.write('_a-log.txt', log.join('\n\n'));
} finally {
  await browser.close();
}
