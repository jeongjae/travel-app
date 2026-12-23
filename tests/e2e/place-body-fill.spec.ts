import { mkdirSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { buildNewTrip } from '../../src/content/trip-factory';
import type { TripDataset } from '../../src/contracts/v2/index';
import { buildPackage } from '../../src/transfer/package';

let browserErrors: string[] = [];
test.beforeEach(async ({ page }) => {
  browserErrors = [];
  page.on('pageerror', (e) => browserErrors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') {
      browserErrors.push(m.text());
    }
  });
});
test.afterEach(async ({ page }, info) => {
  if (info.status === info.expectedStatus) {
    expect(browserErrors).toEqual([]);
    expect(await page.locator('body').evaluate((e) => e.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

async function importThreeEmptyPlacesTrip(page: Page) {
  const base = buildNewTrip({ name: '가상 본문 채우기 여행', start: '2033-06-01', end: '2033-06-02' });
  const now = '2033-05-01T00:00:00Z';
  const ids = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()];
  const filledId = crypto.randomUUID();
  const filledGuideId = crypto.randomUUID();

  const heads: TripDataset['heads'] = [];
  const contents: TripDataset['contents'] = [];
  for (let i = 0; i < ids.length; i += 1) {
    const rev = crypto.randomUUID();
    heads.push({ tripId: base.tripId, targetKind: 'place', entityId: ids[i], revisionId: rev, status: 'active' });
    contents.push({
      tripId: base.tripId,
      kind: 'place',
      entityId: ids[i],
      revisionId: rev,
      schemaVersion: 2,
      actor: 'user',
      recordedAt: now,
      commitSeq: 1,
      sourceRefs: [],
      payload: {
        regionIds: [],
        name: `빈 장소 ${i + 1}`,
        aliases: [],
        placeKind: '명소',
        summary: `요약 ${i + 1}`,
        dontMiss: [],
        assetRefs: [],
      },
    });
  }
  const filledRev = crypto.randomUUID();
  const guideRev = crypto.randomUUID();
  heads.push(
    { tripId: base.tripId, targetKind: 'place', entityId: filledId, revisionId: filledRev, status: 'active' },
    { tripId: base.tripId, targetKind: 'guide', entityId: filledGuideId, revisionId: guideRev, status: 'active' },
  );
  contents.push(
    {
      tripId: base.tripId,
      kind: 'place',
      entityId: filledId,
      revisionId: filledRev,
      schemaVersion: 2,
      actor: 'user',
      recordedAt: now,
      commitSeq: 1,
      sourceRefs: [],
      payload: {
        regionIds: [],
        name: '기존 본문 장소',
        aliases: [],
        placeKind: '명소',
        summary: '이미 본문 있음',
        dontMiss: [],
        guideId: filledGuideId,
        assetRefs: [],
      },
    },
    {
      tripId: base.tripId,
      kind: 'guide',
      entityId: filledGuideId,
      revisionId: guideRev,
      schemaVersion: 2,
      actor: 'user',
      recordedAt: now,
      commitSeq: 1,
      sourceRefs: [],
      payload: {
        documentKind: 'place-guide',
        ownerRef: { tripId: base.tripId, targetKind: 'place', entityId: filledId },
        title: '기존 본문 장소 안내',
        sections: [
          {
            key: 'why_go',
            title: '왜 가는가',
            order: 0,
            bodyMd: '보존될 기존 본문',
            factRefs: [],
            assetRefs: [],
            linkRefs: [],
          },
          { key: 'deep', title: '더 깊이', order: 1, bodyMd: '', factRefs: [], assetRefs: [], linkRefs: [] },
          { key: 'practical', title: '실용', order: 2, bodyMd: '', factRefs: [], assetRefs: [], linkRefs: [] },
        ],
        factBindings: [],
        assetRefs: [],
      },
    },
  );

  const dataset: TripDataset = {
    domainSchemaVersion: 2,
    header: { ...base.header, domainRevision: 1 },
    heads,
    contents,
    plans: [{ ...base.initialPlan, createdAt: now, commitSeq: 1 }],
    records: [],
    proposals: [],
  };
  const packaged = await buildPackage(dataset, new Map(), {
    sourceRepository: 'synthetic/place-body',
    sourceCommit: 'fictional-only',
    lineageId: 'synthetic-place-body',
    adapterVersion: '1',
    normalizationVersion: '2',
  });
  await page.goto('/?workspace=content');
  await page.getByLabel('여행 파일 가져오기', { exact: false }).setInputFiles({
    name: 'synthetic-place-body.zip',
    mimeType: 'application/zip',
    buffer: Buffer.from(await packaged.blob.arrayBuffer()),
  });
  await page.getByRole('button', { name: '여행에 추가', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: '가상 본문 채우기 여행', exact: true })).toBeVisible();
  return ids;
}

test('가이드 → + → 장소 본문 채우기: 3곳 요청·오류 거부·미리보기 선택 저장·장소 화면 표시', async ({ page }) => {
  const ids = await importThreeEmptyPlacesTrip(page);

  await page.getByRole('button', { name: '가이드', exact: true }).click();
  await page.getByRole('button', { name: '가이드 추가', exact: true }).click();
  await page.getByRole('button', { name: '장소 본문 채우기', exact: true }).click();

  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: '장소 본문 채우기', exact: true })).toBeVisible();
  // 이미 본문이 있는 장소는 후보 목록에 나오지 않는다.
  await expect(dialog.getByRole('group', { name: '본문 없는 장소 선택' })).not.toContainText('기존 본문 장소');
  await expect(dialog.getByRole('group', { name: '본문 없는 장소 선택' })).toContainText('빈 장소 1');
  await expect(dialog.getByRole('group', { name: '본문 없는 장소 선택' })).toContainText('빈 장소 3');

  if (process.env.PLACE_BODY_CAPTURE === '1' && (page.viewportSize()?.width ?? 0) < 600) {
    mkdirSync('docs/design/next3-place-body', { recursive: true });
    await dialog.screenshot({ path: 'docs/design/next3-place-body/place-body-modal-m.png' });
  }

  // 요청 글에 3곳 ID와 지어내지 말라는 규칙이 포함된다.
  await dialog.getByText('요청 글 보기', { exact: true }).click();
  const promptValue = await dialog.getByLabel('장소 본문 요청 글').inputValue();
  expect(promptValue).toContain('지어내지 말고');
  for (const id of ids) {
    expect(promptValue).toContain(`[${id}]`);
  }

  // 잘못된 글, 모르는 ID, 중복 ID 거부 확인
  const pasteBox = dialog.getByRole('textbox', { name: '챗봇 답변 붙여넣기' });
  await pasteBox.fill('형식이 맞지 않는 응답');
  await dialog.getByRole('button', { name: '미리보기', exact: true }).click();
  await expect(dialog).toContainText('장소 항목을 찾을 수 없습니다');

  await pasteBox.fill('## [not-a-real-id] 모르는 곳\n- 소개: A\n- 볼거리: B\n- 이용 정보: C');
  await dialog.getByRole('button', { name: '미리보기', exact: true }).click();
  await expect(dialog).toContainText('없는 장소 ID');

  await pasteBox.fill(
    `## [${ids[0]}] 빈 장소 1\n- 소개: A\n- 볼거리: B\n- 이용 정보: C\n\n## [${ids[0]}] 빈 장소 1\n- 소개: D`,
  );
  await dialog.getByRole('button', { name: '미리보기', exact: true }).click();
  await expect(dialog).toContainText('중복');

  // 정상 3곳 응답 붙여넣기 → 미리보기 → 3번째 해제 후 2곳만 저장
  await pasteBox.fill(
    [
      `## [${ids[0]}] 빈 장소 1`,
      '- 소개: 바다가 보이는 가상 언덕 공원입니다.',
      '- 볼거리: 일몰 전망대와 등대 산책로',
      '- 이용 정보: 09:00~18:00, 입장 무료',
      '- 확인일: 2026-12-23',
      '- 출처: https://example.com/spot-1',
      '',
      `## [${ids[1]}] 빈 장소 2`,
      '- 소개: 골목 안 작은 빵집입니다.',
      '- 볼거리: 소금빵과 커피',
      '- 이용 정보: 확인 필요',
      '- 확인일: 2026-12-23',
      '- 출처: 확인 필요',
      '',
      `## [${ids[2]}] 빈 장소 3`,
      '- 소개: 저장에서 뺄 장소입니다.',
      '- 볼거리: 공원 벤치',
      '- 이용 정보: 상시 개방',
      '- 확인일: 2026-12-23',
      '- 출처: https://example.com/spot-3',
    ].join('\n'),
  );
  await dialog.getByRole('button', { name: '미리보기', exact: true }).click();
  const preview = dialog.getByRole('region', { name: '저장할 장소 미리보기' });
  await expect(preview).toContainText('바다가 보이는 가상 언덕 공원입니다.');
  if (process.env.PLACE_BODY_CAPTURE === '1' && (page.viewportSize()?.width ?? 0) < 600) {
    await dialog.screenshot({ path: 'docs/design/next3-place-body/place-body-preview-m.png' });
  }

  await preview.getByLabel('빈 장소 3').uncheck();
  await dialog.getByRole('button', { name: '고른 장소 2곳 저장', exact: true }).click();
  await expect(dialog).toBeHidden();

  // 저장한 '빈 장소 1'을 열어 소개·볼거리·이용 정보·확인일·출처 확인
  await page.getByRole('button', { name: '빈 장소 1', exact: true }).click();
  await expect(page.getByText('바다가 보이는 가상 언덕 공원입니다.')).toBeVisible();
  await expect(page.getByText('일몰 전망대와 등대 산책로')).toBeVisible();
  await expect(page.getByText('확인일: 2026-12-23')).toBeVisible();
  await expect(page.getByText('https://example.com/spot-1')).toBeVisible();
  if (process.env.PLACE_BODY_CAPTURE === '1' && (page.viewportSize()?.width ?? 0) < 600) {
    await page.screenshot({ path: 'docs/design/next3-place-body/place-body-detail-m.png', fullPage: false });
  }
});
