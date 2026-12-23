import { test, expect, type Page } from '@playwright/test';
import { crc32, deflateSync } from 'node:zlib';
import { guideMenu, openGuideAdd, openTripMenu } from './helpers/nav';

/** Q3 기본 지역 · Q1 장소 사진. 가상 여행만 쓰고, 구글 이미지는 새 탭을 열지 않고 주소만 확인한다. */

/** 단색 PNG(가로 w, 세로 h)를 만든다. */
function png(width: number, height: number, rgb: [number, number, number]) {
  const chunk = (type: string, data: Buffer) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8);
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: width }, () => rgb).flat())]);
  const raw = Buffer.concat(Array.from({ length: height }, () => row));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

async function createTrip(page: Page, name: string) {
  await openTripMenu(page);
  await page.getByRole('button', { name: '새 여행', exact: true }).click();
  await expect(
    page
      .getByRole('dialog')
      .getByRole('button', { name: /^직접 만들기/ })
      .or(page.getByRole('dialog').getByLabel('여행 이름'))
      .first(),
  ).toBeVisible();
  if (
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /^직접 만들기/ })
      .count()
  ) {
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /^직접 만들기/ })
      .click();
  }
  await page.getByLabel('여행 이름').fill(name);
  await page.getByLabel('시작 날짜').fill('2033-02-01');
  await page.getByLabel('종료 날짜').fill('2033-02-03');
}

async function addPlace(page: Page, name: string) {
  await page.getByRole('button', { name: '가이드', exact: true }).first().click();
  await openGuideAdd(page, '장소 작성');
  await page.getByLabel('장소 이름').fill(name);
  await page.getByLabel('왜 가는가 (필수)').fill('가상 장소 설명');
}

test('새 여행은 여행 이름에서 기본 지역을 만들고, 지역이 하나면 새 장소가 그 지역에 들어간다', async ({ page }) => {
  await page.goto(`/?workspace=content&review=q3-region-${test.info().project.name}`);
  await createTrip(page, '가상하코 2033 겨울 여행');
  await expect(page.getByLabel('기본 지역')).toHaveValue('가상하코');
  await page.getByRole('button', { name: '여행 만들기', exact: true }).click();
  await expect(page.getByRole('heading', { name: '가상하코 2033 겨울 여행', exact: true, level: 1 })).toBeVisible();

  await addPlace(page, '가상 언덕');
  await expect(page.getByLabel('가상하코')).toBeChecked();
  await page.getByRole('button', { name: '장소 저장', exact: true }).click();
  await expect(page.getByRole('heading', { name: '가상 언덕', exact: true, level: 2 })).toBeVisible();
  await page.getByRole('button', { name: '‹ 가이드', exact: true }).click();
  await expect(page.getByText('지역 없는 장소', { exact: false })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /가상 언덕/ }).first()).toBeVisible();

  // 지역 ⋯ > 이름 바꾸기: 기본 지역 이름을 바로 고친다(기본정보 수정 창).
  await page.locator('.guide-region-head').getByRole('button', { name: '가상하코', exact: true }).click();
  await guideMenu(page, '이름 바꾸기');
  await expect(
    page.getByRole('dialog').getByRole('heading', { name: '지역 기본정보 수정', exact: true }),
  ).toBeVisible();
});

