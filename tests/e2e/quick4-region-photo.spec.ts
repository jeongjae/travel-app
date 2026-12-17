import { test, expect, type Page } from '@playwright/test';
import { crc32, deflateSync } from 'node:zlib';
import { guideMenu, openGuideAdd, openTripMenu } from './helpers/nav';

/** Q3 기본 지역 · Q1 장소 사진. 가상 여행만 쓰고, 위키미디어는 가짜 응답으로 대신한다. */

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
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^직접 만들기/ })
    .click();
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

  await page.getByRole('button', { name: '+ 사진 넣기', exact: true }).click();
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
  await expect(page.getByRole('button', { name: '+ 사진 넣기', exact: true })).toBeVisible();
});

test('장소 사진: 위키미디어 검색 결과를 고르면 저작자·라이선스와 함께 저장한다', async ({ page }) => {
  const image = png(200, 100, [200, 80, 40]);
  const searches: string[] = [];
  await page.route('https://commons.wikimedia.org/w/api.php**', async (route) => {
    const url = new URL(route.request().url());
    searches.push(url.searchParams.get('gsrsearch') ?? url.searchParams.get('titles') ?? '');
    await route.fulfill({
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({
        query: {
          pages: {
            '1': {
              title: 'File:Virtual tower.png',
              index: 1,
              imageinfo: [
                {
                  thumburl: 'https://upload.wikimedia.org/virtual/tower.png',
                  descriptionurl: 'https://commons.wikimedia.org/wiki/File:Virtual_tower.png',
                  mime: 'image/png',
                  extmetadata: {
                    LicenseShortName: { value: 'CC BY 4.0' },
                    LicenseUrl: { value: 'https://creativecommons.org/licenses/by/4.0' },
                    Artist: { value: '<a href="x">Virtual Author</a>' },
                  },
                },
              ],
            },
          },
        },
      }),
    });
  });
  await page.route('https://upload.wikimedia.org/**', (route) =>
    route.fulfill({ contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: image }),
  );

  await page.goto(`/?workspace=content&review=q1-search-${test.info().project.name}`);
  await createTrip(page, '가상 검색 여행');
  await page.getByRole('button', { name: '여행 만들기', exact: true }).click();
  await addPlace(page, '가상 시계탑');
  await page.getByRole('button', { name: '장소 저장', exact: true }).click();
  await page.getByRole('button', { name: '+ 사진 넣기', exact: true }).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet.getByLabel('검색어')).toHaveValue(/가상 시계탑/);
  // 시트를 연 채로 연결이 끊기고 돌아오면 검색 칸 안내가 바로 바뀐다.
  await page.context().setOffline(true);
  await expect(sheet.getByText(/인터넷 연결이 필요합니다/)).toBeVisible();
  await page.context().setOffline(false);
  await expect(sheet.getByLabel('검색어')).toBeVisible();
  await sheet.getByRole('button', { name: '검색', exact: true }).click();
  await sheet.getByRole('button', { name: 'File:Virtual tower.png 고르기' }).click();
  await expect(sheet.getByText('CC BY 4.0').first()).toBeVisible();
  await sheet.getByRole('button', { name: '이 사진 쓰기', exact: true }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByText('가상 시계탑 · Virtual Author · CC BY 4.0', { exact: true })).toBeVisible();
  expect(searches[0]).toContain('가상 시계탑');
  expect(searches[0]).toContain('filetype:bitmap');
});
