import { test, expect, type Page } from '@playwright/test';
import { crc32, deflateSync } from 'node:zlib';
import { openTripMenu, openUnplannedRecord } from './helpers/nav';

/** G1-08 방문 기록 사진. 가상 여행만 쓴다. */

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

test('예정 외 기록에 사진을 붙여 크게 보고, 회고에서도 보고, 뺀다', async ({ page }) => {
  await page.goto(`/?workspace=content&review=record-photo-${test.info().project.name}`);
  await createTrip(page, '가상 사진 여행');
  await page.getByRole('button', { name: '여행 만들기', exact: true }).click();
  await expect(page.getByRole('heading', { name: '가상 사진 여행', exact: true, level: 1 })).toBeVisible();
  const menu = page.getByRole('navigation', { name: '주요 메뉴' });
  await menu.getByRole('button', { name: '기록', exact: true }).click();
  await openUnplannedRecord(page);
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('활동 이름').fill('가상 산책');
  await dialog.getByRole('button', { name: '저장', exact: true }).click();
  await expect(dialog).toHaveCount(0);

  const input = page.getByLabel(/사진 추가$/);
  await input.setInputFiles([
    { name: 'a.png', mimeType: 'image/png', buffer: png(40, 30, [200, 0, 0]) },
    { name: 'b.png', mimeType: 'image/png', buffer: png(30, 40, [0, 0, 200]) },
  ]);
  const thumbs = page.getByRole('button', { name: /사진 \d 크게 보기/ });
  await expect(thumbs).toHaveCount(2);
  await expect(thumbs.first().locator('img')).toBeVisible();

  await page.getByRole('tab', { name: '회고', exact: true }).click();
  await expect(thumbs.first()).toBeAttached();
  await page.getByRole('tab', { name: '기록', exact: true }).click();

  await thumbs.first().click();
  await expect(dialog.getByRole('img')).toBeVisible();
  await dialog.getByRole('button', { name: '사진 빼기', exact: true }).click();
  await dialog.getByRole('button', { name: '빼기', exact: true }).click();
  await expect(thumbs).toHaveCount(1);
});