test('장소 사진: 파일로 넣으면 본문에 사진, 목록에 썸네일이 보이고 사진 빼기로 돌아간다', async ({ page }) => {
  await page.goto(`/?workspace=content&review=q1-file-${test.info().project.name}`);
  await createTrip(page, '가상 사진 여행');
  await page.getByRole('button', { name: '여행 만들기', exact: true }).click();
  await addPlace(page, '가상 탑');
  await page.getByRole('button', { name: '장소 저장', exact: true }).click();
  await expect(page.getByRole('heading', { name: '가상 탑', exact: true, level: 2 })).toBeVisible();

  await page.getByRole('button', { name: '+ 장소 사진 넣기', exact: true }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('tab', { name: '사진 선택' }).click();
  await sheet.getByLabel('사진 파일').setInputFiles({
    name: 'tower.png',
    mimeType: 'image/png',
    buffer: png(64, 48, [30, 120, 200]),
  });
  await sheet.getByLabel('출처 (선택)').fill('가상 촬영');
  await sheet.getByRole('button', { name: '이 사진 쓰기', exact: true }).click();
  await expect(sheet).toHaveCount(0);

  const frame = page.getByRole('button', { name: '가상 탑 사진 크게 보기' });
  await expect(frame.locator('img')).toBeVisible();
  await expect(page.getByText('가상 탑 · 가상 촬영', { exact: true })).toBeVisible();
  const size = await frame.locator('img').evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight]);
  expect(size).toEqual([64, 48]);

  await page.getByRole('button', { name: '‹ 가이드', exact: true }).click();
  const thumb = page.locator('img.guide-place-thumb').first();
  await expect(thumb).toBeVisible();
  const thumbSize = await thumb.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight]);
  expect(thumbSize).toEqual([160, 160]);

  await page
    .getByRole('button', { name: /가상 탑/ })
    .first()
    .click();
  await page.getByRole('button', { name: '사진 빼기', exact: true }).click();
  await page.getByRole('group', { name: '사진 빼기 확인' }).getByRole('button', { name: '빼기', exact: true }).click();
  await expect(page.getByRole('button', { name: '+ 장소 사진 넣기', exact: true })).toBeVisible();
});

test('장소 사진: 구글 이미지를 새 탭으로 열고, 복사해 온 사진을 붙여 넣어 저장한다', async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { openedUrls: string[] }).openedUrls = [];
    window.open = (url?: string | URL) => {
      (window as unknown as { openedUrls: string[] }).openedUrls.push(String(url));
      return null;
    };
  });
  await page.goto(`/?workspace=content&review=q1-google-${test.info().project.name}`);
  await createTrip(page, '가상 검색 여행');
  await page.getByRole('button', { name: '여행 만들기', exact: true }).click();
  await addPlace(page, '가상 시계탑');
  await page.getByRole('button', { name: '장소 저장', exact: true }).click();
  await page.getByRole('button', { name: '+ 장소 사진 넣기', exact: true }).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet.getByRole('tab', { name: '구글 이미지' })).toHaveAttribute('aria-selected', 'true');
  await expect(sheet.getByLabel('검색어')).toHaveValue(/가상 시계탑/);
  await sheet.getByRole('button', { name: '구글에서 찾기', exact: true }).click();
  const opened = await page.evaluate(() => (window as unknown as { openedUrls: string[] }).openedUrls);
  expect(opened).toHaveLength(1);
  const url = new URL(opened[0]);
  expect(url.origin + url.pathname).toBe('https://www.google.com/search');
  expect(url.searchParams.get('q')).toContain('가상 시계탑');
  expect(url.searchParams.get('udm')).toBe('2');

  // 구글 탭에서 '이미지 복사'한 사진을 붙여 넣는 것을 paste 이벤트로 흉내 낸다.
  const base64 = png(200, 100, [200, 80, 40]).toString('base64');
  await sheet.getByRole('textbox', { name: '사진 붙여넣는 칸' }).evaluate((target, data) => {
    const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
    const transfer = new DataTransfer();
    transfer.items.add(new File([bytes], 'copied.png', { type: 'image/png' }));
    target.dispatchEvent(new ClipboardEvent('paste', { clipboardData: transfer, bubbles: true, cancelable: true }));
  }, base64);
  await expect(sheet.getByRole('img', { name: '가상 시계탑 미리보기' })).toBeVisible();
  await sheet.getByRole('button', { name: '이 사진 쓰기', exact: true }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByText('가상 시계탑 · 구글 이미지 검색', { exact: true })).toBeVisible();
});
