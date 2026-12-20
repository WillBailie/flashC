import * as database from '../database';

describe('Mandarin learning data', () => {
  beforeAll(async () => {
    await database.getDatabase();
  });

  test('migration 2 is recorded', async () => {
    const db = await database.getDatabase();
    const rows = await db.getAllAsync<{ version: number }>(
      'SELECT version FROM schema_migrations'
    );
    const versions = rows.map((row) => Number(row.version));
    expect(versions).toEqual(expect.arrayContaining([1, 2]));
  });

  test('learner profile starts empty, saves, and can be updated', async () => {
    expect(await database.getLearnerProfile()).toBeNull();

    const created = await database.saveLearnerProfile({
      language: 'zh-CN',
      goalId: 'first-trip-cafe',
      comfortLevel: 'new',
      dailyMinutes: 10,
    });
    expect(created.language).toBe('zh-CN');
    expect(created.comfortLevel).toBe('new');
    expect(created.dailyMinutes).toBe(10);
    expect(created.onboardedAt).toBeTruthy();

    const updated = await database.saveLearnerProfile({
      language: 'zh-CN',
      goalId: 'first-trip-cafe',
      comfortLevel: 'some',
      dailyMinutes: 15,
    });
    expect(updated.id).toBe(created.id);
    expect(updated.comfortLevel).toBe('some');
    expect(updated.dailyMinutes).toBe(15);
    expect(updated.onboardedAt).toBe(created.onboardedAt);
  });

  test('pack deck and items can be created and updated', async () => {
    expect(await database.getPackDeck('pack-a')).toBeNull();
    await database.setPackDeck('pack-a', 41);
    await database.setPackDeck('pack-a', 42);
    expect((await database.getPackDeck('pack-a'))!.deckId).toBe(42);

    await database.upsertPackItem({
      itemKey: 'hello',
      packId: 'pack-a',
      lessonId: 'lesson-a',
      cardId: 101,
    });
    await database.upsertPackItem({
      itemKey: 'hello',
      packId: 'pack-a',
      lessonId: 'lesson-a',
      cardId: 102,
    });
    const items = await database.getPackItems('pack-a');
    expect(items).toHaveLength(1);
    expect(items[0].cardId).toBe(102);
  });

  test('lesson sessions, attempts, and can-do evidence round-trip', async () => {
    const sessionId = 'session-test-1';
    await database.startLessonSession({
      id: sessionId,
      lessonId: 'zh-cafe-01',
      stepsTotal: 7,
      startedAt: '2026-12-20T09:00:00.000Z',
    });
    let sessions = await database.getLessonSessions('zh-cafe-01');
    const started = sessions.find((session) => session.id === sessionId)!;
    expect(started.completedAt).toBeNull();
    expect(started.stepsTotal).toBe(7);

    await database.recordLessonAttempt({
      sessionId,
      lessonId: 'zh-cafe-01',
      stepId: 'build_tea',
      itemKey: 'order_tea',
      capability: 'recall',
      format: 'build',
      correct: true,
      usedSupport: false,
      response: '我要一杯茶。',
      feedback: 'Built the sentence.',
      attemptedAt: '2026-12-20T09:01:00.000Z',
      durationMs: 12345,
    });
    const attempts = await database.getLessonAttempts(sessionId);
    expect(attempts).toHaveLength(1);
    expect(attempts[0]).toMatchObject({
      stepId: 'build_tea',
      itemKey: 'order_tea',
      correct: true,
      usedSupport: false,
      durationMs: 12345,
    });

    await database.recordCanDoEvidence({
      canDoId: 'order_drink',
      lessonId: 'zh-cafe-01',
      sessionId,
      status: 'independent',
      evidence: 'Built 我要一杯茶。 on the first try.',
      createdAt: '2026-12-20T09:02:00.000Z',
    });
    const evidence = await database.getCanDoEvidence(sessionId);
    expect(evidence).toHaveLength(1);
    expect(evidence[0].status).toBe('independent');

    await database.completeLessonSession(sessionId, {
      stepsCompleted: 7,
      stepsTotal: 7,
      outcome: 'independent',
      durationMs: 180000,
      completedAt: '2026-12-20T09:03:00.000Z',
    });
    sessions = await database.getLessonSessions('zh-cafe-01');
    const completed = sessions.find((session) => session.id === sessionId)!;
    expect(completed.completedAt).toBe('2026-12-20T09:03:00.000Z');
    expect(completed.stepsCompleted).toBe(7);
    expect(completed.outcome).toBe('independent');
    expect(completed.durationMs).toBe(180000);
  });
});
