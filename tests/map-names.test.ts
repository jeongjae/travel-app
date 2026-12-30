// 지도 검색어 찾기 경로: 인증, 순서대로 돌려주기, 하루 한도. AI 서버는 가짜다.
import { expect, it } from 'vitest';
import { mapNameLimits } from '../src/map-name-contract';
import { handleRequest } from '../worker/src/app';
import { createApp } from '../worker/src/context';
import { findMapNames } from '../worker/src/map-names';
import { OpenAiBackground } from '../worker/src/openai';
import { AiStore } from '../worker/src/store';
import { memorySql, testVars } from './worker/harness';

const input = {
  timeZone: 'Asia/Shanghai',
  places: [
    { name: '와이탄', region: '상하이' },
    { name: '가상 식당', region: '상하이' },
  ],
};

function deps(sent: unknown[]) {
  const fetcher: typeof fetch = async (_url, init) => {
    sent.push(JSON.parse(String(init?.body)));
    const text = JSON.stringify({
      places: [
        { index: 1, mapName: '' },
        { index: 0, mapName: '外滩' },
      ],
    });
    return new Response(
      JSON.stringify({ status: 'completed', output: [{ content: [{ type: 'output_text', text }] }] }),
    );
  };
  const openai = new OpenAiBackground({ base: 'https://ai.invalid', key: 'fictional', model: 'm', fetcher });
  return { openai, store: new AiStore(memorySql()), now: () => 0 };
}

it('장소 순서대로 검색어를 돌려주고 모르는 곳은 빈 글이다', async () => {
  const sent: unknown[] = [];
  expect(await findMapNames(deps(sent), input)).toEqual({ names: ['外滩', ''] });
  expect(sent[0]).toMatchObject({ store: false, tools: [{ type: 'web_search' }] });
});

it('하루 한도를 넘으면 AI를 부르지 않는다', async () => {
  const sent: unknown[] = [];
  const shared = deps(sent);
  for (let call = 0; call < mapNameLimits.dailyCalls; call++) {
    await findMapNames(shared, input);
  }
  await expect(findMapNames(shared, input)).rejects.toMatchObject({ code: 'daily_limit' });
  expect(sent).toHaveLength(mapNameLimits.dailyCalls);
});

it('인증 없이는 부를 수 없다', async () => {
  const app = createApp(testVars, { sql: memorySql(), now: () => 0, schedule: () => {} });
  const response = await handleRequest(
    new Request('https://worker.invalid/api/map-names', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    }),
    app,
  );
  expect(response.status).toBe(401);
});
