// G2 단계 B: 가이드 탭(목록·검색·장소 상세·+ 사진 시트·돌아오기) 및 여행 전/여행 중/어두운 화면/PC/WebKit 측정.
import { launch, openSample, measure, out, MOBILE, DESKTOP } from './lib.mjs';

const o = out('docs/design/diag-2026-12/g2');
const atPreTrip = '2026-10-19T03:00:00Z';
const atDuringTrip = '2026-10-31T03:00:00Z';
const log = [];
const note = async (page, label) => {
  log.push(`===== ${label}\n${await page.locator('body').innerText()}`);
};

const browser = await launch('chromium');
try {
  // 1. 모바일 밝음(여행 전): 가이드 탭 -> 검색 -> 장소 열기 -> + 사진 / 사진 바꾸기 시트 -> ‹ 가이드
  const { context, page } = await openSample(browser, { at: atPreTrip, which: 'A', device: MOBILE });
  await page
    .getByRole('navigation', { name: '주요 메뉴' })
    .getByRole('button', { name: '가이드', exact: true })
    .click();
  await page.waitForTimeout(600);
  await o.shot(page, 'b1-guide-list-m', false);
  await o.shot(page, 'b1-guide-list-full-m');
  await note(page, 'guide list pretrip');
  const m = { guide_list_m: await measure(page) };

  // 검색: 일치 1건 & 0건
  const searchBox = page.getByLabel('이름·지역 검색');
  await searchBox.fill('시장');
  await page.waitForTimeout(300);
  await o.shot(page, 'b2-guide-search-hit-m', false);
  await searchBox.fill('존재하지않는장소xyz');
  await page.waitForTimeout(300);
  await o.shot(page, 'b3-guide-search-empty-m', false);
  m.guide_search_empty_m = await measure(page);
  await page.getByRole('button', { name: '검색어 지우기', exact: true }).click();
  await page.waitForTimeout(300);

  // 장소 1개 열기
  const firstPlaceBtn = page.locator('li.guide-place-row button').first();
  const placeTitle = (await firstPlaceBtn.innerText()).trim();
  await firstPlaceBtn.click();
  await page.waitForTimeout(600);
  await o.shot(page, 'b4-place-detail-m', false);
  await o.shot(page, 'b4-place-detail-full-m');
  await note(page, `place detail (${placeTitle})`);
  m.place_detail_m = await measure(page);

  // 편집 메뉴 열기
  const editMenuBtn = page.getByRole('button', { name: '편집', exact: true });
  await editMenuBtn.click();
  await page.waitForTimeout(300);
  await o.shot(page, 'b5-place-edit-menu-m', false);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);

  // 사진 넣기/바꾸기 창 열기(장소 화면 빈 사진 칸 또는 편집 메뉴)
  const addPhotoSlotBtn = page.getByRole('button', { name: '+ 사진 넣기', exact: true });
  if (await addPhotoSlotBtn.count()) {
    await addPhotoSlotBtn.click();
  } else {
    await editMenuBtn.click();
    await page.waitForTimeout(200);
    await page
      .locator('.action-menu-panel')
      .getByRole('button', { name: /사진 바꾸기|사진 넣기/ })
      .first()
      .click();
  }
  await page.waitForTimeout(500);
  await o.shot(page, 'b6-photo-modal-search-m', false);
  m.photo_modal_search_m = await measure(page);
  await page.getByRole('tab', { name: '사진 선택', exact: true }).click();
  await page.waitForTimeout(200);
  await o.shot(page, 'b6b-photo-modal-file-m', false);
  m.photo_modal_file_m = await measure(page);
  await page.getByRole('tab', { name: '붙여넣기', exact: true }).click();
  await page.waitForTimeout(200);
  await o.shot(page, 'b6c-photo-modal-paste-m', false);
  m.photo_modal_paste_m = await measure(page);
  await page.getByRole('dialog').getByRole('button', { name: '닫기', exact: true }).click();
  await page.waitForTimeout(300);

  // ‹ 가이드로 돌아가기 + 초점 확인
  await page.getByRole('button', { name: '‹ 가이드', exact: true }).click();
  await page.waitForTimeout(400);
  await o.shot(page, 'b7-after-back-guide-m', false);
  const activeFocus = await page.evaluate(() => document.activeElement?.textContent?.trim() ?? '');
  log.push(`===== after back focus\nfocused=${activeFocus}`);

  // 브라우저 뒤로 가기 테스트 (장소 상세에서 history.back())
  await page.locator('li.guide-place-row button').first().click();
  await page.waitForTimeout(400);
  const urlBeforeBack = page.url();
  await page.goBack();
  await page.waitForTimeout(400);
  log.push(`===== browser back from guide detail\nbefore=${urlBeforeBack}\nafter=${page.url()}`);
  await context.close();

  // 2. 여행 중(10/31 12:00 KST): 가이드 탭 진입 -> 장소 읽기 -> 돌아오기
  const during = await openSample(browser, { at: atDuringTrip, which: 'A', device: MOBILE });
  await during.page
    .getByRole('navigation', { name: '주요 메뉴' })
    .getByRole('button', { name: '가이드', exact: true })
    .click();
  await during.page.waitForTimeout(500);
  await o.shot(during.page, 'b8-guide-during-trip-m', false);
  m.guide_during_m = await measure(during.page);
  await during.context.close();

  // 3. 어두운 화면: 가이드 목록 + 장소 상세
  const darkCtx = await openSample(browser, { at: atPreTrip, which: 'A', device: MOBILE, dark: true });
  await darkCtx.page
    .getByRole('navigation', { name: '주요 메뉴' })
    .getByRole('button', { name: '가이드', exact: true })
    .click();
  await darkCtx.page.waitForTimeout(500);
  await o.shot(darkCtx.page, 'b9-guide-list-dark-m', false);
  m.guide_list_dark_m = await measure(darkCtx.page);
  await darkCtx.page.locator('li.guide-place-row button').first().click();
  await darkCtx.page.waitForTimeout(500);
  await o.shot(darkCtx.page, 'b9b-place-detail-dark-m', false);
  m.place_detail_dark_m = await measure(darkCtx.page);
  await darkCtx.context.close();

  // 4. PC 1440×900: 가이드 목록 + 장소 상세
  const pc = await openSample(browser, { at: atPreTrip, which: 'A', device: DESKTOP });
  await pc.page
    .getByRole('navigation', { name: '주요 메뉴' })
    .getByRole('button', { name: '가이드', exact: true })
    .click();
  await pc.page.waitForTimeout(500);
  await o.shot(pc.page, 'b10-guide-list-pc', false);
  m.guide_list_pc = await measure(pc.page);
  await pc.page.locator('li.guide-place-row button').first().click();
  await pc.page.waitForTimeout(500);
  await o.shot(pc.page, 'b10b-place-detail-pc', false);
  m.place_detail_pc = await measure(pc.page);
  await pc.context.close();

  o.write('_b-measure.json', m);
} finally {
  await browser.close();
}

o.write('_b-log.txt', log.join('\n\n'));
