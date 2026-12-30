// 장소 찾기 경로: 결과 모양, 하루 한도, 인증. AI 서버는 가짜다.
import { expect, it } from 'vitest';
import { placeLookupLimits } from '../src/place-lookup-contract';
import { handleRequest } from '../worker/src/app';
import { createApp } from '../worker/src/context';
import { OpenAiBackground } from '../worker/src/openai';
import { lookupPlace } from '../worker/src/place-lookup';
import { AiStore } from '../worker/src/store';
import { memorySql, testVars } from './worker/harness';

const input = { query: '가상 미술관', timeZone: 'Europe/Paris', region: '가상 구역' };
const result = {
  found: true,
  name: '가상 미술관',
  kind: 'gallery',
  mapName: 'Musée fictif',
  description: '그림을 봅니다.',
  hours: '10:00-18:00',
  closed: '월요일',
  booking: '',
  url: 'https://example.com',
  intro: '소개',
  highlights: '볼거리',
  practical: '이용',
  sources: ['https://example.com'],
};

function deps(sent: unknown[]) {
  const fetcher: typeof fetch = async (_url, init) => {
    sent.push(JSON.parse(String(init?.body)));
    const content = [{ type: 'output_text', text: JSON.stringify(result) }];
    return new Response(JSON.stringify({ status: 'completed', output: [{ content }] }));
  };
  const openai = new OpenAiBackground({ base: 'https://ai.invalid', key: 'fictional', model: 'm', fetcher });
  return { openai, store: new AiStore(memorySql()), now: () => 0 };
}

it('웹 검색 결과를 정해진 모양으로 돌려주고 하루 한도를 넘으면 부르지 않는다', async () => {
  const sent: unknown[] = [];
  const shared = deps(sent);
  expect(await lookupPlace(shared, input)).toEqual(result);
  expect(sent[0]).toMatchObject({ store: false, tools: [{ type: 'web_search' }] });
  for (let call = 1; call < placeLookupLimits.dailyCalls; call++) {
    await lookupPlace(shared, input);
  }
  await expect(lookupPlace(shared, input)).rejects.toMatchObject({ code: 'daily_limit' });
  expect(sent).toHaveLength(placeLookupLimits.dailyCalls);
});

it('인증 없이는 부를 수 없다', async () => {
  const app = createApp(testVars, { sql: memorySql(), now: () => 0, schedule: () => {} });
  const response = await handleRequest(
    new Request('https://worker.invalid/api/place-lookup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    }),
    app,
  );
  expect(response.status).toBe(401);
});
