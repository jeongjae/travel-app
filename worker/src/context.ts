// 환경 값으로 저장소·인증·작업을 조립한다. DO와 단위 시험이 같은 조립을 쓴다.
import { aiV2JobLimits } from '../../src/ai-v2-contract.ts';
import { Auth } from './auth.ts';
import type { AppContext } from './app.ts';
import { WorkerJobs, type JobMemory } from './jobs.ts';
import { OpenAiBackground } from './openai.ts';
import { AiStore, type SqlLike, type SqlTransaction } from './store.ts';

/** wrangler.toml [vars]와 비밀값(.dev.vars / wrangler secret). */
export type WorkerVars = {
  OPENAI_API_KEY?: string;
  OPENAI_BASE?: string;
  OPENAI_MODEL?: string;
  TOKEN_SECRET?: string;
  REGISTRATION_CODE?: string;
  RP_ID?: string;
  RP_NAME?: string;
  ALLOWED_ORIGINS?: string;
  E2E_RESET?: string;
  /** 하루 생성 요청 한도. 비우면 20, 값이 있는데 1~20 정수가 아니면 1(비용 쪽으로 안전하게). */
  DAILY_LIMIT?: string;
  /** 장소 사진 검색(Serper) 키. 없으면 사진 일괄 넣기의 자동 검색만 꺼진다. 비밀값이라 secret으로 넣는다. */
  SERPER_API_KEY?: string;
  SERPER_BASE?: string;
};

export function parseDailyLimit(value: string | undefined) {
  if (value === undefined || value.trim() === '') {
    return aiV2JobLimits.dailyJobs;
  }
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > aiV2JobLimits.dailyJobs) {
    return 1;
  }
  return parsed;
}

export type AppRuntime = {
  sql: SqlLike;
  now: () => number;
  schedule: (at: number) => void | Promise<void>;
  transaction?: SqlTransaction;
  fetcher?: typeof fetch;
};

export function createApp(vars: WorkerVars, runtime: AppRuntime): AppContext {
  // 시험용 시계 이동량. 로컬 E2E 설정에서만 바뀐다(allowReset). alarm 예약은 실제 시각으로 되돌려 건다.
  let offset = 0;
  const now = () => runtime.now() + offset;
  const schedule = (at: number) => runtime.schedule(at - offset);
  const store = new AiStore(runtime.sql, runtime.transaction);
  const memory = new Map<string, JobMemory>();
  const origins = (vars.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
  const rpId = vars.RP_ID ?? '';
  const openai = new OpenAiBackground({
    base: vars.OPENAI_BASE || 'https://api.openai.com/v1',
    key: vars.OPENAI_API_KEY ?? '',
    model: vars.OPENAI_MODEL || 'gpt-5.4-mini',
    fetcher: runtime.fetcher,
  });
  const auth = new Auth(
    {
      rpId,
      rpName: vars.RP_NAME || 'travel-app',
      origins,
      tokenSecret: vars.TOKEN_SECRET ?? '',
      registrationCode: vars.REGISTRATION_CODE ?? '',
    },
    store,
    now,
  );
  const jobs = new WorkerJobs({ store, openai, memory, now, schedule, dailyLimit: parseDailyLimit(vars.DAILY_LIMIT) });
  return {
    store,
    auth,
    jobs,
    photos: {
      key: vars.SERPER_API_KEY ?? '',
      base: vars.SERPER_BASE || 'https://google.serper.dev',
      store,
      now,
      fetcher: runtime.fetcher,
    },
    mapNames: { openai, store, now },
    origins,
    // 초기화 경로는 로컬(rpId=localhost) 시험 설정에서만 열린다. 운영 RP ID에서는 값을 줘도 닫혀 있다.
    allowReset: vars.E2E_RESET === '1' && rpId === 'localhost',
    onReset: () => {
      memory.clear();
      offset = 0;
    },
    // DO가 내려갔다 다시 뜬 것처럼 메모리만 비운다. 저장소(inflight 포함)와 alarm은 그대로다.
    onRestart: () => {
      memory.clear();
    },
    advanceClock: (ms: number) => {
      offset += ms;
    },
  };
}
