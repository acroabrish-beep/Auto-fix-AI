import { databaseService, COLLECTIONS, Query } from './core';
import type { LearningModule, LearningProgress } from '../../types';
import { Permission, Role } from 'appwrite';

async function findProgress(
  userId: string,
  moduleId: string,
): Promise<LearningProgress | null> {
  const results = await databaseService.listDocuments<LearningProgress>(
    COLLECTIONS.LEARNING_PROGRESS,
    [
      Query.equal('userId', userId),
      Query.equal('moduleId', moduleId),
    ],
  );

  return results.length > 0 ? results[0] : null;
}

export const learningService = {
  async listModules(): Promise<LearningModule[]> {
    return await databaseService.listDocuments<LearningModule>(
      COLLECTIONS.LEARNING_MODULES,
    );
  },

  async getModule(moduleId: string): Promise<LearningModule> {
    return await databaseService.getDocument<LearningModule>(
      COLLECTIONS.LEARNING_MODULES,
      moduleId,
    );
  },

  async getProgress(
    userId: string,
    moduleId: string,
  ): Promise<LearningProgress | null> {
    try {
      return await findProgress(userId, moduleId);
    } catch (error) {
      console.error('Could not load learning progress:', error);
      return null;
    }
  },

  async updateProgress(
    userId: string,
    moduleId: string,
    percent: number,
  ): Promise<LearningProgress> {
    if (!userId || !moduleId) {
      throw new Error('A user ID and module ID are required.');
    }

    // Do not swallow database errors here: a failed read must not create
    // a duplicate progress document.
    const existing = await findProgress(userId, moduleId);

    const requestedPercent = Number.isFinite(percent)
      ? Math.min(100, Math.max(0, percent))
      : 0;

    const previousPercent = existing &&
      Number.isFinite(existing.progressPercent)
        ? Math.min(100, Math.max(0, existing.progressPercent))
        : 0;

    // Course progress never decreases.
    const completed = existing?.completed
      ? true
      : requestedPercent >= 100;

    const progressPercent = completed
      ? 100
      : Math.max(previousPercent, requestedPercent);

    const now = new Date().toISOString();
    const completedAt = existing?.completedAt
      ? existing.completedAt
      : completed
      ? now
      : undefined;

    const data: Record<string, unknown> = {
      userId,
      moduleId,
      progressPercent,
      completed,
      updatedAt: now,
      ...(completedAt ? { completedAt } : {}),
      ...(existing?.startedAt ? { startedAt: existing.startedAt } : { startedAt: now }),
    };

    if (existing) {
      return await databaseService.updateDocument<LearningProgress>(
        COLLECTIONS.LEARNING_PROGRESS,
        existing.$id,
        data,
      );
    }

    const permissions = [
      Permission.read(Role.user(userId)),
      Permission.update(Role.user(userId)),
    ];

    return await databaseService.createDocument<LearningProgress>(
      COLLECTIONS.LEARNING_PROGRESS,
      data,
      permissions,
    );
  },
};
