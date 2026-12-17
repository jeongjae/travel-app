/** `앱에서 바로 조사`(AiPlanner)가 여행마다 마지막 AI 작업 번호를 기기 설정값에 남기는 열쇠. */
export function aiJobScopeKey(databaseName: string, tripId: string) {
  return `travel-app-ai-v2:${databaseName}:${tripId}`;
}

/** 이 여행에 이어서 확인할 AI 작업이 남아 있으면 true. 저장소에 접근할 수 없으면 false. */
export function hasRecentAiJob(databaseName: string, tripId: string) {
  try {
    return Boolean(localStorage.getItem(aiJobScopeKey(databaseName, tripId)));
  } catch {
    return false;
  }
}
