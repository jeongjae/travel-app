// 바로 답하는 AI 조회(장소·지도 검색어)의 실패 원인을 남기고 화면에 알린다. 입력과 키는 담지 않는다.
import { AiV2RequestError } from '../../src/ai-v2-jobs-core.ts';
import { OpenAiHttpError, OpenAiNetworkError } from './openai.ts';

function reason(error: unknown) {
  if (error instanceof OpenAiHttpError) {
    const detail = error.detail ? ` ${error.detail}` : '';
    return error.status === 429 ? `${error.message}${detail}` : `OpenAI HTTP ${error.status}${detail}`;
  }
  if (error instanceof OpenAiNetworkError) {
    return 'OpenAI 응답 없음(연결 실패·시간 초과)';
  }
  // 파싱 오류 문구에는 AI 답의 일부가 들어갈 수 있어 종류만 남긴다.
  if (error instanceof Error && (error.name === 'SyntaxError' || error.name === 'ZodError')) {
    return 'AI 답의 형식이 맞지 않음';
  }
  return error instanceof Error ? error.message : '알 수 없는 오류';
}

export function lookupFailure(error: unknown, code: string, message: string) {
  const why = reason(error);
  console.error(`${code}: ${why}`);
  return new AiV2RequestError(502, code, `${message} (원인: ${why})`);
}
