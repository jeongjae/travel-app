import { expect, test, type Page } from '@playwright/test';
import { ensureDayView } from './helpers/nav';

const PLAN = `# 여행: 가상 온천 1박 2일
- 양식: travel-app-plan/1
- 기간: 2027-04-08 ~ 2027-04-09
- 시간대: Asia/Tokyo

## 일정
### 2027-04-08 도착
| ID | 시간 | 제목 | 종류 | 장소 | 메모 | 예약 | 링크 |
|---|---|---|---|---|---|---|---|
|  | 14:00-15:00 | 가상 신사 참배 | 관광 | 가상 신사 |  |  |  |
|  | 19:00-20:00 | 가상 저녁 | 식사 |  | 식당 미정 | 19시 2명 예약 필요 |  |

## 숙소
| ID | 체크인 | 체크아웃 | 이름 | 지역 | 예약 |
|---|---|---|---|---|---|
|  | 2027-04-08 | 2027-04-09 | 가상 여관 | 가상 온천마을 | 가상 예약 확인서 |
`;

async function createFromPlan(page: Page) {
  await page.clock.setFixedTime(new Date('2027-04-08T03:00:00Z'));
  await page.goto('/?workspace=content');
  await page.getByRole('button', { name: 'AI로 계획 만들기', exact: true }).click();
  await page.getByLabel('여행지 (여러 곳은 쉼표로)').fill('가상 온천마을');
  await page.getByRole('button', { name: '3 붙여넣기', exact: true }).click();
  await page.getByLabel('붙여 넣은 글').fill(PLAN);
  await page.getByRole('button', { name: '미리보기', exact: true }).click();
  await page.getByRole('button', { name: '새 여행으로 저장', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: /^장소 \d+개 만들기/ }).click();
  await dialog.getByRole('button', { name: /^활동 \d+개에 연결/ }).click();
  await expect(page.getByRole('heading', { name: '가상 온천 1박 2일', level: 1 })).toBeAttached();
  await expect(dialog).toHaveCount(0);
}

const tab = (page: Page, name: string) =>
  page.getByRole('navigation', { name: '주요 메뉴' }).getByRole('button', { name, exact: true }).click();

async function openMore(page: Page, name: string) {
  await tab(page, '더보기');
  await page.locator('.more-page').getByRole('button', { name, exact: true }).click();
}

test('새 여행의 장소는 지도·길찾기로 열리고, 예약 칸은 예약 목록이 된다', async ({ page }) => {
  await createFromPlan(page);
  await expect(page.getByText('준비 초안(답·가이드·고른 것)이 남아', { exact: false })).toHaveCount(0);

  await tab(page, '오늘');
  await expect(
    page.getByRole('region', { name: '지금·다음 일정' }).getByRole('link', { name: '가상 신사 길찾기' }),
  ).toBeVisible();
  await page.getByRole('button', { name: '가상 신사 참배 더보기 메뉴' }).click();
  await expect(page.getByRole('link', { name: '지도에서 보기' })).toBeVisible();
  await page.keyboard.press('Escape');

  await openMore(page, '지도');
  await expect(page.getByRole('link', { name: '가상 신사 지도' })).toHaveAttribute(
    'href',
    /google\.com\/maps\/search\/\?api=1&query=/,
  );
  await expect(page.getByRole('link', { name: '가상 신사 길찾기' })).toHaveAttribute(
    'href',
    /google\.com\/maps\/dir\/\?api=1&destination=/,
  );

  await openMore(page, '준비');
  const bookings = page.getByRole('region', { name: '예약', exact: true });
  await expect(bookings.getByRole('heading', { name: '가상 저녁' })).toBeVisible();
  await expect(bookings.getByRole('heading', { name: '가상 여관' })).toBeVisible();
});

