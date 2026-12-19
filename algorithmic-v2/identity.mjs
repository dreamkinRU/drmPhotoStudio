export function evidenceIdentity(env, event = {}) {
  return {
    headSha: event.pull_request?.head?.sha || env.GITHUB_SHA || 'local',
    eventName: env.GITHUB_EVENT_NAME || 'local',
    runId: env.GITHUB_RUN_ID || 'local',
    runAttempt: env.GITHUB_RUN_ATTEMPT || 'local',
  };
}