test('예약과 할 일을 직접 더하고 고치고 지운다', async ({ page }) => {
  await createFromPlan(page);
  await openMore(page, '준비');
  await page.getByRole('button', { name: '+ 할 일', exact: true }).click();
  await page.getByRole('dialog').getByLabel('할 일', { exact: true }).fill('가상 여권 확인');
  await page.getByRole('dialog').getByRole('button', { name: '저장', exact: true }).click();
  const task = page.getByRole('checkbox', { name: /가상 여권 확인/ });
  await task.click();
  await expect(task).toHaveAttribute('aria-checked', 'true');

  await page.getByRole('button', { name: '+ 예약', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('예약 이름').fill('가상 항공편');
  await dialog.getByLabel('날짜').fill('2027-04-08');
  await dialog.getByLabel('시각').fill('09:30');
  await dialog.getByLabel('예약 번호').fill('TEST123');
  await dialog.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByText('예약 번호: TEST123')).toBeVisible();

  await page.getByRole('button', { name: '가상 항공편 수정' }).click();
  await page.getByRole('dialog').getByLabel('예약 번호').fill('TEST456');
  await page.getByRole('dialog').getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByText('예약 번호: TEST456')).toBeVisible();

  await tab(page, '오늘');
  await expect(page.getByRole('region', { name: '오늘 예약' })).toContainText('09:30 · 가상 항공편');

  await openMore(page, '준비');
  page.on('dialog', (confirm) => void confirm.accept());
  await page.getByRole('button', { name: '가상 항공편 삭제' }).click();
  await expect(page.getByRole('heading', { name: '가상 항공편' })).toHaveCount(0);
  await page.getByRole('button', { name: '가상 여권 확인 할 일 메뉴' }).click();
  await page.getByRole('button', { name: '삭제', exact: true }).click();
  await expect(page.getByRole('checkbox', { name: /가상 여권 확인/ })).toHaveCount(0);
});

test('전체 일정에 하루 요약이 보이고, 메일 표로 예약을 넣고, 가까운 날짜는 날씨를 연다', async ({ page }) => {
  await createFromPlan(page);
  await tab(page, '오늘');
  await expect(page.getByRole('link', { name: /날씨 예보$/ })).toBeVisible();

  await tab(page, '일정');
  await expect(page.locator('.day-summary').first()).toContainText('일정 2개 · 14:00 시작 · 숙소 가상 여관 · 예약');

  await openMore(page, '준비');
  await page.getByRole('button', { name: '메일에서 가져오기', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog
    .getByLabel('챗봇이 만든 표')
    .fill(
      '| 종류 | 이름 | 날짜 | 시각 | 예약 번호 |\n|---|---|---|---|---|\n| 항공 | 가상 귀국편 | 2027-04-09 | 18:00 | TEST9 |',
    );
  await dialog.getByRole('button', { name: '예약 1건 저장', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText('예약 번호: TEST9')).toBeVisible();
});

test('지도 검색어를 현지 표기로 채우면 지도 링크가 그 검색어로 열린다', async ({ page }) => {
  await createFromPlan(page);
  await openMore(page, '지도');
  await page.getByRole('button', { name: '지도 검색어 고치기', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog
    .getByLabel('챗봇 답 붙여넣기')
    .fill('| 번호 | 이름 | 지도 검색어 |\n|---|---|---|\n| 1 | 가상 신사 | 仮想神社 |');
  await expect(dialog.getByLabel('가상 신사', { exact: true })).toHaveValue('仮想神社');
  await dialog.getByRole('button', { name: '1곳 저장', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('link', { name: '가상 신사 지도' })).toHaveAttribute(
    'href',
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent('仮想神社')}`,
  );
});

test('해외 여행의 하루 화면은 지도 검색어가 없는 장소를 알리고, 거기서 채운다', async ({ page }) => {
  await createFromPlan(page);
  await ensureDayView(page);
  const outing = page.getByRole('group', { name: '이 날 동선과 날씨' });
  await expect(outing).toContainText('지도 검색어가 없는 장소 1곳');
  await outing.getByRole('button', { name: '지도 검색어 채우기' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('가상 신사', { exact: true }).fill('仮想神社');
  await dialog.getByRole('button', { name: '1곳 저장', exact: true }).click();
  await expect(outing).not.toContainText('지도 검색어가 없는 장소');
});
